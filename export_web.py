#!/usr/bin/env python3
"""Exporta el dataset completo de la web: todos los jugadores con toda su ficha.

Formato columnar (cabecera + filas como arrays) para reducir el peso del JSON
embebido: sin repetir nombres de campo, el fichero baja de ~1,1 MB a ~600 KB.
"""
import json
import numpy as np
import pandas as pd
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / '_build'
s = pd.read_pickle(OUT / 'seasons.pkl')
R = pd.read_csv(OUT / 'statgoat_full.csv')

ids = set(R.player_id)
s = s[s.player_id.isin(ids)].copy()
s['w'] = s['g'].fillna(0)
s['wm'] = s['mp'].fillna(0)


def wavg(gr, col, wcol='w'):
    v = pd.to_numeric(gr[col], errors='coerce')
    w = gr[wcol].where(v.notna(), 0)
    return float((v.fillna(0) * w).sum() / w.sum()) if w.sum() else None


# --------------------------------------------------- agregados de carrera
def car_rows(s):
    rows = {}
    for pid, gr in s.groupby('player_id'):
        gr = gr.sort_values('season')
        car = {
            'mpg': wavg(gr, 'mp_per_game'), 'ppg': wavg(gr, 'pts_per_game'),
            'rpg': wavg(gr, 'trb_per_game'), 'apg': wavg(gr, 'ast_per_game'),
            'spg': wavg(gr, 'stl_per_game'), 'bpg': wavg(gr, 'blk_per_game'),
            'topg': wavg(gr, 'tov_per_game'),
            'per': wavg(gr, 'per', 'wm'), 'ts': wavg(gr, 'ts_percent', 'wm'),
            'ws48': wavg(gr, 'ws_48', 'wm'), 'bpm': wavg(gr, 'bpm', 'wm'),
            'obpm': wavg(gr, 'obpm', 'wm'), 'dbpm': wavg(gr, 'dbpm', 'wm'),
            'usg': wavg(gr, 'usg_percent', 'wm'), 'tovp': wavg(gr, 'tov_percent', 'wm'),
            'stlp': wavg(gr, 'stl_percent', 'wm'), 'blkp': wavg(gr, 'blk_percent', 'wm'),
            'drbp': wavg(gr, 'drb_percent', 'wm'), 'orbp': wavg(gr, 'orb_percent', 'wm'),
            'astp': wavg(gr, 'ast_percent', 'wm'),
            'ws': float(pd.to_numeric(gr['ws'], errors='coerce').sum()),
            'vorp': float(pd.to_numeric(gr['vorp'], errors='coerce').sum()),
            'mp': float(pd.to_numeric(gr['mp'], errors='coerce').sum()),
        }
        cs = gr[gr['countable']].copy()
        if len(cs) == 0:
            cs = gr.copy()
        cs['SS'] = (0.22 * cs['PROD'] + 0.10 * cs['EFIC']
                    + 0.42 * cs['IMPACTO'] + 0.26 * cs['DEF'])
        best = cs.nlargest(3, 'SS')
        seas = []
        for _, b in best.iterrows():
            seas.append([int(b.season), str(b.team),
                         None if pd.isna(b.pts_per_game) else round(float(b.pts_per_game), 1),
                         None if pd.isna(b.trb_per_game) else round(float(b.trb_per_game), 1),
                         None if pd.isna(b.ast_per_game) else round(float(b.ast_per_game), 1),
                         None if pd.isna(b.per) else round(float(b.per), 1),
                         None if pd.isna(b.ws_48) else round(float(b.ws_48), 3),
                         None if pd.isna(b.bpm) else round(float(b.bpm), 1)])
        teams = list(dict.fromkeys([t for t in gr['team'] if 'TM' not in str(t)]))
        rows[pid] = (car, seas, teams[:6])
    return rows


rows = car_rows(s)
# quintetos defensivos (All-Defense) por temporada y por jugador, y robos/tapones por partido en playoffs
_src = pd.read_pickle(OUT / 'awards_src.pkl')
_adf = _src['eos'][_src['eos'].type == 'All-Defense']
ADT = {(r.player_id, int(r.season)): {'1st': 1, '2nd': 2}.get(r.number_tm, 2) for r in _adf.itertuples()}
ADN = _adf.groupby('player_id').size().to_dict()
ADN1 = _adf[_adf.number_tm == '1st'].groupby('player_id').size().to_dict()
_ps = pd.read_pickle(OUT / 'playoff_seasons.pkl')
POSB = {}
for _k in ['stl', 'blk']:
    _v = _ps[_ps[_k + '_pg'].notna() & (_ps['g'] > 0)]
    POSB[_k] = ((_v[_k + '_pg'] * _v['g']).groupby(_v['player_id']).sum() / _v.groupby('player_id')['g'].sum()).to_dict()

# --------------------------------------------------- cabecera columnar
FIELDS = ['rk', 'n', 'sc',                                     # 0-2
          'PROD', 'EFIC', 'IMPACTO', 'DEF', 'PLAYOFFS', 'TITULOS', 'PREMIOS', 'bt',  # 3-10
          'y0', 'y1', 'sea', 'g', 'mp',                        # 11-15
          'mpg', 'ppg', 'rpg', 'apg', 'spg', 'bpg', 'topg',    # 16-22
          'per', 'ts', 'ws48', 'ws', 'bpm', 'obpm', 'dbpm', 'vorp',  # 23-30
          'usg', 'tovp', 'stlp', 'blkp', 'drbp', 'orbp', 'astp',     # 31-37
          'tpts', 'trb', 'tast', 'tstl', 'tblk',               # 38-42
          'po', 'pog', 'pomp', 'porpg', 'poapg', 'pots', 'poper', 'pows', 'pobpm', 'poruns', 'poplus',  # playoffs
          'ring', 'best', 'fmvp', 'mvp', 'mvps_v', 'dpoy', 'anba', 'adef', 'ast',  # 45-53
          'cov', 'rec', 'lg', 'seas', 'tm',                    # 54-58
          'tx3p', 'pos', 'id', 'r10', 'r90', 't1',             # 59-64
          'adn', 'adn1', 'pospg', 'pobpg']                     # 65-68 quintetos defensivos; robos y tapones en playoffs

r2 = lambda v, d=2: None if v is None or (isinstance(v, float) and np.isnan(v)) else round(float(v), d)
i0 = lambda v: None if pd.isna(v) else int(v)

def row(r, rows):
    pid = r.player_id
    car, seas, teams = rows.get(pid, ({}, [], []))
    g = car.get
    return [
        int(r['rank']), r['player'], r2(r['STATGOAT']),
        r2(r['PROD'], 3), r2(r['EFIC'], 3), r2(r['IMPACTO'], 3), r2(r['DEF'], 3),
        r2(r['PLAYOFFS'], 3), r2(r['TITULOS'], 3), r2(r['PREMIOS'], 3), r2(r['BONUS_TOTALES']),
        int(r['first']), int(r['last']), int(r['seasons']), i0(r['g_total']), i0(g('mp')),
        r2(g('mpg'), 1), r2(g('ppg'), 1), r2(g('rpg'), 1), r2(g('apg'), 1),
        r2(g('spg'), 1), r2(g('bpg'), 1), r2(g('topg'), 1),
        r2(g('per'), 1), r2(g('ts'), 3), r2(g('ws48'), 3), r2(g('ws'), 1),
        r2(g('bpm'), 1), r2(g('obpm'), 1), r2(g('dbpm'), 1), r2(g('vorp'), 1),
        r2(g('usg'), 1), r2(g('tovp'), 1), r2(g('stlp'), 1), r2(g('blkp'), 1),
        r2(g('drbp'), 1), r2(g('orbp'), 1), r2(g('astp'), 1),
        i0(r['pts_total']), i0(r['trb_total']), i0(r['ast_total']),
        i0(r['stl_total']), i0(r['blk_total']),
        r2(r['po_ppg'], 1), i0(r['po_g']), i0(r['po_mp']), r2(r['po_rpg'], 1), r2(r['po_apg'], 1),
        r2(r['po_ts'], 3), r2(r['po_per'], 1), r2(r['po_ws'], 1), r2(r['po_bpm'], 1), i0(r['po_runs']),
        (r2(r['po_plus'], 2) if r['po_g'] else None),
        i0(r['rings']), i0(r['rings_as_best']), i0(r['fmvp']), i0(r['mvps']),
        r2(r['mvp_share'], 2), i0(r['dpoys']), r2(r['allnba_pts'], 1),
        r2(r['alldef_pts'], 1), i0(r['allstar']),
        r2(r['cov_min'], 2), ('' if pd.isna(r['_records']) else str(r['_records'])),
        r['lg_main'], seas, teams,
        i0(r['x3p_total']), str(r['pos'] or ''),
        r['player_id'], i0(r['rank_p10']), i0(r['rank_p90']), r2(r['rank_top1'], 3),
        ADN.get(r['player_id'], 0), ADN1.get(r['player_id'], 0),
        r2(POSB['stl'].get(r['player_id']), 1), r2(POSB['blk'].get(r['player_id']), 1),
    ]


data = [row(r, rows) for _, r in R.iterrows()]

# --------------------------------------------------- por franquicia
# Cada paso de un jugador por una franquicia, con solo lo hecho allí (statgoat_team.csv).
# Un archivo por franquicia en tm/<código>.json que se descarga al elegir el equipo.
from franchises import FR as TFR, NAMES as TNAMES, CURRENT as TCUR
ST = pd.read_pickle(OUT / 'seasons_team.pkl')
ST = ST[ST['fr'].ne('') & ST['fr'].notna()].copy()
ST['w'] = ST['g'].fillna(0)
ST['wm'] = ST['mp'].fillna(0)
FRS = ST.groupby(['player_id', 'season'])['fr'].agg(lambda x: ','.join(sorted(set(x)))).to_dict()
TR = pd.read_csv(OUT / 'statgoat_team.csv')
STE = ST.assign(pid=ST['player_id'], player_id=ST['player_id'] + '|' + ST['fr'])
rows_t = car_rows(STE[STE['player_id'].isin(set(TR['player_id']))])
TMD = ROOT / 'tm'
TMD.mkdir(exist_ok=True)
tms, twritten = {}, 0
iid, irk = FIELDS.index('id'), FIELDS.index('rk')
ir10, ir90, it1 = FIELDS.index('r10'), FIELDS.index('r90'), FIELDS.index('t1')
for fr, g in TR.groupby('fr'):
    out = []
    for _, r in g.sort_values('rank_fr').iterrows():
        x = row(r, rows_t)
        x[iid], x[irk] = r['pid'], int(r['rank_fr'])
        x[ir10] = x[ir90] = x[it1] = None
        out.append(x)
    txt = json.dumps({'d': out}, ensure_ascii=False, separators=(',', ':'))
    f = TMD / f'{fr}.json'
    tms[fr] = [TNAMES.get(fr, fr), len(out), int(fr in TCUR)]
    if not f.exists() or f.read_text() != txt:
        f.write_text(txt); twritten += 1
for f in TMD.glob('*.json'):
    if f.stem not in tms:
        f.unlink()
print(f'por franquicia: {len(TR)} pasos en {len(tms)} franquicias ({twritten} archivos actualizados)')

# --------------------------------------------------- mejores temporadas completas
# Se exportan las 1.200 mejores con los pesos por defecto más las 150 mejores de
# cada bloque, para que el ranking siga siendo correcto si el usuario mueve los pesos.
# La temporada en curso no entra: solo está en su pestaña (yr/).
TA = pd.read_pickle(OUT / 'seasons_full.pkl')
T = TA[TA['live'] == 0]
BK = ['PROD', 'EFIC', 'IMPACTO', 'DEF', 'PLAYOFFS', 'TITULOS', 'PREMIOS']
keep = set(T.index[:1200])
for k in BK:
    keep |= set(T['b_' + k].nlargest(150).index)
TS = T.loc[sorted(keep)]
SFIELDS = ['n', 'y', 'tm', 'lg', *BK, 'ppg', 'rpg', 'apg', 'ts', 'per', 'bpm',
           'pog', 'popg', 'mvp', 'dpoy', 'champ', 'fmvp', 'mvps', 'anba', 'as', 'srk', 'pos', 'id', 'rv', 'pol', 'poe', 'poz', 'pow', 'pows',
           'potw', 'potwp', 'live', 'g', 'mp', 'drk', 'frs', 'spg', 'bpg', 'adt']


# --------------------------------------------------- tendencia diaria de la temporada en curso
# Puesto de cada jugador con los pesos por defecto, contando como en la web solo los
# bloques que ya existen (Playoffs y Títulos cuando se juegan). Se guarda el del día
# anterior en cache/live_ranks.json para enseñar cuánto ha subido o bajado.
from datetime import datetime, timezone
DRK, PREV_DATE = {}, None
_lv = TA[TA['live'] == 1]
if len(_lv):
    W0 = {'PROD': 15, 'EFIC': 7, 'IMPACTO': 20, 'DEF': 13, 'PLAYOFFS': 20, 'TITULOS': 15, 'PREMIOS': 10}
    ks = [k for k in BK if not (k == 'PLAYOFFS' and not (_lv['pw'].fillna(0) > 0).any())
          and not (k == 'TITULOS' and not (_lv['champ'] > 0).any())]
    tw = sum(W0[k] for k in ks)
    val = sum(_lv['b_' + k] * W0[k] / tw for k in ks)
    today_rk = {pid: int(i) for i, pid in enumerate(_lv.assign(v=val.values).sort_values('v', ascending=False)['player_id'], 1)}
    lr_path = ROOT / 'cache' / 'live_ranks.json'
    old = json.loads(lr_path.read_text()) if lr_path.exists() else {}
    today = datetime.now(timezone.utc).strftime('%Y-%m-%d')
    season = int(_lv['season'].iloc[0])
    if old.get('season') != season:
        old = {}
    if old.get('date') and old['date'] != today:
        prev, PREV_DATE = old.get('ranks', {}), old['date']
    else:
        prev, PREV_DATE = old.get('prev', {}), old.get('prev_date')
    lr_path.write_text(json.dumps({'season': season, 'date': today, 'ranks': today_rk,
                                   'prev_date': PREV_DATE, 'prev': prev}, separators=(',', ':')))
    if prev:
        DRK = {pid: (prev[pid] - r if pid in prev else 999) for pid, r in today_rk.items()}
    print(f'tendencia diaria: {len(today_rk)} puestos de hoy' + (f', comparados con {PREV_DATE}' if PREV_DATE else ', sin día anterior todavía'))


def srow(r):
    return [
        r['player'], int(r['season']), str(r['team']), r['lg'],
        *[r2(r['b_' + k], 3) for k in BK],
        r2(r['pts_per_game'], 1), r2(r['trb_per_game'], 1), r2(r['ast_per_game'], 1),
        r2(r['ts_percent'], 3), r2(r['per'], 1), r2(r['bpm'], 1),
        i0(r['po_g']), (r2(r['po_pts'] / r['po_g'], 1) if r['po_g'] and r['po_g'] == r['po_g'] else None),
        int(r['mvp_win']), int(r['dpoy_win']), int(r['champ']), int(r['fmvp']),
        r2(r['mvp_share'], 3), ('' if pd.isna(r['anba_tm']) else str(r['anba_tm'])), int(r['allstar'] > 0),
        int(r['srank']), str(r['pos']).split('-')[0] if isinstance(r['pos'], str) else '',
        r['player_id'],
        r2(r['ring'], 2), r2(r['po_level'], 2), r2(r['po_exp'], 2), r2(r['po'], 2), i0(r['pw']), r2(r['pws'], 1),
        int(r['potw']), r2(r['potwp'], 1), int(r['live']), i0(r['g']), i0(r['mp']),
        DRK.get(r['player_id']) if int(r['live']) else None,
        FRS.get((r['player_id'], int(r['season'])), ''),
        r2(r['stl_per_game'], 1), r2(r['blk_per_game'], 1), ADT.get((r['player_id'], int(r['season'])), 0),
    ]


sdata = [srow(r) for _, r in TS.iterrows()]

# --------------------------------------------------- por temporada (yr/<año>.json)
# Todas las temporadas medibles de cada año, para la pestaña Por temporada. Se
# descargan al elegir el año. La temporada en curso va marcada con live = 1.
YRD = ROOT / 'yr'
YRD.mkdir(exist_ok=True)
yrs, ywritten = {}, 0
for y, g in TA.groupby('season'):
    txt = json.dumps({'d': [srow(r) for _, r in g.sort_values('FULL', ascending=False).iterrows()]},
                     ensure_ascii=False, separators=(',', ':'))
    f = YRD / f'{int(y)}.json'
    yrs[str(int(y))] = int(len(g))
    if not f.exists() or f.read_text() != txt:
        f.write_text(txt); ywritten += 1
for f in YRD.glob('*.json'):
    if f.stem not in yrs:
        f.unlink()
GAME_K = ['pts', 'fg', 'fga', 'fta', 'ft', 'orb', 'drb', 'stl', 'ast', 'blk', 'pf', 'tov']
LIVE = json.loads((OUT / 'season_live.json').read_text())
LIVE['prev_date'] = PREV_DATE
print(f'por temporada: {len(yrs)} años en yr/ ({ywritten} actualizados)'
      + (f" · en curso {LIVE['live'] - 1}-{str(LIVE['live'])[-2:]}: {yrs.get(str(LIVE['live']), 0)} jugadores" if LIVE.get('live') else ''))
SMIN = {k: r2(T['b_' + k].min(), 3) for k in BK}

# --------------------------------------------------- vista desde 1979-80
# Misma nota contando solo lo jugado desde 1979-80. Para quien jugó solo desde
# entonces, sus estadísticas no cambian: basta con su puesto, sus bloques, su bonus
# y su margen. Quien jugó antes y después lleva su ficha entera recalculada.
ERA0 = 1980
E = pd.read_csv(OUT / 'statgoat_1980.csv')
first_all = R.set_index('player_id')['first']
cross = set(E.player_id[E.player_id.map(first_all) < ERA0])
rows80 = car_rows(s[(s['season'] >= ERA0) & s.player_id.isin(cross)])
EF = ['id', 'rk', 'sc', 'PROD', 'EFIC', 'IMPACTO', 'DEF', 'PLAYOFFS', 'TITULOS', 'PREMIOS', 'bt', 'rec', 'r10', 'r90', 't1']
edata = [[r['player_id'], int(r['rank']), r2(r['STATGOAT']),
          *[r2(r[k], 3) for k in EF[3:10]], r2(r['BONUS_TOTALES']),
          ('' if pd.isna(r['_records']) else str(r['_records'])),
          i0(r['rank_p10']), i0(r['rank_p90']), r2(r['rank_top1'], 3)] for _, r in E.iterrows()]
xdata = [row(r, rows80) for _, r in E[E.player_id.isin(cross)].iterrows()]
print('desde 1979-80:', len(edata), 'jugadores |', len(xdata), 'con temporadas antes y después')

# --------------------------------------------------- vista 'Solo playoffs'
# Los cuatro bloques estadísticos medidos solo en playoffs, más Títulos (jugadores con
# 500+ minutos de playoffs). Mismos campos que la vista desde 1979-80; Playoffs y
# Premios no existen en esta vista.
PVD = pd.read_csv(OUT / 'statgoat_po.csv')
podata = [[r['player_id'], int(r['rank']), r2(r['STATGOAT']), r2(r['PROD'], 3), r2(r['EFIC'], 3), r2(r['IMPACTO'], 3),
           r2(r['DEF'], 3), None, r2(r['TITULOS'], 3), None, 0, '', None, None, None] for _, r in PVD.iterrows()]
print('solo playoffs:', len(podata), 'jugadores')

# --------------------------------------------------- último partido (temporada en curso)
# Sale de la diferencia entre dos lecturas diarias de los totales (fetch_bref_extra.py,
# sección 5). Va con la media de la temporada del jugador para comparar.
LGF = ['date', 'team', 'opp', 'home', 'tp', 'op', 'mp', 'pts', 'trb', 'ast', 'stl', 'blk', 'drb', 'fg', 'fga',
       'x3p', 'x3pa', 'ft', 'fta', 'tov', 'pf', 'gs', 'a_mp', 'a_pts', 'a_trb', 'a_ast', 'a_stl', 'a_blk', 'a_drb',
       'a_tov', 'a_ts', 'a_gs', 'pm', 'bpm', 'a_bpm', 'pd', 'popp', 'phome']
LGM = {}
_gp, _tp = ROOT / 'cache' / 'rs_games.csv', ROOT / 'cache' / 'rs_current_totals.csv'
if len(_lv) and _gp.exists() and _tp.exists():
    _season = int(_lv['season'].iloc[0])
    _g = pd.read_csv(_gp)
    _g = _g[_g['season'] == _season].sort_values('date').groupby('player_id').tail(1)
    _t = pd.read_csv(_tp)
    _t = _t[_t['season'] == _season].copy()
    _t['multi'] = _t['team'].astype(str).str.match(r'^(TOT|\dTM)$')
    _t = _t.sort_values('multi').groupby('player_id').tail(1).set_index('player_id')   # la fila que suma todos sus equipos
    _ap = ROOT / 'cache' / 'rs_current_advanced.csv'
    _adv = pd.read_csv(_ap) if _ap.exists() else pd.DataFrame(columns=['season', 'team', 'player_id', 'bpm'])
    _adv = _adv[_adv['season'] == _season].copy()
    _adv['multi'] = _adv['team'].astype(str).str.match(r'^(TOT|\dTM)$')
    _abpm = _adv.sort_values('multi').groupby('player_id').tail(1).set_index('player_id')['bpm']
    _f = lambda x, d=1: None if pd.isna(x) else round(float(x), d)
    # Partido más reciente de cada equipo ya jugado, y si su ficha está leída: si un
    # equipo ha jugado después del último partido guardado de un jugador y esa ficha
    # aún no está, la web avisa de que falta (en vez de presentar el anterior como el último).
    from zoneinfo import ZoneInfo
    _today = datetime.now(timezone.utc).astimezone(ZoneInfo('America/New_York')).date().isoformat()
    _sp = ROOT / 'cache' / 'schedule_current.csv'
    _done = set(json.loads((ROOT / 'cache' / 'fetch_log.json').read_text()).get('box_done', [])) \
        if (ROOT / 'cache' / 'fetch_log.json').exists() else set()
    _tl = {}
    if _sp.exists():
        for _, gm in pd.read_csv(_sp).sort_values('date').iterrows():
            if str(gm['date']) >= _today:
                continue
            ok = f"{gm['date']}|{gm['home']}" in _done or not pd.isna(gm['h_pts'])
            for tm, opp, hm in [(gm['home'], gm['visitor'], 1), (gm['visitor'], gm['home'], 0)]:
                _tl[tm] = (str(gm['date']), opp, hm, ok)
    gsc = lambda r: (r['pts'] + .4 * r['fg'] - .7 * r['fga'] - .4 * (r['fta'] - r['ft']) + .7 * r['orb'] + .3 * r['drb']
                     + r['stl'] + .7 * r['ast'] + .7 * r['blk'] - .4 * r['pf'] - r['tov'])
    for _, r in _g.iterrows():
        a = _t.loc[r['player_id']] if r['player_id'] in _t.index else None
        n = float(a['g']) if a is not None and a['g'] else 0
        av = (lambda k: round(float(a[k]) / n, 1)) if n else (lambda k: None)
        tsa = (float(a['fga']) + .44 * float(a['fta'])) if n else 0
        LGM[r['player_id']] = [str(r['date']), r['team'], r['opp'], int(r['home']), int(r['team_pts']), int(r['opp_pts']),
                               _f(r['mp'], 0), *[int(r[k]) for k in ['pts', 'trb', 'ast', 'stl', 'blk', 'drb', 'fg', 'fga', 'x3p', 'x3pa',
                                                                   'ft', 'fta', 'tov', 'pf']],
                               (_f(r['gmsc']) if 'gmsc' in r and not pd.isna(r['gmsc']) else round(float(gsc(r)), 1)),
                               *[av(k) for k in ['mp', 'pts', 'trb', 'ast', 'stl', 'blk', 'drb', 'tov']],
                               (round(float(a['pts']) / (2 * tsa) * 100, 1) if tsa else None),
                               (round(float(gsc({k: float(a[k]) for k in a.index if k in GAME_K})) / n, 1) if n else None),
                               (_f(r['pm'], 0) if 'pm' in r else None), (_f(r['bpm']) if 'bpm' in r else None),
                               _f(_abpm.get(r['player_id'])),
                               *((lambda t: [t[0], t[1], t[2]] if t and t[0] > str(r['date']) and not t[3] else [None, None, None])
                                 (_tl.get(r['team'])))]
    print('último partido:', len(LGM), 'jugadores, el más reciente del', max((v[0] for v in LGM.values()), default='—'))

# --------------------------------------------------- especialistas (esp/<disciplina>.json)
# Un ranking por disciplina, aparte del índice (statgoat_pipeline.esp_build): la nota y sus
# partes (Dominio, Por partido, Total y, en las de tiro, Acierto), en desviaciones, más los
# números en bruto. Un archivo por disciplina que la web descarga al elegirla.
# Carreras:   [id, puesto, nota, D, PG, TOT, AC, por partido, total, %, intentos/p, temporadas]
# Temporadas: [id, puesto, año, equipo, liga, posición, nota, D, PG, TOT, AC, por partido, total, %, intentos/p]
EB = pd.read_pickle(OUT / 'esp.pkl')
ESPD = ROOT / 'esp'
ESPD.mkdir(exist_ok=True)
_pos = {p: str(v).split('-')[0] for p, v in R.set_index('player_id')['pos'].items()}
_f = lambda v, d: None if v is None or pd.isna(v) else round(float(v), d)
_i = lambda v: None if v is None or pd.isna(v) else int(round(float(v)))
_pc = lambda v: None if v is None or pd.isna(v) else round(100 * float(v), 1)
esp_out, ewritten = [], 0
for k in EB['c']:
    C = EB['c'][k]
    C = C[C.index.isin(ids)].copy()
    C['_rk'] = range(1, len(C) + 1)
    C['_p'] = C.index.map(lambda p: _pos.get(p, ''))
    C = C[(C['_rk'] <= 600) | (C.groupby('_p').cumcount() < 120)]
    car = [[pid, int(r['_rk']), _f(r['v'], 3), _f(r['D'], 2), _f(r['PG'], 2), _f(r['TOT'], 2), _f(r.get('AC'), 2),
            _f(r['pg'], 2 if k == 'ts' else 1), _i(r['tot']), _pc(r.get('pct')), _f(r.get('att'), 1), _i(r['n'])]
           for pid, r in C.iterrows()]
    S = EB['s'][k]
    S = S[S.player_id.isin(ids)].copy()
    S['_rk'] = range(1, len(S) + 1)
    S = S[(S['_rk'] <= 250) | (S.groupby('pos').cumcount() < 40)]
    sea = [[r['player_id'], int(r['_rk']), int(r['season']), str(r['team']), r['lg'], r['pos'], _f(r['v'], 3),
            _f(r['D'], 2), _f(r['PG'], 2), _f(r['TOT'], 2), _f(r.get('AC'), 2),
            _f(r['pg'], 2 if k == 'ts' else 1), _i(r['tot']), _pc(r.get('pct')), _f(r.get('att'), 1)]
           for _, r in S.iterrows()]
    txt = json.dumps({'n': [int(EB['c'][k].index.isin(ids).sum()), int(EB['s'][k].player_id.isin(ids).sum())],
                      'c': car, 's': sea}, ensure_ascii=False, separators=(',', ':'))
    f = ESPD / f'{k}.json'
    if not f.exists() or f.read_text() != txt:
        f.write_text(txt); ewritten += 1
    esp_out.append(k)
for f in ESPD.glob('*.json'):
    if f.stem not in esp_out:
        f.unlink()
print('especialistas:', len(esp_out), 'disciplinas en esp/', f'({ewritten} actualizadas)', '| KB:',
      round(sum(f.stat().st_size for f in ESPD.glob('*.json')) / 1024, 1))

payload = {'f': FIELDS, 'd': data, 'sf': SFIELDS, 'sd': sdata, 'smin': SMIN, 'sn': int(len(T)),
           'yrs': yrs, 'ylive': LIVE, 'tms': tms, 'tfr': TFR, 'lgf': LGF, 'lgm': LGM,
           'e': {'y0': ERA0, 'f': EF, 'd': edata, 'x': xdata, 'sn': int((T['season'] >= ERA0).sum())},
           'po': {'f': EF, 'd': podata, 'min': 500}}
raw = json.dumps(payload, ensure_ascii=False, separators=(',', ':'))
open(OUT / 'all.min.json', 'w').write(raw)
print('jugadores:', len(data), '| temporadas exportadas:', len(sdata), 'de', len(T), '| KB:', round(len(raw) / 1024, 1))

# ------------------------------------------------------------ detalle por jugador
# Un archivo pequeño por jugador (det/<id>.json) que la web descarga al abrir su
# ficha: temporadas bloque a bloque, playoffs, anillos y premios año a año.
# Solo lleva datos estables (temporadas, crédito de cada anillo, votaciones), así
# que cada lunes cambian los archivos de los jugadores en activo, no todos.
DET = ROOT / 'det'
DET.mkdir(exist_ok=True)
C0 = pd.read_pickle(OUT / 'careers_raw.pkl').set_index('player_id')
PS = pd.read_pickle(OUT / 'playoff_seasons.pkl')
# minutos de cada playoff que entran en sus mejores 4.000 (mismo orden que el bloque Playoffs)
_o = PS.dropna(subset=['PO_SEASON']).sort_values('PO_SEASON', ascending=False)
_prev = _o.groupby('player_id')['w'].cumsum() - _o['w']
PS['take'] = np.minimum(_o['w'], (4000 - _prev).clip(lower=0)).reindex(PS.index).fillna(0)
RG = pd.read_pickle(OUT / 'rings.pkl')
SRC = pd.read_pickle(OUT / 'awards_src.pkl')
AW, EOS, AST, FMV = SRC['aw'], SRC['eos'], SRC['astar'], SRC['fmv']
RI = R.set_index('player_id')
SSD = {pid: g for pid, g in T.groupby('player_id')}       # temporadas cerradas, para la evolución
C80 = pd.read_pickle(OUT / 'careers_1980.pkl').set_index('player_id')
EI = E.set_index('player_id')


def rn(x, n=2):
    return None if x is None or (isinstance(x, float) and not np.isfinite(x)) or pd.isna(x) else round(float(x), n)


mvp = AW[AW.award.isin(['nba mvp', 'aba mvp'])].copy()
mvp['rk'] = mvp.groupby(['season', 'award'])['share'].rank(ascending=False, method='min')
dpo = AW[AW.award == 'nba dpoy']
tier = {'1st': 1, '2nd': 2, '3rd': 3}
anb = EOS[EOS.type.isin(['All-NBA', 'All-ABA', 'All-BAA'])]
adf = EOS[EOS.type == 'All-Defense']
fset = set(zip(FMV.season, FMV.player_id))

g_s = {k: v for k, v in s.groupby('player_id')}
g_ps = {k: v for k, v in PS.groupby('player_id')}
g_rg = {k: v for k, v in RG.groupby('player_id')}
g_mvp = {k: v for k, v in mvp.groupby('player_id')}
g_dpo = {k: v for k, v in dpo.groupby('player_id')}
g_anb = {k: v for k, v in anb.groupby('player_id')}
g_adf = {k: v for k, v in adf.groupby('player_id')}
g_ast = {k: set(v.season) for k, v in AST.groupby('player_id')}

# z-score de cada métrica frente a su liga ese año (columnas 26-40 de cada temporada)
ZC = ['pts_per_game_z', 'trb_per_game_z', 'ast_per_game_z', 'stl_per_game_z', 'blk_per_game_z',
      'tsa_z', 'tov_neg_z', 'per_z', 'ws_48_z', 'bpm_z',
      'dbpm_z', 'dws_48_z', 'stl_percent_z', 'blk_percent_z', 'drb_percent_z']
def det_row(r):
    return [int(r.season), str(r.team), r.lg, rn(r.g, 0), rn(r.mp, 0), int(bool(r.countable)),
            rn(r.PROD), rn(r.EFIC), rn(r.IMPACTO), rn(r.DEF),
            rn(r.pts_per_game, 1), rn(r.trb_per_game, 1), rn(r.ast_per_game, 1),
            rn(r.stl_per_game, 1), rn(r.blk_per_game, 1),
            rn(r.ts_percent, 3), rn(r.tsa, 1), rn(r.tov_percent, 1),
            rn(r.per, 1), rn(r.ws_48, 3), rn(r.bpm, 1),
            rn(r.dbpm, 1), rn(r.dws_48, 3), rn(r.stl_percent, 1), rn(r.blk_percent, 1), rn(r.drb_percent, 1),
            *[rn(getattr(r, c)) for c in ZC],
            rn(_drb_pg(r), 1),
            # 42-51: minutos y pérdidas por partido, tiros (totales: aciertos e intentos), rebotes ofensivos y WS
            rn(getattr(r, 'mp_per_game', None), 1), rn(getattr(r, 'tov_per_game', None), 1),
            *[rn(getattr(r, c + '_tot', None), 0) for c in ['fg', 'fga', 'x3p', 'x3pa', 'ft', 'fta']],
            rn(_pg(r, 'orb_tot'), 1), rn(getattr(r, 'ws', None), 1)]


def _pg(r, c):
    v, g = getattr(r, c, None), getattr(r, 'g', None)
    return None if v is None or not g or pd.isna(v) or pd.isna(g) else v / g


def _drb_pg(r):
    """Rebotes defensivos por partido = (rebotes - ofensivos) / partidos (desde 1973-74)."""
    t, o, g = getattr(r, 'trb_tot', None), getattr(r, 'orb_tot', None), getattr(r, 'g', None)
    if t is None or o is None or not g or pd.isna(t) or pd.isna(o) or pd.isna(g):
        return None
    return (t - o) / g


# temporadas con traspaso, una fila por equipo (para la ficha por franquicia)
_multi = set(zip(s.loc[s['team'].astype(str).str.match(r'^\d ?TM$'), 'player_id'],
                 s.loc[s['team'].astype(str).str.match(r'^\d ?TM$'), 'season']))
g_sf = {k: v for k, v in ST[[(p, y) in _multi for p, y in zip(ST['player_id'], ST['season'])]].groupby('player_id')}
CT = pd.read_pickle(OUT / 'careers_team.pkl').set_index('player_id')
g_tr = {k: v for k, v in TR.groupby('pid')}

keep_ids, written, total_kb = set(), 0, 0.0
for pid in R['player_id']:
    keep_ids.add(pid)
    d = {}
    ss = g_s.get(pid)
    if ss is not None:
        ss = ss.sort_values('season')
        d['s'] = [det_row(r) for r in ss.itertuples()]
    if pid in g_sf:
        d['sf'] = [det_row(r) for r in g_sf[pid].sort_values(['season', 'mp']).itertuples()]
    if pid in g_tr:                                  # cálculo de cada paso por una franquicia
        d['f'] = {}
        for q in g_tr[pid].itertuples():
            if q.player_id in CT.index:
                c = CT.loc[q.player_id]
                d['f'][q.fr] = {'c': {k: [rn(c[k + '_peak']), rn(c[k + '_prime']), rn(c[k + '_sustain_z']), rn(c[k + '_career'])]
                                      for k in ['PROD', 'EFIC', 'IMPACTO', 'DEF']},
                                'pq': [rn(q.Q_peak), rn(q.po_prior), rn(q.po_quality), rn(q.po_wp, 0), rn(q.po_ws_f, 1)]}
    if pid in C0.index:
        c = C0.loc[pid]
        d['c'] = {k: [rn(c[k + '_peak']), rn(c[k + '_prime']), rn(c[k + '_sustain_z']), rn(c[k + '_career'])]
                  for k in ['PROD', 'EFIC', 'IMPACTO', 'DEF']}
    pp = g_ps.get(pid)
    if pp is not None:
        pp = pp.sort_values('season')
        d['po'] = [[int(r.season), str(r.team), rn(r.g, 0), rn(r.mp, 0), rn(r.pts_pg, 1), rn(r.trb_pg, 1),
                    rn(r.ast_pg, 1), rn(r.bpm, 1), rn(r.ws_f, 1), rn(r.PO_SEASON),
                    # vista 'Solo playoffs': bloques de ese playoff y minutos que cuentan en sus mejores 4.000
                    rn(r.PO_PROD), rn(r.PO_EFIC), rn(r.PO_IMP), rn(r.PO_DEF), rn(r.take, 0),
                    # 15-23: robos y tapones por partido, tiros (aciertos e intentos) y TS%
                    rn(r.stl_pg, 1), rn(r.blk_pg, 1), *[rn(getattr(r, c), 0) for c in ['fg', 'fga', 'x3p', 'x3pa', 'ft', 'fta']],
                    rn(r.ts_percent, 3)] for r in pp.itertuples()]
        q = RI.loc[pid]
        d['pq'] = [rn(q['Q_peak']), rn(q['po_prior']), rn(q['po_quality']), rn(q['po_wp'], 0), rn(q['po_ws_f'], 1)]
    rg = g_rg.get(pid)
    if rg is not None:
        rg = rg.sort_values('season')
        d['r'] = [[int(r.season), str(r.team), rn(r.share, 3), rn(r.credit), int(bool(r.is_best)),
                   int((r.season, pid) in fset)] for r in rg.itertuples()]
    fm_only = sorted(y for (y, p) in fset if p == pid and (rg is None or y not in set(rg.season)))
    if fm_only:
        d['fm'] = [int(y) for y in fm_only]          # Finals MVP sin anillo (West 1969)
    years = {}
    def slot(y):
        return years.setdefault(int(y), [int(y), None, None, 0, 0, 0, 0, None, 0])
    for r in (g_mvp.get(pid) if pid in g_mvp else pd.DataFrame()).itertuples():
        a = slot(r.season); a[1], a[2], a[3] = int(r.rk), rn(r.share, 3), int(bool(r.winner))
    for r in (g_anb.get(pid) if pid in g_anb else pd.DataFrame()).itertuples():
        slot(r.season)[4] = tier.get(r.number_tm, 3)
    for r in (g_adf.get(pid) if pid in g_adf else pd.DataFrame()).itertuples():
        slot(r.season)[5] = tier.get(r.number_tm, 2)
    for y in g_ast.get(pid, ()):
        slot(y)[6] = 1
    for r in (g_dpo.get(pid) if pid in g_dpo else pd.DataFrame()).itertuples():
        a = slot(r.season); a[7], a[8] = rn(r.share, 3), int(bool(r.winner))
    if years:
        d['a'] = [years[y] for y in sorted(years)]
    if pid in SSD:                                   # bloques de cada temporada (gráfica de evolución)
        d['ss'] = [[int(q.season), *[rn(getattr(q, 'b_' + k), 3) for k in BK]]
                   for q in SSD[pid].sort_values('season').itertuples()]
    if pid in EI.index and pid in C80.index:        # vista desde 1979-80
        c, q = C80.loc[pid], EI.loc[pid]
        d['e'] = {'c': {k: [rn(c[k + '_peak']), rn(c[k + '_prime']), rn(c[k + '_sustain_z']), rn(c[k + '_career'])]
                        for k in ['PROD', 'EFIC', 'IMPACTO', 'DEF']},
                  'pq': [rn(q['Q_peak']), rn(q['po_prior']), rn(q['po_quality']), rn(q['po_wp'], 0), rn(q['po_ws_f'], 1)]}
    txt = json.dumps(d, ensure_ascii=False, separators=(',', ':'))
    f = DET / f'{pid}.json'
    total_kb += len(txt) / 1024
    if not f.exists() or f.read_text() != txt:
        f.write_text(txt); written += 1
for f in DET.glob('*.json'):
    if f.stem not in keep_ids:
        f.unlink()
print(f'detalle: {len(keep_ids)} fichas en det/ ({written} actualizadas) | {total_kb / 1024:.1f} MB')
