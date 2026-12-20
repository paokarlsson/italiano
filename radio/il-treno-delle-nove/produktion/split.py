"""Split narrator clips into sentences using word timings; slow slightly for learners.
usage: python3 tools/split.py  -> writes norm/<name>__s<k>.wav and split.json"""
import json, os, subprocess, re
cl = json.load(open('clips.json'))
TEMPO = 0.93
out = {}
for c in cl:
    if not re.match(r'v\d+_(N|NS)_', c['name']): continue
    wf = f"words/{c['name']}.json"
    ws = [w for w in json.load(open(wf)) if w.get('type', 'word') == 'word']
    src = f"norm/{c['name']}.wav"
    total = float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',src],capture_output=True,text=True).stdout)
    cuts = []  # (start,end) per sentence
    s0 = 0.0
    for i, w in enumerate(ws):
        t = w['text'].rstrip('»"\'”)')
        last = i == len(ws) - 1
        if last or t.endswith(('.', '?', '!', '…', ':')):
            if last:
                e = total
            else:
                e = (w['end'] + ws[i+1]['start']) / 2
                e = min(e, w['end'] + 0.25)
            cuts.append((s0, e))
            if not last:
                s0 = max(e, ws[i+1]['start'] - 0.12)
    parts = []
    for k, (a, b) in enumerate(cuts, 1):
        n = f"{c['name']}__s{k}"
        subprocess.run(['ffmpeg','-v','error','-y','-i',src,'-af',
            f'atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st={max(b-a-0.04,0):.3f}:d=0.04,atempo={TEMPO}',
            f'norm/{n}.wav'], check=True)
        parts.append(n)
    out[c['name']] = parts
json.dump(out, open('split.json','w'), indent=0)
print(len(out), sum(len(v) for v in out.values()))
