"""Finds when each sloka starts in the recordings of the Srimad Bhagavatham, and makes small copies of them.

    python line_up.py --recordings FOLDER --pdf SBM-English.pdf --only 10.31

Everything stays on this computer. See README.md beside this file.
"""
import argparse, hashlib, json, os, re, ssl, subprocess, sys, time, urllib.request
from pathlib import Path
import certifi, imageio_ffmpeg, numpy as np, onnxruntime as ort

HERE = Path(__file__).resolve().parent
HOME = HERE.parents[1] / 'private' / 'line-up'  # git never picks up what is in "private"
MODEL = 'https://huggingface.co/onnx-community/mms-300m-1130-forced-aligner-ONNX/resolve/2100fb247d8e43962eef24491597fbeb8b469531/onnx/model_quantized.onnx'
SHA = 'dc79e3bd48bffa9b4fb850d6195710d4eeb13e2fdf1f521eccbca512ab530254'
LETTERS = {'a': 4, 'b': 20, 'c': 23, 'd': 16, 'e': 6, 'f': 27, 'g': 17, 'h': 18, 'i': 5, 'j': 25, 'k': 14, 'l': 15, 'm': 13, 'n': 7, 'o': 8, 'p': 21,
           'q': 29, 'r': 12, 's': 11, 't': 10, 'u': 9, 'v': 24, 'w': 22, 'x': 30, 'y': 19, 'z': 26}
RATE, STEP, ANY = 16000, 320, 31  # the model answers every 320 samples, which is 50 times a second
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()


def get_model(folder):
    path = folder / 'model.onnx'
    if not path.exists():
        part = path.with_suffix('.part')
        with urllib.request.urlopen(MODEL, context=ssl.create_default_context(cafile=os.environ.get('SSL_CERT_FILE') or certifi.where())) as web, open(part, 'wb') as f:
            total, came, shown = int(web.headers['Content-Length']), 0, -1
            while piece := web.read(1 << 20):
                f.write(piece); came += len(piece); now = came * 100 // total
                if now > shown: shown = now; print(f'\rGetting the speech model, once: {now}% of {total // 10**6} MB', end='', flush=True)
        print()
        found = hashlib.sha256()
        with open(part, 'rb') as f:
            while piece := f.read(1 << 20): found.update(piece)
        if found.hexdigest() != SHA: part.unlink(); sys.exit('The speech model didn’t arrive whole. Run this again.')
        part.rename(path)
    return ort.InferenceSession(str(path), providers=['CPUExecutionProvider'])


def get_text(folder, pdf):
    path = folder / 'slokas.json'
    if not path.exists():
        if not pdf: sys.exit('The first time, add --pdf and the place of SBM-English.pdf.')
        print('Reading the PDF…')
        try: done = subprocess.run(['node', str(HERE / 'text.mjs'), str(pdf), str(path)])
        except FileNotFoundError: sys.exit('This needs Node, from https://nodejs.org')
        if done.returncode: sys.exit('Couldn’t read that PDF.')
    return json.loads(path.read_text('utf-8'))


def find_recordings(folder, text):
    """The smallest recording of each chapter, as in the app, known by names such as "157 SBM SK 08 AD 03.mp3"."""
    found = {}
    for path in sorted(folder.rglob('*')):
        m = re.search(r'SK[\s_]*(\d{1,2})[\s_]+AD[\s_]*(\d{1,3})', path.name, re.I)
        if not m or path.suffix.lower() not in ('.mp3', '.m4a', '.aac', '.wav'): continue
        key = f'{int(m[1])}.{int(m[2])}'
        if key in text and (key not in found or path.stat().st_size < found[key].stat().st_size): found[key] = path
    return dict(sorted(found.items(), key=lambda x: [int(n) for n in x[0].split('.')]))


def sound(path):
    raw = subprocess.run([FFMPEG, '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(RATE), '-f', 's16le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, '<i2').astype('float32') / 32768


def letters_heard(model, x):
    """How likely each letter is at each moment. Done 20 seconds at a time, with 2 more on either side so that no word is cut."""
    name, out, whole, edge = model.get_inputs()[0].name, [], 20 * RATE, 2 * RATE
    for a in range(0, len(x), whole):
        lo, hi = max(0, a - edge), min(len(x), a + whole + edge); want = (min(len(x), a + whole) - a) // STEP
        if want < 1 or hi - lo < 800: break
        c = x[lo:hi]; r = model.run(None, {name: ((c - c.mean()) / (c.std() + 1e-7))[None]})[0][0]; r = r[(a - lo) // STEP:][:want]
        out.append(np.pad(r, ((0, want - len(r)), (0, 0)), mode='edge'))
    p = np.concatenate(out).astype('float32'); return p - np.logaddexp.reduce(p, axis=1, keepdims=True)


def plain(text): return [c for c in text.replace('[a]', '').lower().replace('ṅ', 'n').replace('ñ', 'n').replace(':', 'ha') if c in LETTERS]


def line_up(p, slokas, loose=0.5):
    """The likeliest way for the whole text to fit the whole recording. Between slokas anything may be heard, such as a title or a repeat."""
    p = np.column_stack([p, p.max(axis=1) - loose]); says, whose = [ANY], [-1]
    for i, s in enumerate(slokas):
        for c in plain(s['text']): says.append(LETTERS[c]); whose.append(i)
        says.append(ANY); whose.append(-1)
    states = np.zeros(2 * len(says) + 1, int); states[1::2] = says; n, frames = len(states), len(p)  # silence, letter, silence, letter…
    if frames < len(says): return None
    jump = np.zeros(n, bool); jump[3::2] = np.array(says[1:]) != np.array(says[:-1])
    best = np.full(n, -1e9, 'float32'); best[0], best[1] = p[0, 0], p[0, ANY]
    one, two = (np.zeros((frames, (n + 7) // 8), 'uint8') for _ in range(2))  # how each state was reached, as bits to save memory
    for t in range(1, frames):
        b = np.full(n, -1e9, 'float32'); b[1:] = best[:-1]; c = np.full(n, -1e9, 'float32'); c[2:] = best[:-2]; c[~jump] = -1e9
        by1 = b > best; top = np.where(by1, b, best); by2 = c > top
        one[t], two[t] = np.packbits(by1), np.packbits(by2); best = np.where(by2, c, top) + p[t, states]
    at = n - 1 if best[n - 1] > best[n - 2] else n - 2; first, last, score = {}, {}, {}
    for t in range(frames - 1, -1, -1):
        i = whose[at // 2] if at % 2 else -1
        if i >= 0: first[i] = t; last.setdefault(i, t); score.setdefault(i, []).append(float(p[t, states[at]]))
        bit = 128 >> (at & 7); at -= 2 if two[t, at >> 3] & bit else 1 if one[t, at >> 3] & bit else 0
    pace = float(np.median([(last[i] - first[i]) / len(plain(s['text'])) for i, s in enumerate(slokas) if i in first]))
    out = []
    for i, s in enumerate(slokas):
        if i not in first: continue
        mean = sum(score[i]) / len(score[i]); usual = (last[i] - first[i]) / len(plain(s['text'])) / pace
        out.append({'n': s['n'], 'from': round(first[i] / 50, 2), 'to': round(last[i] / 50, 2), 'score': round(mean, 2), 'check': bool(s['n'] and (mean < -1.6 or not 0.6 < usual < 1.7))})
    return out


def main():
    a = argparse.ArgumentParser(description='Finds when each sloka starts in the recordings.')
    a.add_argument('--recordings', type=Path, required=True, help='the folder of recordings; folders inside it are looked through too')
    a.add_argument('--pdf', type=Path, help='SBM-English.pdf; only needed the first time')
    a.add_argument('--only', default='', help='a chapter such as 10.31, or a canto such as 10; several with commas')
    a.add_argument('--out', type=Path, default=HOME, help='where to put the results')
    a.add_argument('--again', action='store_true', help='do chapters again that are already done')
    o = a.parse_args(); o.out = o.out.resolve()
    if not o.recordings.is_dir(): sys.exit(f'There is no folder {o.recordings}')
    if o.out.is_relative_to(o.recordings.resolve()): sys.exit('Keep --out away from the recordings, or the small copies would be taken for recordings.')
    times, small = o.out / 'times', o.out / 'small'
    for d in (times, small): d.mkdir(parents=True, exist_ok=True)
    text = get_text(o.out, o.pdf); all_of = find_recordings(o.recordings, text); want = [w.strip() for w in o.only.split(',') if w.strip()]
    todo = {k: v for k, v in all_of.items() if not want or k in want or k.split('.')[0] in want}
    if not todo: sys.exit('No recordings found. Their names need the canto and chapter, such as “SK 08 AD 03”.')
    print(f'Recordings of {len(all_of)} of the {len(text)} chapters found; {len(todo)} to go through.'); model = None
    for n, (key, path) in enumerate(todo.items(), 1):
        done = times / f'{key}.json'; canto, chapter = key.split('.'); copy = small / f'SBM SK {int(canto):02} AD {int(chapter):02}.mp3'
        if done.exists() and copy.exists() and not o.again: continue
        try:
            model = model or get_model(o.out); began = time.time(); x = sound(path); print(f'{n}/{len(todo)}  {key}  {len(x) / RATE / 60:.0f} minutes long…', end='', flush=True)
            found = line_up(letters_heard(model, x), text[key])
            if not found: print(' too short for its text, left out'); continue
            part = copy.with_suffix('.part'); subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', str(path), '-vn', '-map_metadata', '-1', '-ac', '1', '-b:a', '32k', '-f', 'mp3', str(part)], check=True); os.replace(part, copy)
            done.write_text(json.dumps({'chapter': key, 'length': round(len(x) / RATE, 2), 'slokas': found}, indent=1), 'utf-8')
            odd = [str(s['n']) for s in found if s['check']]; print(f' done in {time.time() - began:.0f} s.' + (f' Worth checking: {", ".join(odd)}' if odd else ''))
        except (subprocess.CalledProcessError, OSError, MemoryError, ValueError) as e: print(f' couldn’t be done: {e}')
    ready = [json.loads(f.read_text('utf-8')) for f in times.glob('*.json')]
    (o.out / 'times.json').write_text(json.dumps({r['chapter']: [[s['n'], s['from']] for s in r['slokas']] for r in ready}), 'utf-8')
    print(f'{len(ready)} {"chapter" if len(ready) == 1 else "chapters"} ready in {o.out}')


if __name__ == '__main__':
    try: main()
    except KeyboardInterrupt: print('\nStopped. Run the same line again to carry on.')
