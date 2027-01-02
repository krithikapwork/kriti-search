"""Tries the same model on any recording: a song, a stotram, a prayer.

    python song.py RECORDING.mp3 WORDS.txt

WORDS.txt has the words in English letters, a line for each line, in the order they are sung. It makes a page where tapping a line plays it.
Everything stays on this computer.
"""
import html, json, re, subprocess, sys, webbrowser
from pathlib import Path
from line_up import FFMPEG, HOME, RATE, get_model, letters_heard, line_up, plain, sound

HEADING = re.compile(r'^\W*(anu)?(pallavi|charanam|shlokam|namavali|ragam.*|raagam.*|talam.*|taalam.*)\W*\d*\W*$', re.I)
PAGE = """<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>NAME</title>
<style>body{font:20px/1.5 system-ui;max-width:700px;margin:auto;padding:0 16px 80px}audio{position:sticky;top:0;width:100%;background:#fff;padding:10px 0}p{margin:0;padding:6px 10px;border-radius:8px;cursor:pointer}p.now{background:#ffd84d}p.check::after{content:' (worth checking)';color:#a33;font-size:14px}small{color:#666;margin-right:10px}</style>
<h1>NAME</h1><p>Tap a line to hear it from there.</p><audio controls src="SOUND"></audio><div id="lines"></div>
<script>const L=LINES,a=document.querySelector('audio'),box=document.querySelector('#lines');
L.forEach(l=>{const p=document.createElement('p'),t=document.createElement('small');t.textContent=Math.floor(l.from/60)+':'+String(Math.floor(l.from%60)).padStart(2,'0');p.append(t,l.text);if(l.check)p.className='check';p.onclick=()=>{a.currentTime=Math.max(0,l.from-.2);a.play()};box.append(p)});
setInterval(()=>{let n=-1;L.forEach((l,i)=>{if(l.from<=a.currentTime+.25)n=i});[...box.children].forEach((p,i)=>{const on=i===n;if(on&&!p.classList.contains('now'))p.scrollIntoView({block:'center',behavior:'smooth'});p.classList.toggle('now',on)})},150)</script>"""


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
    found = line_up(letters_heard(get_model(HOME), x), lines)
    if not found: sys.exit('There are more words than could be sung in that time. Is it the right recording?')
    subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', str(recording), '-vn', '-map_metadata', '-1', '-ac', '1', '-b:a', '64k', str(out / f'{name}.small.mp3')], check=True)
    by = {l['n']: l['text'] for l in lines}; rows = [{**f, 'text': by[f['n']]} for f in found]
    safe = json.dumps(rows, ensure_ascii=False).replace('<', '\\u003c')
    from urllib.parse import quote
    page = out / f'{name}.html'; page.write_text(PAGE.replace('NAME', html.escape(name)).replace('SOUND', quote(f'{name}.small.mp3')).replace('LINES', safe, 1), 'utf-8')
    (out / f'{name}.json').write_text(json.dumps(rows, ensure_ascii=False, indent=1), 'utf-8')
    odd = sum(f['check'] for f in found); mean = sum(f['score'] for f in found) / len(found)
    print(f'{len(found) - odd} of {len(found)} lines look right; {odd} worth checking. Average match {mean:.2f} (0 is perfect; Bhagavatham chanting is about -0.9).')
    print(f'Open {page}'); webbrowser.open(page.as_uri())


if __name__ == '__main__': main()
