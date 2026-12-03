#!/usr/bin/env python3
"""STATGOAT - capa 2: playoffs, premios, anillos, bonus de totales y score final.

Todo sale de datos que se actualizan solos:
  - temporada regular y premios históricos: volcado de Basketball-Reference (_raw/bref)
  - playoffs de cada temporada, premios recientes: cache/ (fetch_bref_extra.py)
  - campeones y Finals MVP: champions.csv y finals_mvp.csv (se amplían solos)
"""

import json
import numpy as np
import pandas as pd
from pathlib import Path

from statgoat_pipeline import ts_added, careers, def_group_z
from franchises import franchise

ROOT = Path(__file__).resolve().parent
BREF = ROOT / '_raw' / 'bref'
CACHE = ROOT / 'cache'
OUT = ROOT / '_build'

Z_CAP = 4.0
ABA_DISCOUNT = 0.90
SHRINK_K = 600          # minutos de playoffs que "valen" lo mismo que la previsión por liga regular
MIN_MP = 1000           # temporada computable (en la temporada en curso, la parte proporcional)
SHRINK_W = 8            # semanas: la previsión del Jugador de la semana se contrae al principio de temporada
ERA0 = 1980             # vista 'desde 1979-80': primera temporada con línea de 3 y con todas las estadísticas
PEAK_MIN = 4000         # se mide a cada uno por sus mejores 4.000 minutos de playoffs (≈ 4-5 rondas largas)
PO_SUBDIMS = {
    'PROD': {'pts_pg_z': .40, 'trb_pg_z': .20, 'ast_pg_z': .20, 'stl_pg_z': .10, 'blk_pg_z': .10},
    'EFIC': {'tsa_z': .70, 'tov_neg_z': .30},
    'IMP': {'ws_48_z': .50, 'bpm_z': .50},
    # defensa en playoffs (desde 3-12-2026): las mismas métricas que en liga regular;
    # antes de 1973-74 solo hay Win Shares defensivas
    'DEF': {'dbpm_z': .40, 'dws_48_z': .30, 'stl_percent_z': .10, 'blk_percent_z': .10, 'drb_percent_z': .10},
}
PO_DIM_W = {'PROD': .25, 'EFIC': .15, 'IMP': .40, 'DEF': .20}
RS_OF = {'PROD': 'PROD', 'EFIC': 'EFIC', 'IMP': 'IMPACTO', 'DEF': 'DEF'}   # bloque de liga regular equivalente
PO_VIEW_MIN = 500       # minutos de playoffs para entrar en la vista 'Solo playoffs'


def z(x):
    x = pd.to_numeric(x, errors='coerce')
    return (x - x.mean()) / x.std()


def soft(x, k=2.0):
    """Compresion logaritmica de las colas por encima de |k| SD.

    Los bloques de anillos y premios estan brutalmente sesgados a la derecha
    (11 anillos de Russell, 6 FMVP de Jordan). Sin comprimir, un bloque con
    cola gruesa se come el peso nominal de todos los demas. soft() conserva
    el orden pero devuelve a los pesos su significado."""
    x = pd.to_numeric(x, errors='coerce')
    sgn = np.sign(x)
    a = x.abs()
    return sgn * np.where(a <= k, a, k + k * np.log1p((a - k) / k))


def wmean(frame, weights):
    """Media ponderada ignorando NaN y renormalizando los pesos disponibles."""
    w = pd.Series(weights)
    sub = frame[list(w.index)]
    wm = sub.notna().mul(w, axis=1)
    den = wm.sum(axis=1).replace(0, np.nan)
    return sub.fillna(0).mul(w, axis=1).sum(axis=1) / den


def season_z(df, cols, qual):
    out = pd.DataFrame(index=df.index)
    g = df[qual].groupby(['season', 'lg'])
    for c in cols:
        st = g[c].agg(['mean', 'std'])
        j = df[['season', 'lg']].merge(st, left_on=['season', 'lg'], right_index=True, how='left')
        zz = (df[c].values - j['mean'].values) / j['std'].replace(0, np.nan).values
        out[c + '_z'] = np.clip(zz, -Z_CAP, Z_CAP)
    return out


def merge_extra(dump, extra, keys):
    """Añade al volcado solo las combinaciones (temporada, premio/equipo) que no trae."""
    if extra is None or extra.empty:
        return dump
    have = set(map(tuple, dump[keys].drop_duplicates().values))
    add = extra[[tuple(r) not in have for r in extra[keys].values]]
    if len(add):
        print(f'  + {len(add)} filas recientes que el volcado aún no trae ({sorted(add.season.unique())})')
    return pd.concat([dump, add], ignore_index=True)


def read(path):
    return pd.read_csv(path) if path.exists() and path.stat().st_size > 0 else pd.DataFrame()


# ------------------------------------------------------------------ playoffs
def palmares_scale(v, ref, base=None):
    """Lleva un bloque de palmarés a la escala de los bloques estadísticos, sin escalones.

    Tres de cada cuatro jugadores tienen 0 en títulos o premios. Si se pasa todo
    por percentil tal cual, el grupo del 0 queda en su percentil medio y el primer
    valor por encima salta de golpe más de una desviación: un anillo sin jugar los
    playoffs valía ~3 puntos de nota. Aquí el 0 sigue en su percentil medio y los
    que tienen algo se reparten desde ahí hasta lo más alto: la escala es continua
    (casi nada vale casi lo mismo que nada) y el máximo sigue arriba del todo.
    """
    v = pd.Series(np.asarray(v, dtype=float))
    b = np.ones(len(v), bool) if base is None else np.asarray(base, bool)
    v0 = v[b].min()
    zero = (v <= v0) | np.isclose(v, v0)
    p0 = zero[b].mean()
    nz = np.sort(v[b & ~zero].values)
    # puesto medio entre los que tienen algo del grupo de referencia (base); el resto
    # de filas (la temporada en curso) se coloca en esa misma escala sin moverla
    x = v[~zero].values
    h = (np.searchsorted(nz, x, 'left') + np.searchsorted(nz, x, 'right')) / (2 * max(len(nz), 1))
    pct = pd.Series(p0 / 2, index=v.index)
    pct[~zero] = p0 / 2 + h * (1 - p0 / 2)
    return np.quantile(ref, pct.values)


def playoff_seasons(s=None):
    tot, adv = read(CACHE / 'playoffs_totals.csv'), read(CACHE / 'playoffs_advanced.csv')
    if tot.empty:
        raise SystemExit('ABORTA: no hay estadísticas de playoffs en cache/. Ejecuta antes fetch_bref_extra.py')
    keep = ['season', 'lg', 'player_id', 'per', 'ts_percent', 'tov_percent', 'usg_percent', 'ows', 'dws',
            'ws', 'ws_48', 'obpm', 'dbpm', 'bpm', 'vorp', 'stl_percent', 'blk_percent', 'drb_percent']
    adv = adv[[c for c in keep if c in adv.columns]] if not adv.empty else pd.DataFrame(columns=keep[:3])
    ps = tot.merge(adv.drop_duplicates(['season', 'lg', 'player_id']), on=['season', 'lg', 'player_id'], how='left')
    ps = ps[ps['g'].fillna(0) > 0].copy()
    for c in ['pts', 'trb', 'ast', 'stl', 'blk']:
        ps[c + '_pg'] = ps[c] / ps['g']
    den = 2 * (ps['fga'].fillna(0) + 0.44 * ps['fta'].fillna(0))
    ps['ts'] = np.where(den > 0, ps['pts'] / den, np.nan)
    ps['ts'] = ps['ts'].fillna(ps.get('ts_percent'))
    ps['tov_neg'] = -ps['tov_percent'] if 'tov_percent' in ps else np.nan
    ps['dws_48'] = np.where(ps['mp'] > 0, ps['dws'] / ps['mp'] * 48, np.nan)
    # peso de cada temporada: minutos jugados; antes de 1952 no hay minutos -> 30 por partido
    ps['w'] = ps['mp'].where(ps['mp'].notna(), ps['g'] * 30.0)
    # Win Shares de playoffs: donde la fuente no las da (primeros años) se estiman
    # con la relación WS/punto de todo el histórico
    have = ps['ws'].notna() & (ps['pts'] > 0)
    ratio = (ps.loc[have, 'ws'] / ps.loc[have, 'pts']).median() if have.any() else 0.0
    ps['ws_f'] = ps['ws'].fillna(ps['pts'] * ratio)

    qual = (ps['g'] >= 3) & ((ps['mp'] >= 60) | ps['mp'].isna())
    ps['tsa'] = ts_added(ps, 'pts_pg', 'ts', qual)      # mismo criterio que en liga regular
    zc = ['pts_pg', 'trb_pg', 'ast_pg', 'stl_pg', 'blk_pg', 'ts', 'tsa', 'tov_neg', 'per', 'ws_48', 'bpm',
          'dbpm', 'dws_48', 'stl_percent', 'blk_percent', 'drb_percent']
    ps = pd.concat([ps, season_z(ps, [c for c in zc if c in ps], qual)], axis=1)
    if s is not None:      # defensa por posición: la de su temporada regular ese año
        k = ['season', 'lg', 'player_id']
        ps = ps.merge(s[k + ['pos']].drop_duplicates(k), on=k, how='left') if 'pos' not in ps else ps
        ps = def_group_z(ps.reset_index(drop=True), ps.reset_index(drop=True), qual.reset_index(drop=True))
    for d, w in PO_SUBDIMS.items():
        ps['PO_' + d] = wmean(ps, {k: v for k, v in w.items() if k in ps})
    ps['PO_SEASON'] = wmean(ps, {'PO_' + k: v for k, v in PO_DIM_W.items()})
    ps.loc[ps['lg'].eq('ABA'), 'PO_SEASON'] *= ABA_DISCOUNT
    return ps


def playoff_career(ps, C, s):
    """Nivel, plus y volumen de playoffs de cada jugador.

    Nivel: media de sus mejores carreras de playoffs hasta sumar PEAK_MIN minutos,
      igual que la liga regular se mide por las mejores temporadas. Con la media
      de toda la carrera, quien solo tiene años de plenitud sale favorecido frente
      a quien jugó playoffs con 38-40 años.
    Plus: cuánto rindió en cada playoff frente a lo esperable por SU liga regular
      de esa misma temporada (residuo de una recta común: los playoffs son más
      duros que la liga). Media por minutos, contraída hacia 0 con pocos minutos.
    """
    g = ps.dropna(subset=['PO_SEASON']).sort_values('PO_SEASON', ascending=False)
    g['prev'] = g.groupby('player_id')['w'].cumsum() - g['w']
    g['take'] = np.minimum(g['w'], (PEAK_MIN - g['prev']).clip(lower=0))
    g['tx'] = g['take'] * g['PO_SEASON']
    q = g.groupby('player_id').agg(po_w=('w', 'sum'), po_wp=('take', 'sum'), tx=('tx', 'sum'))
    q['Q_peak'] = q['tx'] / q['po_wp']

    # plus frente a la liga regular de la misma temporada
    rs = s[['season', 'lg', 'player_id', 'PROD', 'EFIC', 'IMPACTO', 'DEF']].copy()
    rs['RS_SEASON'] = wmean(rs, {RS_OF[k]: v for k, v in PO_DIM_W.items()})
    m = g.merge(rs[['season', 'lg', 'player_id', 'RS_SEASON']], on=['season', 'lg', 'player_id']).dropna(subset=['RS_SEASON'])
    sw = np.sqrt(m['w'].values)
    A = np.column_stack([np.ones(len(m)), m['RS_SEASON']])
    b, *_ = np.linalg.lstsq(A * sw[:, None], m['PO_SEASON'].values * sw, rcond=None)
    m['res'] = m['PO_SEASON'] - A @ b
    pl = m.assign(wr=m['w'] * m['res']).groupby('player_id').agg(w=('w', 'sum'), wr=('wr', 'sum'))
    pl['po_plus'] = pl['wr'] / (pl['w'] + SHRINK_K)
    print(f'  playoffs: esperado = {b[0]:.2f} + {b[1]:.2f} × liga regular de esa temporada ({len(m)} temporadas)')

    def wavg(col):
        d = ps.dropna(subset=[col])
        return (d[col] * d['w']).groupby(d['player_id']).sum() / d.groupby('player_id')['w'].sum()

    agg = ps.groupby('player_id').agg(po_g=('g', 'sum'), po_mp=('mp', 'sum'), po_pts=('pts', 'sum'),
                                      po_trb=('trb', 'sum'), po_ast=('ast', 'sum'),
                                      po_fga=('fga', 'sum'), po_fta=('fta', 'sum'),
                                      po_ws=('ws', lambda s: s.sum(min_count=1)), po_ws_f=('ws_f', 'sum'),
                                      po_runs=('season', 'nunique'))
    agg['po_ppg'] = agg['po_pts'] / agg['po_g']
    agg['po_rpg'] = agg['po_trb'] / agg['po_g']
    agg['po_apg'] = agg['po_ast'] / agg['po_g']
    den = 2 * (agg['po_fga'] + 0.44 * agg['po_fta'])
    agg['po_ts'] = np.where(den > 0, agg['po_pts'] / den, np.nan)
    agg['po_per'] = wavg('per')
    agg['po_bpm'] = wavg('bpm')
    agg['po_mp'] = agg['po_mp'].replace(0, np.nan)
    agg = agg.join(q[['po_w', 'po_wp', 'Q_peak']]).join(pl[['po_plus']])

    C = C.merge(agg.reset_index(), on='player_id', how='left')
    C['po_w'] = C['po_w'].fillna(0)
    C['po_wp'] = C['po_wp'].fillna(0)
    C['po_plus'] = C['po_plus'].fillna(0)
    # previsión de su nivel en playoffs a partir de su carrera en liga regular
    X = C[['PROD_career', 'EFIC_career', 'IMPACTO_career', 'DEF_career']].copy()
    X = X.fillna(X.median())
    fit = (C['po_w'] >= 1500) & C['Q_peak'].notna()
    A = np.column_stack([np.ones(fit.sum()), X[fit].values])
    beta, *_ = np.linalg.lstsq(A, C.loc[fit, 'Q_peak'].values, rcond=None)
    C['po_prior'] = np.column_stack([np.ones(len(C)), X.values]) @ beta
    r2 = 1 - ((C.loc[fit, 'Q_peak'] - C.loc[fit, 'po_prior']) ** 2).sum() / \
        ((C.loc[fit, 'Q_peak'] - C.loc[fit, 'Q_peak'].mean()) ** 2).sum()
    print(f'  playoffs: previsión desde liga regular ajustada con {int(fit.sum())} jugadores (R²={r2:.2f})')
    # contracción: con pocos minutos manda la previsión; con muchos, lo que hizo de verdad
    C['po_quality'] = ((C['po_wp'] * C['Q_peak'].fillna(0) + SHRINK_K * C['po_prior'])
                       / (C['po_wp'] + SHRINK_K))
    C['po_volume'] = np.log1p(C['po_ws_f'].fillna(0).clip(lower=0))
    return C


def season_ranking(s, ps, aw, eos, astar, ch, fmv, pw=None):
    """Mejores temporadas completas: los mismos siete bloques del índice, en un solo año.

    Liga regular (producción, eficiencia, impacto, defensa), los playoffs de ese
    año, el anillo según su aportación y los premios de esa temporada. Cada bloque
    se estandariza contra todas las temporadas medibles y se comprime igual que en
    el índice. Solo entran temporadas computables con los cuatro bloques de liga
    regular medibles (desde 1951-52: antes no hay minutos, ni impacto ni defensa).
    """
    key = ['season', 'lg', 'player_id']
    ok4 = s[['PROD', 'EFIC', 'IMPACTO', 'DEF']].notna().all(axis=1)
    # Temporada en curso (hasta que hay votación del MVP): solo para su pestaña, con el
    # mínimo de minutos proporcional a lo jugado. No entra en Mejores temporadas y no
    # mueve la escala: cada bloque se mide contra las temporadas cerradas.
    last = int(s['season'].max())
    voted = set(aw.loc[aw.award.isin(['nba mvp', 'aba mvp']), 'season'])
    live_y = last if last not in voted else None
    is_live = (s['season'] == live_y) & ok4 & (s['mp'] >= MIN_MP * s['frac'])
    t = s[(s['countable'] & ok4 & (s['season'] != live_y)) | is_live].copy()
    t['live'] = (t['season'] == live_y).astype(int)
    pw = pw if pw is not None and len(pw) else pd.DataFrame(columns=['season', 'week', 'player_id'])
    cnt = pw.groupby(['season', 'player_id']).size().rename('potw').reset_index()
    t = t.merge(cnt, on=['season', 'player_id'], how='left')
    t['potw'] = t['potw'].fillna(0).astype(int)
    t['potwp'] = t['potw'].astype(float)
    L = t['live'].astype(bool).values

    def zc(x):
        x = pd.to_numeric(x, errors='coerce')
        r = x[~L]
        return (x - r.mean()) / r.std()
    # premios de esa temporada
    mvp = aw[aw.award.isin(['nba mvp', 'aba mvp'])].groupby(['season', 'player_id'])['share'].sum().rename('mvp_share')
    dpoy = aw[aw.award == 'nba dpoy'].groupby(['season', 'player_id'])['share'].sum().rename('dpoy_share')
    e = eos.copy()
    e['val'] = e['number_tm'].map({'1st': 5.0, '2nd': 3.0, '3rd': 1.5}).fillna(1.5)
    anba = e[e.type.isin(['All-NBA', 'All-ABA', 'All-BAA'])].groupby(['season', 'player_id'])['val'].sum().rename('anba')
    tier = (e[e.type.isin(['All-NBA', 'All-ABA', 'All-BAA'])].groupby(['season', 'player_id'])['number_tm']
            .first().rename('anba_tm'))
    d = eos[eos.type == 'All-Defense'].copy()
    d['val'] = d['number_tm'].map({'1st': 3.0, '2nd': 1.5}).fillna(1.5)
    adef = d.groupby(['season', 'player_id'])['val'].sum().rename('adef')
    asg = astar.groupby(['season', 'player_id']).size().rename('allstar')
    for x in (mvp, dpoy, anba, tier, adef, asg):
        t = t.merge(x.reset_index(), on=['season', 'player_id'], how='left')
    for c in ['mvp_share', 'dpoy_share', 'anba', 'adef', 'allstar']:
        t[c] = t[c].fillna(0)
    best = t.groupby('season')[['mvp_share', 'dpoy_share']].transform('max')
    t['mvp_win'] = ((t['mvp_share'] > 0) & t['mvp_share'].eq(best['mvp_share'])).astype(int)
    t['dpoy_win'] = ((t['dpoy_share'] > 0) & t['dpoy_share'].eq(best['dpoy_share'])).astype(int)
    # playoffs de esa temporada (mismo esquema que el bloque de carrera)
    g = ps.dropna(subset=['PO_SEASON']).groupby(key).agg(
        po=('PO_SEASON', 'mean'), pw=('w', 'sum'), pws=('ws_f', 'sum'),
        po_g=('g', 'sum'), po_pts=('pts', 'sum')).reset_index()
    t = t.merge(g, on=key, how='left')
    t['pw'] = t['pw'].fillna(0)
    t['pws'] = t['pws'].fillna(0)
    rs = wmean(t, {RS_OF[k]: v for k, v in PO_DIM_W.items()})
    ok = t['po'].notna()
    sw = np.sqrt(t.loc[ok, 'pw'].values)
    A = np.column_stack([np.ones(ok.sum()), rs[ok]])
    b, *_ = np.linalg.lstsq(A * sw[:, None], t.loc[ok, 'po'].values * sw, rcond=None)
    exp = b[0] + b[1] * rs
    t['po_exp'] = exp
    t['po_level'] = (t['pw'] * t['po'].fillna(0) + SHRINK_K * exp) / (t['pw'] + SHRINK_K)
    t['po_plus'] = (t['pw'] * (t['po'] - exp)).fillna(0) / (t['pw'] + SHRINK_K)
    t['po_vol'] = np.log1p(t['pws'].clip(lower=0))
    # anillo según la aportación en esa carrera al título, y Finals MVP
    chm = ch.rename(columns={'abbrev': 'team'})[['season', 'lg', 'team']]
    po = ps.merge(chm, on=['season', 'lg', 'team'])
    po['wsp'] = po['ws_f'].clip(lower=0)
    tot = po.groupby(['season', 'team'])['wsp'].transform('sum')
    po['share'] = np.where(tot > 0, po['wsp'] / tot, np.nan)
    top_share = po.loc[po.groupby(['season', 'team'])['wsp'].transform('max').eq(po['wsp']) & (po['wsp'] > 0), 'share'].median()
    po['ring'] = np.clip(1.6 * po['share'] / top_share, 0.05, 2.2)
    t = t.merge(po.groupby(key)['ring'].max().reset_index(), on=key, how='left')
    t['ring'] = t['ring'].fillna(0)
    t = t.merge(fmv[['season', 'player_id']].drop_duplicates().assign(fmvp=1), on=['season', 'player_id'], how='left')
    t['fmvp'] = t['fmvp'].fillna(0).astype(int)
    t['champ'] = (t['ring'] > 0).astype(int)
    L = t['live'].astype(bool).values                     # tras los merge, mismo orden
    # los siete bloques de una temporada
    t['b_PROD'] = soft(zc(t['PROD']))
    t['b_EFIC'] = soft(zc(t['EFIC']))
    t['b_IMPACTO'] = soft(zc(t['IMPACTO']))
    t['b_DEF'] = soft(zc(0.75 * zc(t['DEF']) + 0.25 * zc(t['adef'] + 2.5 * t['dpoy_share'])))
    t['b_PLAYOFFS'] = soft(zc(0.80 * zc(t['po_level']) + 0.20 * zc(t['po_vol'])))
    t['b_TITULOS'] = soft(zc(0.70 * zc(t['ring']) + 0.30 * zc(t['fmvp'])))
    t['b_PREMIOS'] = soft(zc(0.45 * zc(t['mvp_share']) + 0.35 * zc(t['anba']) + 0.20 * zc(t['allstar'])))
    # Títulos y premios: en una sola temporada casi todo son ceros y unos pocos
    # valores enormes (un anillo salía a +6 desviaciones, más que la mejor
    # temporada estadística de la historia). Así el palmarés pesaba un 37 % de la
    # nota en el top 25 en vez de su 25 %. Se pasan a la misma escala que los
    # bloques estadísticos: su percentil se lleva a esa misma distribución.
    ref = np.concatenate([t.loc[~L, 'b_' + k].values for k in ['PROD', 'EFIC', 'IMPACTO', 'DEF']])
    for k in ['TITULOS', 'PREMIOS']:
        t['b_' + k] = palmares_scale(t['b_' + k].values, ref, base=~L)

    # Premios de la temporada en curso: previsión por el Jugador de la semana.
    # Su ritmo se proyecta al resto de la temporada (contraído al principio) y se
    # convierte en el bloque de Premios que de media acabaron teniendo, de 2001-02
    # en adelante (dos premios por semana), los jugadores con ese número de premios.
    hist = t[(~L) & (t['season'] >= 2002)]
    cap = 6
    curve = (hist.groupby(hist['potw'].clip(upper=cap))['b_PREMIOS'].mean()
             .reindex(range(cap + 1)).interpolate().ffill().cummax())
    wk = pw[pw['season'].between(2002, last)].groupby('season')['week'].nunique()
    wfull = float(wk[wk.index != live_y].mean()) if len(wk[wk.index != live_y]) else 24.0
    model = {'curve': [round(float(x), 3) for x in curve.values], 'wfull': round(wfull, 1),
             'live': live_y, 'weeks': 0, 'g': None, 'minc': None, 'minq': None}
    if live_y and L.any():
        we = int(pw[pw['season'] == live_y]['week'].nunique())
        n = t.loc[L, 'potw'].astype(float)
        proj = n + n / (we + SHRINK_W) * max(wfull - we, 0.0)
        t.loc[L, 'potwp'] = proj.round(1)
        t.loc[L, 'b_PREMIOS'] = np.interp(proj.clip(upper=cap), np.arange(cap + 1), curve.values)
        cur = s[s['season'] == live_y]
        fr = float(cur['frac'].max())
        model.update(weeks=we, g=int(cur['g'].max()), minc=int(round(MIN_MP * fr)), minq=int(round(500 * fr)))
        print(f'  temporada en curso {live_y - 1}-{str(live_y)[-2:]}: {int(L.sum())} jugadores con {model["minc"]}+ minutos '
              f'({model["g"]} partidos); jugador de la semana: {we} semanas')
    (OUT / 'season_live.json').write_text(json.dumps(model))

    W = {'PROD': .15, 'EFIC': .07, 'IMPACTO': .20, 'DEF': .13, 'PLAYOFFS': .20, 'TITULOS': .15, 'PREMIOS': .10}
    t['FULL'] = sum(t['b_' + k] * v for k, v in W.items())
    t = t.sort_values('FULL', ascending=False).reset_index(drop=True)
    c = t['live'].eq(0)
    t.loc[c, 'srank'] = np.arange(1, int(c.sum()) + 1)
    asc = np.sort(t.loc[c, 'FULL'].values)                      # puesto que tendría entre las cerradas
    t.loc[~c, 'srank'] = len(asc) - np.searchsorted(asc, t.loc[~c, 'FULL'].values, 'right') + 1
    t['srank'] = t['srank'].astype('int64')
    tc = t[c]
    print(f'  temporadas completas medibles: {len(tc)} (desde {int(tc.season.min())})')
    print('  mejores: ' + ' | '.join(f"{r.player} {int(r.season) - 1}-{str(int(r.season))[-2:]}"
                                     for r in tc.head(5).itertuples()))
    return t


def titles(ps, ch, adv_rs, s):
    """Crédito de cada anillo según la aportación real en esa carrera al título."""
    ch = ch.rename(columns={'abbrev': 'team'})[['season', 'lg', 'team']]
    po = ps.merge(ch, on=['season', 'lg', 'team'])
    po['wsp'] = po['ws_f'].clip(lower=0)
    tot = po.groupby(['season', 'team'])['wsp'].transform('sum')
    po['share'] = np.where(tot > 0, po['wsp'] / tot, np.nan)
    po['is_best'] = po.groupby(['season', 'team'])['wsp'].transform('max').eq(po['wsp']) & (po['wsp'] > 0)
    best_share = po.loc[po['is_best'], 'share'].median()
    po['credit'] = np.clip(1.6 * po['share'] / best_share, 0.05, 2.2)
    print(f'  anillos: parte mediana del mejor jugador de cada campeón = {best_share:.0%} de los WS de su playoff')

    # temporadas de campeones sin datos de playoffs: método anterior (minutos en liga regular)
    covered = set(map(tuple, po[['season', 'team']].drop_duplicates().values))
    rs = adv_rs[~adv_rs['team'].astype(str).str.contains('TM')].merge(ch, on=['season', 'lg', 'team'])
    fb = rs[[(a, b) not in covered for a, b in rs[['season', 'team']].values]].copy()
    if len(fb):
        print(f'  anillos: {fb[["season", "team"]].drop_duplicates().shape[0]} campeones sin datos de playoffs, método por minutos')
        fb['mpg'] = fb['mp'] / fb['g']
        fb['credit'] = np.clip(fb['mpg'] / 30.0, 0.15, 1.0)
        b = fb.groupby(['season', 'team'])['ws'].transform('max').eq(fb['ws'])
        fb['is_best'] = b
        fb.loc[b, 'credit'] *= 1.6
    # en la plantilla en liga regular pero sin jugar esos playoffs (lesión, etc.)
    rs_only = rs[[(a, b) in covered for a, b in rs[['season', 'team']].values]]
    rs_only = rs_only[~rs_only.set_index(['season', 'player_id']).index.isin(
        po.set_index(['season', 'player_id']).index)].copy()
    # quien se fue traspasado a mitad de temporada no se lleva el anillo de ese equipo
    rows = adv_rs[~adv_rs['team'].astype(str).str.contains('TM')]
    last_team = rows.groupby(['season', 'player_id'])['team'].last()
    rs_only = rs_only[[last_team.get((a, b)) == c
                       for a, b, c in rs_only[['season', 'player_id', 'team']].values]].copy()
    rs_only['credit'] = 0.05
    rs_only['is_best'] = False

    rs_only['share'] = np.nan
    if len(fb):
        fb['share'] = np.nan
    cols = ['season', 'lg', 'team', 'player_id', 'credit', 'is_best', 'share']
    allr = pd.concat([po[cols], fb[cols] if len(fb) else None, rs_only[cols]], ignore_index=True)
    allr = allr.sort_values('credit', ascending=False).drop_duplicates(['season', 'player_id'])
    return allr


def ring_agg(allr):
    a = allr.assign(best_i=allr['is_best'].astype(int))
    return a.groupby('player_id').agg(rings=('season', 'nunique'), ring_credit=('credit', 'sum'),
                                      rings_as_best=('best_i', 'sum')).reset_index()


def index(C, allr, aw, eos, astar, fmv, tag=''):
    """De las carreras agregadas a la nota: anillos, premios, bloques, escala, bonus y margen."""
    # ------------------------------------------------------------ ANILLOS Y FMVP
    C = C.merge(ring_agg(allr), on='player_id', how='left')
    if fmv['player_id'].isna().any():
        raise SystemExit('ABORTA: finals_mvp.csv tiene jugadores sin identificar')
    C = C.merge(fmv.groupby('player_id').size().rename('fmvp').reset_index(), on='player_id', how='left')

    # ------------------------------------------------------------ PREMIOS
    m = (aw[aw.award.isin(['nba mvp', 'aba mvp'])].groupby('player_id')
           .agg(mvp_share=('share', 'sum'), mvps=('winner', 'sum')).reset_index())
    C = C.merge(m, on='player_id', how='left')
    dpoy = (aw[aw.award == 'nba dpoy'].groupby('player_id')
              .agg(dpoy_share=('share', 'sum'), dpoys=('winner', 'sum')).reset_index())
    C = C.merge(dpoy, on='player_id', how='left')

    pts_tm = {'1st': 5.0, '2nd': 3.0, '3rd': 1.5}
    e = eos.copy()
    e['val'] = e['number_tm'].map(pts_tm).fillna(1.5)
    e.loc[e.lg == 'ABA', 'val'] *= 0.90
    allnba = (e[e.type.isin(['All-NBA', 'All-ABA', 'All-BAA'])]
                .groupby('player_id')['val'].sum().rename('allnba_pts').reset_index())
    alldef = (e[e.type == 'All-Defense'].assign(val=lambda d: d.number_tm.map({'1st': 3.0, '2nd': 1.5}).fillna(1.5))
                .groupby('player_id')['val'].sum().rename('alldef_pts').reset_index())
    C = C.merge(allnba, on='player_id', how='left').merge(alldef, on='player_id', how='left')
    C = C.merge(astar.groupby('player_id').size().rename('allstar').reset_index(), on='player_id', how='left')

    # ------------------------------------------------------------ POOL
    for c in ['rings', 'ring_credit', 'rings_as_best', 'fmvp', 'mvp_share', 'mvps',
              'dpoy_share', 'dpoys', 'allnba_pts', 'alldef_pts', 'allstar', 'po_g', 'po_runs']:
        C[c] = C[c].fillna(0)

    # Universo: todo jugador con al menos una temporada de 1.000+ minutos.
    pool = C[C['seasons'] >= 1].copy()
    print(f'pool de candidatos{tag}:', len(pool))

    B = pd.DataFrame({'player_id': pool['player_id'].values, 'player': pool['player'].values})
    P = pool.reset_index(drop=True)

    # Un bloque entero puede no existir para una epoca: antes de 1952 no hay
    # minutos, asi que PER, WS/48 y BPM no se pueden calcular. Se imputa la
    # mediana del grupo (neutro) en vez de un cero, que seria un castigo inventado.
    def blk(col):
        v = P[col]
        n_missing = int(v.isna().sum())
        if n_missing:
            print(f'  {col}: {n_missing} jugadores sin dato, imputados a la mediana')
        return z(v.fillna(v.median()))

    B['PROD'] = blk('PROD_career')
    B['EFIC'] = blk('EFIC_career')
    B['IMPACTO'] = blk('IMPACTO_career')
    B['DEF'] = z(0.75 * blk('DEF_career')
                 + 0.25 * z(P['alldef_pts'] + 2.5 * P['dpoy_share']).fillna(0))
    # Playoffs: 80 % nivel en sus mejores 4.000 minutos (contraído si jugó pocos)
    #           20 % volumen de aportación acumulada (Win Shares de playoffs)
    # El plus (crece o se encoge frente a su liga regular) se muestra en la ficha
    # pero no puntúa: el nivel ya incluye lo que rindió de verdad, y sumar además
    # la diferencia con lo esperado restaba nota a quien hacía una gran liga regular
    # y premiaba a quien partía de una liga regular floja.
    B['PLAYOFFS'] = z(0.80 * z(P['po_quality']) + 0.20 * z(P['po_volume']))
    B['TITULOS'] = z(0.70 * z(P['ring_credit']) + 0.30 * z(P['fmvp']))
    B['PREMIOS'] = z(0.45 * z(P['mvp_share']) + 0.35 * z(P['allnba_pts'])
                     + 0.20 * z(P['allstar']))

    # ------------------------------------------------- bonus de totales
    # Opcional en la web. Puesto histórico en totales de carrera (NBA, ABA y BAA
    # juntas): 1.º = 3 puntos, 2.º = 2,4, 3.º = 1,8, 4.º = 1,2, 5.º = 0,6.
    # Cuenta solo la mejor categoría de cada jugador, no la suma: dos terceros
    # puestos no valen lo mismo que un récord.
    tot_cols = ['pts_total', 'trb_total', 'ast_total', 'stl_total', 'blk_total', 'x3p_total']
    RANK_PTS = {1: 3.0, 2: 2.4, 3: 1.8, 4: 1.2, 5: 0.6}
    rk = pd.DataFrame({c: P[c].astype(float).rank(ascending=False, method='min')
                       for c in tot_cols}, index=P.index)
    B['BONUS_TOTALES'] = rk.apply(lambda col: col.map(RANK_PTS)).fillna(0).max(axis=1)
    # puestos de top 5 para la ficha, p. ej. "pts:1,ast:4"
    B['_records'] = [','.join(f"{c.replace('_total', '')}:{int(rk.loc[i, c])}"
                              for c in tot_cols if rk.loc[i, c] <= 5)
                     for i in P.index]

    # ------------------------------------------------- score final
    W = {'PROD': .15, 'EFIC': .07, 'IMPACTO': .20, 'DEF': .13,
         'PLAYOFFS': .20, 'TITULOS': .15, 'PREMIOS': .10}
    for k in W:
        B[k] = soft(B[k])
    # Títulos y premios: tres de cada cuatro jugadores tienen 0 y unos pocos se
    # disparan (+6 desviaciones), así que en la cima pesaban un 34 % de la nota
    # en vez de su 25 %. Se llevan a la misma escala que los bloques estadísticos:
    # su percentil se convierte en el mismo percentil de esa distribución.
    ref = np.concatenate([B[k].values for k in ['PROD', 'EFIC', 'IMPACTO', 'DEF']])
    for k in ['TITULOS', 'PREMIOS']:
        B[k] = palmares_scale(B[k].values, ref)
    B['raw'] = sum(B[k] * v for k, v in W.items())
    lo, hi = B['raw'].min(), B['raw'].max()
    # La nota por defecto no lleva el bonus por totales: los totales en bruto
    # dependen de la época y la longevidad ya cuenta un 20 % en cada bloque.
    # El bonus se exporta y la web lo suma solo si el usuario lo activa.
    B['BASE'] = (100 * (B['raw'] - lo) / (hi - lo)).round(2)
    B['STATGOAT'] = B['BASE']

    # Margen de puesto: entre qué puestos se mueve cada jugador si los pesos por
    # defecto cambian un poco. 2.000 sorteos de pesos alrededor de los de base
    # (Dirichlet de concentración 50: un peso del 15 % se mueve unos ±5 puntos)
    # y se guardan los percentiles 10 y 90 de sus puestos. Si los márgenes de dos
    # jugadores se solapan, quién va delante depende de cómo se pondere.
    keys = list(W)
    rng = np.random.default_rng(2026)
    Wd = rng.dirichlet(np.array([W[k] for k in keys]) * 50, size=2000)
    sc = B[keys].to_numpy(float) @ Wd.T                       # jugadores x sorteos
    rk = (-sc).argsort(axis=0).argsort(axis=0) + 1
    B['rank_p10'] = np.percentile(rk, 10, axis=1).round().astype('int64')
    B['rank_p90'] = np.percentile(rk, 90, axis=1).round().astype('int64')
    B['rank_top1'] = (rk == 1).mean(axis=1).round(3)

    P['po_lift'] = P['po_ppg'] - P['rs_ppg']
    meta = P[['player_id', 'first', 'last', 'seasons', 'g_total', 'mp_total',
              'rs_ppg', 'po_ppg', 'po_lift', 'po_g', 'po_mp', 'po_rpg', 'po_apg', 'po_ts', 'po_per',
              'po_ws', 'po_bpm', 'po_runs', 'po_w', 'po_plus', 'Q_peak', 'po_prior', 'po_quality', 'po_wp', 'po_ws_f',
              'pts_total', 'trb_total', 'ast_total', 'stl_total', 'blk_total', 'x3p_total', 'pos',
              'rings', 'rings_as_best', 'ring_credit', 'fmvp', 'mvps',
              'mvp_share', 'dpoys', 'allnba_pts', 'alldef_pts', 'allstar',
              'PROD_cov', 'IMPACTO_cov', 'DEF_cov', 'lg_main']].copy()
    meta['cov_min'] = meta[['PROD_cov', 'IMPACTO_cov', 'DEF_cov']].fillna(0).min(axis=1)
    R = B.merge(meta, on='player_id').sort_values('STATGOAT', ascending=False)
    R.insert(0, 'rank', range(1, len(R) + 1))
    return R, B, W


def playoff_view(ps, allr, fmv):
    """Vista 'Solo playoffs': los cuatro bloques estadísticos medidos solo en playoffs,
    más Títulos. Cada bloque = 80 % nivel en sus mejores 4.000 minutos de playoffs
    (las mismas carreras que el bloque Playoffs, contraído hacia la media si jugó poco)
    + 20 % volumen (lo aportado por encima de la media, acumulado). Sin liga regular
    ni premios. Entran los jugadores con 500+ minutos de playoffs."""
    g = ps.dropna(subset=['PO_SEASON']).sort_values('PO_SEASON', ascending=False).copy()
    g['prev'] = g.groupby('player_id')['w'].cumsum() - g['w']
    g['take'] = np.minimum(g['w'], (PEAK_MIN - g['prev']).clip(lower=0))
    V = g.groupby('player_id').agg(po_w=('w', 'sum'), po_g=('g', 'sum'))
    for d in PO_DIM_W:
        col = 'PO_' + d
        gg = g.dropna(subset=[col])
        tk = gg.groupby('player_id')['take'].sum()
        lvl = (gg['take'] * gg[col]).groupby(gg['player_id']).sum() / tk.replace(0, np.nan)
        V['L_' + d] = tk * lvl / (tk + SHRINK_K)                       # contraído hacia 0 (media)
        V['V_' + d] = np.log1p((gg[col].clip(lower=0) * gg['w'] / 1000).groupby(gg['player_id']).sum())
    V = V[V['po_w'] >= PO_VIEW_MIN].reset_index()
    V = V.merge(ring_agg(allr), on='player_id', how='left') \
         .merge(fmv.groupby('player_id').size().rename('fmvp').reset_index(), on='player_id', how='left')
    V[['ring_credit', 'fmvp']] = V[['ring_credit', 'fmvp']].fillna(0)
    B = pd.DataFrame({'player_id': V['player_id']})
    for d in PO_DIM_W:
        lv = V['L_' + d].fillna(V['L_' + d].median())                # sin dato en su época: neutro
        B[RS_OF[d]] = z(0.80 * z(lv) + 0.20 * z(V['V_' + d].fillna(0)))
    B['TITULOS'] = z(0.70 * z(V['ring_credit']) + 0.30 * z(V['fmvp']))
    Wp = {'PROD': .15, 'EFIC': .07, 'IMPACTO': .20, 'DEF': .13, 'TITULOS': .15}
    for k in Wp:
        B[k] = soft(B[k])
    ref = np.concatenate([B[k].values for k in ['PROD', 'EFIC', 'IMPACTO', 'DEF']])
    B['TITULOS'] = palmares_scale(B['TITULOS'].values, ref)
    B['raw'] = sum(B[k] * v for k, v in Wp.items())
    B['STATGOAT'] = (100 * (B['raw'] - B['raw'].min()) / (B['raw'].max() - B['raw'].min())).round(2)
    B = B.merge(V[['player_id', 'po_w', 'po_g']], on='player_id').sort_values('STATGOAT', ascending=False)
    B.insert(0, 'rank', range(1, len(B) + 1))
    return B


# ------------------------------------------------------------------ principal
def main():
    s = pd.read_pickle(OUT / 'seasons.pkl')
    C = pd.read_pickle(OUT / 'careers_raw.pkl')
    adv_rs = pd.read_csv(BREF / 'Advanced.csv', usecols=['season', 'lg', 'team', 'player_id', 'g', 'mp', 'ws'])
    aw = merge_extra(pd.read_csv(BREF / 'Player Award Shares.csv'), read(CACHE / 'awards_extra.csv'), ['season', 'award'])
    eos = merge_extra(pd.read_csv(BREF / 'End of Season Teams.csv'), read(CACHE / 'eos_extra.csv'), ['season', 'type'])
    astar = pd.read_csv(BREF / 'All-Star Selections.csv')
    ch = pd.read_csv(ROOT / 'champions.csv')
    fmv = pd.read_csv(ROOT / 'finals_mvp.csv')
    pd.to_pickle({'aw': aw, 'eos': eos, 'astar': astar, 'fmv': fmv}, OUT / 'awards_src.pkl')  # para la ficha

    # ------------------------------------------------------------ PLAYOFFS
    ps = playoff_seasons(s)
    ps.to_pickle(OUT / 'playoff_seasons.pkl')
    print(f'  playoffs: {len(ps)} temporadas de jugador, {ps[["season", "lg"]].drop_duplicates().shape[0]} ediciones, '
          f'hasta {int(ps.season.max())}')
    C = playoff_career(ps, C, s)
    season_ranking(s, ps, aw, eos, astar, ch, fmv, read(CACHE / 'pow.csv')).to_pickle(OUT / 'seasons_full.pkl')

    allr = titles(ps, ch, adv_rs, s)
    allr.to_pickle(OUT / 'rings.pkl')                    # anillo a anillo, para la ficha
    R, B, W = index(C, allr, aw, eos, astar, fmv)
    R.to_csv(OUT / 'statgoat_full.csv', index=False)

    cols = ['rank', 'player', 'STATGOAT', 'PROD', 'EFIC', 'IMPACTO', 'DEF',
            'PLAYOFFS', 'TITULOS', 'PREMIOS', 'BONUS_TOTALES']
    print(R.head(30)[cols].to_string(index=False, float_format=lambda x: f'{x:6.2f}'))

    # ------------------------------------------------- analisis de sensibilidad
    scen = {
        'BASE': W,
        'SOLO_IMPACTO': {'IMPACTO': 1.0},
        'SIN_TITULOS': {**W, 'TITULOS': 0.0},
        'PLAYOFFS_DOBLE': {**W, 'PLAYOFFS': 0.40},
        'DEFENSA_DOBLE': {**W, 'DEF': 0.26},
        'SOLO_TEMP_REGULAR': {'PROD': .30, 'EFIC': .15, 'IMPACTO': .35, 'DEF': .20},
    }
    S = B[['player']].copy()
    for nm, ww in scen.items():
        r = sum(B[k] * v for k, v in ww.items())
        S[nm] = r.rank(ascending=False).round().astype('int64')
    S = S.sort_values('BASE').head(25)
    print('\n--- sensibilidad (posicion segun ponderacion) ---')
    print(S.to_string(index=False))
    S.to_csv(OUT / 'sensibilidad.csv', index=False)

    # ------------------------------------------------- vista desde 1979-80
    # El mismo índice contando solo lo jugado desde 1979-80 (línea de 3 y todas
    # las estadísticas registradas): temporadas, playoffs, anillos y premios desde
    # ese año. Los z-scores son por temporada, así que no cambian; cambia qué
    # temporadas entran en cada carrera. Cada anillo conserva su crédito.
    s80 = s[s['season'] >= ERA0].copy()
    C80 = playoff_career(ps[ps['season'] >= ERA0].copy(), careers(s80), s80)
    C80.to_pickle(OUT / 'careers_1980.pkl')
    yr = lambda d: d[d['season'] >= ERA0]
    R80, _, _ = index(C80, yr(allr), yr(aw), yr(eos), yr(astar), yr(fmv), tag=' desde 1979-80')
    R80.to_csv(OUT / 'statgoat_1980.csv', index=False)
    print('\n--- desde 1979-80 ---')
    print(R80.head(20)[cols].to_string(index=False, float_format=lambda x: f'{x:6.2f}'))

    # ------------------------------------------------- vista 'Solo playoffs'
    PV = playoff_view(ps, allr, fmv)
    PV.to_csv(OUT / 'statgoat_po.csv', index=False)
    nm = R.set_index('player_id')['player']
    print(f'\n--- solo playoffs ({len(PV)} jugadores con {PO_VIEW_MIN}+ minutos) ---')
    print(' | '.join(f"{int(r['rank'])}. {nm.get(r['player_id'], r['player_id'])} {r['STATGOAT']:.1f}" for _, r in PV.head(15).iterrows()))

    franchise_view(ps, allr, aw, eos, astar, fmv)
    return R


def franchise_view(ps, allr, aw, eos, astar, fmv):
    """El mismo índice para cada paso de un jugador por una franquicia: solo sus
    temporadas, playoffs, anillos y premios con ese equipo. Si fue traspasado a mitad
    de temporada, cuentan sus números en cada equipo (seasons_team.pkl); los premios
    de esa temporada van al equipo con el que jugó más minutos. Cada anillo conserva
    su crédito. Todos los pasos comparten escala: el mejor de la historia marca 100."""
    st = pd.read_pickle(OUT / 'seasons_team.pkl')
    st = st[st['fr'].ne('') & st['fr'].notna()].copy()
    st['pid'] = st['player_id']
    st['player_id'] = st['pid'] + '|' + st['fr']
    st = st.sort_values('mp', ascending=False).drop_duplicates(['season', 'lg', 'player_id']).sort_index()
    C = careers(st)
    pst = ps.copy()
    pst['fr'] = pst['team'].map(franchise)
    pst = pst[pst['fr'].ne('')]
    pst['player_id'] = pst['player_id'] + '|' + pst['fr']
    C = playoff_career(pst, C, st)
    # franquicia principal de cada temporada (más minutos) para los premios
    main = (st.assign(w=st['mp'].fillna(st['g'] * 30).fillna(0))
            .sort_values('w').groupby(['pid', 'season'])['fr'].last().to_dict())

    def by_main(d):
        d = d.copy()
        f = [main.get((p, y), '') for p, y in zip(d['player_id'], d['season'])]
        d['player_id'] = [f'{p}|{x}' for p, x in zip(d['player_id'], f)]
        return d[[x != '' for x in f]]
    ar = allr.copy()
    ar['fr'] = ar['team'].map(franchise)
    ring_fr = {(p, y): x for p, y, x in zip(ar['player_id'], ar['season'], ar['fr'])}
    ar['player_id'] = ar['player_id'] + '|' + ar['fr']
    fm = fmv.copy()
    f = [ring_fr.get((p, y)) or main.get((p, y), '') for p, y in zip(fm['player_id'], fm['season'])]
    fm['player_id'] = [f'{p}|{x}' for p, x in zip(fm['player_id'], f)]
    fm = fm[[x != '' for x in f]]
    R, _, _ = index(C, ar, by_main(aw), by_main(eos), by_main(astar), fm, tag=' por franquicia')
    R['pid'] = R['player_id'].str.split('|').str[0]
    R['fr'] = R['player_id'].str.split('|').str[1]
    R['rank_fr'] = R.groupby('fr')['STATGOAT'].rank(ascending=False, method='first').astype(int)
    # bonus y récords dentro de cada franquicia (totales con ese equipo)
    tot_cols = ['pts_total', 'trb_total', 'ast_total', 'stl_total', 'blk_total', 'x3p_total']
    RANK_PTS = {1: 3.0, 2: 2.4, 3: 1.8, 4: 1.2, 5: 0.6}
    rk = pd.DataFrame({c: R.groupby('fr')[c].rank(ascending=False, method='min') for c in tot_cols}, index=R.index)
    R['BONUS_TOTALES'] = rk.apply(lambda col: col.map(RANK_PTS)).fillna(0).max(axis=1)
    R['_records'] = [','.join(f"{c.replace('_total', '')}:{int(rk.loc[i, c])}" for c in tot_cols if rk.loc[i, c] <= 5)
                     for i in R.index]
    R.to_csv(OUT / 'statgoat_team.csv', index=False)
    C.to_pickle(OUT / 'careers_team.pkl')
    top = R[R['rank_fr'] == 1].sort_values('STATGOAT', ascending=False)
    print(f"\n--- por franquicia: {len(R)} pasos por {R['fr'].nunique()} franquicias ---")
    print('  n.º 1 de cada una (las 12 primeras): ' + ' | '.join(f"{r.fr} {r.player} {r.STATGOAT:.1f}" for r in top.head(12).itertuples()))


if __name__ == '__main__':
    main()
