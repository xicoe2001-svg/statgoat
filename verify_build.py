#!/usr/bin/env python3
"""Comprobaciones antes de publicar. Si alguna falla, el Action no despliega.

Una web rota o con datos viejos nunca llega a producción: es preferible
mantener la versión anterior y que el fallo se vea en rojo en Actions.
"""
import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent
fails = []


def check(cond, msg):
    print(('  OK   ' if cond else '  FALLA ') + msg)
    if not cond:
        fails.append(msg)


def read(p):
    return pd.read_csv(p) if p.exists() and p.stat().st_size > 0 else pd.DataFrame()


print('Verificando build…')

# ---------------------------------------------------------------- la web
html = ROOT / 'index.html'
check(html.exists(), 'existe index.html')
size = html.stat().st_size if html.exists() else 0
check(700_000 < size < 8_000_000, f'tamaño del HTML razonable ({size//1024} KB)')
txt = html.read_text(encoding='utf-8') if html.exists() else ''
check('__DATA__' not in txt, 'no queda el marcador de plantilla sin sustituir')
check(txt.count('<script') == txt.count('</script>'), 'etiquetas script balanceadas')
check('NaN' not in txt, 'no hay valores NaN serializados en los datos')

# ---------------------------------------------------------------- el índice
R = pd.read_csv(ROOT / '_build' / 'statgoat_full.csv')
_bmax = max(R[c].max() for c in ['PROD', 'EFIC', 'IMPACTO', 'DEF', 'PLAYOFFS', 'TITULOS', 'PREMIOS'] if c in R)
print(('  OK   ' if _bmax <= 4.5 else '  AVISO ') + f'carta: el bloque más alto de la historia es +{_bmax:.2f} (la escala 0-99 llega a 99 en +4,5'
      + ('' if _bmax <= 4.5 else '; hay jugadores cortados en 99, revisar RSL en app.js y la leyenda') + ')')
check(len(R) > 2500, f'suficientes jugadores puntuados ({len(R)})')
check(R['STATGOAT'].notna().all(), 'ninguna puntuación es nula')
check(R['STATGOAT'].is_monotonic_decreasing, 'el ranking está ordenado')
check(97 <= R['STATGOAT'].max() <= 100.01, f'el líder está entre 97 y 100 ({R["STATGOAT"].max():.2f})')
top = set(R.head(15)['player'])
anclas = {'LeBron James', 'Michael Jordan', 'Kareem Abdul-Jabbar',
          'Tim Duncan', "Shaquille O'Neal", 'Hakeem Olajuwon'}
check(len(top & anclas) >= 5, f'el top 15 sigue siendo plausible ({len(top & anclas)}/6 anclas presentes)')
pos = R.set_index('player_id')['pos']
check(all(pos.get(k) == v for k, v in {'jordami01': 'SG', 'johnsma02': 'PG', 'birdla01': 'SF',
                                        'malonka01': 'PF', 'abdulka01': 'C'}.items()),
      'posiciones: Jordan SG, Magic PG, Bird SF, Malone PF, Kareem C')
check(pos.isin(['PG', 'SG', 'SF', 'PF', 'C']).mean() > 0.9, f"posiciones: {pos.isin(['PG','SG','SF','PF','C']).mean():.0%} de jugadores con posición")
mg = R.set_index('player_id')
check(mg.loc['jordami01', 'rank_p10'] == 1 and (mg['rank_p10'] <= mg['rank']).all() and (mg['rank_p90'] >= mg['rank']).all(),
      f"margen de puesto coherente (Jordan n.º 1 en el {mg.loc['jordami01', 'rank_top1']:.0%} de las ponderaciones)")
# ------------------------------------------------- vista desde 1979-80
E = read(ROOT / '_build' / 'statgoat_1980.csv')
check(1500 < len(E) < len(R), f'desde 1979-80: {len(E)} jugadores (menos que en toda la historia)')
if len(E):
    ei = E.set_index('player_id')
    check(97 <= E['STATGOAT'].max() <= 100.01 and E.iloc[0]['player_id'] in {'jordami01', 'jamesle01'},
          f"desde 1979-80: líder plausible ({E.iloc[0]['player']}, {E['STATGOAT'].max():.2f})")
    check(len(set(E.head(15)['player']) & anclas) >= 4, 'desde 1979-80: top 15 plausible')
    check('russebi01' not in ei.index and 'chambwi01' not in ei.index,
          'desde 1979-80: quien jugó solo antes no aparece (Russell, Wilt)')
    check(ei.loc['abdulka01', 'first'] == 1980 and ei.loc['abdulka01', 'rank'] > mg.loc['abdulka01', 'rank'],
          f"desde 1979-80: Kareem cuenta desde 1980 y baja (n.º {mg.loc['abdulka01', 'rank']} → {ei.loc['abdulka01', 'rank']})")
    check(ei.loc['abdulka01', 'rings'] == 5 and ei.loc['jordami01', 'rings'] == 6,
          'desde 1979-80: anillos de Kareem (5) y Jordan (6) desde 1980')
    check(ei.loc['jamesle01', 'pts_total'] == mg.loc['jamesle01', 'pts_total'],
          'desde 1979-80: quien jugó solo después conserva sus totales')
    check(((ei['rank_p10'] <= ei['rank'] + 5) & (ei['rank_p90'] >= ei['rank'] - 5)).all(),
          'desde 1979-80: margen de puesto coherente')
    m = __import__('re').search(r'"e":\{"y0":1980', txt)
    check(bool(m), 'desde 1979-80: los datos de la vista están en la web')
DETD = ROOT / 'det'
nd = len(list(DETD.glob('*.json'))) if DETD.exists() else 0
check(nd == len(R), f'detalle de ficha: {nd} archivos en det/ para {len(R)} jugadores')
if (DETD / 'jordami01.json').exists():
    jd = json.loads((DETD / 'jordami01.json').read_text())
    check(len(jd.get('r', [])) == 6 and sum(x[5] for x in jd['r']) == 6 and len(jd.get('s', [])) >= 15,
          'detalle de Jordan: 6 anillos, 6 MVP de las Finales y sus 15 temporadas')
if (DETD / 'abdulka01.json').exists():
    kd = json.loads((DETD / 'abdulka01.json').read_text())
    check('e' in kd and set(kd['e'].get('c', {})) == {'PROD', 'EFIC', 'IMPACTO', 'DEF'},
          'detalle de Kareem: trae su cálculo desde 1979-80')
bt = R.set_index('player_id')['BONUS_TOTALES']
check(all(bt.get(p, 0) == 3 for p in ['jamesle01', 'curryst01', 'stockjo01']),
      'bonus: LeBron (puntos), Curry (triples) y Stockton (asistencias) tienen récord')
check(set(bt.round(1).unique()) <= {0.0, 0.6, 1.2, 1.8, 2.4, 3.0},
      'bonus: solo hay valores de puesto en el top 5')

# ---------------------------------------------------------------- frescura
info = json.loads((ROOT / 'build_info.json').read_text(encoding='utf-8'))
smax = int(info.get('season_max', 0))
last_done = smax - 1            # última temporada con playoffs y premios ya terminados
check(smax >= 2027, f'la fuente de temporada regular llega a la temporada en curso ({smax})')
check(info.get('bref_files', 0) >= 15, f'la fuente trae los ficheros esperados ({info.get("bref_files")})')
flog_p = ROOT / 'cache' / 'fetch_log.json'
rc = json.loads(flog_p.read_text()).get('rs_current', {}) if flog_p.exists() else {}
check(rc.get('season', 0) >= smax,
      f"liga regular en curso leída de Basketball-Reference: temporada {rc.get('season', '—')}, "
      f"hasta {rc.get('max_g', '—')} partidos ({str(rc.get('at', '—'))[:10]})")

tot = read(ROOT / 'cache' / 'playoffs_totals.csv')
eds = tot[['season', 'lg']].drop_duplicates() if not tot.empty else pd.DataFrame(columns=['season', 'lg'])
check(len(eds) >= 85, f'playoffs de todas las ediciones desde 1947 ({len(eds)})')
pmax = int(eds['season'].max()) if len(eds) else 0
check(pmax >= last_done, f'playoffs al día: hasta {pmax} (mínimo {last_done})')

ch = pd.read_csv(ROOT / 'champions.csv')
check(int(ch['season'].max()) >= last_done, f'campeón al día: hasta {int(ch["season"].max())}')
fm = pd.read_csv(ROOT / 'finals_mvp.csv')
check(int(fm['season'].max()) >= last_done and fm['player_id'].notna().all(),
      f'Finals MVP al día e identificados: hasta {int(fm["season"].max())}')

aw = pd.concat([read(ROOT / '_raw' / 'bref' / 'Player Award Shares.csv'), read(ROOT / 'cache' / 'awards_extra.csv')])
mvp_max = int(aw[aw['award'] == 'nba mvp']['season'].max())
check(mvp_max >= last_done, f'votaciones de premios al día: MVP hasta {mvp_max}')
eos = pd.concat([read(ROOT / '_raw' / 'bref' / 'End of Season Teams.csv'), read(ROOT / 'cache' / 'eos_extra.csv')])
nba_max = int(eos[eos['type'] == 'All-NBA']['season'].max())
check(nba_max >= last_done, f'equipos All-NBA al día: hasta {nba_max}')

# ---------------------------------------------------------------- datos conocidos
# Si el lector de páginas se rompe, estos valores publicados no cuadrarían.
car = tot.groupby('player_id').agg(g=('g', 'sum'), pts=('pts', 'sum')) if not tot.empty else pd.DataFrame(columns=['g', 'pts'])
if 'jordami01' in car.index:
    ppg = car.loc['jordami01', 'pts'] / car.loc['jordami01', 'g']
    check(abs(ppg - 33.45) < 0.1 and car.loc['jordami01', 'g'] == 179,
          f'Jordan en playoffs: {int(car.loc["jordami01", "g"])} partidos, {ppg:.2f} pts (real: 179, 33.45)')
else:
    check(False, 'Jordan aparece en los playoffs')
sga = tot[(tot.season == 2025) & (tot.player_id == 'gilgesh01')] if not tot.empty else tot
check(len(sga) == 1 and int(sga['pts'].iloc[0]) == 688,
      f'SGA playoffs 2025: {int(sga["pts"].iloc[0]) if len(sga) else "—"} pts (real: 688)')
jok = tot[(tot.season == 2023) & (tot.player_id == 'jokicni01')] if not tot.empty else tot
check(len(jok) == 1 and jok['team'].iloc[0] == 'DEN', 'Jokić aparece en los playoffs de 2023 con DEN')
c25 = ch[ch.season == 2025]
check(len(c25) == 1 and c25['abbrev'].iloc[0] == 'OKC', 'campeón 2025: OKC')

# ---------------------------------------------------------------- mejores temporadas
SFA = pd.read_pickle(ROOT / '_build' / 'seasons_full.pkl')
SF = SFA[SFA['live'] == 0]                       # la temporada en curso no entra en Mejores temporadas
# ------------------------------------------------- por temporada (yr/)
YRD = ROOT / 'yr'
ny = len(list(YRD.glob('*.json'))) if YRD.exists() else 0
check(ny == SFA['season'].nunique(), f'por temporada: {ny} archivos en yr/ para {SFA["season"].nunique()} temporadas')
for y, pid, nm in [(2000, 'onealsh01', "Shaq 1999-00"), (1996, 'jordami01', 'Jordan 1995-96')]:
    f = YRD / f'{y}.json'
    top = json.loads(f.read_text())['d'][0] if f.exists() else []
    check(bool(top) and pid in top, f'por temporada: {nm} es el n.º 1 de su año')
LV = json.loads((ROOT / '_build' / 'season_live.json').read_text())
if LV.get('live'):
    lv = SFA[SFA['live'] == 1]
    check(len(lv) >= 50 and lv['season'].eq(LV['live']).all() and not SF['season'].eq(LV['live']).any(),
          f"temporada en curso {LV['live']}: {len(lv)} jugadores con {LV['minc']}+ minutos, fuera de Mejores temporadas")
# ------------------------------------------------- vista previa de enlaces y evolución
for f in ['og.png', 'favicon.ico', 'icon-192.png', 'apple-touch-icon.png']:
    check((ROOT / f).exists(), f'vista previa de enlaces: {f}')
check('og:image' in txt and 'twitter:card' in txt, 'vista previa de enlaces: etiquetas Open Graph en la web')
check(all(k in txt for k in ['id="infobtn"', 'data-ip="how"', 'data-ip="eras"', 'data-ip="src"', 'data-i18n="ft_src"', 'https://www.basketball-reference.com/']),
      'información: botón ?, páginas Cómo funciona / Épocas / Fuentes y atribución visible bajo la tabla')
check(all(k in txt for k in ['function playerCard', 'function seasonCard', 'function drawDist', '.pcard{', 'data-act="more"']),
      'carta: carta de jugador y de temporada, gráfico de puntos por bloque y detalle plegado')
_rg = read(ROOT / 'cache' / 'rs_games.csv')
print('  INFO último partido: ' + (f"{len(_rg)} líneas de partido guardadas, la más reciente del {_rg['date'].max()}"
                                    if not _rg.empty else 'todavía sin partidos (hace falta una lectura anterior)'))
check("'lgf':" in txt or '"lgf":' in txt, 'último partido: campos exportados a la web')
if not _rg.empty:
    _a = _rg.groupby(['season', 'date', 'team']).agg(p=('pts', 'sum'), t=('team_pts', 'first')).reset_index()
    print(f"  INFO último partido: en {int((_a['p'] == _a['t']).sum())} de {len(_a)} partidos de equipo los puntos de sus "
          "jugadores suman el resultado (si faltan, es que alguien sumó dos partidos de golpe y no se guardó)")
PV = read(ROOT / '_build' / 'statgoat_po.csv')
check(len(PV) >= 800 and {'jamesle01', 'jordami01'} <= set(PV.head(5)['player_id']) and '"po":{"f"' in txt,
      f'solo playoffs: {len(PV)} jugadores, LeBron y Jordan entre los 5 primeros y datos en la web')
cn = (ROOT / 'CNAME').read_text().strip() if (ROOT / 'CNAME').exists() else ''
check(cn == 'statgoat.org' and 'content="https://statgoat.org/"' in txt,
      'dominio propio: CNAME con statgoat.org y vista previa apuntando a https://statgoat.org/')
jd = json.loads((ROOT / 'det' / 'jordami01.json').read_text()) if (ROOT / 'det' / 'jordami01.json').exists() else {}
check(len(jd.get('ss', [])) == 13 and all(len(r) == 8 for r in jd.get('ss', [])),
      f"evolución: Jordan con {len(jd.get('ss', []))} temporadas medibles en su ficha")
# ------------------------------------------------- por franquicia
TR = read(ROOT / '_build' / 'statgoat_team.csv')
TMD = ROOT / 'tm'
ntm = len(list(TMD.glob('*.json'))) if TMD.exists() else 0
check(len(TR) > 4000 and ntm == TR['fr'].nunique() and ntm >= 50,
      f"por franquicia: {len(TR)} pasos, {ntm} archivos en tm/ para {TR['fr'].nunique()} franquicias")
if len(TR):
    t1 = TR[TR['rank_fr'] == 1].set_index('fr')['pid']
    check(t1.get('CHI') == 'jordami01' and t1.get('BOS') in {'birdla01', 'russebi01'}
          and t1.get('LAL') in {'abdulka01', 'bryanko01', 'johnsma02', 'onealsh01', 'westje01'},
          f"por franquicia: n.º 1 plausibles (CHI {t1.get('CHI')}, BOS {t1.get('BOS')}, LAL {t1.get('LAL')})")
    ka = TR[TR['pid'] == 'abdulka01'].set_index('fr')
    check(set(ka.index) == {'LAL', 'MIL'} and int(ka.loc['LAL', 'seasons']) == 14 and int(ka.loc['MIL', 'seasons']) == 6,
          'por franquicia: Kareem con 14 temporadas en los Lakers y 6 en los Bucks')
wd = json.loads((ROOT / 'det' / 'chambwi01.json').read_text()) if (ROOT / 'det' / 'chambwi01.json').exists() else {}
check(sorted(r[1] for r in wd.get('sf', []) if r[0] == 1965) == ['PHI', 'SFW'] and {'PHI', 'GSW', 'LAL'} <= set(wd.get('f', {})),
      'por franquicia: la temporada 1964-65 de Wilt partida entre Warriors y 76ers')
POW = ROOT / 'cache' / 'pow.csv'
npw = len(pd.read_csv(POW)) if POW.exists() else 0
check(npw > 1000, f'jugador de la semana: {npw} premios en caché')
check(len(SF) > 10000, f'temporadas completas medibles ({len(SF)})')
top25 = set(zip(SF.head(25)['player_id'], SF.head(25)['season']))
anc = {('jordami01', 1991), ('jamesle01', 2012), ('onealsh01', 2000), ('duncati01', 2003), ('olajuha01', 1994)}
check(len(top25 & anc) >= 3, f'el top 25 de temporadas es plausible ({len(top25 & anc)}/5 anclas)')

# Especialistas (esp/<disciplina>.json): nueve listas con anclas obvias arriba
EK = ['pts', 'trb', 'ast', 'stl', 'blk', 'x3p', 'fta', 'ts', 'orb']
ED = {}
for k in EK:
    f = ROOT / 'esp' / f'{k}.json'
    ED[k] = json.loads(f.read_text()) if f.exists() else {}
check(all(len(ED[k].get('c', [])) >= 500 and len(ED[k].get('s', [])) >= 200 for k in EK),
      'especialistas: las nueve disciplinas en esp/ con carreras y temporadas')
check(all('NaN' not in (ROOT / 'esp' / f'{k}.json').read_text() for k in EK if (ROOT / 'esp' / f'{k}.json').exists()),
      'especialistas: sin NaN en esp/')
if all(ED[k].get('c') for k in EK):
    top = lambda k, n: {r[0] for r in ED[k]['c'][:n]}
    check('curryst01' in top('x3p', 1) and top('x3p', 10) >= {'thompkl01', 'allenra02', 'hardeja01'}
          and 'olajuha01' in top('blk', 5) and 'chambwi01' in top('trb', 3) and top('ast', 5) & {'stockjo01', 'paulch01', 'johnsma02'}
          and 'jordami01' in top('pts', 3),
          'especialistas: Curry 1.º en triples con Klay, Ray Allen y Harden en el top 10; Hakeem, Wilt, Stockton/Paul y Jordan arriba')
    check(all(ED[k]['c'][i][1] < ED[k]['c'][i + 1][1] and ED[k]['c'][i][2] >= ED[k]['c'][i + 1][2]
              for k in EK for i in range(len(ED[k]['c']) - 1)),
          'especialistas: las listas van en orden de puesto y de nota')
A = (ROOT / 'app.js').read_text()
check('function renderEsp' in A and 'data-m="esp"' in (ROOT / 'head.html').read_text() and '<dt>Especialistas</dt>' in A
      and '<dt>Specialists</dt>' in A, 'especialistas: pestaña, lógica y leyenda (ES y EN)')

print('\nTop 25 de esta build:')
for i, r in enumerate(R.head(25).itertuples(), 1):
    print(f'  {i:>2}. {r.player:<28} {r.STATGOAT:6.1f}')

if fails:
    print(f'\n{len(fails)} comprobaciones fallaron. No se publica.')
    sys.exit(1)
print('\nTodo correcto.')
