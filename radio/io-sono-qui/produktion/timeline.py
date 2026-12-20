"""Timeline for Io sono qui. usage: python3 tools/timeline.py [chapters...]"""
import json, sys
sys.path.insert(0, '/tmp/skill/radio-drama/scripts')
from radiomix import Mix, ROOMS

LUFS = json.load(open('lufs.json'))
SPLIT = json.load(open('split.json'))
CL = {c['name']: c for c in json.load(open('clips.json'))}
GAP_S, GAP_P, PRE_L, POST_L = 0.85, 1.3, 0.45, 0.6
MUSIC_ALONE, MUSIC_UNDER, BED, SPOT, BGV = -22, -33, -35, -27, -31

def lv(name, target):
    return min(10 ** ((target - LUFS[name]) / 20), 8.0)

def pan_of(d):
    d = d or ''
    if 'lite vänster' in d: return -0.2
    if 'vänster' in d: return -0.35
    if 'höger' in d: return 0.35
    return 0.0

class Ch:
    def __init__(self, num):
        self.num, self.m, self.open = num, Mix('norm'), {}

    def N(self, name, t, gap=GAP_P):
        """Narration, sentence by sentence with learner gaps."""
        parts = SPLIT[name]
        self.m.mark(name, t)
        for i, p in enumerate(parts):
            t = self.m.add(p, t) + (GAP_S if i < len(parts) - 1 else 0)
        return t + gap

    def L(self, name, t, pre=PRE_L, post=POST_L, vol=1.0):
        d = CL[name]['dir'] or ''
        room = d.split(',')[0].strip()
        room = room if room in ROOMS else None
        self.m.mark(name, t + pre)
        return self.m.add(name, t + pre, vol=vol, room=room, pan=pan_of(d)) + post

    def S(self, name, t, target=SPOT, room=None, pan=0.0, length=None):
        fx = ''
        if length:
            fx = f'afade=t=out:st={max(length-0.8,0):.2f}:d=0.8'
        return self.m.add(name, t, vol=lv(name, target), room=room, pan=pan, length=length, fx=fx)

    def B(self, name, t, target=BED, room=None, fin=2.0):
        self.open[name] = (t, target, room, fin)

    def E(self, name, t, fout=2.0):
        s, target, room, fin = self.open.pop(name)
        self.m.bed(name, s, t, vol=lv(name, target), fin=fin, fout=fout, room=room)

    def under(self, name, t, length=None, target=MUSIC_UNDER):
        L = length or self.m.dur(name)
        L = min(L, self.m.dur(name))
        fx = f'afade=t=out:st={max(L-2.5,0):.2f}:d=2.5'
        return self.m.add(name, t, vol=lv(name, target), length=L, fx=fx)

    def intro(self, title):
        mname = f'music_{self.num}_intro'
        L = self.m.dur(mname)
        ts = 2.5
        te = ts + self.m.dur(title)
        start = min(L - 1.0, te + 5.0)
        g = 10 ** ((MUSIC_UNDER + 4 - MUSIC_ALONE) / 20)
        A, Bt, R = ts - 0.3, te + 0.4, 0.5
        env = f"volume='1-(1-{g:.3f})*clip(min((t-{A:.2f})/{R}\\,({Bt:.2f}-t)/{R})\\,0\\,1)':eval=frame"
        length = min(L, start + 2.0)
        fx = env + (f',afade=t=out:st={start-0.5:.2f}:d=2.5' if length < L else '')
        self.m.add(mname, 0, vol=lv(mname, MUSIC_ALONE), fx=fx, length=length)
        self.m.mark('titel', ts)
        self.m.add(title, ts)
        return start + 0.5

    def outro(self, t, refrain=None):
        rname = refrain or f'music_{self.num}_ref'
        t0 = t + 0.6
        self.m.mark('refräng', t0)
        for name in list(self.open):
            self.E(name, t0 + 3.5, fout=3.5)
        return self.m.add(rname, t0, vol=lv(rname, MUSIC_ALONE))

    def render(self):
        out = f'out/io-sono-qui-{self.num}.mp3'
        return self.m.render(out)


def ch01():
    c = Ch('01'); t = c.intro('v001_A_citta')
    c.B('amb_room', t - 2.5, -37)
    t = c.N('v002_N_solo', t)
    c.E('amb_room', t + 1.5)
    c.S('sfx_gravel', t, -29, length=5)
    c.B('amb_gianicolo', t + 1.0, -33, fin=3)
    c.S('sfx_bell', t + 4.5, -31, pan=0.4)
    t = c.N('v003_N_qui', t + 4.0)
    t = c.N('v004_N_mio', t + 0.5)
    c.outro(t); return c

def ch02():
    c = Ch('02'); t = c.intro('v005_A_fai')
    c.S('sfx_school_door', t - 1.5, -28)
    c.B('amb_classroom', t, -34)
    t = c.N('v006_N_e', t + 1.0)
    t = c.L('v007_I_fai', t - 0.6)
    t = c.N('v008_N_anno', t)
    t = c.L('v009_H_tu', t - 0.6)
    t = c.N('v010_N_grande', t)
    c.S('sfx_chair', t - 0.5, -27, pan=-0.3)
    t = c.N('v011_N_turno', t + 1.2)
    t = c.L('v012_H_hjalmar', t - 0.6)
    t = c.L('v013_C_come', t - 0.2)
    t = c.N('v014_N_ialmar', t)
    t = c.m.add('x_C_bg_ialmar', t - 0.4, vol=lv('x_C_bg_ialmar', -24), room='small_room', pan=0.3) + 0.6
    t = c.N('v015_N_solo', t)
    c.outro(t); return c

def ch03():
    c = Ch('03'); t = c.intro('v016_A_qui')
    c.B('amb_rain', t - 2.5, -35)
    t = c.N('v017_N_lunga', t)
    c.E('amb_rain', t + 1.0)
    c.B('amb_bridge', t, -34)
    c.S('sfx_bike', t + 1.0, -29, pan=-0.3)
    c.S('sfx_children', t + 2.0, -30, pan=0.3, length=9)
    t = c.N('v018_N_qui', t + 3.0)
    t = c.N('v019_N_qui', t + 1.5)
    c.outro(t); return c

def ch04():
    c = Ch('04'); t = c.intro('v020_A_muto')
    c.B('amb_room', t - 2.5, -36)
    t = c.N('v021_N_settembre', t)
    c.S('sfx_message', t - 0.6, -29)
    t = c.L('v022_V_roma', t + 0.3)
    t = c.N('v023_N_vieni', t)
    c.E('amb_room', t + 1.0)
    c.B('amb_tramstop', t, -34)
    c.S('sfx_tram', t + 0.5, -27)
    t = c.N('v024_N_nero', t + 3.0)
    c.S('sfx_cough', t - 0.6, -28, pan=0.4)
    t = c.N('v025_N_soli', t + 1.0)
    c.under('music_04_under', t - 1.0)
    t = c.N('v026_N_sera', t + 1.0)
    c.outro(t + 0.5); return c

def ch05():
    c = Ch('05'); t = c.intro('v027_A_parlo')
    c.B('amb_cafe', t - 2.5, -34)
    t = c.N('v028_N_ostia', t)
    c.E('amb_cafe', t + 1.0)
    c.B('amb_ostia', t, -32)
    c.B('amb_steps_ostia', t + 0.5, -35)
    t = c.N('v029_N_troppo', t + 2.0)
    c.m.add('x_MT_bg_matteo', t + 0.2, vol=lv('x_MT_bg_matteo', -32), room='outdoor', pan=0.4)
    t = c.N('v030_N_parlo', t)
    t = c.N('v031_N_aspetta', t + 0.8)
    t = c.L('v032_MT_stai', t - 0.6)
    t = c.N('v033_N_silenzio', t)
    c.outro(t + 3.0); return c

def ch06():
    c = Ch('06'); t = c.intro('v034_A_buongiorno')
    c.B('amb_bar_sun', t - 2.5, -34)
    t = c.N('v035_N_piedi', t)
    for n in ('v036_MR_italiano', 'v037_H_po', 'v038_MR_sei', 'v039_H_svedese'):
        t = c.L(n, t - 0.6, post=0.3)
    t = c.N('v040_N_mani', t + 0.5)
    c.m.add('x_MR_bg_marta6', t + 0.2, vol=lv('x_MR_bg_marta6', -32), room='outdoor', pan=0.4)
    t = c.N('v041_N_capisco', t)
    t = c.m.add('x_MR_laugh_marta6', t - 0.6, vol=lv('x_MR_laugh_marta6', -24), room='outdoor', pan=0.35) + 0.5
    t = c.N('v042_N_lorologio', t)
    t = c.L('v043_MR_tardi', t - 0.6)
    t = c.N('v044_N_saluta', t)
    t = c.S('sfx_coins', t - 0.6, -27, pan=0.2) + 0.2
    t = c.L('v045_MR_svedese', t - 0.4, vol=0.85)
    t = c.N('v046_N_vuote', t)
    c.outro(t); return c

def ch07():
    c = Ch('07'); t = c.intro('v047_A_mia')
    c.B('amb_balcony', t - 2.5, -35)
    c.S('sfx_cup_crate', t - 1.0, -28)
    t = c.N('v048_N_svezia', t + 1.0)
    c.under('music_07_under', t - 1.0)
    t = c.N('v049_N_mia', t + 0.5)
    t = c.S('sfx_videocall', t, -28, length=3.0) + 0.3
    t = c.N('v050_N_schermo', t)
    t = c.L('v051_MA_stai', t - 0.6)
    t = c.N('v052_N_lontani', t)
    t = c.L('v053_H_bene', t - 0.6)
    t = c.N('v054_N_presto', t)
    t = c.S('sfx_call_end', t - 0.6, -29, length=2.0) + 1.0
    c.outro(t); return c

def ch08():
    c = Ch('08'); t = c.intro('v055_A_qui')
    c.B('amb_sunday', t - 2.5, -34)
    t = c.N('v056_N_qui', t)
    c.E('amb_sunday', t + 1.5)
    c.B('amb_bakery', t, -33)
    t = c.N('v057_N_strada', t + 1.5)
    c.E('amb_bakery', t + 1.5, fout=3.0)
    c.B('amb_sunday', t + 0.5, -38)
    t = c.N('v058_N_mamma', t + 0.5)
    t = c.S('sfx_ringback', t - 0.6, -29, room='phone', length=4.0) + 0.2
    t = c.L('v059_H_festa', t - 0.4)
    t = c.m.add('x_MA_laugh_mamma', t - 0.2, vol=lv('x_MA_laugh_mamma', -23), room='phone') + 0.6
    t = c.N('v060_N_ride', t)
    t = c.L('v061_MA_tesoro', t - 0.6)
    t = c.L('v062_H_bene', t - 0.2)
    t = c.L('v063_H_male', t + 1.5)
    t = c.N('v064_N_qui', t + 2.0)
    c.outro(t); return c

def ch09():
    c = Ch('09'); t = c.intro('v065_A_mela')
    c.B('amb_courtyard', t - 2.5, -35)
    t = c.N('v066_NM_accesa', t)
    c.S('sfx_girls_laugh', t - 0.3, -31, room='far_night', pan=0.4)
    t = c.N('v067_NM_lampada', t + 1.5)
    c.E('amb_courtyard', t + 1.5, fout=3.0)
    c.B('amb_kitchen_memory', t, -34, fin=3.0)
    c.under('music_09_mem', t, target=-34)
    t = c.N('v068_NM_zucchero', t + 2.0)
    c.E('amb_kitchen_memory', t + 1.0, fout=2.5)
    c.B('amb_courtyard', t, -35)
    c.S('sfx_pigeon', t + 0.8, -29, pan=0.3)
    t = c.N('v069_NM_sei', t + 2.5)
    t = c.S('sfx_gate_steps', t - 0.6, -29, pan=-0.3, length=6.0)
    t = c.N('v070_NM_mela', t)
    t = c.S('sfx_marta_steps', t - 0.6, -30, length=5.0)
    c.outro(t - 1.5); return c

def ch10():
    c = Ch('10'); t = c.intro('v071_A_giorno')
    t2 = c.S('sfx_stairs_knock', t - 1.5, -28)
    t = c.N('v072_N_porta', max(t, t2))
    t = c.L('v073_MR_pronto', t - 0.6)
    c.B('amb_kitchen_marta', t - 1.0, -34)
    t = c.N('v074_N_giallo', t + 0.5)
    c.S('sfx_moka', t - 0.6, -30, length=8.0)
    t = c.N('v075_N_piano', t + 1.0)
    c.S('sfx_bread_knife', t - 0.6, -28)
    t = c.N('v076_N_sempre', t + 1.0)
    c.m.add('x_MR_bg_marta10', t + 0.2, vol=lv('x_MR_bg_marta10', -32), room='small_room', pan=0.4)
    t = c.N('v077_N_dice', t)
    c.m.add('x_MR_laugh_marta10', t - 0.6, vol=lv('x_MR_laugh_marta10', -24), room='small_room', pan=0.35)
    t = c.m.add('x_H_laugh_h10', t - 0.3, vol=lv('x_H_laugh_h10', -25), room='small_room', pan=-0.3) + 0.5
    t = c.N('v078_N_guarda', t)
    t = c.L('v079_MR_hjalmar', t - 0.6)
    t = c.N('v080_N_no', t)
    t = c.L('v081_H_adesso', t - 0.6)
    t = c.N('v082_N_sole', t)
    c.outro(t); return c

def ch11():
    c = Ch('11'); t = c.intro('v083_A_vuoto')
    c.B('amb_rain', t - 2.5, -34)
    t = c.N('v084_N_lei', t)
    t = c.S('sfx_paper_pickup', t - 0.6, -28) + 0.3
    t = c.N('v085_N_biglietto', t)
    t = c.L('v086_MR_marta', t - 0.4, post=1.0)
    t = c.N('v087_N_tasca', t)
    c.E('amb_rain', t + 1.0)
    c.B('amb_bar_rain', t, -34)
    t = c.N('v088_N_messaggio', t + 2.0)
    c.S('sfx_message', t - 1.0, -29)
    t = c.L('v089_V_lavoro', t)
    t = c.S('sfx_cup_taken', t, -28) + 0.2
    t = c.N('v090_N_vuota', t)
    c.E('amb_bar_rain', t + 1.0, fout=3.0)
    c.B('amb_bar_empty', t - 1.0, -35)
    c.B('amb_rain', t - 1.0, -38)
    t = c.N('v091_N_vuota', t + 1.0)
    t = c.L('v092_H_favore', t - 0.6)
    t = c.S('sfx_glass_water', t, -28) + 0.3
    t = c.N('v093_N_alzo', t)
    t = c.L('v094_H_favore', t - 0.6)
    t = c.L('v095_B_arrivederci', t - 0.2)
    t = c.L('v096_H_presto', t - 0.2)
    t = c.S('sfx_door_bell_rain', t, -27) - 1.0
    t = c.N('v097_N_adesso', t)
    c.outro(t); return c

def ch12():
    c = Ch('12'); t = c.intro('v098_A_capite')
    c.B('amb_room', t - 2.5, -36)
    t = c.S('sfx_suitcase_drag', t - 1.0, -28)
    t = c.S('sfx_videocall', t, -28, length=3.0)
    t = c.N('v099_N_me', t + 0.3)
    t = c.L('v100_PA_hjalmar', t - 0.6)
    c.S('sfx_clap', t - 0.4, -29, room='phone')
    t = c.N('v101_N_parlo', t + 1.0)
    t = c.N('v102_N_parlo', t + 0.7)
    t = c.L('v103_H_anno', t - 0.6)
    t = c.N('v104_N_capisce', t + 2.0)
    t = c.L('v105_MA_li', t - 0.6)
    t = c.N('v106_N_me', t)
    t = c.S('sfx_call_end', t - 0.6, -29, length=2.0)
    c.E('amb_room', t + 0.5)
    t = c.S('sfx_stairs_gate', t, -29)
    c.B('amb_gianicolo', t - 1.0, -32, fin=3.0)
    t = c.N('v107_N_rumore', t + 1.0)
    for k, (n, dt, p) in enumerate((('x_X1_bg_city1', 0.0, -0.4), ('x_X2_bg_city2', 1.4, 0.45), ('x_X3_bg_city3', 2.6, 0.1))):
        c.m.add(n, t - 0.5 + dt, vol=lv(n, -28), room='distant', pan=p)
    t = c.N('v108_N_capite', t + 3.5)
    t = c.N('v109_N_capisco', t + 1.5)
    r = c.outro(t)
    # the song's ending after the refrain, then the credit over it
    e = c.m.add('music_12_end', r - 2.0, vol=lv('music_12_end', -25))
    c.m.add('v110_A_uno', e - 8.0)
    return c

CH = [ch01, ch02, ch03, ch04, ch05, ch06, ch07, ch08, ch09, ch10, ch11, ch12]
if __name__ == '__main__':
    pick = [int(x) for x in sys.argv[1:]] or range(1, 13)
    for i in pick:
        CH[i - 1]().render()
