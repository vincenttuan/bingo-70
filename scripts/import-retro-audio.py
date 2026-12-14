"""Prepare the user's 小瑪莉BAR台 recordings. Requires ffmpeg on PATH."""
from pathlib import Path
import array
import hashlib
import json
import math
import subprocess
import wave

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'assets/audio'
RATE = 44100


def recording(name):
    path = DEST / 'source' / name
    raw = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', str(path),
        '-f', 'f32le', '-ac', '1', '-ar', str(RATE), 'pipe:1',
    ])
    samples = array.array('f')
    samples.frombytes(raw)
    peak = max(map(abs, samples))
    onset = next(i for i, value in enumerate(samples) if abs(value) >= peak * .02)
    trim = max(0, onset - round(.002 * RATE))
    samples = samples[trim:]
    rms = math.sqrt(sum(value * value for value in samples) / len(samples))
    gain = min(.18 / rms, .86 / peak)
    return [value * gain for value in samples], {
        'source': name, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
        'trimmedStartMs': round(trim / RATE * 1000, 3), 'gain': round(gain, 6),
    }


def clip(samples, seconds):
    length = round(seconds * RATE)
    output = list(samples[:length]) + [0.] * max(0, length - len(samples))
    attack, release = round(.002 * RATE), round(.01 * RATE)
    for i in range(attack):
        output[i] *= i / attack
    for i in range(release):
        output[-i-1] *= i / release
    return output


def write(name, samples):
    pcm = array.array('h', (round(max(-1., min(1., value)) * 32767) for value in samples))
    path = DEST / (name + '.wav')
    with wave.open(str(path), 'wb') as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes(pcm.tobytes())
    return {'file': path.name, 'seconds': len(samples) / RATE,
            'sha256': hashlib.sha256(path.read_bytes()).hexdigest()}


run, run_info = recording('Run.mp3')
win, win_info = recording('Bingo.mp3')
cheer, cheer_info = recording('Bingo2.mp3')
outputs = [write(f'retro-roll-{ms}', clip(run, ms / 1000)) for ms in (2000, 3000, 5000)]
reveal = clip(win, 1.8) * 2
outputs += [write('retro-reveal', reveal), write('retro-test', clip(run, 2) + reveal),
            write('retro-celebrate', clip(cheer, 4.8))]
(DEST / 'sources.json').write_text(json.dumps({
    'archive': '小瑪莉BAR台.rar', 'providedBy': 'user',
    'processing': 'Original pitch and speed; mono conversion, leading silence trim, gain and short fades.',
    'revealRepeats': 2, 'sources': [run_info, win_info, cheer_info], 'outputs': outputs,
}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('Prepared six WAV assets from the user-provided Run/Bingo/Bingo2 recordings.')
