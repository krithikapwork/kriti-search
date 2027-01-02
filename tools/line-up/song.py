"""Tries the same model on any recording: a song, a stotram, a prayer.

    python song.py RECORDING.mp3 WORDS.txt

WORDS.txt has the words in English letters, a line for each line, once each. Lines sung again, and going back to an earlier line,
are found by themselves. It makes a page where tapping a line plays it.
Everything stays on this computer.
"""
import html, json, re, subprocess, sys, webbrowser
from pathlib import Path
from urllib.parse import quote
import numpy as np
from line_up import ANY, FFMPEG, HOME, LETTERS, RATE, get_model, letters_heard, plain, sound

HEADING = re.compile(r'^\W*(anu)?(pallavi|charanam|shlokam|namavali|ragam.*|raagam.*|talam.*|taalam.*)\W*\d*\W*$', re.I)
PAGE = """<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>NAME</title>
<style>body{font:20px/1.5 system-ui;max-width:700px;margin:auto;padding:0 16px 80px}audio{position:sticky;top:0;width:100%;background:#fff;padding:10px 0}p{margin:0;padding:6px 10px;border-radius:8px;cursor:pointer}p.now{background:#ffd84d}p.check::after{content:' (worth checking)';color:#a33;font-size:14px}small{color:#666;margin-right:10px}</style>
<h1>NAME</h1><p>Tap a line to hear it from there.</p><audio controls src="SOUND"></audio><div id="lines"></div>
<script>const L=LINES,a=document.querySelector('audio'),box=document.querySelector('#lines');
L.forEach(l=>{const p=document.createElement('p'),t=document.createElement('small');t.textContent=Math.floor(l.from/60)+':'+String(Math.floor(l.from%60)).padStart(2,'0');p.append(t,l.text);if(l.again)p.append(' ↻');if(l.check)p.className='check';p.onclick=()=>{a.currentTime=Math.max(0,l.from-.2);a.play()};box.append(p)});
setInterval(()=>{let n=-1;L.forEach((l,i)=>{if(l.from<=a.currentTime+.25)n=i});[...box.children].forEach((p,i)=>{const on=i===n;if(on&&!p.classList.contains('now'))p.scrollIntoView({block:'center',behavior:'smooth'});p.classList.toggle('now',on)})},150)</script>"""


AGAIN, JUMP = 8, 20  # how sure it must be that a line is sung again, or that the singer went to some other line
HEARD = 4  # what each letter found is worth. Singing is heard faintly, and without this a line sung again can pass for one long line


def follow(p, lines, loose=0.5):
    """What was sung, in order. After any line may come the next, the same one again, or any other. Between lines anything may be heard, such as music."""
    p = np.column_stack([p, p.max(axis=1) - loose]); says, whose, begins, ends = [], [], [], []
    for i, l in enumerate(lines + [None]):  # the last one is whatever comes after the words
        tokens = [0, ANY, 0]
        for c in plain(l['text']) if l else []: tokens += [LETTERS[c], 0]
        begins.append(len(says)); says += tokens; whose += [-1] * 3 + [i] * (len(tokens) - 3); ends.append(len(says) - 1)
    says, begins, ends = np.array(says), np.array(begins), np.array(ends); n, m, frames = len(says), len(begins), len(p)
    skip = np.zeros(n, bool); skip[2:] = (says[2:] != says[:-2]) & (says[2:] != 0); first = np.zeros(n, bool); first[begins] = True
    for b in begins: skip[b:b + 2] = False
    cost = np.full((m, m), float(JUMP)); k = np.arange(m - 1); cost[k, k + 1] = 0; cost[k, k] = AGAIN; cost[m - 1] = 1e9  # from, to
    best = np.full(n, -1e9); start = np.full(m, -float(JUMP)); start[0] = 0; best[begins] = start + p[0, 0]
    how, came = np.zeros((frames, n), 'uint8'), np.zeros((frames, m), 'uint16')
    worth = np.where((says != 0) & (says != ANY), HEARD, 0.0)
    for t in range(1, frames):
        leave = ends - (best[ends - 1] > best[ends]); over = best[leave][:, None] - cost; pick = over.argmax(axis=0); came[t] = leave[pick]
        one = np.full(n, -1e9); one[1:] = best[:-1]; one[begins] = over[pick, np.arange(m)]; two = np.full(n, -1e9); two[2:] = best[:-2]; two[~skip] = -1e9; one += worth; two += worth
        top = best.copy(); w = one > top; top[w] = one[w]; how[t][w] = 1; w = two > top; top[w] = two[w]; how[t][w] = 2; best = top + p[t, says]
    at = ends[-1] - int(best[ends[-1] - 1] > best[ends[-1]]); out, now = [], None
    for t in range(frames - 1, -1, -1):  # back from the end, noting each time a line was sung
        i = whose[at]
        if i >= 0 and says[at]:
            if now is None: now = {'line': i, 'to': t, 'score': []}; out.append(now)
            now['from'] = t; now['score'].append(float(p[t, says[at]]))
        if how[t, at] == 2: at -= 2
        elif how[t, at] == 1:
            b = np.searchsorted(begins, at)
            if b < m and begins[b] == at: at = int(came[t, b]); now = None
            else: at -= 1
    out.reverse(); pace = float(np.median([(x['to'] - x['from']) / len(plain(lines[x['line']]['text'])) for x in out])) if out else 1
    before = -1
    for x in out:
        mean = sum(x['score']) / len(x['score']); usual = (x['to'] - x['from']) / len(plain(lines[x['line']]['text'])) / (pace or 1)
        x.update({'from': round(x['from'] / 50, 2), 'to': round(x['to'] / 50, 2), 'score': round(mean, 2), 'check': bool(not 0.4 < usual < 2.5 or mean < -1.6 and not (x['line'] == before + 1 and 0.6 < usual < 1.7))})  # singing is often heard faintly, so a faint line is only doubted if its place or length is odd too
        before = x['line']
    return out


def main():
    if len(sys.argv) != 3: sys.exit('Use it like this: python song.py RECORDING.mp3 WORDS.txt')
    recording, words = Path(sys.argv[1]).expanduser(), Path(sys.argv[2]).expanduser()
    for f in (recording, words):
        if not f.is_file(): sys.exit(f'There is no file {f}')
    try: text = words.read_text('utf-8-sig')
    except UnicodeDecodeError: sys.exit('Save the words as plain text (UTF-8), not as a Word or RTF file.')
    if text.startswith('{\\rtf'): sys.exit('That is an RTF file. In TextEdit choose Format > Make Plain Text, then save it again.')
    lines = [l.strip() for l in text.splitlines() if l.strip() and not HEADING.match(l)]
    lines = [{'n': i, 'text': l} for i, l in enumerate((l for l in lines if len(plain(l)) > 2), 1)]
    if not lines: sys.exit('No words in English letters were found in that file.')
    out = HOME / 'songs'; out.mkdir(parents=True, exist_ok=True); name = recording.stem
    x = sound(recording); print(f'{len(lines)} lines, {len(x) / RATE / 60:.1f} minutes. Listening…', flush=True)
    found = follow(letters_heard(get_model(HOME), x), lines)
    if not found: sys.exit('None of these words were heard. Is it the right recording?')
    subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', str(recording), '-vn', '-map_metadata', '-1', '-ac', '1', '-b:a', '64k', str(out / f'{name}.small.mp3')], check=True)
    rows, seen = [], set()
    for f in found: t = lines[f['line']]['text']; rows.append({**f, 'text': t, 'again': t in seen}); seen.add(t)  # a refrain may be written many times
    missed = [l['text'] for l in lines if l['text'] not in seen]
    safe = json.dumps(rows, ensure_ascii=False).replace('<', '\\u003c')
    page = out / f'{name}.html'; page.write_text(PAGE.replace('NAME', html.escape(name)).replace('SOUND', quote(f'{name}.small.mp3')).replace('LINES', safe, 1), 'utf-8')
    (out / f'{name}.json').write_text(json.dumps(rows, ensure_ascii=False, indent=1), 'utf-8')
    odd = sum(f['check'] for f in found); mean = sum(f['score'] for f in found) / len(found)
    print(f'{sum(r["again"] for r in rows)} lines are repeats.' + (f' Not heard: {"; ".join(missed)}' if missed else ''))
    print(f'{len(found) - odd} of {len(found)} look right; {odd} worth checking. Average match {mean:.2f} (0 is perfect; Bhagavatham chanting is about -0.9).')
    print(f'Open {page}'); webbrowser.open(page.as_uri())


if __name__ == '__main__': main()
