import subprocess
S = {  # name: (song, start, end, fade_in, fade_out)
 'music_01_intro': ('buonasera-citta', 0, 15.2, 0, 2.0),
 'music_01_ref':   ('buonasera-citta', 60.8, 92.0, 0.3, 2.5),
 'music_02_intro': ('che-cosa-fai', 52.1, 64.7, 0.5, 2.0),
 'music_02_ref':   ('che-cosa-fai', 36.4, 54.0, 0.3, 2.5),
 'music_03_intro': ('ancora-qui', 0, 13.3, 0, 2.0),
 'music_03_ref':   ('ancora-qui', 41.2, 69.0, 0.3, 2.5),
 'music_04_intro': ('telefono-muto', 0, 18.0, 0, 2.0),
 'music_04_under': ('telefono-muto', 72.0, 87.3, 1.5, 2.5),
 'music_04_ref':   ('telefono-muto', 55.9, 74.0, 0.3, 2.5),
 'music_05_intro': ('non-parlo', 0, 10.5, 0, 2.0),
 'music_05_ref':   ('non-parlo', 39.5, 66.5, 0.3, 2.5),
 'music_06_intro': ('buongiorno', 0, 17.2, 0, 2.0),
 'music_06_ref':   ('buongiorno', 52.8, 76.7, 0.3, 2.5),
 'music_07_intro': ('casa-mia', 0, 12.0, 0, 2.0),
 'music_07_under': ('casa-mia', 106.6, 129.9, 1.5, 3.0),
 'music_07_ref':   ('casa-mia', 47.8, 65.4, 0.3, 2.5),
 'music_08_intro': ('lei-non-e-qui', 93.3, 110.5, 0.5, 2.0),
 'music_08_ref':   ('lei-non-e-qui', 33.9, 53.0, 0.3, 2.5),
 'music_09_intro': ('la-bambina-e-la-mela', 0, 15.7, 0, 2.0),
 'music_09_mem':   ('la-bambina-e-la-mela', 0, 15.7, 2.0, 3.0),
 'music_09_ref':   ('la-bambina-e-la-mela', 59.9, 81.4, 0.3, 2.5),
 'music_10_intro': ('questo-giorno', 0, 8.9, 0, 1.5),
 'music_10_ref':   ('questo-giorno', 30.8, 47.5, 0.3, 2.5),
 'music_11_intro': ('bar-vuoto', 0, 15.4, 0, 2.0),
 'music_11_ref':   ('bar-vuoto', 56.5, 73.9, 0.3, 2.5),
 'music_12_intro': ('voi-non-capite', 99.1, 116.5, 0.5, 2.0),
 'music_12_ref':   ('voi-non-capite', 49.9, 69.0, 0.3, 2.0),
 'music_12_end':   ('voi-non-capite', 162.0, 186.72, 1.0, 4.0),
}
for n, (s, a, b, fi, fo) in S.items():
    L = b - a
    af = f'atrim={a}:{b},asetpts=PTS-STARTPTS'
    if fi: af += f',afade=t=in:d={fi}'
    af += f',afade=t=out:st={L-fo:.2f}:d={fo}'
    subprocess.run(['ffmpeg','-v','error','-y','-i',f'songs/{s}.mp3','-af',af,'-ac','2','-ar','44100',f'norm/{n}.wav'],check=True)
print('ok', len(S))
