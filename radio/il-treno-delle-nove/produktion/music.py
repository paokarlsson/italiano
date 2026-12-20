import subprocess
INTRO = {'01': ('tavolo-blu', 14, 28.5), '02': ('pizza-e-pane', 0, 15.1), '03': ('la-notte-va-via', 0, 14),
 '04': ('quindici', 0, 18.7), '05': ('al-ristorante', 0, 10.1), '06': ('treni-nella-notte', 0, 12.28),
 '07': ('caffe-in-stazione', 0, 14), '08': ('vecchia-maglietta-blu', 0, 14), '09': ('come-quella-sera', 15.6, 24.6),
 '10': ('luci-sopra-me', 0, 12), '11': ('amico-tuo', 0, 15.04), '12': ('treno-delle-nove', 19.3, 31.7),
 '13': ('due-luci-nella-notte', 14.0, 30.5)}
REF = {'01': ('tavolo-blu', 63.54, 91.12), '02': ('pizza-e-pane', 49.18, 64.06), '03': ('la-notte-va-via', 61.34, 88.04),
 '04': ('quindici', 55.04, 69.62), '05': ('al-ristorante', 62.14, 93.16), '06': ('treni-nella-notte', 59.66, 88.92),
 '07': ('caffe-in-stazione', 60.0, 85.48), '08': ('vecchia-maglietta-blu', 58.4, 83.2), '09': ('come-quella-sera', 58.88, 86.42),
 '10': ('luci-sopra-me', 50.4, 77.48), '11': ('amico-tuo', 38.18, 56.02), '12': ('treno-delle-nove', 69.48, 97.92),
 '13': ('due-luci-nella-notte', 64.96, 92.88)}
S = {}  # name: (song, start, end, fade_in, fade_out)
for k, (s, a, b) in INTRO.items():
    S[f'music_{k}_intro'] = (s, a, b, 0 if a == 0 else 0.5, 2.0)
for k, (s, a, b) in REF.items():
    S[f'music_{k}_ref'] = (s, max(a - 0.3, 0), b + 2.0, 0.3, 2.5)
S.update({
 'music_02_under': ('pizza-e-pane', 115.6, 132.9, 1.5, 2.5),
 'music_04_under': ('quindici', 106.0, 116.9, 1.5, 2.5),
 'music_05_under': ('al-ristorante', 152.5, 171.2, 1.5, 2.5),
 'music_13_under': ('due-luci-nella-notte', 157.9, 171.3, 1.5, 2.5),
 'music_bar':      ('tavolo-blu', 28.5, 63.5, 2.0, 3.0),     # the old man singing inside the bar
 'music_radio12':  ('come-quella-sera', 24.6, 58.8, 2.0, 3.0),  # a summer song on someone's radio
 'music_13_end':   ('due-luci-nella-notte', 200.7, 229.2, 1.0, 4.0),
})
for n, (s, a, b, fi, fo) in S.items():
    L = b - a
    af = f'atrim={a}:{b},asetpts=PTS-STARTPTS'
    if fi: af += f',afade=t=in:d={fi}'
    af += f',afade=t=out:st={L-fo:.2f}:d={fo}'
    subprocess.run(['ffmpeg','-v','error','-y','-i',f'songs/{s}.mp3','-af',af,'-ac','2','-ar','44100',f'norm/{n}.wav'],check=True)
print('ok', len(S))
