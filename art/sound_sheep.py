"""The Advent calendar's sheep (assets/sound-sheep.mp3): a ewe calling, and another answering
further off, for the doors of 2 and 7 December (SoundService.SAMPLES in script.js).

Source: "Corner of a sheep field in summer" by earthcalling, public domain (PDSounds), on
Wikimedia Commons: https://commons.wikimedia.org/wiki/File:Corner_of_a_sheep_field_in_summer.ogg
Only one ewe is heard in it (about 220 Hz), calling five times over low wind rumble; no birds
under the calls used here.

Rebuild:
  1. Download the .ogg and turn it into 44.1 kHz mono 16-bit WAV, e.g. with Blender's audaspace:
       blender -b --factory-startup --python-expr "import aud; aud.Sound('field.ogg').resample(44100, False)
         .write('field.wav', rate=44100, channels=aud.CHANNELS_MONO, format=aud.FORMAT_S16,
         container=aud.CONTAINER_WAV, codec=aud.CODEC_PCM)"
  2. Cut and clean it (needs numpy; Blender's own Python has it):
       python art/sound_sheep.py field.wav sheep.wav
  3. Encode to MP3, 96 kbps mono:
       blender -b --factory-startup --python-expr "import aud; aud.Sound('sheep.wav').write(
         'assets/sound-sheep.mp3', rate=44100, channels=aud.CHANNELS_MONO, container=aud.CONTAINER_MP3,
         codec=aud.CODEC_MP3, bitrate=96000)"
  4. npm run stamp

The loud call at 10.05 s is the ewe; the softer one at 4.98 s, made duller still, answers 1.75 s
later. Both lose the rumble below 140 Hz and get short fades; the whole peaks at -3 dBFS.
"""
import math
import sys
import wave

import numpy as np


def biquad(x, sr, kind, f0, q=0.7071):
    """A second-order high-pass ('hp') or low-pass ('lp') filter (RBJ cookbook)."""
    w0 = 2 * math.pi * f0 / sr
    a = math.sin(w0) / (2 * q)
    c = math.cos(w0)
    b = [(1 + c) / 2, -(1 + c), (1 + c) / 2] if kind == 'hp' else [(1 - c) / 2, 1 - c, (1 - c) / 2]
    den = [1 + a, -2 * c, 1 - a]
    b = [v / den[0] for v in b]
    den = [v / den[0] for v in den]
    y = np.zeros_like(x)
    x1 = x2 = y1 = y2 = 0.0
    for i, v in enumerate(x):
        r = b[0] * v + b[1] * x1 + b[2] * x2 - den[1] * y1 - den[2] * y2
        x2, x1, y2, y1 = x1, v, y1, r
        y[i] = r
    return y


def main(src, out):
    w = wave.open(src)
    sr = w.getframerate()
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(float) / 32768

    def cut(t0, t1, fade_in=0.03, fade_out=0.25):
        seg = x[int(t0 * sr):int(t1 * sr)].copy()
        env = np.ones(len(seg))
        a, b = int(fade_in * sr), int(fade_out * sr)
        env[:a] = np.linspace(0, 1, a)
        env[-b:] = np.cos(np.linspace(0, math.pi / 2, b)) ** 2
        return seg * env

    def clean(seg):                                    # 4th order at 140 Hz: the rumble goes
        return biquad(biquad(seg, sr, 'hp', 140), sr, 'hp', 140)

    ewe = clean(cut(10.05, 11.50))
    far = biquad(clean(cut(4.98, 6.10)), sr, 'lp', 2600)   # further off: softer, duller
    lag = int(1.75 * sr)
    mix = np.zeros(lag + len(far) + int(0.4 * sr))
    mix[:len(ewe)] += ewe
    mix[lag:lag + len(far)] += far * 10 ** (-2 / 20)
    mix *= 10 ** (-3 / 20) / np.abs(mix).max()

    o = wave.open(out, 'wb')
    o.setnchannels(1)
    o.setsampwidth(2)
    o.setframerate(sr)
    o.writeframes((mix * 32767).astype(np.int16).tobytes())
    o.close()
    print(f'{out}: {len(mix) / sr:.2f} s')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
