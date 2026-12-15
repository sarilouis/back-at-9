"""Generate Back at 9's notification chime (sounds/chime.mp3).

Two soft bell tones, synthesised from sine waves. Needs ffmpeg on the PATH to encode the MP3.
Usage: python tools/make_sound.py
"""
import math, os, struct, subprocess, tempfile, wave

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RATE = 44100
LENGTH = 1.4  # seconds


def bell(freq, start, t):
	"""A bell-like tone: a few inharmonic partials, a quick attack and an exponential decay."""
	t -= start
	if t < 0:
		return 0.0
	attack = min(1.0, t / 0.006)
	partials = ((1.0, 1.0, 3.2), (2.0, 0.35, 5.0), (2.76, 0.18, 7.0), (5.4, 0.06, 11.0))
	return attack * sum(a * math.exp(-d * t) * math.sin(2 * math.pi * freq * m * t) for m, a, d in partials)


def main():
	samples = []
	for i in range(int(RATE * LENGTH)):
		t = i / RATE
		v = 0.42 * bell(784.0, 0.0, t) + 0.38 * bell(1046.5, 0.16, t)  # G5, then C6
		fade = min(1.0, (LENGTH - t) / 0.15)
		samples.append(max(-1.0, min(1.0, v * fade)))
	with tempfile.TemporaryDirectory() as tmp:
		wav = os.path.join(tmp, 'chime.wav')
		with wave.open(wav, 'wb') as w:
			w.setnchannels(1)
			w.setsampwidth(2)
			w.setframerate(RATE)
			w.writeframes(b''.join(struct.pack('<h', int(s * 32000)) for s in samples))
		out = os.path.join(ROOT, 'sounds', 'chime.mp3')
		subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '64k', out], check=True)
	print('Created sounds/chime.mp3')


if __name__ == '__main__':
	main()
