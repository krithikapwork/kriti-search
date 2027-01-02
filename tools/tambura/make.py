"""Makes the loops in docs/tambura from two recordings of one acoustic tanpura, by sankalp on Freesound (CC BY 4.0):
https://freesound.org/s/153263/ (Pa first) and https://freesound.org/s/153265/ (Ma first).
Run: python make.py <ffmpeg> <pa.mp3> <ma.mp3> <folder to write to>      (needs numpy)
Each loop is four to six rounds of the strings. It is made at four pitches, so the app never shifts one by more than a semitone."""
import json, subprocess, sys
import numpy as np
R, PAD = 44100, .3  # a little of the loop is repeated at both ends, as mp3 files gain some silence there
FF, PA, MA, OUT = sys.argv[1:5]
CLEAN = {'pa': (PA, 2, 34.5), 'ma': (MA, 13, 61)}  # seconds without speech, or the first and last notes
AT = {'cs': (0, 1), 'e': (3, 1.04), 'g': (6, 1.08), 'as': (9, 1.12)}  # semitones above C sharp, and how much quicker a smaller tambura is played

def sound(file, *more):
    return np.frombuffer(subprocess.run([FF, '-v', 'error', '-i', file, *more, '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'], stdout=subprocess.PIPE, check=True).stdout, 'f4').astype('f8')
def marks(x, hop=441):
    w = np.hanning(2048); m = np.array([np.log(np.abs(np.fft.rfft(x[k:k + 2048] * w))[3:220] + 1e-3) for k in range(0, len(x) - 2048, hop)]); return m - m.mean(0)
def join(x, a, n, fade):  # n samples from a, with what would have come next laid over the start
    y = x[a:a + n].copy(); t = np.linspace(0, np.pi / 2, fade); y[:fade] = y[:fade] * np.sin(t) + x[a + n:a + n + fade] * np.cos(t); return y
def loop(x):
    m = marks(x); best = None; near = 80  # compares 0.8 s around each possible join
    for length in range(1500, 2500, 2):
        for a in range(near, len(m) - length - near - 60, 10):
            p, q = m[a - near:a + near], m[a + length - near:a + length + near]; s = (p * q).sum() / np.sqrt((p * p).sum() * (q * q).sum())
            if best is None or s > best[0]: best = (s, a, length)
    s, a, length = best; print('  join %.2f, %.1f s from %.1f s' % (s, length / 100, a / 100)); a, n, f = a * 441, length * 441, int(.5 * R)
    near = range(-300, 301); n += max(near, key=lambda d: float(np.dot(x[a:a + f], x[a + n + d:a + n + d + f])))  # in step with the wave too
    return join(x, a, n, f)

def sa(x):  # how far Sa is from C sharp, in cents, from the clearest parts of the middle strings
    s = np.abs(np.fft.rfft(x * np.hanning(len(x)), 2 ** 22)); f = np.fft.rfftfreq(2 ** 22, 1 / R); got = []
    for h in (2, 3, 4, 6):
        m = np.flatnonzero((f > 138.59 * h * .985) & (f < 138.59 * h * 1.015)); w = s[m] ** 2; got.append((1200 * np.log2((f[m] * w).sum() / w.sum() / 138.59 / h), np.sqrt(w.sum())))
    return sum(c * w for c, w in got) / sum(w for _, w in got)
lengths = {}
for first, (file, a, b) in CLEAN.items():
    x = sound(file)[int(a * R):int(b * R)]; one = loop(x); cents = sa(np.tile(one, 2)); print(first, 'Sa is %.1f cents from C sharp' % cents)
    three = np.tile(one, 3); three.astype('f4').tofile(OUT + '/tmp.f32')
    for name, (up, quick) in AT.items():
        raw = ['-f', 'f32le', '-ar', str(R), '-ac', '1']
        z = np.frombuffer(subprocess.run([FF, '-v', 'error', *raw, '-i', OUT + '/tmp.f32', '-af', f'rubberband=pitch={2 ** ((up - cents / 100) / 12)}:tempo={quick}:transients=mixed:window=long:pitchq=quality', '-f', 'f32le', '-'], stdout=subprocess.PIPE, check=True).stdout, 'f4').astype('f8')
        n, f, s = round(len(one) / quick), R // 4, len(one) // 2; n += max(range(-400, 401), key=lambda d: float(np.dot(z[s:s + f], z[s + n + d:s + n + d + f])))
        y = join(z, s, n, f); y *= .1 / np.sqrt((y * y).mean()); y *= min(1, .9 / np.abs(y).max()); p = int(PAD * R)
        out = np.concatenate([y[-p:], y, y[:p]]); print('  ', name, '%.2f s' % (n / R), 'peak %.2f' % np.abs(y).max()); lengths[f'{first}-{name}'] = round(n / R, 5)
        subprocess.run([FF, '-v', 'error', '-y', *raw, '-i', '-', '-map_metadata', '-1', '-b:a', '80k', f'{OUT}/{first}-{name}.mp3'], input=out.astype('f4').tobytes(), check=True)
import os; os.remove(OUT + '/tmp.f32')
print(json.dumps(lengths))
