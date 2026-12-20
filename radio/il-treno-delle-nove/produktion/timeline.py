"""Timeline for Il treno delle nove. usage: python3 tools/timeline.py [chapters...]"""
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
        out = f'out/il-treno-delle-nove-{self.num}.mp3'
        return self.m.render(out)



def radio(c, name, t, target=-37, length=None):
    L = min(length or c.m.dur(name), c.m.dur(name))
    fx = f'afade=t=out:st={max(L-3,0):.2f}:d=3'
    c.m.add(name, t, vol=lv(name, target), room='radio', length=L, fx=fx)

def ch01():
    c = Ch('01'); t = c.intro('v001_A_blu')
    c.B('amb_metro', t - 2.5, -36)
    t = c.N('v002_N_me', t)
    c.E('amb_metro', t + 1.0)
    c.B('amb_bar_sunday', t, -36)
    radio(c, 'music_bar', t + 1.0, -38)
    t = c.N('v003_N_mare', t + 2.0)
    t = c.N('v004_N_mare', t)
    t = c.S('sfx_ringback', t - 0.6, -30, room='phone', length=4.0) + 0.2
    t = c.L('v005_MA_bene', t - 0.4)
    t = c.L('v006_T_molto', t - 0.2)
    t = c.N('v007_N_domanda', t)
    t = c.L('v008_MA_torni', t - 0.6, post=1.2)
    t = c.N('v009_N_dire', t)
    c.outro(t); return c

def ch02():
    c = Ch('02'); t = c.intro('v010_A_pane')
    c.B('amb_train_night', t - 2.5, -35)
    t = c.N('v011_N_ride', t)
    c.E('amb_train_night', t + 0.5)
    t = c.S('sfx_stairs_knock', t - 0.3, -29, length=6.0)
    c.B('amb_student_kitchen', t - 1.0, -35)
    t = c.L('v012_S_mia', t - 0.5)
    t = c.N('v013_N_due', t + 0.5)
    c.E('amb_student_kitchen', t + 1.0)
    c.B('amb_rain', t, -36)
    c.S('sfx_train_depart', t + 0.3, -31)
    c.under('music_02_under', t + 1.0)
    t = c.N('v014_N_facile', t + 3.0)
    c.outro(t); return c

def ch03():
    c = Ch('03'); t = c.intro('v015_A_via')
    c.B('amb_piazza_summer', t - 2.5, -34)
    t = c.N('v016_N_piano', t)
    c.S('sfx_bus', t - 0.5, -29, length=12.0)
    t = c.N('v017_N_porte', t + 2.5)
    t = c.L('v018_S_venerdi', t - 0.6)
    t = c.N('v019_N_sola', t)
    t = c.L('v020_T_minuto', t - 0.6, post=1.0, vol=1.6)
    c.E('amb_piazza_summer', t + 3.0, fout=4.0)
    t = c.N('v021_N_via', t)
    c.B('amb_tramstop', t - 0.5, -35)
    t = c.N('v022_N_noi', t + 1.5)
    c.outro(t); return c

def ch04():
    c = Ch('04'); t = c.intro('v023_A_quindici')
    c.B('amb_train_night', t - 2.5, -35)
    t = c.N('v024_N_stazione', t)
    c.E('amb_train_night', t + 0.5)
    c.B('amb_seaside_fog', t - 1.0, -34)
    t = c.L('v025_MA_stanco', t - 0.2)
    t = c.N('v026_N_scuola', t + 0.5)
    c.E('amb_seaside_fog', t + 1.0, fout=3.0)
    c.B('amb_school_memory', t, -35, room='memory', fin=3.0)
    t = c.N('v027_N_vecchia', t + 2.0)
    c.under('music_04_under', t - 1.0)
    t = c.N('v028_N_risponde', t + 0.5)
    c.E('amb_school_memory', t + 0.5, fout=3.0)
    c.B('amb_seaside_fog', t, -34, fin=3.0)
    t = c.N('v029_N_solo', t + 2.0)
    c.outro(t); return c

def ch05():
    c = Ch('05'); t = c.intro('v030_A_ristorante')
    c.B('amb_restaurant_port', t - 2.5, -34)
    t = c.N('v031_N_padre', t)
    t = c.L('v032_T_favore', t - 0.6)
    c.S('sfx_slow_steps', t - 0.3, -31, pan=0.3, length=4.0)
    c.under('music_05_under', t)
    t = c.N('v033_N_subito', t + 1.5)
    t = c.S('sfx_plate_down', t - 0.6, -28, pan=0.15) + 0.3
    t = c.N('v034_N_bar', t)
    t = c.L('v035_T_favore', t - 0.6)
    t = c.N('v036_N_bambino', t)
    c.S('sfx_slow_steps', t - 0.6, -30, pan=0.3, length=5.0)
    t = c.N('v037_N_sorriso', t + 2.5)
    t = c.L('v038_CA_padre', t - 0.6, post=1.0, vol=1.4)
    c.outro(t); return c

def ch06():
    c = Ch('06'); t = c.intro('v039_A_notte')
    c.B('amb_river_night', t - 2.5, -34)
    t = c.N('v040_N_treno', t)
    t = c.N('v041_N_eroi', t + 0.5)
    t = c.N('v042_N_sei', t + 0.5)
    c.S('sfx_night_train_viaduct', t - 0.6, -29)
    t = c.N('v043_N_domani', t + 3.0)
    c.S('sfx_chairs_stacked', t - 0.6, -29, pan=0.3)
    t = c.N('v044_N_solo', t + 2.5)
    c.outro(t); return c

def ch07():
    c = Ch('07'); t = c.intro('v045_A_stazione')
    c.B('amb_station_big', t - 2.5, -34)
    t = c.N('v046_N_via', t)
    t = c.S('sfx_espresso_cup', t - 0.6, -29, pan=0.2) + 0.2
    t = c.N('v047_N_sara', t)
    t = c.N('v048_N_sonno', t)
    t = c.S('sfx_ringback', t - 0.6, -30, room='phone', length=4.0) + 0.2
    t = c.L('v049_S_succede', t - 0.4, vol=1.4)
    t = c.L('v050_T_cosa', t - 0.2, vol=1.25)
    t = c.L('v051_T_mare', t - 0.2)
    t = c.N('v052_N_subito', t)
    t = c.L('v053_S_io', t - 0.6 + 1.5, vol=1.3)
    t = c.N('v054_N_piano', t)
    c.S('sfx_train_depart', t - 0.6, -29)
    t = c.N('v055_N_prendo', t + 3.5)
    c.outro(t); return c

def ch08():
    c = Ch('08'); t = c.intro('v056_A_blu')
    c.B('amb_piazza_calabria', t - 2.5, -34)
    t = c.N('v057_NS_guarda', t)
    for n, dt, p in (('x_X1_bg_amici1', 1.0, -0.4), ('x_X2_bg_amici2', 6.0, 0.4)):
        c.m.add(n, t + dt, vol=lv(n, BGV), room='outdoor', pan=p)
    t = c.N('v058_NS_qui', t + 0.5)
    t = c.S('sfx_cup_taken', t - 0.6, -29, pan=0.2) + 0.2
    t = c.N('v059_NS_lui', t)
    c.E('amb_piazza_calabria', t + 1.5, fout=4.0)
    c.B('amb_dawn_piazza', t, -35, fin=4.0)
    t = c.N('v060_NS_via', t + 2.5)
    t = c.L('v061_T_qui', t - 0.6, post=0.9)
    t = c.N('v062_NS_piano', t)
    c.outro(t); return c

def ch09():
    c = Ch('09'); t = c.intro('v063_A_sera')
    c.B('amb_piazza_calabria', t - 2.5, -36)
    t = c.N('v064_N_insieme', t)
    c.S('sfx_glass_water', t - 0.6, -29, pan=0.2)
    c.S('sfx_running_street', t + 0.6, -30)
    t = c.N('v065_N_perche', t + 2.5)
    c.E('amb_piazza_calabria', t + 1.0, fout=3.0)
    c.B('amb_sea_night', t, -34, fin=3.0)
    t = c.N('v066_N_conosco', t + 2.0)
    t = c.L('v067_T_scorso', t - 0.6)
    t = c.N('v068_N_chiedo', t)
    t = c.L('v069_S_si', t - 0.6, post=0.9)
    t = c.N('v070_N_parliamo', t)
    c.outro(t); return c

def ch10():
    c = Ch('10'); t = c.intro('v071_A_me')
    c.B('amb_rain', t - 2.5, -34)
    c.B('amb_room', t - 2.5, -38)
    t = c.N('v072_N_detto', t)
    t = c.L('v073_S_tempo', t - 0.6, vol=1.4)
    t = c.N('v074_N_uno', t)
    t = c.L('v075_S_scusa', t - 0.6, vol=1.4)
    t = c.N('v076_N_pioggia', t)
    t = c.S('sfx_paper_pickup', t - 0.6, -29) + 0.3
    t = c.N('v077_N_lei', t)
    t = c.S('sfx_door_bell_rain', t - 0.6, -29, length=3.0)
    c.E('amb_room', t)
    c.E('amb_rain', t)
    c.B('amb_rain_alley', t - 1.0, -33)
    t = c.N('v078_N_lei', t + 1.5)
    c.outro(t); return c

def ch11():
    c = Ch('11'); t = c.intro('v079_A_tuo')
    c.B('amb_kitchen_christmas', t - 2.5, -34)
    t = c.N('v080_N_cosa', t)
    t = c.L('v081_MA_suoi', t - 0.6)
    t = c.N('v082_N_lui', t)
    c.E('amb_kitchen_christmas', t + 1.0, fout=3.0)
    c.B('amb_winter_country', t, -35, fin=3.0)
    t = c.N('v083_N_anni', t + 2.0)
    t = c.S('sfx_wood_door_knock', t - 0.6, -28) + 0.2
    t = c.N('v084_N_nessuno', t)
    t = c.N('v085_N_libro', t - GAP_P + 2.0)
    t = c.L('v086_T_tuo', t - 0.6)
    t = c.N('v087_N_piano', t)
    t = c.L('v088_P_davvero', t - 0.6)
    t = c.L('v089_T_tuo', t - 0.2)
    t = c.N('v090_N_dico', t)
    c.outro(t); return c

def ch12():
    c = Ch('12'); t = c.intro('v091_A_nove')
    c.B('amb_room', t - 2.5, -37)
    t = c.S('sfx_phone_ring', t - 1.0, -30) + 0.2
    t = c.N('v092_N_telefonato', t)
    t = c.L('v093_S_manchi', t - 0.6, post=1.0)
    t = c.N('v094_N_blu', t)
    c.E('amb_room', t + 0.5)
    c.B('amb_bar_sunday', t, -37)
    radio(c, 'music_bar', t + 0.5, -37)
    t = c.N('v095_N_sera', t + 2.0)
    c.E('amb_bar_sunday', t + 1.0)
    c.B('amb_train_night', t, -34)
    radio(c, 'music_radio12', t + 8.0, -38)
    t = c.N('v096_N_treno', t + 1.5)
    c.E('amb_train_night', t + 1.0, fout=3.0)
    c.B('amb_small_station', t - 0.5, -35, fin=3.0)
    t = c.N('v097_N_sara', t + 2.5)
    c.outro(t); return c

def ch13():
    c = Ch('13'); t = c.intro('v098_A_notte')
    c.B('amb_flat_morning', t - 2.5, -35)
    t = c.N('v099_N_rumore', t)
    c.E('amb_flat_morning', t + 1.0, fout=3.0)
    c.B('amb_laptop_night', t, -36, fin=3.0)
    c.under('music_13_under', t + 0.5)
    t = c.N('v100_NS_lontane', t + 2.5)
    t = c.S('sfx_switch_steps_chair', t - 0.6, -30) + 0.3
    t = c.N('v101_N_parlare', t)
    t = c.S('sfx_laptop_close', t - 0.6, -30) + 0.3
    t = c.N('v102_N_sera', t)
    t = c.L('v103_T_ancora', t - 0.6, post=0.9)
    t = c.N('v104_N_dico', t)
    r = c.outro(t)
    e = c.m.add('music_13_end', r - 2.0, vol=lv('music_13_end', -25))
    c.m.add('v105_A_due', e - 7.5)
    return c

CH = [ch01, ch02, ch03, ch04, ch05, ch06, ch07, ch08, ch09, ch10, ch11, ch12, ch13]
if __name__ == '__main__':
    pick = [int(x) for x in sys.argv[1:]] or range(1, 14)
    for i in pick:
        CH[i - 1]().render()
