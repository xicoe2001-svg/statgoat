/* ---------- descompresión columnar ---------- */
const F={}; RAW.f.forEach((k,i)=>F[k]=i);
const URL0=new URLSearchParams(location.search);   // la dirección tal como llegó (antes de reescribirla)
const PALL=RAW.d;
const get=(p,k)=>p[F[k]];
// Vista desde 1979-80: mismo índice contando solo lo jugado desde ese año.
// Quien jugó solo desde entonces conserva su ficha y cambia nota, bloques y margen;
// quien jugó antes y después trae su ficha entera recalculada (RAW.e.x).
const ERA=RAW.e||null, Y0=ERA?ERA.y0:1980;
const P80=(()=>{ if(!ERA) return null;
  const by=new Map(PALL.map(p=>[get(p,'id'),p])), x=new Map((ERA.x||[]).map(p=>[get(p,'id'),p]));
  return ERA.d.map(e=>{ const id=e[0], r=(x.get(id)||by.get(id)||[]).slice();
    ERA.f.forEach((k,i)=>{ if(k!=='id') r[F[k]]=e[i]; }); return r; }).filter(r=>r.length);
})();
let era=false, P=PALL;
// Vista 'Solo playoffs': los cuatro bloques estadísticos medidos solo en playoffs, más Títulos
// (jugadores con 500+ minutos de playoffs). Playoffs y Premios no existen en esta vista.
const POVD=RAW.po||null;
const PPO=(()=>{ if(!POVD) return null;
  const by=new Map(PALL.map(p=>[get(p,'id'),p]));
  return POVD.d.map(e=>{ const r=(by.get(e[0])||[]).slice(); if(!r.length) return null;
    POVD.f.forEach((k,i)=>{ if(k!=='id') r[F[k]]=e[i]; }); return r; }).filter(Boolean);
})();
let pov=false;
const PO_KEYS=['PROD','EFIC','IMPACTO','DEF','TITULOS'];
const inView=k=>!pov||PO_KEYS.includes(k);
// Por franquicia: cada paso de un jugador por un equipo, con solo lo hecho allí (tm/<código>.json)
const TMS=RAW.tms||{}, TFRM=RAW.tfr||{}, TC=new Map();
const LGF=RAW.lgf||[], LGM=RAW.lgm||{}, LGI=Object.fromEntries(LGF.map((k,i)=>[k,i]));   // último partido de la temporada en curso
let TEAM='', PT=null;
let INFO=null, infoPushed=false;            // página de información abierta (how/eras/src)
const loadTeam=fr=>{ if(!TC.has(fr)) TC.set(fr, fetch(`tm/${fr}.json`).then(r=>r.ok?r.json():null).then(j=>j?j.d:null).catch(()=>null)); return TC.get(fr); };
const inTeam=r=>!TEAM||(','+(sg(r,'frs')||'')+',').includes(','+TEAM+',');

/* ---------- datos de compilación ---------- */
const BI=(typeof BUILD!=='undefined'&&BUILD)?BUILD:{};
const MAXY=Math.max(...PALL.map(p=>get(p,'y1')));
const SMAX=BI.season_max||MAXY;
const seasonLabel=y=>`${y-1}-${String(y).slice(2)}`;

/* ---------- textos ES / EN ---------- */
const I18N={
es:{
  locale:'es-ES', dec:',',
  title:`STATGOAT · índice histórico NBA 1947–${SMAX}`,
  sub:'Índice compuesto de jugadores de BAA, NBA y ABA. Ninguna estadística se compara en bruto entre épocas: todo se convierte a desviaciones típicas dentro de su propia temporada. <b>El orden no lo deciden los datos, lo deciden los pesos.</b>',
  st_players:'JUGADORES', st_years:'TEMPORADAS', st_ps:'TEMPORADAS INDIVIDUALES', st_blocks:'BLOQUES PONDERABLES', st_po:'TEMPORADAS DE PLAYOFFS',
  info_h:'Qué datos existían en cada época',
  info_sub:'A cada jugador se le puntúa solo con lo que su época registró, renormalizando los pesos disponibles. No se le castiga con ceros, pero sus bloques descansan sobre menos indicadores.',
  e1m:'Puntos · Asistencias · Tiros de campo · Tiros libres', e1n:'Solo box score básico',
  e2m:'+ Rebotes', e2n:'Se empiezan a contar los rebotes',
  e3m:'+ Minutos · PER · WS/48', e3n:'Primeras métricas por minuto',
  e4m:'+ Robos · Tapones · BPM · DBPM · % de rebote', e4n:'La defensa y el impacto por posesión',
  e5m:'+ Pérdidas · USG% · TOV%', e5n:'Control del balón',
  e6m:'+ Triples', e6n:'Desde aquí, todas las métricas del índice',
  info_note:'Después llegan el +/- en pista (1996-97) y el tracking óptico (2013-14), pero el índice no los usa: es solo estadística de caja.',
  c_weights:'PESOS', c_live:'CON ESTOS PESOS',
  bonus:'Sumar bonus por estar en el top 5 histórico de una estadística (máx. 3 pts)',
  search:'Buscar jugador…', th_player:'Jugador', th_bar:'De dónde sale la puntuación', th_score:'Punt.',
  tab_players:'Jugadores', tab_seasons:'Mejores temporadas', th_season:'Temporada',
  sfilters:{all:'Todas',ring:'Con anillo',noring:'Sin anillo',mvp:'Con MVP',pre80:'Antes de 1980',from2000:'Desde 2000'},
  pos:{all:'Todas las posiciones',PG:'Bases',SG:'Escoltas',SF:'Aleros',PF:'Ala-pívots',C:'Pívots'},
  sx:{hint:'Toca un bloque para ver de dónde sale. A la derecha, los puntos que aporta con tus pesos: sumados dan la nota.',
    cols:['Métrica','Valor','z frente a su liga','Peso','Aporta'],
    m:{PROD:['Puntos','Rebotes','Asistencias','Robos','Tapones'],EFIC:['Puntos añadidos por eficiencia','Pérdidas (TOV%)'],
       IMPACTO:['WS/48','BPM'],DEF:['DBPM','DWS/48','Robo %','Tapón %','Rebote def. %']},
    zNote:'El z es cuántas desviaciones típicas está por encima (o por debajo) de la media de los jugadores cualificados de su liga ese mismo año.',
    season:(v,aba)=>`Valor de la temporada = suma de lo que aporta cada métrica${aba?', × 0,90 por ser ABA':''}: ${v}.`,
    noFmvp:'no existía hasta 1969',
    missing:'Las métricas que no se registraban ese año no cuentan: su peso se reparte entre las demás.',
    ts:v=>`Su TS% fue ${v}; los puntos añadidos son (su TS% − el de su liga) × sus intentos por partido.`,
    tov:'En pérdidas el z va con el signo cambiado: perder menos balones que su liga suma.',
    def:(t,dp)=>`El bloque de defensa es 75 % este valor y 25 % el reconocimiento defensivo de ese año: All-Defense ${t} · votos al DPOY ${dp}.`,
    defPG:(s,b,d)=>`Por partido: ${s} robos · ${b} tapones · ${d} rebotes defensivos.`,
    po:(z,e,m,l,w)=>`Nivel en estos playoffs: ${z} (contra los jugadores de esos mismos playoffs). Previsión por su liga regular de ese año: ${e}. Nivel que cuenta, más cerca del real cuanto más jugó (${m} minutos; con 600 pesarían igual el real y la previsión): ${l} (80 %). Win Shares en estos playoffs: ${w} (20 %).`,
    poNone:e=>`No jugó playoffs ese año: cuenta su previsión por la liga regular (${e}) y 0 Win Shares.`,
    ring:(sh,v,f)=>`Campeón. Generó el ${sh} de las Win Shares de su equipo en esos playoffs, así que el anillo vale ${v} (70 %). MVP de las Finales: ${f} (30 %).`,
    rNone:'No fue campeón ese año.',
    blk:v=>`Bloque: ${v}.`,
    rLive:'La temporada está en curso: aún no hay campeón, así que nadie suma aquí.',
    hintLive:'Temporada en curso: de momento solo puntúan la liga regular y la previsión de Premios, con el peso de Playoffs y Títulos repartido entre ellos. A la derecha, los puntos que aporta cada bloque con tus pesos; el primero de la temporada marca 100.',
    poWait:'Los playoffs aún no se han jugado: este bloque todavía no cuenta y su peso se reparte entre los demás.',
    rWait:'Aún no hay campeón: este bloque todavía no cuenta y su peso se reparte entre los demás.',
    poLive:e=>`Los playoffs aún no se han jugado: cuenta lo previsible por su liga regular (${e}) y 0 Win Shares.`,
    liveZ:m=>`Temporada en curso: el z se mide contra los jugadores con al menos ${m} minutos (la parte proporcional de 500).`,
    awLive:(n,w,p)=>`Lleva ${n} ${n===1?'vez':'veces'} Jugador de la semana en ${w} semanas. Proyectado al resto de la temporada (al principio se contrae, como si llevara 8 semanas más sin premio): ${p}. El bloque es el de Premios que, de 2001-02 a 2025-26, acabaron teniendo de media los jugadores con ese número de premios. Cuando haya votación del MVP se sustituye por los premios reales.`,
    aw:(m,a,s)=>`Votos al MVP: ${m} (45 %) · All-NBA: ${a} (35 %) · All-Star: ${s} (20 %).`,
    pts:n=>`${n} ${n===1?'punto':'puntos'}`,
    fin:(v,n)=>`Bloque: ${v}. Es el valor de arriba comparado con las ${n} temporadas medibles, en desviaciones típicas y con las colas comprimidas por encima de 2.`,
    finP:(v,n)=>`Bloque: ${v}. Se compara con las ${n} temporadas medibles y se lleva por percentil a la escala de los bloques estadísticos: quien no tiene nada queda en el centro de su grupo.`},
  posOne:{PG:'Base',SG:'Escolta',SF:'Alero',PF:'Ala-pívot',C:'Pívot'},posLab:'POSICIÓN',
  share:'Copiar enlace a esta vista',
  howto:'Cómo funciona',i_eras:'Épocas',i_src:'Fuentes',i_src2:'Fuentes y aviso legal',
  i_back:'← Volver a la clasificación',i_backS:'Volver a la clasificación',
  ft_src:'Datos de <a href="https://www.basketball-reference.com/" target="_blank" rel="noopener">Basketball-Reference</a>. STATGOAT no está afiliado con la NBA ni con Basketball-Reference.',
  wl_more:'¿Quieres saber cómo se calcula todo y de dónde salen los datos? Está en el botón <b>?</b> de arriba a la derecha.',
  lg_priv:'<b>Privacidad.</b> Las visitas se cuentan de forma anónima y sin cookies (GoatCounter). La web solo guarda en tu navegador que ya viste la bienvenida.',
  evoT:'EVOLUCIÓN TEMPORADA A TEMPORADA', evoNote:'Nota de cada temporada con tus pesos, en la escala de Mejores temporadas (solo temporadas de 1.000+ minutos). Toca un punto para abrir esa temporada.', evoNone:'Sin temporadas medibles.',
  trend:d=>d===999?'nuevo':d>0?`▲${d} desde ayer`:d<0?`▼${-d} desde ayer`:'= que ayer',
  allTeams:'Todos los equipos', curTeams:'Franquicias actuales', oldTeams:'Desaparecidas', teamLab:'Equipo',
  teamNote:n=>`${n}: cada jugador puntúa solo con lo que hizo en esta franquicia (sus temporadas, playoffs, anillos y premios con ella). El primero marca 100.`,
  wfab:'Pesos', wdone:'Listo', fshare:'Compartir esta ficha', fclose:'Cerrar ficha',
  goCareer:n=>`Ver la carrera de ${n}`, goYear:y=>`Ver todo ${y}`, goSeasons:'Toca una temporada para abrirla en Por temporada.',
  yEmpty:(q,y)=>`Nadie que coincida con “${q}” llegó a los minutos mínimos en ${y}.`,
  era:{all:'Toda la historia','80':'Desde 1979-80'}, eraTag:'DESDE 1979-80',
  pov:{rs:'Liga regular + playoffs',po:'Solo playoffs'},
  poNote:n=>`Solo playoffs: Producción, Eficiencia, Impacto y Defensa medidos únicamente en playoffs (sus mejores 4.000 minutos, contraídos hacia la media si jugó poco), más Títulos. ${n} jugadores con 500+ minutos de playoffs. Playoffs y Premios no cuentan en esta vista.`,
  poT:{title:'SUS PLAYOFFS, UNO A UNO',note:'Cada bloque, de 0 a 99, en ese playoff frente a los demás jugadores de esos playoffs. «Cuenta» son los minutos que entran en sus mejores 4.000, los que forman su nivel (80 % de cada bloque); el 20 % restante es lo aportado por encima de la media en todos sus playoffs. Antes de 1973-74 la defensa solo tiene Win Shares defensivas.',
    h:['Temporada','Equipo','PJ','Min','Prod.','Efic.','Imp.','Def.','Cuenta'],none:'Sin playoffs registrados.'},
  eraNote:'Solo cuenta lo jugado desde 1979-80, el primer año con línea de 3 y con todas las estadísticas registradas: temporadas, playoffs, anillos, premios y totales.',
  wl_h:'Bienvenido a STATGOAT',
  wl_1:'Un índice de los mejores jugadores de la historia de la NBA, la ABA y la BAA. Cada estadística se mide contra los rivales de su propia temporada, así que se pueden comparar épocas distintas.',
  wl_2:'El orden lo deciden los pesos: cuánto vale cada bloque (producción, defensa, títulos…). Los datos son los mismos para todos; los pesos los eliges tú.',
  wl_3:'¿Te sorprende ver a tu jugador favorito más abajo de lo que esperabas? Prueba a bajar Defensa y subir Producción o Premios, y mira cómo cambia el ranking.',
  wl_btn:'Empezar',copied:'Enlace copiado ✓',margin:'MARGEN DE PUESTO',
  marginNote:'con pesos parecidos a los de base',top1:n=>`n.º 1 en el ${n} % de las ponderaciones`,
  scount:(a,b)=>`${a} de ${b} temporadas`, smore:n=>`Ver más temporadas (${n} restantes)`,
  tag:{mvp:'MVP',dpoy:'DPOY',ring:'Anillo',fmvp:'MVP Finales',potw:'Jug. de la semana'},
  ymovers:n=>`${n} del top 10 se ${n===1?'mueve':'mueven'} 3+ puestos`,
  gp:'PJ',
  tab_year:'Por temporada', tab_yearS:'Por año', hist:'histórico', ysel:'Temporada', liveTag:'en curso',
  tab_esp:'Especialistas',
  esp:{k:{pts:'Puntos',trb:'Rebotes',ast:'Asistencias',stl:'Robos',blk:'Tapones',x3p:'Triples',fta:'Tiro libre',ts:'Eficiencia',orb:'Rebote ofensivo'},
    v:{c:'Carreras',s:'Temporadas'},
    d:{pts:'Puntos.', trb:'Rebotes. Desde 1950-51.', ast:'Asistencias.', stl:'Robos. Desde 1973-74.', blk:'Tapones. Desde 1973-74.',
       x3p:'Triples anotados y su acierto. Desde 1979-80 (ABA, 1967-68).',
       fta:'Tiros libres anotados y su acierto. El dominio mide los libres de más frente al % de la liga ese año con los mismos intentos.',
       ts:'Puntos añadidos por eficiencia (como el bloque de Eficiencia) y True Shooting.',
       orb:'Rebotes ofensivos. Desde 1973-74 (ABA, 1968-69).'},
    how:'Una nota por disciplina: 50\u00a0% dominio frente a su época, 25\u00a0% media por partido y 25\u00a0% total; en triples, tiro libre y eficiencia, 40/20/20 y 20\u00a0% acierto. Toca una fila para ver las partes. No cambia la nota del índice.',
    thr:{c:'Carrera',s:'Esa temporada'}, thn:'Nota',
    u:{pts:'pts',trb:'reb',ast:'ast',stl:'rob',blk:'tap',x3p:'triples',fta:'TL',orb:'reb of'}, pg:'/p', tot:'en total', add:'añadidos', sea:'temp.',
    p:{D:'Dominio',PG:'Por partido',TOT:'Total',AC:'Acierto'},
    pd:{c:'40 % sus 3 mejores temporadas, 40 % sus 7 mejores y 20 % el acumulado, frente a su época',s:'frente a los cualificados de esa temporada'},
    ptot:{c:'en su carrera',s:'esa temporada'},
    min:{c:{x3p:'250 triples anotados',fta:'1.200 libres anotados',ts:'4.000 tiros de campo intentados'},
         s:{x3p:'82 triples anotados',fta:'125 libres anotados',ts:'600 tiros de campo intentados'}},
    noAC:m=>`No cuenta: menos de ${m}. Su peso pasa a las demás partes.`,
    formula:'Nota',
    count:(n,car)=>`${n} ${car?'jugadores':'temporadas de 1.000+ minutos'} con el dato`,
    inList:n=>`${n} en la lista`,
    none:car=>car?'No está en esta lista: salen los 600 primeros y los 120 primeros de cada posición.':'No está en esta lista: salen las 250 primeras temporadas y las 40 primeras de cada posición.',
    fail:'No se ha podido cargar la lista. Prueba a recargar la página.',
    open:'Abrir ficha', openS:'Abrir la temporada'},
  ycount:(a,b,y)=>`${a} de ${b} jugadores de ${y}`,
  ynote:n=>`Los ${n} jugadores con 1.000+ minutos esa temporada, en la misma escala que Mejores temporadas: un 90 vale lo mismo en cualquier año.`,
  ylive:(g,m,d)=>`En curso · ${g} partidos · actualizado el ${d}. Cuentan los jugadores con ${m}+ minutos (la parte proporcional de 1.000). De momento solo puntúan la liga regular y la previsión de Premios por el Jugador de la semana; Playoffs y Títulos entran cuando se jueguen y, mientras, su peso se reparte entre los demás. El primero marca 100. Cuando acabe la temporada pasa al histórico con sus playoffs y premios reales.`,
  yfilters:{all:'Todos',ring:'Con anillo',noring:'Sin anillo',mvp:'MVP'},
  sd:{min:'MINUTOS',fg:'TIROS DE CAMPO',x3:'TRIPLES',ft:'TIROS LIBRES',ws:'WIN SHARES',adef:'ALL-DEFENSIVE',of:'of.',df:'def.',pgs:'por partido',
    tierAD:['No','1.er quinteto','2.º quinteto'],
    rs:'LIGA REGULAR',po:'PLAYOFFS',aw:'PREMIOS',none:'No jugó playoffs ese año.',noneLive:'Los playoffs aún no se han jugado.',games:'PARTIDOS',ppg:'PUNTOS',mvpv:'de los votos',anba:'ALL-NBA',as:'ALL-STAR',ring:'ANILLO',fmvp:'MVP FINALES',yes:'Sí',no:'No',
      note:n=>`Desviaciones típicas frente a las ${n} temporadas medibles desde 1951-52, con los pesos que tengas puestos.`},
  cr_h:'Fuentes y atribución',
  cr_br_h:'Basketball-Reference · temporada regular',
  cr_br:`Box score completo, métricas avanzadas, votaciones de premios, All-NBA, All-Defensivo y All-Star, 1947–${SMAX}, a través del volcado público de Sumitro Datta. La liga regular de la temporada en curso se lee directamente de Basketball-Reference cada día.`,
  cr_po_h:'Basketball-Reference · playoffs y premios',
  cr_po:`Estadísticas de playoffs de cada temporada (totales y avanzadas), campeones, Finals MVP y las votaciones de premios más recientes, descargadas directamente cada día. Playoffs hasta ${BI.playoff_max||'—'}.`,
  cr_sg_h:'Índice STATGOAT',
  cr_sg1:'La transformación es propia: z-scores intra-temporada, compresión logarítmica de colas, anillos según la aportación real en cada playoff y composición de los siete bloques.',
  cr_sg2:'La ponderación es una opinión formalizada, y por eso se puede cambiar con los pesos de la clasificación.',
  lg_attr:'<b>Atribución.</b> Los datos originales conservan sus licencias de origen. Si reutilizas este índice, cita Basketball-Reference.',
  lg_aff:'<b>Sin afiliación.</b> STATGOAT no está afiliado ni respaldado por la NBA, la NBPA ni Basketball-Reference.',
  lg_war:'<b>Sin garantía.</b> Esto es un análisis histórico bajo una ponderación concreta. No es una predicción, ni una recomendación de apuestas, ni una verdad establecida.',
  pc:{ovr:'NOTA',line:['PTS','REB','AST','ROB','TAP'],pgRS:'Por partido · liga regular',pgPO:'Por partido · playoffs',pgS:'Por partido',poLine:(g,m)=>`Playoffs: ${g} partidos · ${m} min`,ponote:'Vista «Solo playoffs»: cada bloque, de 0 a 99 (50 la media, +4,5 = 99), medido solo en playoffs frente a los jugadores con 500+ minutos de playoffs. Playoffs y Premios no cuentan en esta vista. Toca un bloque para ver dónde queda frente a todos.',mean:'media',open:'Abrir',better:x=>`mejor que el ${x}`,best:'el mejor de todos',tie:x=>`en el valor más bajo, con el ${x} de los jugadores`,tap:'Cada punto es un jugador; la línea, la media. Toca un punto para ver quién es.',
    npts:(n,y)=>y?`${mil(n)} jugadores de ${seasonLabel(y)}`:`${mil(n)} jugadores`,
    hint:'Toca un bloque para ver dónde queda frente a todos los demás.',more:'Ver el cálculo y todas las estadísticas ▼',less:'Ocultar el detalle ▲',
    note:'Cada bloque, de 0 a 99. No es un porcentaje ni una nota sobre 100: es la misma desviación del cálculo en otra escala. 50 es la media, cada desviación vale 10,9 puntos y +4,5 es 99. La nota y el puesto son los de la clasificación con tus pesos. Toca un bloque para ver dónde queda frente a todos los jugadores y a qué porcentaje supera.',
    snote:'Cada bloque, de 0 a 99, en la misma escala que la carta de los jugadores: no es un porcentaje, es la desviación (50 la media, +4,5 = 99). La nota y el puesto son los de Mejores temporadas con tus pesos. Toca un bloque para compararlo con todos los jugadores de esa temporada.',
    hon:{ring:n=>n===1?'1 anillo':n+' anillos',fmvp:n=>n+' MVP de las Finales',mvp:n=>n+' MVP',dpoy:n=>n+' DPOY',ast:n=>n+' All-Star',
      adef:(n,n1)=>`${n} ${n===1?'quinteto defensivo':'quintetos defensivos'}${n1?` (${n1} ${n1===1?'primero':'primeros'})`:''}`},
    shon:{champ:'Campeón',fmvp:'MVP de las Finales',mvp:'MVP',dpoy:'DPOY',as:'All-Star',anba:t=>'All-NBA '+({'1st':'1.º','2nd':'2.º','3rd':'3.º'}[t]||t),
      adef:t=>t===1?'1.er quinteto defensivo':'2.º quinteto defensivo'},
    seas:n=>n===1?'1 temporada':n+' temporadas'},
  blocks:{PROD:'Producción',EFIC:'Eficiencia',IMPACTO:'Impacto',DEF:'Defensa',PLAYOFFS:'Playoffs',TITULOS:'Títulos',PREMIOS:'Premios'},
  tips:{PROD:'Pts, reb, as, robos y tapones por partido en z-score de su temporada',
    EFIC:'Puntos añadidos por anotar por encima del TS% de su liga (eficiencia × volumen) y control de pérdidas',
    IMPACTO:'Win Shares por 48 minutos y Box Plus/Minus',
    DEF:'DBPM, DWS/48, %robo, %tapón, %rebote defensivo (cada uno comparado con su grupo: exteriores o interiores), All-Defensivo y DPOY',
    PLAYOFFS:'Nivel en sus mejores 4.000 minutos de playoffs frente a los demás jugadores de esos playoffs, y aportación acumulada',
    TITULOS:'Anillos según la aportación real en cada carrera al título, y Finals MVP',
    PREMIOS:'Votos al MVP, All-NBA por nivel y All-Star'},
  presets:{base:'Base',imp:'Solo impacto',notit:'Sin títulos',po2:'Playoffs ×2',def2:'Defensa ×2',reg:'Solo temp. regular',hon:'Solo palmarés'},
  filters:{all:'Todos',g400:'≥ 400 partidos',ring:'Con anillo',noring:'Sin anillo',mvp:'Con MVP',pre80:'Debut antes de 1980',active:'En activo'},
  noWeights:'sin pesos', normalized:'normalizado a 100%',
  movers:n=>`${n} cambios de 3+ puestos en el top 25`,smovers:n=>`${n} temporadas del top 25 se mueven 3+ puestos`, baseOrder:'orden base', overall:'general',
  count:(a,b)=>`${a} de ${b} jugadores`,
  more:n=>`Ver más jugadores (${n} restantes)`,
  record:'RÉCORD', partial:'DATOS PARCIALES', seasonsShort:'temp.',
  card:{career:'CARRERA',active:'ACTIVO',seasons:'temporadas',games:'PARTIDOS',minutes:'MINUTOS',perGame:'partido',
    teams:'EQUIPOS',league:'LIGA',pg:'POR PARTIDO',pts:'PUNTOS',reb:'REBOTES',ast:'ASISTENCIAS',stl:'ROBOS',blk:'TAPONES',tov:'PÉRDIDAS',tpm:'TRIPLES',top5:'TOP 5 HISTÓRICO',withBonus:'con el bonus',
    cat:{pts:'puntos',trb:'rebotes',ast:'asistencias',stl:'robos',blk:'tapones',x3p:'triples'},
    po:'PLAYOFFS',poNone:'Nunca jugó playoffs.',poRuns:'temporadas',vsReg:'vs. liga regular',poPlus:'PLUS',plusUp:'crece en playoffs',plusDown:'baja en playoffs',plusEq:'rinde igual',
    effImp:'EFICIENCIA E IMPACTO',perAvg:'media liga 15,0',wsAvg:'media 0,100',off:'of.',def:'def.',
    pct:'PORCENTAJES EN PISTA',stlP:'ROBO %',blkP:'TAPÓN %',drbP:'REB. DEF. %',orbP:'REB. OF. %',astP:'ASIST. %',
    totals:'TOTALES DE CARRERA',honors:'PALMARÉS',rings:'ANILLOS',asBest:'como mejor de su equipo',
    mvpShare:'en cuota de votos acumulada',anbaScale:'1º=5 · 2º=3 · 3º=1,5',adefScale:'1º=3 · 2º=1,5',
  lg:{title:'ÚLTIMO PARTIDO',prevT:'PARTIDO ANTERIOR',pend:(d,where)=>`Su último partido fue el <b>${d}</b> ${where}, pero Basketball-Reference aún no ha publicado la ficha; saldrá aquí en cuanto esté. Debajo, el partido anterior.`,home:'en casa',away:'fuera',vs:'vs',at:'en',w:'G',l:'P',min:'min',
    rows:{PROD:'Producción',EFIC:'Eficiencia',IMPACTO:'Impacto',DEF:'Defensa',GS:'Valoración'},pm:'+/- en pista',
    u:{pts:'pts',trb:'reb',ast:'ast',stl:'rob',blk:'tap',drb:'reb def',tov:'pérd.',fg:'TC',x3p:'T3',ft:'TL',ts:'TS'},
    gs:'Game Score',
    note:'Al lado de cada número, en pequeño, su media de la temporada: ▲ si ha hecho más, ▼ si ha hecho menos (en pérdidas, ▲ es que ha perdido menos balones). Sale de la ficha del partido en Basketball-Reference, que se lee cada día. Impacto: BPM del partido y +/- (diferencia de puntos con él en pista). No cuenta en la nota.'},
  dx:{title:'DE DÓNDE SALE LA NOTA',hint:'Toca un bloque para ver de dónde sale. A la derecha, los puntos que aporta con tus pesos.',
    base:'Punto de partida (todos los bloques en 0, la media del índice)',bonus:'Bonus por totales',total:'Nota con tus pesos',
    rankIn:(r,n)=>`n.º ${r} de ${n} en este bloque`,loading:'Cargando…',fail:'No se ha podido cargar el detalle.',
    career:(pk,pr,su,ca)=>`Carrera = 40 % media de sus 3 mejores temporadas (${pk}) + 40 % media de sus 7 mejores (${pr}) + 20 % acumulado, llevado a la misma escala (${su}) = ${ca}. Después se pasa a la escala del índice.`,
    seasonsNote:n=>`Sus ${n} temporadas computables (1.000+ minutos; antes de 1952, por partidos), ordenadas por este bloque. Las 3 primeras en negrita. Si tiene menos de 7, las que faltan cuentan como 0.`,
    value:'Valor',season:'Temp.',team:'Equipo',
    cols:{PROD:['PTS','REB','AST','ROB','TAP'],EFIC:['TS%','Pts añad.','Pérd. %'],IMPACTO:['WS/48','BPM'],DEF:['DBPM','DWS/48','Rob. %','Tap. %','Reb. d. %']},
    defX:['Rob/p','Tap/p','Reb d/p','All-Def'],tierS:['—','1.º','2.º'],allSeasons:n=>`Sus ${n} temporadas de 1.000+ minutos, de mejor a peor; en negrita, las 3 mejores.`,
    defRec:(a1,a2,dw,dv)=>`El 25 % del bloque es reconocimiento: All-Defense (${a1} en el primer equipo, ${a2} en el segundo) y votos al DPOY (${dw} ${dw===1?'ganado':'ganados'}${dv?', votado '+dv+' años':''}). El 75 %, estas estadísticas.`,
    poSum:(q,pr,fin,wp,ws)=>`Nivel en sus mejores ${wp} minutos de playoffs: ${q}. Previsión por su liga regular: ${pr}. Nivel que cuenta, más cerca del real cuanto más jugó: ${fin} (80 % del bloque). Win Shares acumuladas en playoffs: ${ws} (20 %).`,
    poCols:['Año','Equipo','PJ','MIN','PTS','REB','AST','BPM','WS','Nivel'],poMark:'En negrita, las eliminatorias que entran en sus mejores 4.000 minutos.',
    poNone:'No jugó playoffs: cuenta la previsión por su liga regular.',more:n=>`y ${n} más`,
    rCols:['Año','Equipo','% WS del equipo','Valor del anillo'],rSum:(n,c,f)=>`${n} ${n===1?'anillo':'anillos'}, que suman ${c}. MVP de las Finales: ${f}. (70 % anillos, 30 % MVP de las Finales.)`,
    rNone:'Sin anillos.',rNote:'Cada anillo vale según su parte de las Win Shares de su equipo en esos playoffs: el mejor jugador típico de un campeón vale 1,6; en la plantilla sin jugar esos playoffs, 0,05.',
    noShare:'sin jugar',fmvpLoss:y=>`MVP de las Finales sin anillo: ${y}.`,best:'mejor del equipo',
    aCols:['Año','MVP','All-NBA','All-Star'],aSum:(m,a,s)=>`Votos al MVP: ${m} (45 %) · All-NBA: ${a} (35 %) · All-Star: ${s} (20 %)`,
    aNone:'Sin premios individuales.',mvpWin:'MVP',tier:['','1.er equipo','2.º equipo','3.er equipo'],place:r=>`${r}.º`},
    strength:'FUERZA POR BLOQUE',
    strengthNote:n=>`Desviaciones típicas sobre la media de los ${n} jugadores medibles. 0 = media del grupo · +2 = mejor que el 95 % de ellos (en una campana perfecta serían el 97,7 %, pero los datos no lo son).`,
    partialNote:'<b>Datos parciales:</b> su época no registraba parte de las métricas del modelo, así que estos bloques descansan sobre menos indicadores.',
    best3:'SUS TRES MEJORES TEMPORADAS',cols:['AÑO','EQUIPO','PTS','REB','AST','PER','WS/48','BPM'],
    best3Note:'Ordenadas por un compuesto de producción, eficiencia, impacto y defensa medido en z-score de su propio año, no por puntos.'},
  footer:(s,d)=>`Datos hasta la temporada ${s}, playoffs hasta ${BI.playoff_max||'—'}. Se actualiza cada día; última vez: ${d}.`,
  gloss:n=>`<h2>Qué es exactamente cada cosa</h2>
<p class="lead">Los colores son los mismos en los iconos de los pesos y en la barra de cada jugador, así que la barra se lee directamente como el reparto de su puntuación.</p>
<h3>LOS SIETE BLOQUES</h3><dl class="gl">${glossBlocks('en la ponderación base')}</dl>
<h3>LAS MÉTRICAS QUE HAY DENTRO</h3><dl class="gl">
<dt>z-score</dt><dd>Cuántas desviaciones típicas por encima o por debajo está el jugador respecto a la media de los jugadores cualificados <b>de esa misma temporada</b>. 0 es la media de su año; +2 deja por debajo a un 96-97 % de sus contemporáneos (en una campana perfecta serían el 97,7 %; las estadísticas reales tienen más jugadores un poco por debajo de la media y pocas estrellas muy arriba). Es el mecanismo que permite comparar 1962 con ${SMAX}. Se recorta a ±4.</dd>
<dt>PER</dt><dd>Player Efficiency Rating. Resume toda la producción de caja por minuto en un número, ajustado al ritmo y calibrado para que la media de la liga sea siempre 15. No ve defensa más allá de robos y tapones. <b>No entra en la nota</b>: es casi producción por minuto y repetía lo que ya mide Producción. Se muestra solo como referencia.</dd>
<dt>TS%</dt><dd>True Shooting. Porcentaje de acierto que pone triples, dobles y tiros libres en la misma escala: <code>PTS / (2 × (TCI + 0,44 × TLI))</code>.</dd>
<dt>USG%</dt><dd>Porcentaje de las jugadas de su equipo que termina el jugador (tiro, falta recibida o pérdida) mientras está en pista. Mide cuánto ataque le pasa por las manos, no lo bien que lo resuelve.</dd>
<dt>TOV%</dt><dd>Pérdidas por cada 100 jugadas usadas. Entra en el índice con signo negativo: menos es mejor.</dd>
<dt>WS y WS/48</dt><dd>Win Shares. Reparte las victorias reales del equipo entre sus jugadores según su producción ofensiva y defensiva. WS/48 lo pasa a ritmo por 48 minutos para que no premie solo a quien juega más. La media de la liga ronda 0,100.</dd>
<dt>BPM</dt><dd>Box Plus/Minus. Puntos aportados por cada 100 posesiones por encima de un jugador medio, estimado desde el box score y corregido por el rendimiento real del equipo. 0 es medio, +5 nivel All-NBA, +10 una temporada histórica. <b>Solo desde 1974.</b></dd>
<dt>OBPM y DBPM</dt><dd>La descomposición ofensiva y defensiva del BPM. DBPM es el componente con más peso del bloque de Defensa.</dd>
<dt>VORP</dt><dd>Value Over Replacement Player. El BPM traducido a valor acumulado sobre un jugador de reemplazo (−2,0) y prorrateado a 82 partidos.</dd>
<dt>ROBO %, TAPÓN %, REB %</dt><dd>Porcentaje de posesiones rivales que termina robando, de tiros de dos rivales que tapona y de rebotes disponibles que captura, siempre mientras está en pista. Al ser porcentajes, no premian jugar más minutos.</dd>
<dt>ASIST. %</dt><dd>Porcentaje de canastas de compañeros que asiste mientras está en pista.</dd>
</dl>
<h3>CÓMO SE CALCULA LA NOTA</h3><dl class="gl">
<dt>Puntuación</dt><dd>Suma de los siete bloques por sus pesos, reescalada de 0 a 100 dentro del grupo: el primero marca 100. Si activas el bonus por totales, la escala pasa a 0-97 más hasta 3 puntos de bonus. Es una escala relativa: dice quién está por delante y por cuánto, no un valor absoluto.</dd>
<dt>Carrera</dt><dd>Cada bloque se resume como <code>40% media de las 3 mejores temporadas + 40% media de las 7 mejores + 20% acumulado</code>. Antes de sumarlo, el acumulado se pasa a la misma escala que el pico a partir de su percentil histórico, para que cada porcentaje pese exactamente lo que dice: la longevidad cuenta un 20%, no más. Si un jugador tiene menos de 3 o de 7 temporadas computables, las que le faltan cuentan como 0 (un jugador medio de la liga): tres temporadas buenas no son un prime de siete. Prioriza el rendimiento por partido: nadie sube por acumular temporadas mediocres. Solo cuentan las temporadas de 1.000+ minutos.</dd>
<dt>Puntos añadidos por eficiencia</dt><dd>Base del bloque de Eficiencia, en liga regular y en playoffs: <code>(TS% propio − TS% de su liga) × intentos</code>, o sea, cuántos puntos por partido suma un jugador por anotar mejor que la media de su liga ese año. Mide eficiencia y volumen a la vez: un pívot que tira 5 veces al 65% aporta menos que un anotador que tira 20 al 63%. Se completa con el control de pérdidas (30%).</dd>
<dt>Bloque de Playoffs</dt><dd>Cada temporada de playoffs se mide contra los demás jugadores de esos mismos playoffs: producción (25 %), eficiencia (15 %: puntos añadidos por eficiencia y pérdidas), impacto (40 %: WS/48 y BPM) y defensa (20 %: DBPM, Win Shares defensivas por 48 minutos y % de robo, tapón y rebote defensivo, comparados con su grupo, exteriores o interiores; antes de 1973-74 solo hay Win Shares defensivas). La defensa entra desde el 3-12-2026. La nota combina dos cosas: el nivel en sus mejores 4.000 minutos de playoffs (80%), igual que en liga regular cuentan las mejores temporadas, y las Win Shares acumuladas en playoffs (20%), igual que el acumulado en liga regular.</dd>
<dt>Plus de playoffs</dt><dd>Si un jugador crece o se encoge en playoffs. Cada postemporada se compara con lo que cabía esperar de su propia liga regular de ese mismo año. +0,30 es crecer mucho (Kawhi, Hakeem, LeBron); por debajo de −0,10, baja. Con pocos minutos se acerca a 0. Se muestra en la ficha pero no suma ni resta: el nivel en playoffs ya recoge lo que rindió de verdad, y contar aparte la diferencia con lo esperado restaba nota a quien hacía una gran liga regular y premiaba a quien partía de una floja.</dd>
<dt>Pocos minutos en playoffs</dt><dd>Una sola eliminatoria es una muestra pequeña. Por eso, cuantos menos minutos de playoffs tiene un jugador, más se acerca su nota a lo que predice su carrera en liga regular; con muchos minutos manda lo que hizo de verdad. Quien nunca jugó playoffs se queda en esa previsión de nivel y sin volumen acumulado.</dd>
<dt>Crédito de anillo</dt><dd>Un anillo no vale igual para todos. Cada jugador se lleva la parte de las Win Shares de su equipo en esos playoffs que generó él: el mejor jugador de un campeón suele aportar entre un 20% y un 35%; un suplente, casi nada. Sin esto, un suplente con seis anillos superaría a Jerry West. Quien estaba en la plantilla pero no jugó esos playoffs se lleva un crédito mínimo; quien fue traspasado antes, ninguno.</dd>
<dt>Escala de los bloques</dt><dd>Para que cada peso signifique lo que dice, todos los bloques tienen que estar en la misma escala. Los estadísticos ya lo están (z-score, con las colas comprimidas por encima de 2 desviaciones). Títulos y premios no: tres de cada cuatro jugadores tienen 0 y unos pocos se disparan, y en la cima pesaban un 34% de la nota en vez de su 25%. Por eso se pasan a la escala de la estadística a partir de su percentil: tener más anillos que nadie vale lo mismo que ser el mejor de la historia en producción, no el doble. La escala es continua: quien no tiene nada queda en el centro de su grupo y los demás suben desde ahí, así que un anillo testimonial o un solo All-Star valen casi lo mismo que nada, sin saltos de varios puntos.</dd>
<dt>Bonus por totales</dt><dd>Opcional y desactivado por defecto. Si lo activas, suma puntos a quien esté en el top 5 histórico de una estadística de carrera: puntos, rebotes, asistencias, robos, tapones o triples (NBA, ABA y BAA juntas). El 1.º se lleva 3 puntos, el 2.º 2,4, el 3.º 1,8, el 4.º 1,2 y el 5.º 0,6. Cuenta solo su mejor categoría: dos terceros puestos no valen lo mismo que un récord. No va en la nota por defecto porque compara totales en bruto entre épocas (los robos y tapones se cuentan desde 1974, los triples desde 1980 y antes las temporadas eran más cortas) y porque la longevidad ya cuenta un 20% en cada bloque. Los puestos se actualizan cada día.</dd>
<dt>Margen de puesto</dt><dd>Entre qué puestos se mueve un jugador si los pesos por defecto cambian un poco. Se sortean 2.000 combinaciones de pesos parecidas a las de base (un peso del 15 % se mueve unos ±5 puntos) y se muestra el rango donde cae su puesto en 8 de cada 10. Si los márgenes de dos jugadores se solapan, quién va delante depende de cómo se pondere, no de los datos: por ejemplo, Jordan es n.º 1 en un 79 % de las combinaciones y LeBron en un 15 %. Se calcula sobre los pesos por defecto, no sobre los que tengas puestos.</dd>
<dt>Datos parciales</dt><dd>Marca a los jugadores cuya época no registraba parte de las métricas. Se les puntúa solo con lo disponible, renormalizando los pesos presentes.</dd>
<dt>Quién entra</dt><dd>Los ${n} jugadores con al menos una temporada de 1.000+ minutos. Por debajo de eso el modelo no tiene nada que medir.</dd>
</dl>
<h3>LAS VISTAS DE LA WEB</h3><dl class="gl">
<dt>Solo playoffs</dt><dd>En la pestaña Jugadores, el selector «Liga regular + playoffs / Solo playoffs» cambia de vista. En «Solo playoffs», Producción, Eficiencia, Impacto y Defensa se miden únicamente en playoffs: cada bloque es un 80 % su nivel en sus mejores 4.000 minutos de playoffs (los mismos que el bloque Playoffs, contraídos hacia la media si jugó poco) y un 20 % lo aportado por encima de la media en todos sus playoffs. Se suma Títulos, igual que en la vista normal. Playoffs y Premios no cuentan aquí (Premios es de liga regular). Entran los jugadores con 500 minutos de playoffs o más, y no hay bonus ni margen de puesto. En la ficha, el detalle enseña cada playoff con sus bloques y los minutos que cuentan.</dd>
<dt>Especialistas</dt><dd>Un ranking por disciplina, aparte del índice: no cambia la nota de nadie. Hay nueve: puntos, rebotes, asistencias, robos, tapones, triples, tiro libre, eficiencia y rebote ofensivo. Cada una tiene una sola nota en desviaciones hecha con varias partes. <b>Dominio</b>: cada temporada se mide frente a los cualificados de su liga ese año, igual que el índice (tope de ±4 y descuento del 10 % a la ABA), y en carrera cuenta la misma regla que los bloques (40 % la media de sus 3 mejores temporadas de 1.000+ minutos, 40 % la de sus 7 mejores y 20 % el acumulado). <b>Por partido</b> y <b>Total</b>: la media y el acumulado en bruto. <b>Acierto</b> (solo en triples, tiro libre y eficiencia): el % en bruto, con un mínimo (en carrera, 250 triples, 1.200 libres o 4.000 tiros de campo intentados; en una temporada de 82 partidos, 82 triples, 125 libres o 600 tiros); por debajo no cuenta y su peso pasa a las demás partes. Las partes en bruto se pasan a desviaciones por percentil, como el acumulado del índice, para que un total enorme no se coma el resto; luego se suman con sus pesos y el resultado se vuelve a poner en desviaciones. Pesos: 50 % dominio, 25 % por partido y 25 % total; en las de tiro, 40/20/20 y 20 % acierto. En triples el dominio mide los anotados por partido; en tiro libre, los libres de más frente al % de la liga ese año con los mismos intentos (cuántos libres tira depende de las faltas que recibe, no de cómo tira), y en eficiencia, los puntos añadidos por eficiencia del bloque de Eficiencia. Ojo: las partes en bruto favorecen a cada época en lo suyo (los rebotes de los 60, cuando se jugaba más rápido y se fallaba más; los triples de ahora, cuando se tira mucho más); el dominio lo compensa solo en parte. Robos y tapones existen desde 1973-74, el rebote ofensivo desde 1973-74 (1968-69 en la ABA), los triples desde 1979-80 (1967-68 en la ABA) y los rebotes desde 1950-51: a quien jugó antes y después solo le cuentan las temporadas con el dato, y quien jugó solo antes no aparece. No hay datos de mates. La nota usa la escala de la carta (50 la media, cada desviación unos 11 puntos). Tocando una fila se ven las partes. Se muestran los 600 primeros de cada lista y los 120 primeros de cada posición (250 y 40 en Temporadas).</dd>
<dt>Último partido</dt><dd>En la ficha de los jugadores de la temporada en curso sale su último partido: fecha, rival, resultado, minutos y sus números agrupados por bloque (Producción, Eficiencia, Impacto y Defensa), cada uno junto a su media de la temporada, más el Game Score, una valoración clásica de un solo partido. Sale de la ficha de cada partido en Basketball-Reference, que se publica nada más acabar y se lee cada día (los partidos de los últimos tres días que falten). Impacto se ve con el BPM del partido y su +/- (la diferencia de puntos con él en pista). Si una ficha no se puede leer, se recurre a comparar los totales de un día con los del anterior, y entonces no hay BPM ni +/-. Si su equipo ya ha jugado un partido cuya ficha Basketball-Reference aún no ha publicado, la web lo avisa y enseña el anterior como «Partido anterior». No cuenta en la nota.</dd>
<dt>La carta</dt><dd>Al abrir un jugador o una temporada sale primero su carta: la nota y el puesto con tus pesos, y cada bloque de 0 a 99. Esa cifra no es un porcentaje ni una nota sobre 100: es la misma desviación del cálculo en otra escala, 50 + 10,9 × desviación. La media queda en 50, +1 en 61, +2 en 72, +3 en 83, +4 en 94 y +4,5 en 99 (por debajo, −1 en 39 y −2 en 28). Ningún bloque ha pasado nunca de +4,5, así que nadie queda cortado en 99: solo el mejor de la historia en cada bloque se acerca. Cada punto de la carta pesa lo mismo en la nota, esté donde esté: subir de 83 a 94 cuenta igual que de 50 a 61, aunque arriba haya muchos menos jugadores. La carta lleva el número entero; al tocar el bloque sale con un decimal. Por eso no se usa el porcentaje, que daría 99 a casi todas las estrellas y estiraría las diferencias pequeñas de la zona media. El porcentaje real sale al tocar el bloque: +1 supera a un 86 % de los jugadores, +2 a un 95 % y +3 a un 99 %. No cambia nada del cálculo. Al tocar un bloque, un gráfico de puntos lo sitúa frente a todos los jugadores (en la carta de una temporada, frente a todos los jugadores de ese año): cada punto es un jugador y la línea discontinua es la media; encima, a qué porcentaje de ellos supera. Debajo, el botón «Ver el cálculo y todas las estadísticas» abre todo el detalle.</dd>
<dt>De dónde sale la nota</dt><dd>En la ficha de cada jugador, cada bloque se despliega: las temporadas que cuentan y sus estadísticas, el cálculo de carrera (40 % mejores 3, 40 % mejores 7, 20 % acumulado), sus playoffs eliminatoria a eliminatoria, cada anillo con su valor y los premios año a año. A la derecha de cada bloque, los puntos que aporta a su nota con los pesos que tengas puestos: el punto de partida (todos los bloques en 0) más esos aportes da su nota. En Mejores temporadas, la ficha hace lo mismo con un solo año: cada métrica con su valor, su z frente a su liga ese año, su peso y lo que aporta; los playoffs de ese año con su previsión; el anillo según su parte de las Win Shares del equipo, y los premios de esa temporada.</dd>
<dt>Evolución y tendencia</dt><dd>La ficha de cada jugador dibuja la nota de cada una de sus temporadas (las de 1.000+ minutos) con los pesos que tengas, en la escala de Mejores temporadas; cada punto abre esa temporada. En la temporada en curso, cada jugador lleva cuántos puestos ha subido o bajado desde el día anterior, con los pesos por defecto.</dd>
<dt>Mejores temporadas</dt><dd>La misma fórmula del índice aplicada a un solo año: liga regular (producción, eficiencia, impacto y defensa), los playoffs de ese año, el anillo según su aportación y los premios de esa temporada (MVP, DPOY, All-NBA, All-Star). Cada bloque se compara con todas las temporadas medibles y se pondera con los pesos que tengas puestos. Títulos y premios se pasan a la misma escala que la estadística a partir de su percentil: en un solo año casi todo son ceros, y sin esto un anillo pesaba más que la mejor temporada estadística de la historia. Solo entran temporadas desde 1951-52, cuando empiezan los minutos: antes no se pueden medir ni el impacto ni la defensa.</dd>
<dt>Por temporada</dt><dd>El mejor de cada año según el índice: todos los jugadores con 1.000+ minutos de una temporada, puntuados solo con lo de esa temporada (los mismos siete bloques que Mejores temporadas: liga regular, sus playoffs, su anillo y sus premios de ese año). La escala es la de Mejores temporadas, así que un 90 vale lo mismo en 1985 que en 2016, y cada jugador lleva su puesto histórico entre todas las temporadas medibles. También marca cuántas veces fue Jugador de la semana (desde 1979-80), que en las temporadas cerradas es solo informativo.</dd>
<dt>Temporada en curso</dt><dd>Se recalcula cada día con los números de Basketball-Reference. Los mínimos de minutos se escalan a lo jugado: para contar hace falta la parte proporcional de 1.000 minutos, y el z de cada métrica se mide contra los jugadores con la parte proporcional de 500 (con 19 partidos, 232 y 116). Cada bloque se compara con las temporadas cerradas, sin moverlas. Mientras no hay playoffs solo puntúan la liga regular y la previsión de Premios: Playoffs y Títulos entran cuando se juegan y, hasta entonces, su peso se reparte entre los demás bloques; el primero de la temporada marca 100 y no se muestra su puesto histórico. La previsión de Premios: el ritmo de Jugador de la semana se proyecta al resto de la temporada, contraído al principio (como si llevara 8 semanas más sin premio), y se convierte en el bloque de Premios que de media acabaron teniendo, de 2001-02 a 2025-26, los jugadores con ese número de premios. No entra en Mejores temporadas ni en la nota de carrera: lo hace cuando acaba la liga regular (82 partidos o empiezan los playoffs), y sus playoffs, anillo y premios reales se suman según llegan.</dd>
<dt>Por equipo</dt><dd>Al elegir un equipo, cada jugador puntúa solo con lo que hizo en esa franquicia: sus temporadas, sus playoffs, sus anillos y sus premios con ella. Kareem en los Lakers cuenta sus 14 temporadas en Los Ángeles; en los Bucks, sus 6 en Milwaukee. Si fue traspasado a mitad de temporada, cuentan sus números en cada equipo, medidos contra los mismos rivales de ese año, y una temporada cuenta para el pico si llega a 1.000 minutos con ese equipo; los premios de esa temporada van al equipo con el que jugó más minutos. Las franquicias siguen la historia oficial de la NBA (los Minneapolis Lakers son los Lakers, los Sonics son los Thunder, los Bullets son los Wizards) e incluyen sus años en la ABA. Los totales, el bonus y los récords son los de la franquicia. El primero de cada equipo marca 100 y no hay margen de puesto. En Mejores temporadas y Por temporada, el equipo filtra las temporadas jugadas con él.</dd>
<dt>Desde 1979-80</dt><dd>Una segunda vista del mismo índice que cuenta solo lo jugado desde 1979-80, la primera temporada con línea de 3 en la NBA. Desde ese año existen todas las estadísticas (tapones, robos, BPM, triples), así que a todos los jugadores se les mide con las mismas métricas. Los z-scores no cambian, porque ya son por temporada: cambia qué temporadas entran en cada carrera. A quien jugó antes y después solo le cuentan sus temporadas, playoffs, anillos, premios y totales desde 1979-80 (Kareem llega con 32 años; la ABA de Dr. J queda fuera); cada anillo conserva su crédito. Quien jugó solo antes no aparece. Los bloques, la escala, el bonus y el margen de puesto se recalculan dentro de este grupo, y el mejor marca 100. En Mejores temporadas, esta vista solo filtra por año.</dd>
<dt>Posición</dt><dd>La que más minutos jugó en su carrera según Basketball-Reference (en Mejores temporadas, la de ese año). Muchos cambian con los años: LeBron sale como alero y Duncan como ala-pívot porque es donde más minutos jugaron. Es solo un filtro: no cambia la nota. Con cualquier filtro activo, la lista y el top de la derecha numeran dentro del filtro y muestran al lado el puesto general. Los jugadores de 1947 a 1951 casi no tienen posición registrada y solo aparecen con «Todas las posiciones».</dd>
<dt>Compartir</dt><dd>El botón «Copiar enlace a esta vista» copia una dirección con tus pesos, el bonus, la pestaña, los filtros y la ficha abierta: quien la abra verá exactamente lo mismo. Cada ficha tiene además su propio botón para compartirla.</dd>
</dl>
<h3>LO QUE EL ÍNDICE NO VE</h3><p class="lead">Es un índice de estadística de caja con unos pesos concretos. Estos son sus límites conocidos; si no estás de acuerdo con el resultado, cambia los pesos: para eso están.</p><dl class="gl">
<dt>El juego sin balón</dt><dd>Solo ve lo que apunta el acta: puntos, rebotes, asistencias, tiros, pérdidas. No ve el espaciado, la atracción que genera un gran tirador, los bloqueos ni el +/- en pista, que solo existe desde 1996-97. Por eso jugadores como Curry, Nash o Klay Thompson salen por debajo de lo que suele decir el consenso.</dd>
<dt>La defensa, por posición</dt><dd>DBPM, tapones y rebote defensivo pesan a favor de los interiores: comparando con todos, a igual reconocimiento defensivo (quintetos All-Defense) un pívot salía unas 0,85 desviaciones por encima. Por eso, desde el 3-12-2026, las métricas defensivas de cada jugador se comparan solo con las de su grupo esa temporada: exteriores (bases, escoltas y aleros) o interiores (ala-pívots y pívots), en liga regular y en playoffs. La ventaja baja a 0,14 desviaciones y el bloque se parece más a lo que votan los expertos. Con las cinco posiciones por separado se corregía de más; con dos grupos, no. Antes de 1952 casi no hay posición registrada y se compara con todos. Lo que la caja sigue sin ver es la defensa que no deja estadística (ayudas, cambios, defender al mejor rival).</dd>
<dt>El pico pesa mucho</dt><dd>El 40 % de cada bloque son sus tres mejores temporadas. Un jugador con pocos años brillantes puede quedar por encima de otro con una carrera larga y regular. En la vista por equipo se nota: Walton es el n.º 1 de Portland con 4 temporadas.</dd>
<dt>El contexto del equipo</dt><dd>Los anillos, los playoffs y parte de los premios dependen de los compañeros. Un gran jugador en un mal equipo suma menos en Títulos y Playoffs. Por equipo, Nash es 5.º en Phoenix pese a sus 2 MVP, e Isiah Thomas queda 2.º en Detroit detrás de Bob Lanier.</dd>
<dt>Bloques que se solapan</dt><dd>Producción, Eficiencia, Impacto y la parte estadística de Defensa salen todos del acta. Para no contar dos veces lo mismo, Impacto no usa el PER, que es casi producción por minuto. Aun así, un jugador con grandes números puntúa en más de un bloque. Si te parece demasiado, baja Impacto o Producción.</dd>
<dt>Ligas pequeñas</dt><dd>En las primeras décadas había pocos equipos. El z-score mide cuánto dominaba un jugador a sus rivales, no lo buena que era la liga; no hay forma objetiva de corregirlo.</dd>
<dt>Pocos minutos</dt><dd>Solo puntúan las temporadas de 1.000+ minutos, y en la temporada en curso la parte proporcional. Por eso en un año o en un equipo no sale la plantilla entera, y al principio de temporada los números tienen ruido.</dd>
</dl>`
},
en:{
  locale:'en-US', dec:'.',
  title:`STATGOAT · all-time NBA player index 1947–${SMAX}`,
  sub:'A composite index of BAA, NBA and ABA players. No stat is compared raw across eras: everything is converted into standard deviations within its own season. <b>The order isn’t set by the data. It’s set by the weights.</b>',
  st_players:'PLAYERS', st_years:'SEASONS', st_ps:'PLAYER-SEASONS', st_blocks:'ADJUSTABLE BLOCKS', st_po:'PLAYOFF SEASONS',
  info_h:'What data existed in each era',
  info_sub:'Each player is scored only on what his era recorded, re-weighting the blocks that exist. Nobody is punished with zeros, but some players’ blocks rest on fewer indicators.',
  e1m:'Points · Assists · Field goals · Free throws', e1n:'Basic box score only',
  e2m:'+ Rebounds', e2n:'Rebounds start being counted',
  e3m:'+ Minutes · PER · WS/48', e3n:'First per-minute metrics',
  e4m:'+ Steals · Blocks · BPM · DBPM · Rebound %', e4n:'Defense and per-possession impact',
  e5m:'+ Turnovers · USG% · TOV%', e5n:'Ball security',
  e6m:'+ Threes', e6n:'From here on, every metric in the index',
  info_note:'Later come on-court +/- (1996-97) and optical tracking (2013-14), but the index doesn’t use them: it is box-score only.',
  c_weights:'WEIGHTS', c_live:'WITH THESE WEIGHTS',
  bonus:'Add a bonus for being in the all-time top 5 of a stat (max. 3 pts)',
  search:'Search player…', th_player:'Player', th_bar:'Where the score comes from', th_score:'Score',
  tab_players:'Players', tab_seasons:'Best seasons', th_season:'Season',
  sfilters:{all:'All',ring:'Title seasons',noring:'No title',mvp:'MVP seasons',pre80:'Before 1980',from2000:'Since 2000'},
  pos:{all:'All positions',PG:'Point guards',SG:'Shooting guards',SF:'Small forwards',PF:'Power forwards',C:'Centers'},
  sx:{hint:'Tap a block to see where it comes from. On the right, the points it adds with your weights: together they make the score.',
    cols:['Metric','Value','z vs his league','Weight','Adds'],
    m:{PROD:['Points','Rebounds','Assists','Steals','Blocks'],EFIC:['Points added by efficiency','Turnovers (TOV%)'],
       IMPACTO:['WS/48','BPM'],DEF:['DBPM','DWS/48','Steal %','Block %','Def. rebound %']},
    zNote:'The z is how many standard deviations above (or below) the average of qualified players in his league that same year.',
    season:(v,aba)=>`Season value = sum of what each metric adds${aba?', × 0.90 as an ABA season':''}: ${v}.`,
    noFmvp:'didn’t exist until 1969',
    missing:'Metrics not recorded that year don’t count: their weight is spread over the rest.',
    ts:v=>`His TS% was ${v}; points added are (his TS% − his league’s) × his attempts per game.`,
    tov:'For turnovers the z has its sign flipped: losing the ball less than his league adds.',
    def:(t,dp)=>`The defense block is 75% this value and 25% defensive recognition that year: All-Defense ${t} · DPOY vote share ${dp}.`,
    defPG:(s,b,d)=>`Per game: ${s} steals · ${b} blocks · ${d} defensive rebounds.`,
    po:(z,e,m,l,w)=>`Level in these playoffs: ${z} (against the players in those same playoffs). Prediction from his regular season that year: ${e}. Level that counts, closer to the real one the more he played (${m} minutes; at 600 real and prediction weigh the same): ${l} (80%). Win Shares in these playoffs: ${w} (20%).`,
    poNone:e=>`No playoffs that year: his prediction from the regular season counts (${e}) and 0 Win Shares.`,
    ring:(sh,v,f)=>`Champion. He produced ${sh} of his team’s Win Shares in those playoffs, so the ring is worth ${v} (70%). Finals MVP: ${f} (30%).`,
    rNone:'Not a champion that year.',
    blk:v=>`Block: ${v}.`,
    rLive:'The season is in progress: there is no champion yet, so nobody adds anything here.',
    hintLive:'Season in progress: for now only the regular season and the Awards forecast score, with the weight of Playoffs and Titles spread over them. On the right, the points each block adds with your weights; the season leader scores 100.',
    poWait:'The playoffs haven’t been played yet: this block doesn’t count yet and its weight is spread over the rest.',
    rWait:'There is no champion yet: this block doesn’t count yet and its weight is spread over the rest.',
    poLive:e=>`The playoffs haven’t been played yet: what his regular season predicts counts (${e}) and 0 Win Shares.`,
    liveZ:m=>`Season in progress: the z is measured against players with at least ${m} minutes (the pro-rated share of 500).`,
    awLive:(n,w,p)=>`${n} Player of the Week ${n===1?'award':'awards'} in ${w} weeks. Projected over the rest of the season (shrunk early on, as if 8 more weeks without an award had passed): ${p}. The block is the Awards value that players finishing with that many awards had on average from 2001-02 to 2025-26. Once MVP voting exists, the real awards replace it.`,
    aw:(m,a,s)=>`MVP votes: ${m} (45%) · All-NBA: ${a} (35%) · All-Star: ${s} (20%).`,
    pts:n=>`${n} ${n===1?'point':'points'}`,
    fin:(v,n)=>`Block: ${v}. It is the value above compared with the ${n} measurable seasons, in standard deviations with the tails compressed above 2.`,
    finP:(v,n)=>`Block: ${v}. It is compared with the ${n} measurable seasons and mapped by percentile onto the scale of the stat blocks: having nothing leaves him in the middle of his group.`},
  posOne:{PG:'Point guard',SG:'Shooting guard',SF:'Small forward',PF:'Power forward',C:'Center'},posLab:'POSITION',
  share:'Copy link to this view',
  howto:'How it works',i_eras:'Eras',i_src:'Sources',i_src2:'Sources and legal',
  i_back:'← Back to the rankings',i_backS:'Back to the rankings',
  ft_src:'Data from <a href="https://www.basketball-reference.com/" target="_blank" rel="noopener">Basketball-Reference</a>. STATGOAT is not affiliated with the NBA or Basketball-Reference.',
  wl_more:'Want to know how everything is calculated and where the data comes from? It is all under the <b>?</b> button at the top right.',
  lg_priv:'<b>Privacy.</b> Visits are counted anonymously and without cookies (GoatCounter). The site only stores in your browser that you have seen the welcome card.',
  evoT:'SEASON BY SEASON', evoNote:'Each season’s score with your weights, on the Best seasons scale (only seasons with 1,000+ minutes). Tap a point to open that season.', evoNone:'No measurable seasons.',
  trend:d=>d===999?'new':d>0?`▲${d} since yesterday`:d<0?`▼${-d} since yesterday`:'= since yesterday',
  allTeams:'All teams', curTeams:'Current franchises', oldTeams:'Defunct', teamLab:'Team',
  teamNote:n=>`${n}: each player is scored only on what he did with this franchise (his seasons, playoffs, rings and awards with it). The leader scores 100.`,
  wfab:'Weights', wdone:'Done', fshare:'Share this card', fclose:'Close card',
  goCareer:n=>`See ${n}’s career`, goYear:y=>`See all of ${y}`, goSeasons:'Tap a season to open it in By season.',
  yEmpty:(q,y)=>`Nobody matching “${q}” reached the minimum minutes in ${y}.`,
  era:{all:'All history','80':'Since 1979-80'}, eraTag:'SINCE 1979-80',
  pov:{rs:'Regular season + playoffs',po:'Playoffs only'},
  poNote:n=>`Playoffs only: Production, Efficiency, Impact and Defense measured only in the playoffs (his best 4,000 minutes, shrunk towards the average if he played little), plus Titles. ${n} players with 500+ playoff minutes. Playoffs and Awards don’t count in this view.`,
  poT:{title:'HIS PLAYOFFS, ONE BY ONE',note:'Each block from 0 to 99, in that postseason against the other players in those playoffs. “Counts” is the minutes that go into his best 4,000, which make up his level (80% of each block); the remaining 20% is what he added above average over all his playoffs. Before 1973-74 defense only has Defensive Win Shares.',
    h:['Season','Team','G','Min','Prod.','Eff.','Imp.','Def.','Counts'],none:'No playoffs on record.'},
  eraNote:'Only what was played since 1979-80 counts, the first year with a 3-point line and every stat recorded: seasons, playoffs, rings, awards and totals.',
  wl_h:'Welcome to STATGOAT',
  wl_1:'An index of the best players in NBA, ABA and BAA history. Every stat is measured against the rivals of its own season, so different eras can be compared.',
  wl_2:'The order is set by the weights: how much each block counts (production, defense, titles…). The data is the same for everyone; you choose the weights.',
  wl_3:'Surprised to see your favourite player lower than expected? Try lowering Defense and raising Production or Awards, and watch the ranking change.',
  wl_btn:'Start',copied:'Link copied ✓',margin:'RANK RANGE',
  marginNote:'with weights close to the default',top1:n=>`#1 in ${n}% of weightings`,
  scount:(a,b)=>`${a} of ${b} seasons`, smore:n=>`Show more seasons (${n} left)`,
  tag:{mvp:'MVP',dpoy:'DPOY',ring:'Title',fmvp:'Finals MVP',potw:'POTW'},
  ymovers:n=>`${n} of the top 10 ${n===1?'moves':'move'} 3+ spots`,
  gp:'GP',
  tab_year:'By season', tab_yearS:'By year', hist:'all-time', ysel:'Season', liveTag:'in progress',
  tab_esp:'Specialists',
  esp:{k:{pts:'Points',trb:'Rebounds',ast:'Assists',stl:'Steals',blk:'Blocks',x3p:'Threes',fta:'Free throws',ts:'Efficiency',orb:'Off. rebounds'},
    v:{c:'Careers',s:'Seasons'},
    d:{pts:'Points.', trb:'Rebounds. Since 1950-51.', ast:'Assists.', stl:'Steals. Since 1973-74.', blk:'Blocks. Since 1973-74.',
       x3p:'Threes made and accuracy. Since 1979-80 (ABA, 1967-68).',
       fta:'Free throws made and accuracy. Dominance measures the extra free throws compared with the league’s percentage that year on the same attempts.',
       ts:'Points added by efficiency (like the Efficiency block) and True Shooting.',
       orb:'Offensive rebounds. Since 1973-74 (ABA, 1968-69).'},
    how:'One rating per discipline: 50% dominance over his era, 25% per-game average and 25% total; in threes, free throws and efficiency, 40/20/20 and 20% accuracy. Tap a row to see the parts. It doesn’t change the index score.',
    thr:{c:'Career',s:'That season'}, thn:'Rating',
    u:{pts:'pts',trb:'reb',ast:'ast',stl:'stl',blk:'blk',x3p:'3PM',fta:'FTM',orb:'oreb'}, pg:'/g', tot:'total', add:'added', sea:'seas.',
    p:{D:'Dominance',PG:'Per game',TOT:'Total',AC:'Accuracy'},
    pd:{c:'40% his 3 best seasons, 40% his 7 best and 20% the cumulative, against his era',s:'against the qualified players of that season'},
    ptot:{c:'in his career',s:'that season'},
    min:{c:{x3p:'250 threes made',fta:'1,200 free throws made',ts:'4,000 field goal attempts'},
         s:{x3p:'82 threes made',fta:'125 free throws made',ts:'600 field goal attempts'}},
    noAC:m=>`Doesn’t count: fewer than ${m}. Its weight goes to the other parts.`,
    formula:'Rating',
    count:(n,car)=>`${n} ${car?'players':'seasons of 1,000+ minutes'} with the stat`,
    inList:n=>`${n} in the list`,
    none:car=>car?'Not on this list: it shows the top 600 and the top 120 at each position.':'Not on this list: it shows the top 250 seasons and the top 40 at each position.',
    fail:'The list couldn’t be loaded. Try reloading the page.',
    open:'Open card', openS:'Open the season'},
  ycount:(a,b,y)=>`${a} of ${b} players in ${y}`,
  ynote:n=>`The ${n} players with 1,000+ minutes that season, on the same scale as Best seasons: a 90 means the same in any year.`,
  ylive:(g,m,d)=>`In progress · ${g} games · updated ${d}. Players with ${m}+ minutes count (the pro-rated share of 1,000). For now only the regular season and the Awards forecast from Player of the Week score; Playoffs and Titles come in once they are played and, meanwhile, their weight is spread over the rest. The leader scores 100. When the season ends it moves into history with its real playoffs and awards.`,
  yfilters:{all:'All',ring:'Champions',noring:'No title',mvp:'MVP'},
  sd:{min:'MINUTES',fg:'FIELD GOALS',x3:'3-POINTERS',ft:'FREE THROWS',ws:'WIN SHARES',adef:'ALL-DEFENSIVE',of:'off.',df:'def.',pgs:'per game',
    tierAD:['No','1st team','2nd team'],
    rs:'REGULAR SEASON',po:'PLAYOFFS',aw:'AWARDS',none:'No playoffs that year.',noneLive:'The playoffs haven’t been played yet.',games:'GAMES',ppg:'POINTS',mvpv:'vote share',anba:'ALL-NBA',as:'ALL-STAR',ring:'TITLE',fmvp:'FINALS MVP',yes:'Yes',no:'No',
      note:n=>`Standard deviations against the ${n} measurable seasons since 1951-52, with the weights you have set.`},
  cr_h:'Sources and attribution',
  cr_br_h:'Basketball-Reference · regular season',
  cr_br:`Full box score, advanced metrics, award voting, All-NBA, All-Defensive and All-Star selections, 1947–${SMAX}, through Sumitro Datta’s public data dump. The current regular season is read straight from Basketball-Reference every day.`,
  cr_po_h:'Basketball-Reference · playoffs and awards',
  cr_po:`Playoff stats for every season (totals and advanced), champions, Finals MVPs and the latest award voting, downloaded directly every day. Playoffs through ${BI.playoff_max||'—'}.`,
  cr_sg_h:'STATGOAT index',
  cr_sg1:'The transformation is our own: within-season z-scores, logarithmic tail compression, rings weighted by real contribution in each playoff run and the composition of the seven blocks.',
  cr_sg2:'The weighting is a formalized opinion, which is why you can change it with the weights on the rankings page.',
  lg_attr:'<b>Attribution.</b> The original data keeps its source licenses. If you reuse this index, credit Basketball-Reference.',
  lg_aff:'<b>No affiliation.</b> STATGOAT is not affiliated with or endorsed by the NBA, the NBPA or Basketball-Reference.',
  lg_war:'<b>No warranty.</b> This is a historical analysis under one specific weighting. It is not a prediction, betting advice or settled truth.',
  pc:{ovr:'SCORE',line:['PTS','REB','AST','STL','BLK'],pgRS:'Per game · regular season',pgPO:'Per game · playoffs',pgS:'Per game',poLine:(g,m)=>`Playoffs: ${g} games · ${m} min`,ponote:'“Playoffs only” view: each block from 0 to 99 (50 the average, +4.5 = 99), measured only in the playoffs against players with 500+ playoff minutes. Playoffs and Awards don’t count in this view. Tap a block to see where he stands against everyone.',mean:'average',open:'Open',better:x=>`better than ${x}`,best:'the best of all',tie:x=>`at the lowest value, along with ${x} of players`,tap:'Each dot is a player; the line is the average. Tap a dot to see who it is.',
    npts:(n,y)=>y?`${mil(n)} players in ${seasonLabel(y)}`:`${mil(n)} players`,
    hint:'Tap a block to see where he stands against everyone else.',more:'See the calculation and all the stats ▼',less:'Hide the details ▲',
    note:'Each block from 0 to 99. It is not a percentage or a score out of 100: it is the same standard deviation used in the calculation, on another scale. 50 is the average, each deviation is worth 10.9 points and +4.5 is 99. Score and rank are the rankings’ ones with your weights. Tap a block to see where he stands against every player and what share he beats.',
    snote:'Each block from 0 to 99, on the same scale as the player cards: not a percentage but the standard deviation (50 the average, +4.5 = 99). Score and rank are the Best seasons ones with your weights. Tap a block to compare it with every player that season.',
    hon:{ring:n=>n===1?'1 ring':n+' rings',fmvp:n=>n+' Finals MVP',mvp:n=>n+' MVP',dpoy:n=>n+' DPOY',ast:n=>n+' All-Star',
      adef:(n,n1)=>`${n}× All-Defensive${n1?` (${n1} first team)`:''}`},
    shon:{champ:'Champion',fmvp:'Finals MVP',mvp:'MVP',dpoy:'DPOY',as:'All-Star',anba:t=>'All-NBA '+t,
      adef:t=>t===1?'All-Defensive 1st Team':'All-Defensive 2nd Team'},
    seas:n=>n===1?'1 season':n+' seasons'},
  blocks:{PROD:'Production',EFIC:'Efficiency',IMPACTO:'Impact',DEF:'Defense',PLAYOFFS:'Playoffs',TITULOS:'Titles',PREMIOS:'Awards'},
  tips:{PROD:'Points, rebounds, assists, steals and blocks per game, as a z-score within their season',
    EFIC:'Points added by scoring above his league’s True Shooting (efficiency × volume), plus ball security',
    IMPACTO:'Win Shares per 48 minutes and Box Plus/Minus',
    DEF:'DBPM, DWS/48, steal %, block %, defensive rebound % (each compared within his group: perimeter or interior players), All-Defensive teams and DPOY votes',
    PLAYOFFS:'Level over his best 4,000 playoff minutes against the other players in those playoffs, and total contribution',
    TITULOS:'Rings weighted by real contribution to each title run, plus Finals MVPs',
    PREMIOS:'MVP votes, All-NBA selections by tier and All-Star nods'},
  presets:{base:'Default',imp:'Impact only',notit:'No titles',po2:'Playoffs ×2',def2:'Defense ×2',reg:'Regular season only',hon:'Honors only'},
  filters:{all:'All',g400:'≥ 400 games',ring:'Champions',noring:'No ring',mvp:'MVP winners',pre80:'Debut before 1980',active:'Active'},
  noWeights:'no weights', normalized:'normalized to 100%',
  movers:n=>`${n} moves of 3+ spots in the top 25`,smovers:n=>`${n} seasons in the top 25 move 3+ spots`, baseOrder:'default order', overall:'overall',
  count:(a,b)=>`${a} of ${b} players`,
  more:n=>`Show more players (${n} left)`,
  record:'RECORD', partial:'PARTIAL DATA', seasonsShort:'seasons',
  card:{career:'CAREER',active:'ACTIVE',seasons:'seasons',games:'GAMES',minutes:'MINUTES',perGame:'game',
    teams:'TEAMS',league:'LEAGUE',pg:'PER GAME',pts:'POINTS',reb:'REBOUNDS',ast:'ASSISTS',stl:'STEALS',blk:'BLOCKS',tov:'TURNOVERS',tpm:'3-POINTERS',top5:'ALL-TIME TOP 5',withBonus:'with the bonus',
    cat:{pts:'points',trb:'rebounds',ast:'assists',stl:'steals',blk:'blocks',x3p:'threes'},
    po:'PLAYOFFS',poNone:'Never played in the playoffs.',poRuns:'seasons',vsReg:'vs. regular season',poPlus:'PLUS',plusUp:'rises in the playoffs',plusDown:'drops in the playoffs',plusEq:'holds steady',
    effImp:'EFFICIENCY & IMPACT',perAvg:'league avg 15.0',wsAvg:'avg 0.100',off:'off.',def:'def.',
    pct:'ON-COURT PERCENTAGES',stlP:'STEAL %',blkP:'BLOCK %',drbP:'DEF. REB. %',orbP:'OFF. REB. %',astP:'ASSIST %',
    totals:'CAREER TOTALS',honors:'HONORS',rings:'RINGS',asBest:'as his team’s best player',
    mvpShare:'cumulative vote share',anbaScale:'1st=5 · 2nd=3 · 3rd=1.5',adefScale:'1st=3 · 2nd=1.5',
  lg:{title:'LAST GAME',prevT:'PREVIOUS GAME',pend:(d,where)=>`His last game was on <b>${d}</b> ${where}, but Basketball-Reference hasn’t published the box score yet; it will show up here as soon as it does. Below, the previous game.`,home:'home',away:'away',vs:'vs',at:'at',w:'W',l:'L',min:'min',
    rows:{PROD:'Production',EFIC:'Efficiency',IMPACTO:'Impact',DEF:'Defense',GS:'Rating'},pm:'on-court +/-',
    u:{pts:'pts',trb:'reb',ast:'ast',stl:'stl',blk:'blk',drb:'def reb',tov:'tov',fg:'FG',x3p:'3P',ft:'FT',ts:'TS'},
    gs:'Game Score',
    note:'Next to each number, in small type, his season average: ▲ if he did more, ▼ if he did less (for turnovers, ▲ means fewer). It comes from the game’s box score on Basketball-Reference, read every day. Impact: the game’s BPM and +/- (point difference with him on the court). It doesn’t count towards the score.'},
  dx:{title:'WHERE THE SCORE COMES FROM',hint:'Tap a block to see where it comes from. On the right, the points it adds with your weights.',
    base:'Starting point (every block at 0, the index average)',bonus:'Totals bonus',total:'Score with your weights',
    rankIn:(r,n)=>`#${r} of ${n} in this block`,loading:'Loading…',fail:'Couldn’t load the detail.',
    career:(pk,pr,su,ca)=>`Career = 40% average of his 3 best seasons (${pk}) + 40% average of his 7 best (${pr}) + 20% cumulative, put on the same scale (${su}) = ${ca}. Then it’s put on the index scale.`,
    seasonsNote:n=>`His ${n} countable seasons (1,000+ minutes; before 1952, by games), sorted by this block. Top 3 in bold. If he has fewer than 7, the missing ones count as 0.`,
    value:'Value',season:'Season',team:'Team',
    cols:{PROD:['PTS','REB','AST','STL','BLK'],EFIC:['TS%','Pts added','TOV%'],IMPACTO:['WS/48','BPM'],DEF:['DBPM','DWS/48','STL%','BLK%','DRB%']},
    defX:['STL/g','BLK/g','DRB/g','All-Def'],tierS:['—','1st','2nd'],allSeasons:n=>`His ${n} seasons of 1,000+ minutes, best to worst; the top 3 in bold.`,
    defRec:(a1,a2,dw,dv)=>`25% of the block is recognition: All-Defense (${a1} first team, ${a2} second team) and DPOY votes (${dw} won${dv?', received votes in '+dv+' seasons':''}). The other 75%, these stats.`,
    poSum:(q,pr,fin,wp,ws)=>`Level over his best ${wp} playoff minutes: ${q}. Prediction from his regular season: ${pr}. Level that counts, closer to the real one the more he played: ${fin} (80% of the block). Total playoff Win Shares: ${ws} (20%).`,
    poCols:['Year','Team','G','MIN','PTS','REB','AST','BPM','WS','Level'],poMark:'In bold, the runs that make up his best 4,000 minutes.',
    poNone:'No playoff games: his regular-season prediction counts.',more:n=>`and ${n} more`,
    rCols:['Year','Team','Share of team WS','Ring value'],rSum:(n,c,f)=>`${n} ${n===1?'ring':'rings'}, adding up to ${c}. Finals MVP: ${f}. (70% rings, 30% Finals MVP.)`,
    rNone:'No rings.',rNote:'Each ring is worth his share of his team’s Win Shares in those playoffs: the typical best player on a champion is worth 1.6; on the roster without playing those playoffs, 0.05.',
    noShare:'didn’t play',fmvpLoss:y=>`Finals MVP without the ring: ${y}.`,best:'best on the team',
    aCols:['Year','MVP','All-NBA','All-Star'],aSum:(m,a,s)=>`MVP votes: ${m} (45%) · All-NBA: ${a} (35%) · All-Star: ${s} (20%)`,
    aNone:'No individual awards.',mvpWin:'MVP',tier:['','1st team','2nd team','3rd team'],place:r=>ord(r)},
    strength:'STRENGTH BY BLOCK',
    strengthNote:n=>`Standard deviations above the average of the ${n} measurable players. 0 = group average · +2 = better than 95% of them (a perfect bell curve would give 97.7%, but the data isn’t one).`,
    partialNote:'<b>Partial data:</b> his era didn’t record some of the model’s metrics, so these blocks rest on fewer indicators.',
    best3:'HIS THREE BEST SEASONS',cols:['YEAR','TEAM','PTS','REB','AST','PER','WS/48','BPM'],
    best3Note:'Ranked by a composite of production, efficiency, impact and defense measured as a z-score within his own year, not by points.'},
  footer:(s,d)=>`Data through the ${s} season, playoffs through ${BI.playoff_max||'—'}. Updated every day; last update: ${d}.`,
  gloss:n=>`<h2>What everything means</h2>
<p class="lead">The colors match the icons next to the weights and each player’s bar, so the bar reads directly as the breakdown of his score.</p>
<h3>THE SEVEN BLOCKS</h3><dl class="gl">${glossBlocks('in the default weighting')}</dl>
<h3>THE METRICS INSIDE</h3><dl class="gl">
<dt>z-score</dt><dd>How many standard deviations above or below the average of qualified players <b>from that same season</b> a player is. 0 is the average of his year; +2 beats about 96-97% of his peers (a perfect bell curve would give 97.7%; real stats have many players a little below average and a few stars far above). This is what makes 1962 comparable with ${SMAX}. Capped at ±4.</dd>
<dt>PER</dt><dd>Player Efficiency Rating. Sums up all box-score production per minute in one number, pace-adjusted and calibrated so the league average is always 15. It sees no defense beyond steals and blocks. <b>It doesn’t count towards the score</b>: it is almost production per minute and repeated what Production already measures. It is shown for reference only.</dd>
<dt>TS%</dt><dd>True Shooting. A shooting percentage that puts threes, twos and free throws on the same scale: <code>PTS / (2 × (FGA + 0.44 × FTA))</code>.</dd>
<dt>USG%</dt><dd>Share of his team’s plays a player finishes (shot, drawn foul or turnover) while on the floor. It measures how much offense runs through him, not how well he finishes it.</dd>
<dt>TOV%</dt><dd>Turnovers per 100 plays used. It enters the index with a negative sign: lower is better.</dd>
<dt>WS and WS/48</dt><dd>Win Shares. Splits the team’s actual wins among its players according to their offensive and defensive output. WS/48 turns it into a per-48-minute rate so it doesn’t just reward whoever plays the most. The league average is around 0.100.</dd>
<dt>BPM</dt><dd>Box Plus/Minus. Points contributed per 100 possessions above an average player, estimated from the box score and adjusted to the team’s real performance. 0 is average, +5 is All-NBA level, +10 is a historic season. <b>Only since 1974.</b></dd>
<dt>OBPM and DBPM</dt><dd>The offensive and defensive split of BPM. DBPM is the heaviest component of the Defense block.</dd>
<dt>VORP</dt><dd>Value Over Replacement Player. BPM turned into cumulative value over a replacement-level player (−2.0), prorated to 82 games.</dd>
<dt>STEAL %, BLOCK %, REB %</dt><dd>Share of opponent possessions he ends with a steal, of opponent two-point shots he blocks and of available rebounds he grabs, always while on the floor. As percentages, they don’t reward playing more minutes.</dd>
<dt>ASSIST %</dt><dd>Share of teammates’ baskets he assists while on the floor.</dd>
</dl>
<h3>HOW THE SCORE IS CALCULATED</h3><dl class="gl">
<dt>Score</dt><dd>The sum of the seven blocks times their weights, rescaled from 0 to 100 within the group: the leader scores 100. If you switch on the totals bonus, the scale becomes 0-97 plus up to 3 bonus points. It’s a relative scale: it tells you who’s ahead and by how much, not an absolute value.</dd>
<dt>Career</dt><dd>Each block is summarized as <code>40% average of the 3 best seasons + 40% average of the 7 best + 20% cumulative</code>. Before it’s added, the cumulative part is converted to the same scale as the peak through its all-time percentile, so each percentage weighs exactly what it says: longevity counts for 20%, no more. If a player has fewer than 3 or 7 qualifying seasons, the missing ones count as 0 (a league-average player): three good seasons are not a seven-year prime. Per-game performance comes first: nobody climbs by piling up mediocre seasons. Only seasons with 1,000+ minutes count.</dd>
<dt>Points added by efficiency</dt><dd>The core of the Efficiency block, in the regular season and the playoffs: <code>(his TS% − his league’s TS%) × attempts</code>, i.e. how many points per game a player adds by scoring better than his league’s average that year. It captures efficiency and volume together: a center shooting 5 times at 65% adds less than a scorer shooting 20 times at 63%. Ball security (30%) completes the block.</dd>
<dt>Playoffs block</dt><dd>Each postseason is measured against the other players in those same playoffs: production (25%), efficiency (15%: points added by efficiency and turnovers), impact (40%: WS/48 and BPM) and defense (20%: DBPM, Defensive Win Shares per 48 minutes and steal, block and defensive rebound %, compared within his group, perimeter or interior; before 1973-74 only Defensive Win Shares exist). Defense was added on 3 Dec 2026. The mark combines two things: level over his best 4,000 playoff minutes (80%), just as the regular season counts his best seasons, and total playoff Win Shares (20%), just like the regular-season cumulative part.</dd>
<dt>Playoff plus</dt><dd>Whether a player rises or shrinks in the playoffs. Each postseason is compared with what his own regular season that same year predicted. +0.30 means rising a lot (Kawhi, Hakeem, LeBron); below −0.10, he drops. With few minutes it stays near 0. It’s shown on the player card but doesn’t add or subtract: playoff level already reflects what he really did, and counting the gap to expectations on top of it took points away from players with a great regular season and rewarded those starting from a weak one.</dd>
<dt>Few playoff minutes</dt><dd>A single series is a small sample. So the fewer playoff minutes a player has, the closer his mark sits to what his regular-season career predicts; with plenty of minutes, what he actually did takes over. Players who never reached the playoffs stay at that predicted level, with no accumulated volume.</dd>
<dt>Ring credit</dt><dd>Not every ring is worth the same. Each player gets the share of his team’s Win Shares in that postseason that he produced: a champion’s best player usually accounts for 20% to 35%; a bench player, almost nothing. Without this, a bench player with six rings would outrank Jerry West. A player on the roster who didn’t play in those playoffs gets a minimal credit; one traded away earlier, none.</dd>
<dt>Block scale</dt><dd>For each weight to mean what it says, every block has to be on the same scale. The statistical blocks already are (z-scores, with the tails compressed above 2 standard deviations). Titles and awards aren’t: three in four players have 0 and a few shoot off the chart, so at the top they made up 34% of the score instead of their 25%. That’s why they’re put on the stats scale through their percentile: having more rings than anyone is worth the same as being the best ever in production, not twice as much. The scale is continuous: players with nothing sit in the middle of their group and everyone else climbs from there, so a token ring or a single All-Star selection is worth almost the same as nothing, with no jumps of several points.</dd>
<dt>Totals bonus</dt><dd>Optional and off by default. If you switch it on, it adds points for anyone in the all-time top 5 of a career stat: points, rebounds, assists, steals, blocks or threes (NBA, ABA and BAA combined). 1st place gets 3 points, 2nd 2.4, 3rd 1.8, 4th 1.2 and 5th 0.6. Only his best category counts: two third places aren’t worth a record. It isn’t in the default score because it compares raw totals across eras (steals and blocks have been counted since 1974, threes since 1980, and seasons used to be shorter) and because longevity already counts for 20% in every block. Rankings update every day.</dd>
<dt>Rank range</dt><dd>The ranks a player moves between if the default weights change a little. 2,000 weight combinations close to the default are drawn (a 15% weight moves about ±5 points) and the range shown is where his rank falls in 8 out of 10. If two players’ ranges overlap, who comes first depends on how you weigh things, not on the data: for example, Jordan is #1 in 79% of the combinations and LeBron in 15%. It’s computed on the default weights, not on the ones you’ve set.</dd>
<dt>Partial data</dt><dd>Flags players whose era didn’t record some of the metrics. They’re scored only on what exists, re-weighting the blocks that are available.</dd>
<dt>Who’s included</dt><dd>The ${n} players with at least one season of 1,000+ minutes. Below that, the model has nothing to measure.</dd>
</dl>
<h3>THE VIEWS ON THE SITE</h3><dl class="gl">
<dt>Playoffs only</dt><dd>On the Players tab, the “Regular season + playoffs / Playoffs only” switch changes the view. In “Playoffs only”, Production, Efficiency, Impact and Defense are measured only in the playoffs: each block is 80% his level over his best 4,000 playoff minutes (the same ones as the Playoffs block, shrunk towards the average if he played little) and 20% what he added above average over all his playoffs. Titles are added, as in the normal view. Playoffs and Awards don’t count here (Awards are regular-season). Players with 500+ playoff minutes are included, and there is no bonus or rank range. On the card, the details show each postseason with its blocks and the minutes that count.</dd>
<dt>Specialists</dt><dd>One ranking per discipline, separate from the index: it doesn’t change anyone’s score. There are nine: points, rebounds, assists, steals, blocks, threes, free throws, efficiency and offensive rebounds. Each has a single rating in standard deviations built from several parts. <b>Dominance</b>: each season is measured against the qualified players of his league that year, just like the index (±4 ceiling and a 10% ABA discount), and the career uses the same rule as the blocks (40% the average of his 3 best seasons of 1,000+ minutes, 40% that of his 7 best and 20% the cumulative). <b>Per game</b> and <b>Total</b>: the raw average and the raw cumulative. <b>Accuracy</b> (threes, free throws and efficiency only): the raw percentage, with a minimum (in a career, 250 threes, 1,200 free throws or 4,000 field goal attempts; in an 82-game season, 82 threes, 125 free throws or 600 field goal attempts); below it, it doesn’t count and its weight goes to the other parts. The raw parts are turned into standard deviations by percentile, like the index’s cumulative, so that a huge total doesn’t swallow the rest; then they are added with their weights and the result is put back into standard deviations. Weights: 50% dominance, 25% per game and 25% total; in the shooting ones, 40/20/20 and 20% accuracy. In threes, dominance measures threes made per game; in free throws, the extra free throws compared with the league’s percentage that year on the same attempts (how many free throws he takes depends on the fouls he draws, not on how he shoots), and in efficiency, the points added by efficiency from the Efficiency block. Note: the raw parts favor each era in its own thing (rebounds in the 60s, when the game was faster and more shots were missed; threes today, when far more are taken); dominance only partly offsets it. Steals and blocks exist since 1973-74, offensive rebounds since 1973-74 (1968-69 in the ABA), threes since 1979-80 (1967-68 in the ABA) and rebounds since 1950-51: for someone who played before and after, only the seasons with the stat count, and whoever played only earlier doesn’t appear. There is no dunk data. The rating uses the card’s scale (50 the average, each deviation about 11 points). Tap a row to see the parts. The top 600 of each list are shown, plus the top 120 at each position (250 and 40 in Seasons).</dd>
<dt>Last game</dt><dd>The card of every current-season player shows his last game: date, opponent, result, minutes and his numbers grouped by block (Production, Efficiency, Impact and Defense), each next to his season average, plus the Game Score, a classic single-game rating. It comes from each game’s box score on Basketball-Reference, published right after the game and read every day (any games from the last three days still missing). Impact shows the game’s BPM and his +/- (the point difference with him on the court). If a box score can’t be read, it falls back to comparing one day’s totals with the previous one, and then there is no BPM or +/-. If his team has already played a game whose box score Basketball-Reference hasn’t published yet, the site says so and shows the earlier one as “Previous game”. It doesn’t count towards the score.</dd>
<dt>The card</dt><dd>When you open a player or a season, his card comes first: score and rank with your weights, and each block from 0 to 99. That number is not a percentage or a score out of 100: it is the same standard deviation used in the calculation, on another scale, 50 + 10.9 × deviation. The average sits at 50, +1 at 61, +2 at 72, +3 at 83, +4 at 94 and +4.5 at 99 (below, −1 at 39 and −2 at 28). No block has ever gone beyond +4.5, so nobody gets cut off at 99: only the best in history in each block gets close. Every point on the card weighs the same in the score wherever it is: going from 83 to 94 counts as much as from 50 to 61, even though far fewer players are up there. The card shows whole numbers; tapping the block shows one decimal. That is why it doesn’t use percentages, which would give almost every star a 99 and stretch the small differences in the middle. The real percentage appears when you tap the block: +1 beats about 86% of players, +2 95% and +3 99%. It changes nothing in the calculation. Tapping a block opens a dot chart that places him against every player (on a season card, against every player that year): each dot is a player and the dashed line is the average; above it, the share of them he beats. Below it, the button “See the calculation and all the stats” opens every detail.</dd>
<dt>Where the score comes from</dt><dd>On each player card, every block expands: the seasons that count and their stats, the career calculation (40% best 3, 40% best 7, 20% cumulative), his playoff runs one by one, every ring with its value and his awards year by year. Next to each block, the points it adds to his score with your current weights: the starting point (every block at 0) plus those points makes his score. In Best seasons, the card does the same for a single year: each metric with its value, its z against his league that year, its weight and what it adds; that year’s playoffs with their prediction; the ring by his share of the team’s Win Shares, and that season’s awards.</dd>
<dt>Evolution and trend</dt><dd>Each player’s card plots the score of every one of his seasons (those with 1,000+ minutes) with your weights, on the Best seasons scale; each point opens that season. In the current season, each player shows how many spots he has moved since the previous day, with the default weights.</dd>
<dt>Best seasons</dt><dd>The index formula applied to a single year: regular season (production, efficiency, impact and defense), that year’s playoffs, the ring weighted by contribution and that season’s awards (MVP, DPOY, All-NBA, All-Star). Each block is compared with every measurable season and weighted with the weights you have set. Titles and awards are put on the same scale as the stats through their percentile: in a single year almost everything is zero, and without this a ring outweighed the best statistical season ever. Only seasons from 1951-52 on are included, when minutes start being recorded: before that, impact and defense can’t be measured.</dd>
<dt>By season</dt><dd>The best player of each year according to the index: every player with 1,000+ minutes in a season, scored only on that season (the same seven blocks as Best seasons: regular season, his playoffs, his ring and his awards that year). The scale is the Best seasons one, so a 90 means the same in 1985 as in 2016, and each player carries his all-time rank among every measurable season. It also shows how many times he was Player of the Week (since 1979-80), which is informational only for finished seasons.</dd>
<dt>Current season</dt><dd>Recalculated every day with Basketball-Reference’s numbers. Minute minimums scale with games played: to count, a player needs the pro-rated share of 1,000 minutes, and each metric’s z is measured against players with the pro-rated share of 500 (after 19 games, 232 and 116). Each block is compared with the finished seasons without moving them. Until the playoffs only the regular season and the Awards forecast score: Playoffs and Titles come in once they are played and, until then, their weight is spread over the other blocks; the season leader scores 100 and no all-time rank is shown. The Awards forecast: the Player of the Week pace is projected over the rest of the season, shrunk early on (as if 8 more award-less weeks had passed), and turned into the Awards value that players finishing with that many awards had on average from 2001-02 to 2025-26. It doesn’t enter Best seasons or career scores until the regular season ends (82 games or the playoffs start); its real playoffs, ring and awards are added as they arrive.</dd>
<dt>By team</dt><dd>When you pick a team, each player is scored only on what he did with that franchise: his seasons, playoffs, rings and awards with it. Kareem with the Lakers counts his 14 seasons in Los Angeles; with the Bucks, his 6 in Milwaukee. If he was traded mid-season, his numbers with each team count, measured against the same rivals that year, and a season counts for the peak if he reached 1,000 minutes with that team; that season’s awards go to the team he played the most minutes for. Franchises follow official NBA history (the Minneapolis Lakers are the Lakers, the Sonics are the Thunder, the Bullets are the Wizards) and include their ABA years. Totals, bonus and records are franchise ones. Each team’s leader scores 100 and there is no rank range. In Best seasons and By season, the team filters the seasons played with it.</dd>
<dt>Since 1979-80</dt><dd>A second view of the same index that counts only what was played since 1979-80, the NBA’s first season with a 3-point line. From that year every stat exists (blocks, steals, BPM, threes), so every player is measured with the same metrics. The z-scores don’t change, since they are already per season: what changes is which seasons go into each career. For players who played before and after, only their seasons, playoffs, rings, awards and totals since 1979-80 count (Kareem arrives at 32; Dr. J’s ABA years are left out); each ring keeps its credit. Players who only played before don’t appear. The blocks, the scale, the bonus and the rank range are recalculated within this group, and the best player scores 100. In Best seasons, this view only filters by year.</dd>
<dt>Position</dt><dd>The one he played the most minutes at in his career, according to Basketball-Reference (in Best seasons, the one from that year). Many players change over the years: LeBron is listed as a small forward and Duncan as a power forward because that’s where they played the most minutes. It’s only a filter: it doesn’t change the score. With any filter on, the list and the top on the right are numbered within the filter and show the overall rank next to it. Players from 1947 to 1951 mostly have no recorded position and only show up under “All positions”.</dd>
<dt>Sharing</dt><dd>The “Copy link to this view” button copies an address with your weights, the bonus, the tab, the filters and the open player card: whoever opens it sees exactly the same. Each card also has its own share button.</dd>
</dl>
<h3>WHAT THE INDEX DOESN’T SEE</h3><p class="lead">This is a box-score index with a specific set of weights. These are its known limits; if you disagree with a result, change the weights: that’s what they’re for.</p><dl class="gl">
<dt>Off-ball play</dt><dd>It only sees what the box score records: points, rebounds, assists, shots, turnovers. It doesn’t see spacing, the gravity of a great shooter, screens or on-court +/-, which only exists from 1996-97. That’s why players like Curry, Nash or Klay Thompson come out below the usual consensus.</dd>
<dt>Defense, by position</dt><dd>DBPM, blocks and defensive rebounding lean towards big men: compared with everyone, with the same defensive recognition (All-Defense teams) a center came out about 0.85 standard deviations higher. So, since 3 Dec 2026, each player’s defensive metrics are compared only with his group that season: perimeter players (point guards, shooting guards and small forwards) or interior players (power forwards and centers), in the regular season and in the playoffs. The gap falls to 0.14 standard deviations and the block matches expert votes better. With the five positions separately it over-corrected; with two groups it doesn’t. Before 1952 there is hardly any recorded position, so those players are compared with everyone. What the box score still can’t see is defense that leaves no stat (help defense, switching, guarding the best opponent).</dd>
<dt>The peak weighs a lot</dt><dd>40% of each block is a player’s three best seasons. A player with a few brilliant years can rank above one with a long, steady career. It shows in the team view: Walton is Portland’s No. 1 with 4 seasons.</dd>
<dt>Team context</dt><dd>Rings, playoffs and some awards depend on teammates. A great player on a bad team adds less in Titles and Playoffs. By team, Nash is 5th in Phoenix despite his 2 MVPs, and Isiah Thomas is 2nd in Detroit behind Bob Lanier.</dd>
<dt>Overlapping blocks</dt><dd>Production, Efficiency, Impact and the statistical part of Defense all come from the box score. To avoid counting the same thing twice, Impact doesn’t use PER, which is almost production per minute. Even so, a player with big numbers scores in more than one block. If that seems too much, lower Impact or Production.</dd>
<dt>Small leagues</dt><dd>In the early decades there were few teams. The z-score measures how much a player dominated his rivals, not how good the league was; there is no objective way to correct it.</dd>
<dt>Few minutes</dt><dd>Only seasons with 1,000+ minutes score, and the pro-rated share in the current season. That’s why a year or a team doesn’t show the whole roster, and early in a season the numbers are noisy.</dd>
</dl>`
}};

/* ---------- idioma ---------- */
const LANGS=['es','en'];
function detectLang(){
  try{const q=new URLSearchParams(location.search).get('lang'); if(LANGS.includes(q)) return q;}catch(e){}
  try{const s=localStorage.getItem('statgoat_lang'); if(LANGS.includes(s)) return s;}catch(e){}
  const n=((navigator.languages&&navigator.languages[0])||navigator.language||'en').toLowerCase();
  return /^(es|ca|gl|eu)\b/.test(n)?'es':'en';
}
let LANG=detectLang();
const T=()=>I18N[LANG];
const loc=()=>T().locale;

const BLOCKS=[
 {k:'PROD',c:'var(--w-prod)',d:15},
 {k:'EFIC',c:'var(--w-efic)',d:7},
 {k:'IMPACTO',c:'var(--w-imp)',d:20},
 {k:'DEF',c:'var(--w-def)',d:13},
 {k:'PLAYOFFS',c:'var(--w-po)',d:20},
 {k:'TITULOS',c:'var(--w-tit)',d:15},
 {k:'PREMIOS',c:'var(--w-pre)',d:10}
];
const ICON={
 PROD:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.6 5.6c2.6 2.6 2.6 10.2 0 12.8M18.4 5.6c-2.6 2.6-2.6 10.2 0 12.8"/>',
 EFIC:'<path d="M3 7h18"/><path d="M5 7l2.2 11h9.6L19 7"/><path d="M8 11h8M8.6 14.5h6.8"/>',
 IMPACTO:'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
 DEF:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
 PLAYOFFS:'<path d="M3 6h5v4h4M3 18h5v-4"/><path d="M12 10v4"/><circle cx="19" cy="12" r="2"/><path d="M14 12h3"/>',
 TITULOS:'<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8 20h8M9 17h6"/>',
 PREMIOS:'<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'
};
const bn=k=>T().blocks[k];
const PRESETS={
 base:{PROD:15,EFIC:7,IMPACTO:20,DEF:13,PLAYOFFS:20,TITULOS:15,PREMIOS:10},
 imp:{PROD:0,EFIC:0,IMPACTO:100,DEF:0,PLAYOFFS:0,TITULOS:0,PREMIOS:0},
 notit:{PROD:18,EFIC:8,IMPACTO:24,DEF:15,PLAYOFFS:23,TITULOS:0,PREMIOS:12},
 po2:{PROD:12,EFIC:5,IMPACTO:16,DEF:10,PLAYOFFS:40,TITULOS:11,PREMIOS:6},
 def2:{PROD:12,EFIC:5,IMPACTO:16,DEF:26,PLAYOFFS:17,TITULOS:14,PREMIOS:10},
 reg:{PROD:30,EFIC:15,IMPACTO:35,DEF:20,PLAYOFFS:0,TITULOS:0,PREMIOS:0},
 hon:{PROD:0,EFIC:0,IMPACTO:0,DEF:0,PLAYOFFS:0,TITULOS:60,PREMIOS:40}
};
const FILTERS={
 all:()=>true,
 g400:p=>get(p,'g')>=400,
 ring:p=>get(p,'ring')>0,
 noring:p=>!(get(p,'ring')>0),
 mvp:p=>get(p,'mvp')>0,
 pre80:p=>get(p,'y1')<1980,
 active:p=>get(p,'y1')>=MAXY
};

const $=s=>document.querySelector(s);
const CHUNK=60;
let W={...PRESETS.base}, useBonus=false, openRk=null, shown=CHUNK, mode='players',
    sFilter='all', sShown=CHUNK, openS=null, sscored=[], sview=[], posF='all',
    query='', filter='all', scored=[], view=[];
// orden con los pesos base: sirve de referencia para las flechas ▲▼ del top en vivo
let BASE_ORDER=[]; const BASE_POS={};
// filtro activo combinado con la posición (PG, SG, SF, PF, C o todas)
const POSK=['PG','SG','SF','PF','C'];
const okPos=v=>posF==='all'||v===posF;
const pFilt=()=>{const f=FILTERS[filter];return p=>f(p)&&okPos(get(p,'pos'));};
function basePos(){
  const key=filter+'|'+posF;
  if(!BASE_POS[key]){
    const f=pFilt(), m=new Map(); let k=0;
    for(const i of BASE_ORDER) if(f(P[i])) m.set(i,++k);
    BASE_POS[key]=m;
  }
  return BASE_POS[key];
}
// etiqueta del filtro activo para el top en vivo
const filtTag=seas=>{const t=T(), a=[];
  const ff=mode==='year'?(YEAR===YLIVE.live?'all':yFilter):seas?sFilter:filter;
  if(ff!=='all') a.push((mode==='year'?t.yfilters[ff]:mode!=='players'?t.sfilters[ff]:t.filters[ff]).toUpperCase());
  if(posF!=='all') a.push(t.pos[posF].toUpperCase());
  if(era) a.push(t.eraTag);
  if(TEAM&&TMS[TEAM]) a.push(TMS[TEAM][0].toUpperCase());
  return a.length?' · '+a.join(' · '):'';};

const nf=(v,d=1)=>v==null?'—':Number(v).toFixed(d);
let SCN={lo:0,hi:1,tot:1}, SSCN={lo:0,hi:1,tot:1};
const builtDate=()=>{let d=BI.built||''; if(BI.built_iso){try{d=new Date(BI.built_iso+'T12:00:00Z').toLocaleDateString(loc(),{year:'numeric',month:'long',day:'numeric'});}catch(e){}} return d;};
const mil=v=>v==null?'—':Number(v).toLocaleString(loc());
const recs=p=>String(get(p,'rec')||'').split(',').filter(x=>x.includes(':')).map(x=>{const [k,r]=x.split(':');return {k,r:+r};});
const ord=r=>LANG==='en'?r+(['th','st','nd','rd'][r]||'th'):r+'.º';
const pc=v=>v==null?'—':(Number(v)*100).toFixed(1)+'%';
const norm=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
let NAMES=P.map(p=>norm(get(p,'n')));
/* ---------- temporadas completas ---------- */
const SF={}; (RAW.sf||[]).forEach((k,i)=>SF[k]=i);
const S=RAW.sd||[], SMIN=RAW.smin||{}, SN=RAW.sn||S.length;
const sg=(r,k)=>r[SF[k]];
const SNAMES=S.map(r=>norm(sg(r,'n')));
const SFILTERS={all:()=>true, ring:r=>sg(r,'champ')>0, noring:r=>!(sg(r,'champ')>0), mvp:r=>sg(r,'mvp')>0,
  pre80:r=>sg(r,'y')<1980, from2000:r=>sg(r,'y')>=2000};
const YRS=RAW.yrs||{}, YLIVE=RAW.ylive||{}, YLIST=Object.keys(YRS).map(Number).sort((a,b)=>b-a);
let YEAR=YLIST[0]||null, YLOADED=null, YROWS=[], YNAMES=[], yscored=[], yview=[], openY=null, yShown=CHUNK, yFilter='all', PENDY=null;
const YC=new Map();
const yFilt=()=>{const f=(YEAR===YLIVE.live?null:SFILTERS[yFilter])||SFILTERS.all;return r=>f(r)&&okPos(sg(r,'pos'))&&inTeam(r);};
const sFilt=()=>{const f=SFILTERS[sFilter];return r=>f(r)&&okPos(sg(r,'pos'))&&(!era||sg(r,'y')>=Y0)&&inTeam(r);};
const MINS={}; BLOCKS.forEach(b=>MINS[b.k]=Math.min(...P.map(p=>get(p,b.k))));

function glossBlocks(baseTxt){
  return BLOCKS.map(b=>`<dt><span class="dot" style="background:${b.c}"></span>${bn(b.k)}</dt><dd>${T().tips[b.k]}.<em>${b.d}% ${baseTxt}</em></dd>`).join('');
}

/* ---------- cálculo ---------- */
function score(){
  const KB=BLOCKS.filter(b=>inView(b.k)), ub=useBonus&&!pov;
  const tot=KB.reduce((s,b)=>s+W[b.k],0)||1;
  const out=P.map((p,i)=>({i,p,v:KB.reduce((s,b)=>s+(W[b.k]/tot)*get(p,b.k),0)}));
  let lo=Infinity,hi=-Infinity;
  for(const o of out){if(o.v<lo)lo=o.v;if(o.v>hi)hi=o.v;}
  SCN={lo,hi,tot};
  for(const o of out) o.s=ub ? 97*(o.v-lo)/((hi-lo)||1)+get(o.p,'bt') : 100*(o.v-lo)/((hi-lo)||1);
  out.sort((a,b)=>b.s-a.s);
  out.forEach((o,k)=>o.rk=k+1);
  return out;
}
function scoreSeasons(){
  const tot=BLOCKS.reduce((s,b)=>s+W[b.k],0)||1;
  const lo=BLOCKS.reduce((s,b)=>s+(W[b.k]/tot)*(SMIN[b.k]||0),0);
  const out=S.map((r,i)=>({i,r,v:BLOCKS.reduce((s,b)=>s+(W[b.k]/tot)*sg(r,b.k),0)}));
  let hi=-Infinity; for(const o of out) if(o.v>hi) hi=o.v;
  for(const o of out) o.s=100*(o.v-lo)/((hi-lo)||1);
  SSCN={lo,hi,tot};
  out.sort((a,b)=>b.s-a.s); out.forEach((o,k)=>o.rk=k+1);
  return out;
}
// Temporada en curso: solo cuentan los bloques que ya existen (Playoffs y Títulos entran
// cuando se juegan), con su peso repartido, y el primero de la temporada marca 100.
let YSCN=null;
const liveY=()=>YLOADED===YEAR&&YEAR===YLIVE.live&&YROWS.length>0&&!!sg(YROWS[0],'live');
function liveKeys(){
  const po=YROWS.some(r=>sg(r,'pow')>0), ch=YROWS.some(r=>sg(r,'champ'));
  return BLOCKS.map(b=>b.k).filter(k=>!(k==='PLAYOFFS'&&!po)&&!(k==='TITULOS'&&!ch));
}
function liveScale(w){
  const ks=liveKeys(), tot=ks.reduce((s,k)=>s+w[k],0);
  const val=r=>tot?ks.reduce((s,k)=>s+(w[k]/tot)*sg(r,k),0):0;
  const lo=tot?ks.reduce((s,k)=>s+(w[k]/tot)*(SMIN[k]||0),0):0;
  let hi=-Infinity; for(const r of YROWS){ const v=val(r); if(v>hi) hi=v; }
  return {ks,tot,val,lo,hi};
}
const yParts=(r,tot)=>{
  if(YSCN) return BLOCKS.map(b=>({c:b.c,n:bn(b.k),v:YSCN.ks.includes(b.k)&&YSCN.tot?(W[b.k]/YSCN.tot)*(sg(r,b.k)-(SMIN[b.k]||0)):0}));
  return BLOCKS.map(b=>({c:b.c,n:bn(b.k),v:(W[b.k]/tot)*(sg(r,b.k)-(SMIN[b.k]||0))}));
};
function scoreYear(){
  if(liveY()){
    const L=liveScale(W); YSCN=L;
    const out=YROWS.map((r,i)=>({i,r,v:L.val(r)}));
    for(const o of out) o.s=L.tot?100*(o.v-L.lo)/((L.hi-L.lo)||1):0;
    out.sort((a,b)=>b.s-a.s); out.forEach((o,k)=>o.rk=k+1);
    return out;
  }
  YSCN=null;
  const {lo,hi,tot}=SSCN;
  const out=YROWS.map((r,i)=>({i,r,v:BLOCKS.reduce((s,b)=>s+(W[b.k]/tot)*sg(r,b.k),0)}));
  for(const o of out) o.s=100*(o.v-lo)/((hi-lo)||1);
  out.sort((a,b)=>b.s-a.s); out.forEach((o,k)=>o.rk=k+1);
  return out;
}
function applyView(){
  const f=pFilt(), q=norm(query.trim());
  const yf=yFilt(); yview=yscored.filter(o=>yf(o.r)&&(!q||YNAMES[o.i].includes(q)));
  view=scored.filter(o=>f(o.p)&&(!q||NAMES[o.i].includes(q)));
  const sf=sFilt();
  sview=sscored.filter(o=>sf(o.r)&&(!q||SNAMES[o.i].includes(q)));
}

/* ---------- textos fijos de la página ---------- */
function applyStatic(){
  const t=T();
  document.documentElement.lang=LANG;
  document.title=t.title;
  document.querySelectorAll('[data-i18n]').forEach(el=>{const v=t[el.dataset.i18n]; if(typeof v==='string') el.innerHTML=v;});
  document.querySelectorAll('[data-i18n-ph]').forEach(el=>{el.placeholder=t[el.dataset.i18nPh];});
  document.querySelectorAll('[data-i18n-al]').forEach(el=>{el.setAttribute('aria-label',t[el.dataset.i18nAl]); el.title=t[el.dataset.i18nAl];});
  document.querySelectorAll('.lang button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.lang===LANG));
  $('#n_players').textContent=(era&&P80?P80:PALL).length.toLocaleString(loc(),{useGrouping:true});
  $('#n_years').textContent=`1947–${SMAX}`;
  if(BI.player_seasons) $('#n_ps').textContent=Number(BI.player_seasons).toLocaleString(loc(),{useGrouping:true});
  else $('#ps_cell').hidden=true;
  if(BI.playoff_seasons) $('#n_po').textContent=Number(BI.playoff_seasons).toLocaleString(loc(),{useGrouping:true});
  else $('#po_cell').hidden=true;
  let d=BI.built||'';
  if(BI.built_iso){
    try{d=new Date(BI.built_iso+'T12:00:00Z').toLocaleDateString(loc(),{year:'numeric',month:'long',day:'numeric'});}catch(e){}
  }
  $('#ts').textContent=t.footer(seasonLabel(SMAX),d);
  $('#glosario').innerHTML=t.gloss(P.length.toLocaleString(loc(),{useGrouping:true}));
}

/* ---------- controles ---------- */
function buildControls(){
  const t=T();
  $('#sliders').innerHTML=BLOCKS.map(b=>`<div class="sl">
    <label for="s_${b.k}" title="${t.tips[b.k]}"><svg class="ico" style="color:${b.c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[b.k]}</svg>${bn(b.k)}</label>
    <input type="range" id="s_${b.k}" min="0" max="60" step="1" value="${W[b.k]}" aria-label="${bn(b.k)}">
    <output id="o_${b.k}"></output></div>`).join('');
  BLOCKS.forEach(b=>$('#s_'+b.k).addEventListener('input',e=>{W[b.k]=+e.target.value;syncP();recalc();}));

  $('#presets').innerHTML=Object.keys(PRESETS).map(id=>`<button data-p="${id}">${t.presets[id]}</button>`).join('');
  $('#presets').querySelectorAll('button').forEach(btn=>btn.onclick=()=>{
    W={...PRESETS[btn.dataset.p]};
    BLOCKS.forEach(b=>$('#s_'+b.k).value=W[b.k]); syncP(); recalc();});

  buildFilters();
  syncP();
}
function buildFilters(){
  const t=T(), yr=mode==='year', ylv=yr&&YEAR===YLIVE.live, seas=mode!=='players', FS=seas?SFILTERS:FILTERS, cur=yr?yFilter:seas?sFilter:filter, lab=yr?t.yfilters:seas?t.sfilters:t.filters;
  if(ylv) yFilter='all';
  $('#filters').innerHTML=Object.keys(FS).filter(id=>!ylv&&!(era&&id==='pre80')&&!(yr&&(id==='pre80'||id==='from2000'))).map(id=>`<button data-f="${id}" aria-pressed="${id===cur}">${lab[id]}</button>`).join('');
  $('#filters').querySelectorAll('button').forEach(btn=>btn.onclick=()=>{
    if(yr){ yFilter=btn.dataset.f; yShown=CHUNK; openY=null; }
    else if(seas){ sFilter=btn.dataset.f; sShown=CHUNK; openS=null; }
    else { filter=btn.dataset.f; shown=CHUNK; openRk=null; }
    $('#filters').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.f===btn.dataset.f));
    applyView(); renderTop(); renderTable();});
  $('#posf').innerHTML=['all',...POSK].map(k=>`<button data-p="${k}" aria-pressed="${k===posF}">${t.pos[k]}</button>`).join('');
  $('#posf').querySelectorAll('button').forEach(btn=>btn.onclick=()=>{
    posF=btn.dataset.p; shown=CHUNK; sShown=CHUNK; yShown=CHUNK; eShown=CHUNK; openRk=null; openS=null; openY=null;
    $('#posf').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.p===posF));
    applyView(); renderTop(); renderTable();});
}
function eraBase(){
  NAMES=P.map(p=>norm(get(p,'n')));
  BLOCKS.forEach(b=>MINS[b.k]=Math.min(...P.map(p=>get(p,b.k))));
  for(const k in BASE_POS) delete BASE_POS[k];
  const w=W, ub=useBonus; W={...PRESETS.base}; useBonus=false;
  BASE_ORDER=score().map(o=>o.i); W=w; useBonus=ub;
}
function syncEra(){
  const t=T();
  $('#erasel').innerHTML=['all','80'].map(k=>`<button type="button" data-e="${k}" aria-pressed="${(k==='80')===era}">${t.era[k]}</button>`).join('');
  $('#erasel').querySelectorAll('button').forEach(b=>b.onclick=()=>setEra(b.dataset.e==='80'));
  $('#eranote').hidden=!era; $('#eranote').textContent=era?t.eraNote:'';
  $('#erabox').hidden=!P80||mode==='year'||!!TEAM||pov;
}
function syncPO(){
  const t=T(), box=$('#pobox'); if(!box) return;
  box.hidden=!PPO||mode!=='players';
  $('#posel').innerHTML=['rs','po'].map(k=>`<button type="button" data-v="${k}" aria-pressed="${(k==='po')===pov}">${t.pov[k]}</button>`).join('');
  $('#posel').querySelectorAll('button').forEach(b=>b.onclick=()=>setPO(b.dataset.v==='po'));
  $('#ponote').hidden=!pov; $('#ponote').textContent=pov?t.poNote(mil(PPO.length)):'';
  $('#teamsel').hidden=pov&&mode==='players';
  ['PLAYOFFS','PREMIOS'].forEach(k=>{ const el=$('#s_'+k); if(el){ el.disabled=pov; el.closest('.sl')?.classList.toggle('off',pov); } });
}
function setPO(on,silent){
  on=!!on&&!!PPO; if(on===pov) return;
  pov=on;
  if(pov){ era=false; TEAM=''; PT=null; P=PPO; if(filter==='pre80') filter='all'; }
  else P=era?P80:PALL;
  eraBase();
  openRk=null; shown=CHUNK;
  if(silent) return;
  syncPO(); syncEra(); syncTeam(); applyStatic(); buildFilters(); recalc();
}
async function setTeam(fr,silent){
  fr=TMS[fr]?fr:'';
  let rows=null;
  if(fr){ rows=await loadTeam(fr); if(!rows){ fr=''; } }
  TEAM=fr; PT=rows;
  if(TEAM){ era=false; pov=false; P=PT; } else P=pov?PPO:era?P80:PALL;
  eraBase();
  openRk=null; openS=null; openY=null; shown=CHUNK; sShown=CHUNK; yShown=CHUNK;
  if(silent) return;
  syncTeam(); syncEra(); applyStatic(); buildFilters(); recalc();
}
function syncTeam(){
  const t=T(), cur=[], old=[];
  for(const [k,v] of Object.entries(TMS)) (v[2]?cur:old).push([k,v[0]]);
  cur.sort((a,b)=>a[1].localeCompare(b[1])); old.sort((a,b)=>a[1].localeCompare(b[1]));
  const o=([k,n])=>`<option value="${k}"${k===TEAM?' selected':''}>${n}</option>`;
  $('#teamsel').innerHTML=`<option value="">${t.allTeams}</option><optgroup label="${t.curTeams}">${cur.map(o).join('')}</optgroup><optgroup label="${t.oldTeams}">${old.map(o).join('')}</optgroup>`;
  $('#teamsel').setAttribute('aria-label',t.teamLab);
  $('#teamsel').classList.toggle('on',!!TEAM);
  $('#teamnote').hidden=!(TEAM&&mode==='players');
  $('#teamnote').textContent=TEAM&&TMS[TEAM]?t.teamNote(TMS[TEAM][0]):'';
}
function setEra(on,silent){
  on=!!on&&!!P80; if(on===era) return;
  if(on&&TEAM){ TEAM=''; PT=null; syncTeam(); }
  if(on&&pov){ pov=false; syncPO(); }
  era=on; P=era?P80:PALL; eraBase();
  if(era&&filter==='pre80') filter='all';
  if(era&&sFilter==='pre80') sFilter='all';
  openRk=null; openS=null; shown=CHUNK; sShown=CHUNK;
  if(silent) return;
  syncEra(); applyStatic(); buildFilters(); recalc();
}
// pestañas: la activa marcada y, en el móvil (donde se desplazan de lado), a la vista
function syncTabs(){
  document.querySelectorAll('#tabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===mode));
  const tb=$('#tabs'), ab=tb.querySelector(`button[data-m="${mode}"]`);
  if(!ab||tb.scrollWidth<=tb.clientWidth) return;
  const x=tb.scrollLeft+ab.getBoundingClientRect().left-tb.getBoundingClientRect().left-(tb.clientWidth-ab.offsetWidth)/2;
  tb.scrollTo({left:Math.max(0,x),behavior:'smooth'});
}
function setMode(m){
  if(m===mode) return;
  mode=m; query=''; $('#q').value='';
  syncTabs();
  syncYearBox(); syncPO();
  buildFilters(); applyView(); renderTop(); renderTable();
  if(mode==='year'&&YLOADED!==YEAR) showYear(YEAR);
  if(mode==='esp') window.scrollTo({top:Math.min(window.scrollY,$('#tabs').offsetTop)});
}
/* ---------- evolución temporada a temporada (ficha de jugador) ---------- */
function evo(p){
  const id=get(p,'id');
  loadDet(id).then(det=>drawEvo(id,det));
  return `<div class="card evo" style="grid-column:1/-1" data-evo="${id}"><h4>${T().evoT}</h4><div class="evobox"><p class="pnote">${T().card.dx.loading}</p></div></div>`;
}
let EVO_T=null;
window.addEventListener('resize',()=>{ clearTimeout(EVO_T); EVO_T=setTimeout(()=>document.querySelectorAll('.evo[data-evo]').forEach(el=>{ const id=el.dataset.evo; loadDet(id).then(det=>drawEvo(id,det)); }),200); });
function drawEvo(id,det){
  const box=document.querySelector(`.evo[data-evo="${id}"] .evobox`); if(!box) return;
  const t=T(), ss=((detView(det)||{}).ss)||[];
  if(!ss.length){ box.innerHTML=`<p class="pnote">${t.evoNone}</p>`; return; }
  const {lo,hi,tot}=SSCN, ks=BLOCKS.map(b=>b.k);
  const pts=ss.map(r=>({y:r[0], s:100*(ks.reduce((a,k,i)=>a+(W[k]/tot)*r[i+1],0)-lo)/((hi-lo)||1)}));
  const W0=Math.max(280,Math.min(760,box.clientWidth||640)),H0=W0<480?168:186,L=30,R=W0-10,T0=20,B=H0-30, y0=pts[0].y, y1=pts[pts.length-1].y, span=Math.max(1,y1-y0);
  const X=y=>L+(R-L)*(span?(y-y0)/span:0.5), Y=v=>B-(B-T0)*Math.max(0,Math.min(100,v))/100;
  const best=pts.reduce((a,b)=>b.s>a.s?b:a,pts[0]);
  let path='', prev=null;
  for(const q of pts){ path+=(prev&&q.y-prev.y===1?'L':'M')+X(q.y).toFixed(1)+' '+Y(q.s).toFixed(1)+' '; prev=q; }
  const grid=[0,25,50,75,100].map(v=>`<line x1="${L}" x2="${R}" y1="${Y(v)}" y2="${Y(v)}" class="eg"/><text x="${L-6}" y="${Y(v)+3.5}" text-anchor="end" class="et">${v}</text>`).join('');
  // etiquetas de años sin pisarse: la primera, la última y las que caben entre medias
  const xl=[], gap=56; let lastX=-1e9;
  pts.forEach((q,i)=>{ const x=X(q.y), last=i===pts.length-1;
    if(last||(x-lastX>=gap&&R-x>=gap)){ xl.push(`<text x="${x}" y="${B+18}" text-anchor="${i===0?'start':last?'end':'middle'}" class="et">${seasonLabel(q.y)}</text>`); lastX=x; } });
  const dots=pts.map(q=>`<g class="ep" data-act="season" data-id="${id}" data-y="${q.y}"><title>${seasonLabel(q.y)} · ${q.s.toFixed(1)}</title>
    <circle cx="${X(q.y)}" cy="${Y(q.s)}" r="11" fill="transparent"/><circle cx="${X(q.y)}" cy="${Y(q.s)}" r="${q===best?5.5:3.8}" class="${q===best?'eb':'ed'}"/></g>`).join('');
  const bl=`<text x="${Math.min(R-4,Math.max(L+4,X(best.y)))}" y="${Y(best.s)-10}" text-anchor="${X(best.y)>R-60?'end':X(best.y)<L+60?'start':'middle'}" class="ebl">${seasonLabel(best.y)} · ${best.s.toFixed(1)}</text>`;
  box.innerHTML=`<svg viewBox="0 0 ${W0} ${H0}" width="${W0}" height="${H0}" class="evosvg" role="img" aria-label="${t.evoT}">${grid}<path d="${path}" class="el"/>${dots}${bl}${xl.join('')}</svg><p class="pnote">${t.evoNote}</p>`;
}
/* ---------- ir de una ficha a otra ---------- */
function scrollOpen(){ setTimeout(()=>document.querySelector('tr.open')?.scrollIntoView({block:'start',behavior:'smooth'}),60); }
function gotoPlayer(id){
  query=''; $('#q').value=''; filter='all'; posF='all';
  if(mode!=='players'){ mode='players'; syncTabs(); syncYearBox(); syncPO(); }
  if(TEAM&&!P.some(p=>get(p,'id')===id)){ TEAM=''; PT=null; P=era?P80:PALL; eraBase(); syncTeam(); }
  if(era&&!P.some(p=>get(p,'id')===id)){ era=false; P=PALL; eraBase(); syncEra(); applyStatic(); }
  if(pov&&!P.some(p=>get(p,'id')===id)){ pov=false; P=PALL; eraBase(); syncPO(); syncEra(); syncTeam(); applyStatic(); }
  buildFilters(); applyView(); renderTop();
  const o=scored.find(o=>get(o.p,'id')===id), idx=o?view.indexOf(o):-1;
  openRk=o?o.rk:null; if(idx>=0) shown=Math.max(shown,idx+5);
  renderTable(); scrollOpen();
}
function gotoSeason(id,y){
  y=+y; if(!YRS[y]) return;
  query=''; $('#q').value=''; posF='all'; yFilter='all';
  const same=mode==='year'&&YLOADED===y;
  if(mode!=='year'){ mode='year'; syncTabs(); }
  if(same){ buildFilters(); applyView(); openY=YROWS.findIndex(r=>sg(r,'id')===id); if(openY<0) openY=null;
    const idx=yview.findIndex(o=>o.i===openY); if(idx>=0) yShown=Math.max(yShown,idx+5); renderTop(); renderTable(); scrollOpen(); return; }
  PENDY=id; YEAR=y; syncYearBox(); buildFilters(); applyView(); renderTop(); renderTable(); showYear(y);
}
function closeFicha(){
  const row=document.querySelector('tr.open');
  if(mode==='players') openRk=null; else if(mode==='seasons') openS=null; else openY=null;
  renderTable();
  if(row){ const key=row.dataset.rk||row.dataset.si||row.dataset.yi, attr=row.dataset.rk?'rk':row.dataset.si?'si':'yi';
    document.querySelector(`tr.main[data-${attr}="${key}"]`)?.scrollIntoView({block:'center'}); }
}
const fbar=(btns)=>`<div class="fbar" style="grid-column:1/-1">${btns.join('')}<button type="button" class="fsh" data-act="share"><span>${T().fshare}</span></button></div>`;
const fend=()=>`<div class="fend" style="grid-column:1/-1"><button type="button" data-act="close">${T().fclose} ▲</button></div>`;
/* ---------- pestaña Por temporada ---------- */
function loadYear(y){
  if(!YC.has(y)) YC.set(y, fetch(`yr/${y}.json`).then(r=>r.ok?r.json():null).then(j=>j?j.d:null).catch(()=>null));
  return YC.get(y);
}
async function showYear(y){
  if(!YRS[y]) return;
  YEAR=y; syncYearBox();
  const d=await loadYear(y);
  if(YEAR!==y) return;
  YROWS=d||[]; YNAMES=YROWS.map(r=>norm(sg(r,'n'))); YLOADED=y; openY=null; yShown=CHUNK;
  buildFilters();
  if(PENDY){ const i=YROWS.findIndex(r=>sg(r,'id')===PENDY); if(i>=0) openY=i; PENDY=null; }
  yscored=scoreYear(); applyView(); renderTop(); renderTable();
  if(openY!=null){ const idx=yview.findIndex(o=>o.i===openY); if(idx>=0){ yShown=Math.max(yShown,idx+5); renderTable(); }
    setTimeout(()=>document.querySelector('tr.open')?.scrollIntoView({block:'center'}),50); }
}
function syncYearBox(){
  const on=mode==='year', t=T();
  $('#yearbox').hidden=!on; $('#erabox').hidden=on||!P80||!!TEAM||pov; syncPO();
  $('#teamnote').hidden=!(TEAM&&mode==='players');
  if(!on) return;
  $('#ysel').innerHTML=YLIST.map(y=>`<option value="${y}"${y===YEAR?' selected':''}>${seasonLabel(y)}${y===YLIVE.live?' · '+t.liveTag:''}</option>`).join('');
  $('#ysel').setAttribute('aria-label',t.ysel);
  const i=YLIST.indexOf(YEAR);
  $('#yprev').disabled=i>=YLIST.length-1; $('#ynext').disabled=i<=0;
  const live=YEAR===YLIVE.live;
  $('#ynote').textContent=live?t.ylive(YLIVE.g,YLIVE.minc,builtDate()):t.ynote((YRS[YEAR]||0).toLocaleString(loc()));
  $('#ynote').classList.toggle('live',live);
}
function renderYear(){
  const t=T(), tot=BLOCKS.reduce((s,b)=>s+W[b.k],0)||1;
  if(YLOADED!==YEAR){ $('#tb').innerHTML=`<tr><td colspan="4"><p class="pnote">${t.card.dx.loading}</p></td></tr>`; $('#more').hidden=true; $('#count').textContent=''; return; }
  const maxS=yscored.length?yscored[0].s:1, slice=yview.slice(0,yShown);
  const isF=yFilter!=='all'||posF!=='all'||!!TEAM, fpos=new Map();
  if(isF){const f=yFilt(); let k=0; for(const o of yscored) if(f(o.r)) fpos.set(o.i,++k);}
  $('#count').textContent=t.ycount(yview.length.toLocaleString(loc()),YROWS.length.toLocaleString(loc()),seasonLabel(YEAR));
  $('#tb').innerHTML=slice.map(o=>{
    const r=o.r, parts=yParts(r,tot);
    const sum=parts.reduce((s,x)=>s+Math.max(0,x.v),0)||1;
    const bar=`<div class="stack" style="width:${Math.max(4,100*o.s/maxS)}%">`+
      parts.map(x=>`<i style="width:${100*Math.max(0,x.v)/sum}%;background:${x.c}" title="${x.n}"></i>`).join('')+'</div>';
    const tg=[sg(r,'mvp')&&t.tag.mvp, sg(r,'dpoy')&&t.tag.dpoy, sg(r,'champ')&&t.tag.ring, sg(r,'fmvp')&&t.tag.fmvp,
      sg(r,'potw')&&`${t.tag.potw} ×${sg(r,'potw')}`].filter(Boolean).map(x=>`<span class="flag aw">${x}</span>`).join('');
    const op=openY===o.i;
    return `<tr class="main${op?' open':''}" data-yi="${o.i}">
      <td class="rk num">${isF?fpos.get(o.i):o.rk}</td>
      <td class="nm">${sg(r,'n')}${tg}<small>${T().posOne[sg(r,'pos')]||'—'} · ${sg(r,'tm')}${sg(r,'lg')==='ABA'?' · ABA':''}${sg(r,'live')?` · ${sg(r,'g')} ${t.gp}${sg(r,'drk')!=null?` · <span class="trend ${sg(r,'drk')===999||sg(r,'drk')>0?'up':sg(r,'drk')<0?'down':''}">${t.trend(sg(r,'drk'))}</span>`:''}`:` · #${th(sg(r,'srk'))} ${t.hist}`}${isF?` · #${o.rk} ${t.overall}`:''}</small></td>
      <td class="bar">${bar}</td><td class="sc num">${o.s.toFixed(1)}</td></tr>`+(op?sdetail(r,o):'');
  }).join('');
  if(!yview.length&&query.trim()){
    const q=norm(query.trim()), pi=PALL.findIndex(p=>norm(get(p,'n')).includes(q));
    $('#tb').innerHTML=`<tr><td colspan="4"><p class="pnote">${t.yEmpty(query.trim(),seasonLabel(YEAR))}</p>${pi>=0?`<div class="fbar"><button type="button" data-act="career" data-id="${get(PALL[pi],'id')}">${t.goCareer(get(PALL[pi],'n'))} ›</button></div>`:''}</td></tr>`;
  }
  $('#tb').querySelectorAll('tr.main').forEach(tr=>tr.onclick=()=>{
    const i=+tr.dataset.yi; openY=openY===i?null:i; renderTable();});
  $('#more').hidden=yview.length<=yShown;
  $('#more').textContent=t.more((yview.length-yShown).toLocaleString(loc()));
}
function renderTopYear(){
  const t=T(), f=yFilt(), pool=yscored.filter(o=>f(o.r));
  const base=new Map();
  if(liveY()){ const Lb=liveScale(PRESETS.base); YROWS.map((r,i)=>[-Lb.val(r),i]).filter(([,i])=>f(YROWS[i])).sort((a,b)=>a[0]-b[0]).forEach(([,i],k)=>base.set(i,k+1)); }
  else YROWS.map((r,i)=>[sg(r,'srk'),i]).filter(([,i])=>f(YROWS[i])).sort((a,b)=>a[0]-b[0]).forEach(([,i],k)=>base.set(i,k+1));
  const lab=document.querySelector('[data-i18n="c_live"]');
  if(lab) lab.textContent=t.c_live+' · '+(YEAR?seasonLabel(YEAR):'')+filtTag(true);
  if(YLOADED!==YEAR){ $('#live').innerHTML=''; $('#movers').textContent=''; return; }
  $('#live').innerHTML=pool.slice(0,10).map((o,k)=>{
    const pos=k+1, d=(base.get(o.i)||pos)-pos;
    const m=d>0?`<span class="delta up">▲${d}</span>`:d<0?`<span class="delta down">▼${-d}</span>`:'';
    return `<div class="lrow" data-yi="${o.i}"><span class="lr num">${pos}</span>
      <span class="ln">${sg(o.r,'n')}${m}</span><span class="ls num">${o.s.toFixed(1)}</span></div>`;}).join('');
  $('#live').querySelectorAll('.lrow').forEach(el=>el.onclick=()=>{
    const i=+el.dataset.yi; query=''; $('#q').value=''; applyView();
    const idx=yview.findIndex(o=>o.i===i); openY=i; yShown=Math.max(yShown,idx+5); renderTable();
    document.querySelector('tr.open')?.scrollIntoView({block:'center'});});
  const moved=pool.slice(0,10).filter((o,k)=>Math.abs((base.get(o.i)||k+1)-(k+1))>=3).length;
  $('#movers').textContent=moved?t.ymovers(moved):t.baseOrder;
}
function bindOnce(){
  document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>setMode(b.dataset.m));
  $('#q').addEventListener('input',e=>{query=e.target.value;shown=CHUNK;sShown=CHUNK;eShown=CHUNK;applyView();renderTable();});
  $('#bonus').addEventListener('change',e=>{useBonus=e.target.checked;recalc();});
  $('#share').onclick=share;
  $('#tb').addEventListener('click',e=>{
    const x=e.target.closest('.xr'); if(x){e.stopPropagation(); toggleX(x); return;}
    const a=e.target.closest('[data-act]'); if(!a) return;
    e.stopPropagation();
    if(a.dataset.act==='share') share(e);
    else if(a.dataset.act==='close') closeFicha();
    else if(a.dataset.act==='more') toggleFull(a);
    else if(a.dataset.act==='dist') toggleDist(a);
    else if(a.dataset.act==='player') gotoPlayer(a.dataset.id);
    else if(a.dataset.act==='career') gotoPlayer(a.dataset.id);
    else if(a.dataset.act==='season') gotoSeason(a.dataset.id,a.dataset.y);
  });
  $('#wfab').onclick=()=>document.body.classList.add('wopen');
  $('#wclose').onclick=$('#wback').onclick=()=>document.body.classList.remove('wopen');
  $('#live').addEventListener('click',()=>document.body.classList.remove('wopen'),true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape') document.body.classList.remove('wopen');});
  $('#more').onclick=()=>{ if(mode==='seasons') sShown+=CHUNK*3; else if(mode==='year') yShown+=CHUNK*3; else if(mode==='esp') eShown+=CHUNK*3; else shown+=CHUNK*3; renderTable();};
  $('#ysel').onchange=e=>showYear(+e.target.value);
  $('#teamsel').onchange=e=>setTeam(e.target.value);
  $('#yprev').onclick=()=>{ const i=YLIST.indexOf(YEAR); if(i<YLIST.length-1) showYear(YLIST[i+1]); };
  $('#ynext').onclick=()=>{ const i=YLIST.indexOf(YEAR); if(i>0) showYear(YLIST[i-1]); };
  document.querySelectorAll('.lang button').forEach(b=>b.onclick=()=>setLang(b.dataset.lang));
}
function syncP(){$('#presets').querySelectorAll('button').forEach(b=>{
  const p=PRESETS[b.dataset.p]; b.setAttribute('aria-pressed',BLOCKS.every(x=>p[x.k]===W[x.k]));});}

function setLang(l){
  if(!LANGS.includes(l)||l===LANG) return;
  LANG=l;
  try{localStorage.setItem('statgoat_lang',l);}catch(e){}
  try{const u=new URL(location.href); u.searchParams.set('lang',l); history.replaceState(null,'',u);}catch(e){}
  applyStatic(); buildControls(); syncEra(); syncPO(); syncTeam(); recalc();
}

/* ---------- render ---------- */
function recalc(){
  const oi=openRk?scored[openRk-1]?.i:null;            // misma ficha abierta aunque cambie su puesto
  scored=score(); sscored=scoreSeasons(); yscored=scoreYear();
  if(oi!=null) openRk=scored.find(o=>o.i===oi)?.rk||null;
  applyView(); renderTop(); renderTable();
}
/* ---------- enlace: la dirección guarda pesos, filtros, pestaña y ficha abierta ---------- */
function stateURL(){
  const u=new URL(location.href), sp=u.searchParams;
  const set=(k,v)=>{ if(v==null) sp.delete(k); else sp.set(k,v); };
  set('w', BLOCKS.every(b=>W[b.k]===PRESETS.base[b.k])?null:BLOCKS.map(b=>W[b.k]).join('.'));
  set('b', useBonus?'1':null);
  set('t', mode==='seasons'?'s':mode==='year'?'y':mode==='esp'?'x':null);
  set('st', mode==='esp'&&espK!=='pts'?espK:null);
  set('sv', mode==='esp'&&espV==='s'?'s':null);
  set('yr', mode==='year'&&YEAR!==YLIST[0]?YEAR:null);
  set('f', filter==='all'?null:filter);
  set('sf', sFilter==='all'?null:sFilter);
  set('pos', posF==='all'?null:posF);
  set('e', era?'80':null);
  set('po', pov?'1':null);
  set('tm', TEAM||null);
  set('i', INFO||null);
  const op=mode==='players'&&openRk?scored[openRk-1]:null;
  set('p', op?get(op.p,'id'):null);
  const os=mode==='seasons'&&openS!=null?S[openS]:mode==='year'&&openY!=null?YROWS[openY]:null;
  set('s', os?sg(os,'id')+'-'+sg(os,'y'):null);
  sp.set('lang',LANG);
  return u;
}
function syncURL(){ try{history.replaceState(null,'',stateURL());}catch(e){} }
function readURL(){
  let sp; try{sp=new URLSearchParams(location.search);}catch(e){return {};}
  const w=(sp.get('w')||'').split('.').map(Number);
  if(w.length===BLOCKS.length&&w.every(x=>Number.isFinite(x)&&x>=0&&x<=60)) BLOCKS.forEach((b,i)=>W[b.k]=w[i]);
  if(sp.get('b')==='1'){ useBonus=true; $('#bonus').checked=true; }
  if(FILTERS[sp.get('f')]) filter=sp.get('f');
  if(SFILTERS[sp.get('sf')]) sFilter=sp.get('sf');
  if(POSK.includes(sp.get('pos'))) posF=sp.get('pos');
  if(YRS[+sp.get('yr')]) YEAR=+sp.get('yr');
  if(ESPK.includes(sp.get('st'))) espK=sp.get('st');
  if(sp.get('sv')==='s') espV='s';
  return {seasons:sp.get('t')==='s', year:sp.get('t')==='y', esp:sp.get('t')==='x', p:sp.get('p'), s:sp.get('s'), era:sp.get('e')==='80', po:sp.get('po')==='1', tm:TMS[sp.get('tm')]?sp.get('tm'):'', i:sp.get('i')};
}
function openFromURL(st){
  if(st.p&&mode==='players'){
    const o=scored.find(o=>get(o.p,'id')===st.p), idx=o?view.indexOf(o):-1;
    if(idx>=0){ openRk=o.rk; shown=Math.max(shown,idx+5); renderTable(); }
  }
  const m=st.s&&mode==='seasons'?st.s.match(/^(.+)-(\d{4})$/):null;
  if(m){
    const i=S.findIndex(r=>sg(r,'id')===m[1]&&sg(r,'y')===+m[2]), idx=sview.findIndex(o=>o.i===i);
    if(idx>=0){ openS=i; sShown=Math.max(sShown,idx+5); renderTable(); }
  }
  setTimeout(()=>document.querySelector('tr.open')?.scrollIntoView({block:'center'}),50);
}
async function share(ev){
  syncURL();
  const btn=ev&&ev.target&&ev.target.closest?ev.target.closest('button'):null;
  const url=location.href, t=T(), lab=(btn&&btn.querySelector('span'))||$('#share span'), orig=lab.textContent;
  if(navigator.share&&matchMedia('(pointer:coarse)').matches){
    try{ await navigator.share({title:document.title,url}); }catch(e){}
    return;
  }
  try{ await navigator.clipboard.writeText(url); }
  catch(e){ const i=document.createElement('input'); i.value=url; document.body.appendChild(i); i.select();
    try{document.execCommand('copy');}catch(_){} i.remove(); }
  lab.textContent=t.copied; setTimeout(()=>{lab.textContent=orig;},1800);
}

function renderTopSeasons(){
  const t=T(), sf=sFilt(), pool=sscored.filter(o=>sf(o.r)), all=sFilter==='all'&&posF==='all'&&!TEAM;
  // posición con los pesos por defecto (dentro del filtro activo) para las flechas
  const base=new Map(); S.map((r,i)=>[sg(r,'srk'),i]).filter(([,i])=>sf(S[i])).sort((a,b)=>a[0]-b[0]).forEach(([,i],k)=>base.set(i,k+1));
  const lab=document.querySelector('[data-i18n="c_live"]');
  if(lab) lab.textContent=t.c_live+' · '+t.tab_seasons.toUpperCase()+filtTag(true);
  $('#live').innerHTML=pool.slice(0,10).map((o,k)=>{
    const pos=k+1, d=(base.get(o.i)||pos)-pos;
    const m=d>0?`<span class="delta up">▲${d}</span>`:d<0?`<span class="delta down">▼${-d}</span>`:'';
    return `<div class="lrow" data-si="${o.i}"><span class="lr num">${pos}</span>
      <span class="ln">${sg(o.r,'n')} <span style="font-family:Archivo;font-size:11px;font-weight:600;color:var(--ink-soft)">${seasonLabel(sg(o.r,'y'))}</span>${m}</span><span class="ls num">${o.s.toFixed(1)}</span></div>`;}).join('');
  $('#live').querySelectorAll('.lrow').forEach(el=>el.onclick=()=>{
    const i=+el.dataset.si; query=''; $('#q').value=''; applyView();
    const idx=sview.findIndex(o=>o.i===i); openS=i; sShown=Math.max(sShown,idx+5); renderTable();
    document.querySelector('tr.open')?.scrollIntoView({block:'center'});});
  const moved=pool.slice(0,25).filter((o,k)=>Math.abs((base.get(o.i)||k+1)-(k+1))>=3).length;
  $('#movers').textContent=moved?t.smovers(moved):t.baseOrder;
}
function renderTop(){
  const t=T(), tot=BLOCKS.reduce((s,b)=>s+W[b.k],0)||1;
  BLOCKS.forEach(b=>$('#o_'+b.k).textContent=Math.round(100*W[b.k]/tot)+'%');
  $('#wsum').textContent=BLOCKS.reduce((s,b)=>s+W[b.k],0)===0?t.noWeights:t.normalized;
  if(mode==='seasons') return renderTopSeasons();
  if(mode==='year') return renderTopYear();
  if(mode==='esp') return;
  // el top en vivo respeta el filtro activo (no la búsqueda por nombre)
  const f=pFilt(), pool=scored.filter(o=>f(o.p)), bp=basePos(), all=filter==='all'&&posF==='all';
  const lab=document.querySelector('[data-i18n="c_live"]');
  if(lab) lab.textContent=t.c_live+filtTag(false);
  $('#live').innerHTML=pool.slice(0,10).map((o,k)=>{
    const pos=k+1, d=(bp.get(o.i)||pos)-pos;
    const m=d>0?`<span class="delta up">▲${d}</span>`:d<0?`<span class="delta down">▼${-d}</span>`:'';
    const gr=all?'':`<span style="font-family:Archivo;font-size:10.5px;font-weight:600;color:var(--ink-soft);margin-left:6px">#${o.rk} ${t.overall}</span>`;
    return `<div class="lrow" data-go="${o.rk}"><span class="lr num">${pos}</span>
      <span class="ln">${get(o.p,'n')}${m}${gr}</span><span class="ls num">${o.s.toFixed(1)}</span></div>`;}).join('');
  $('#live').querySelectorAll('.lrow').forEach(el=>el.onclick=()=>{
    const o=scored[+el.dataset.go-1];
    query=''; $('#q').value=''; applyView();
    const idx=view.indexOf(o);
    openRk=o.rk; shown=Math.max(shown,idx+5); renderTable();
    document.querySelector('tr.open')?.scrollIntoView({block:'center'});});
  const moved=pool.slice(0,25).filter((o,k)=>Math.abs((bp.get(o.i)||k+1)-(k+1))>=3).length;
  $('#movers').textContent=moved?t.movers(moved):t.baseOrder;
}

function setHead(){
  const t=T(), th=document.querySelectorAll('table:not(.seas) thead th');
  if(th.length>=4&&mode==='esp'){ th[1].textContent=espV==='s'?t.th_season:t.th_player;
    th[2].className='rw'; th[2].textContent=t.esp.thr[espV]; th[3].textContent=t.esp.thn; return; }
  if(th.length>=4){ th[2].className='bar'; th[3].textContent=t.th_score; th[1].textContent=mode==='seasons'?t.th_season:t.th_player;
    th[2].innerHTML=`${t.th_bar}<span class="keyd">${BLOCKS.map(b=>`<i style="background:${b.c}" title="${bn(b.k)}"></i>`).join('')}</span>`; }
}
function renderSeasons(){
  const t=T(), tot=BLOCKS.reduce((s,b)=>s+W[b.k],0)||1;
  const maxS=sscored.length?sscored[0].s:1;
  const slice=sview.slice(0,sShown);
  const isF=sFilter!=='all'||posF!=='all'||!!TEAM, fpos=new Map();
  if(isF){const f=sFilt(); let k=0; for(const o of sscored) if(f(o.r)) fpos.set(o.i,++k);}
  $('#count').textContent=t.scount(sview.length.toLocaleString(loc()),((era&&ERA&&ERA.sn)||SN).toLocaleString(loc()));
  $('#tb').innerHTML=slice.map(o=>{
    const r=o.r, parts=BLOCKS.map(b=>({c:b.c,n:bn(b.k),v:(W[b.k]/tot)*(sg(r,b.k)-(SMIN[b.k]||0))}));
    const sum=parts.reduce((s,x)=>s+x.v,0)||1;
    const bar=`<div class="stack" style="width:${Math.max(4,100*o.s/maxS)}%">`+
      parts.map(x=>`<i style="width:${100*x.v/sum}%;background:${x.c}" title="${x.n}"></i>`).join('')+'</div>';
    const tg=[sg(r,'mvp')&&t.tag.mvp, sg(r,'dpoy')&&t.tag.dpoy, sg(r,'champ')&&t.tag.ring, sg(r,'fmvp')&&t.tag.fmvp]
      .filter(Boolean).map(x=>`<span class="flag aw">${x}</span>`).join('');
    const op=openS===o.i;
    return `<tr class="main${op?' open':''}" data-si="${o.i}">
      <td class="rk num">${isF?fpos.get(o.i):o.rk}</td>
      <td class="nm">${sg(r,'n')}${tg}<small>${seasonLabel(sg(r,'y'))} · ${sg(r,'tm')}${sg(r,'lg')==='ABA'?' · ABA':''}${isF?` · #${o.rk} ${t.overall}`:''}</small></td>
      <td class="bar">${bar}</td><td class="sc num">${o.s.toFixed(1)}</td></tr>`+(op?sdetail(r,o):'');
  }).join('');
  $('#tb').querySelectorAll('tr.main').forEach(tr=>tr.onclick=()=>{
    const i=+tr.dataset.si; openS=openS===i?null:i; renderTable();});
  $('#more').hidden=sview.length<=sShown;
  $('#more').textContent=t.smore((sview.length-sShown).toLocaleString(loc()));
}
function sblocks(r,o){
  const t=T(), d=t.card.dx, id=sg(r,'id'), y=sg(r,'y'), key=id+'-'+y;
  if(OPENX_ID!==key){ OPENX.clear(); OPENX_ID=key; }
  loadDet(id);
  const lv=!!sg(r,'live')&&YSCN&&YLOADED===y;
  const rows=BLOCKS.map(b=>{
    const v=sg(r,b.k), op=OPENX.has(b.k), on=!lv||YSCN.ks.includes(b.k), w=on?Math.min(50,Math.abs(v)/7*50):0;
    const ct=lv?(on&&YSCN.tot?100*(W[b.k]/YSCN.tot)*(v-(SMIN[b.k]||0))/((YSCN.hi-YSCN.lo)||1):null)
               :100*(W[b.k]/SSCN.tot)*(v-(SMIN[b.k]||0))/((SSCN.hi-SSCN.lo)||1);
    return `<button type="button" class="xr" data-k="${b.k}" data-id="${id}" data-y="${y}" aria-expanded="${op}">
      <span class="bl">${bn(b.k)}</span>
      <span class="bb"><i style="background:${b.c};${v>=0?`left:50%;width:${w}%`:`right:50%;width:${w}%`}"></i></span>
      <span class="bv">${on?(v>=0?'+':'')+v.toFixed(2):'—'}</span>
      <span class="xc">${ct==null?'—':'+'+ct.toFixed(1)}</span></button>
      <div class="xp" data-k="${b.k}"${op?'':' hidden'}>${op?'<p class="pnote">'+d.loading+'</p>':''}</div>`;}).join('');
  if(OPENX.size) loadDet(id).then(det=>{ for(const k of OPENX) fillS(id,y,k,det); });
  return `<div class="card xb" style="grid-column:1/-1"><h4>${d.title}</h4>
    <p class="pnote" style="margin:0 0 10px">${lv?t.sx.hintLive:t.sx.hint}</p>${rows}
    <p class="pnote"><b>${d.total}: ${o.s.toFixed(1)}</b></p>
    <p class="pnote">${t.sd.note(SN.toLocaleString(loc()))}</p></div>`;
}
function fillS(id,y,k,det){
  const box=document.querySelector(`.xp[data-k="${k}"]`), btn=document.querySelector(`.xr[data-k="${k}"][data-id="${id}"][data-y="${y}"]`);
  if(!box||!btn) return;
  const r=(YLOADED===+y?YROWS.find(q=>sg(q,'id')===id):null)||S.find(q=>sg(q,'id')===id&&sg(q,'y')===+y);
  box.innerHTML=det&&r? spanel(r,k,det) : `<p class="pnote">${T().card.dx.fail}</p>`;
}
// métricas de cada bloque en una temporada: [columna del valor, formato, columna del z, peso]
const SMET={PROD:[[10,1,26,.40],[11,1,27,.20],[12,1,28,.20],[13,1,29,.10],[14,1,30,.10]],
  EFIC:[[16,'s',31,.70],[17,1,32,.30]], IMPACTO:[[19,3,34,.50],[20,1,35,.50]],
  DEF:[[21,1,36,.40],[22,3,37,.30],[23,1,38,.10],[24,1,39,.10],[25,1,40,.10]]};
function spanel(r,k,det){
  const t=T(), d=t.card.dx, e=t.sx, y=sg(r,'y'), lg=sg(r,'lg'), v=sg(r,k), n=SN.toLocaleString(loc());
  const fv=(x,f)=>x==null?'—':f==='s'?(x>=0?'+':'')+nf(x):f===3?Number(x).toFixed(3):nf(x);
  if(SMET[k]){
    const x=(det.s||[]).find(q=>q[0]===y&&q[2]===lg)||(det.s||[]).find(q=>q[0]===y);
    if(!x||x.length<41) return `<p class="pnote">${d.fail}</p>`;
    const M=SMET[k], ws=M.reduce((s,m)=>s+(x[m[2]]!=null?m[3]:0),0)||1;
    let h=xtable(e.cols, M.map((m,i)=>[e.m[k][i], fv(x[m[0]],m[1]), zf(x[m[2]]), Math.round(m[3]*100)+' %', x[m[2]]==null?'—':zf(m[3]*x[m[2]]/ws)]));
    const sv=x[{PROD:6,EFIC:7,IMPACTO:8,DEF:9}[k]];
    h+=`<p class="pnote">${e.season(zf(sv),lg==='ABA')}${M.some(m=>x[m[2]]==null)?' '+e.missing:''}</p>`;
    if(k==='EFIC') h+=`<p class="pnote">${e.ts(pc(x[15]))} ${e.tov}</p>`;
    if(k==='DEF'){
      const a=(det.a||[]).find(q=>q[0]===y)||[];
      h+=`<p class="pnote">${e.defPG(nf(x[13]),nf(x[14]),nf(x[41]))}</p>`;
      h+=`<p class="pnote">${e.def(d.tier[a[5]]||'—', a[7]?pc(a[7])+(a[8]?' ★':''):'—')}</p>`;
    }
    if(sg(r,'live')) h+=`<p class="pnote">${e.liveZ(YLIVE.minq)}</p>`;
    return h+`<p class="pnote">${e.zNote}</p><p class="pnote"><b>${e.fin(zf(v),n)}</b></p>`;
  }
  const wait=!!sg(r,'live')&&YSCN&&!YSCN.ks.includes(k);
  if(wait&&k==='PLAYOFFS') return `<p class="pnote">${e.poWait}</p>`;
  if(wait&&k==='TITULOS') return `<p class="pnote">${e.rWait}</p>`;
  if(k==='PLAYOFFS'){
    const pr=(det.po||[]).filter(q=>q[0]===y), pw=sg(r,'pow')||0;
    let h='';
    if(pw>0&&pr.length) h+=xtable(d.poCols, pr.map(q=>[seasonLabel(q[0]),q[1],q[2]??'—',mil(q[3]),nf(q[4]),nf(q[5]),nf(q[6]),nf(q[7]),nf(q[8]),zf(q[9])]));
    h+=`<p class="pnote">${pw>0?e.po(zf(sg(r,'poz')),zf(sg(r,'poe')),th(pw),zf(sg(r,'pol')),nf(sg(r,'pows'))):sg(r,'live')?e.poLive(zf(sg(r,'poe'))):e.poNone(zf(sg(r,'poe')))}</p>`;
    return h+`<p class="pnote"><b>${e.fin(zf(v),n)}</b></p>`;
  }
  if(k==='TITULOS'){
    const rr=(det.r||[]).find(q=>q[0]===y);
    const h=sg(r,'live')&&!sg(r,'champ')?e.rLive:sg(r,'champ')?e.ring(rr&&rr[2]!=null?pf(rr[2])+' %'+(rr[4]?` (${d.best})`:''):d.noShare, nf(sg(r,'rv'),2), y<1969?e.noFmvp:sg(r,'fmvp')?t.sd.yes:t.sd.no):e.rNone;
    return `<p class="pnote">${h}</p><p class="pnote"><b>${e.finP(zf(v),n)}</b></p>`;
  }
  if(k==='PREMIOS'&&sg(r,'live')&&!sg(r,'mvps')){
    return `<p class="pnote">${e.awLive(sg(r,'potw'),YLIVE.weeks,nf(sg(r,'potwp')))}</p><p class="pnote"><b>${e.blk(zf(v))}</b></p>`;
  }
  if(k==='PREMIOS'){
    const a=(det.a||[]).find(q=>q[0]===y)||[], tm={'1st':1,'2nd':2,'3rd':3}[sg(r,'anba')]||0;
    const mv=sg(r,'mvps')?pf(sg(r,'mvps'))+' %'+(sg(r,'mvp')?` (${d.mvpWin})`:a[1]?` (${d.place(a[1])})`:''):'0';
    const an=tm?`${d.tier[tm]} = ${e.pts([0,5,3,1.5][tm])}`:'—';
    return `<p class="pnote">${e.aw(mv, an, sg(r,'as')?t.sd.yes:t.sd.no)}</p><p class="pnote"><b>${e.finP(zf(v),n)}</b></p>`;
  }
  return '';
}
// estadísticas completas de una temporada (liga regular y playoffs), con lo que trae det/<id>.json
function fillSeasonStats(id,y,lg,det){
  const t=T(), d=t.sd, c=t.card, y0=+y;
  const sh=(m,a,g)=>m==null||!a?'—':`${pc(m/a)} <small>(${nf(m/g)}/${nf(a/g)} ${d.pgs})</small>`;
  const kv=rows=>rows.filter(x=>x[1]!=null).map(x=>`<dt>${x[0]}</dt><dd>${x[1]}</dd>`).join('');
  const rs=document.querySelector(`[data-sfill="rs"][data-id="${id}"][data-y="${y}"]`);
  const x=(det&&det.s||[]).find(q=>q[0]===y0&&q[2]===lg)||(det&&det.s||[]).find(q=>q[0]===y0);
  if(rs&&x&&x.length>=52){
    const g=x[3], dr=x[41], of=x[50];
    rs.innerHTML=kv([[T().posLab,rs.querySelector('dd')?rs.querySelector('dd').textContent:'—'],
      [d.games,x[3]==null?'—':mil(x[3])],[d.min,nf(x[42])],
      [c.pts,nf(x[10])],[c.reb,nf(x[11])+(of!=null&&dr!=null?` <small>(${nf(of)} ${d.of} · ${nf(dr)} ${d.df})</small>`:'')],
      [c.ast,nf(x[12])],[c.stl,nf(x[13])],[c.blk,nf(x[14])],[c.tov,nf(x[43])],
      [d.fg,sh(x[44],x[45],g)],[d.x3,sh(x[46],x[47],g)],[d.ft,sh(x[48],x[49],g)],
      ['TS%',pc(x[15])],['PER',nf(x[18])],['BPM',nf(x[20])],[d.ws,nf(x[51])]]);
  }
  const po=document.querySelector(`[data-sfill="po"][data-id="${id}"][data-y="${y}"]`);
  const q=(det&&det.po||[]).find(r=>r[0]===y0);
  if(po&&q&&q.length>=24){
    const g=q[2];
    po.innerHTML=`<dl class="kv">${kv([[d.games,g==null?'—':mil(g)],[d.min,g&&q[3]!=null?nf(q[3]/g):'—'],
      [c.pts,nf(q[4])],[c.reb,nf(q[5])],[c.ast,nf(q[6])],[c.stl,nf(q[15])],[c.blk,nf(q[16])],
      [d.fg,sh(q[17],q[18],g)],[d.x3,sh(q[19],q[20],g)],[d.ft,sh(q[21],q[22],g)],
      ['TS%',pc(q[23])],['BPM',nf(q[7])],[d.ws,nf(q[8])]])}</dl>`;
  }
}
function sdetail(r,o){
  const t=T(), d=t.sd, c=t.card, g=k=>sg(r,k);
  loadDet(g('id')).then(det=>fillSeasonStats(g('id'),g('y'),g('lg'),det));
  const yn=v=>v?d.yes:d.no;
  const po=g('pog')?`<dl class="kv"><dt>${d.games}</dt><dd>${g('pog')}</dd><dt>${d.ppg}</dt><dd>${nf(g('popg'))}</dd></dl>`
                   :`<p class="pnote" style="margin-top:0">${g('live')?d.noneLive:d.none}</p>`;
  const yb=!(mode==='year'&&YLOADED===g('y'))&&YRS[g('y')]?`<button type="button" data-act="season" data-id="${g('id')}" data-y="${g('y')}">${T().goYear(seasonLabel(g('y')))} ›</button>`:'';
  return `<tr class="det"><td colspan="4"><div class="dgrid">
    ${fbar([`<button type="button" data-act="career" data-id="${g('id')}">${T().goCareer(g('n'))} ›</button>`, yb])}
    ${seasonCard(r,o)}
    ${g('live')?lastGame(g('id')):''}
    ${moreBtn()}
    <div class="dfull"${FULLD?'':' hidden'}>
    ${sblocks(r,o)}
    <div class="card"><h4>${d.rs}</h4><dl class="kv" data-sfill="rs" data-id="${g('id')}" data-y="${g('y')}">
      <dt>${T().posLab}</dt><dd>${T().posOne[g('pos')]||'—'}</dd>
      <dt>${c.pts}</dt><dd>${nf(g('ppg'))}</dd><dt>${c.reb}</dt><dd>${nf(g('rpg'))}</dd><dt>${c.ast}</dt><dd>${nf(g('apg'))}</dd>
      <dt>${c.stl}</dt><dd>${nf(g('spg'))}</dd><dt>${c.blk}</dt><dd>${nf(g('bpg'))}</dd>
      <dt>TS%</dt><dd>${pc(g('ts'))}</dd><dt>PER</dt><dd>${nf(g('per'))}</dd><dt>BPM</dt><dd>${nf(g('bpm'))}</dd></dl></div>
    <div class="card"><h4>${d.po}</h4><div data-sfill="po" data-id="${g('id')}" data-y="${g('y')}">${po}</div></div>
    <div class="card"><h4>${d.aw}</h4><dl class="kv">
      <dt>MVP</dt><dd>${yn(g('mvp'))} <small>(${nf(g('mvps'),2)} ${d.mvpv})</small></dd>
      <dt>DPOY</dt><dd>${g('y')<1983?'—':yn(g('dpoy'))}</dd><dt>${d.adef}</dt><dd>${g('y')<1969?'—':d.tierAD[g('adt')||0]}</dd>
      <dt>${d.anba}</dt><dd>${g('anba')?c.dx.tier[{'1st':1,'2nd':2,'3rd':3}[g('anba')]]||g('anba'):'—'}</dd><dt>${d.as}</dt><dd>${yn(g('as'))}</dd>
      <dt>${d.ring}</dt><dd>${yn(g('champ'))}</dd><dt>${d.fmvp}</dt><dd>${yn(g('fmvp'))}</dd></dl></div>
    </div>
    ${fend()}
  </div></td></tr>`;
}
function renderTable(){
  document.body.classList.toggle('esp',mode==='esp'); $('#espbar').hidden=mode!=='esp';
  setHead(); syncURL();
  if(mode==='seasons') return renderSeasons();
  if(mode==='year') return renderYear();
  if(mode==='esp') return renderEsp();
  const t=T(), tot=BLOCKS.reduce((s,b)=>s+W[b.k],0)||1;
  const maxS=scored.length?scored[0].s:1;
  const slice=view.slice(0,shown);
  // con un filtro activo se numera dentro del filtro, igual que el top de la derecha
  const isF=filter!=='all'||posF!=='all', fpos=new Map();
  if(isF){const f=pFilt(); let k=0; for(const o of scored) if(f(o.p)) fpos.set(o.i,++k);}
  $('#count').textContent=t.count(view.length.toLocaleString(loc()),P.length.toLocaleString(loc()));
  $('#tb').innerHTML=slice.map(o=>{
    const p=o.p, parts=BLOCKS.map(b=>({c:b.c,n:bn(b.k),v:(W[b.k]/tot)*(get(p,b.k)-MINS[b.k])}));
    const sum=parts.reduce((s,x)=>s+x.v,0)||1;
    const bar=`<div class="stack" style="width:${Math.max(4,100*o.s/maxS)}%">`+
      parts.map(x=>`<i style="width:${100*x.v/sum}%;background:${x.c}" title="${x.n}"></i>`).join('')+'</div>';
    const rec1=recs(p).filter(x=>x.r===1).map(x=>t.card.cat[x.k].toUpperCase()).join(', ');
    const fl=(rec1?`<span class="flag">${t.record} ${rec1}</span>`:'')+
      (get(p,'cov')<0.75?`<span class="flag warn">${t.partial}</span>`:'');
    const op=openRk===o.rk;
    return `<tr class="main${op?' open':''}" data-rk="${o.rk}">
      <td class="rk num">${isF?fpos.get(o.i):o.rk}</td>
      <td class="nm">${get(p,'n')}${fl}<small>${get(p,'y0')}–${get(p,'y1')} · ${get(p,'sea')} ${t.seasonsShort}${get(p,'lg')==='ABA'?' · ABA':''}${isF?` · #${o.rk} ${t.overall}`:''}</small></td>
      <td class="bar">${bar}</td><td class="sc num">${o.s.toFixed(1)}</td></tr>`+(op?detail(p,o):'');
  }).join('');
  $('#tb').querySelectorAll('tr.main').forEach(tr=>tr.onclick=()=>{
    const rk=+tr.dataset.rk; openRk=openRk===rk?null:rk; renderTable();});
  $('#more').hidden=view.length<=shown;
  $('#more').textContent=t.more((view.length-shown).toLocaleString(loc()));
}

/* ---------- ficha completa ---------- */
/* ---------- de dónde sale la nota: bloques desplegables con su detalle ---------- */
const DETC=new Map(), OPENX=new Set(); let OPENX_ID=null;
function loadDet(id){
  if(!id) return Promise.resolve(null);
  if(!DETC.has(id)) DETC.set(id, fetch(`det/${id}.json`).then(r=>r.ok?r.json():null).catch(()=>null));
  return DETC.get(id);
}
const zf=v=>v==null?'—':(v>=0?'+':'−')+Math.abs(v).toFixed(2);
const th=v=>v==null?'—':String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, LANG==='en'?',':'.');
const pf=v=>v==null?'—':(v*100).toFixed(1);
function contrib(p,k){ const sc=useBonus?97:100; return sc*(W[k]/SCN.tot)*get(p,k)/((SCN.hi-SCN.lo)||1); }
function blockRank(p,k){ const v=get(p,k); let r=1; for(const q of P) if(get(q,k)>v) r++; return r; }
/* ---------- carta del jugador y de la temporada ---------- */
// Valoración 0-99 de un bloque: la misma desviación en otra escala. 50 = la media, 10,9 puntos por desviación, +4,5 = 99
// (+4,5 es más que el máximo histórico de cualquier bloque, así que nadie queda cortado en 99).
const RSL=10.9;
const RATEC=v=>Math.max(0.5,Math.min(99.5,50+RSL*v));            // continua, para el gráfico
const RATE=v=>v==null||!Number.isFinite(v)?'—':Math.max(1,Math.min(99,Math.round(50+RSL*v)));
const RATE1=v=>Math.max(0,Math.min(99,50+RSL*v)).toFixed(1).replace('.',LANG==='es'?',':'.');   // con un decimal, al tocar el bloque
let FULLD=false;                                   // detalle completo de la ficha abierto
function pcard(o){
  const {head,att,hon,note,ctx,line}=o;
  return `<div class="pcard" style="grid-column:1/-1" data-kind="${ctx.kind}" data-id="${ctx.id}" data-y="${ctx.y||''}" data-n="${head.n.replace(/"/g,'&quot;')}">
    <div class="pc-top"><div class="pc-ovr"><b>${head.sc}</b><span>${T().pc.ovr}</span><em>#${head.rk}</em></div>
      <div class="pc-id"><h3>${head.n}</h3>${head.l.map(x=>`<p>${x}</p>`).join('')}</div></div>
    ${line?`<div class="pc-line" aria-label="${line.cap}">${line.v.map((v,i)=>`<span><b>${v==null?'—':nf(v)}</b>${T().pc.line[i]}</span>`).join('')}<em>${line.cap}</em></div>`:''}
    <div class="pc-att">${att.map(a=>a.r==='—'?`<div class="pa" style="--c:${a.c};--v:0%"><b>—</b><span>${a.l}</span><i></i></div>`
      :`<button type="button" class="pa" data-act="dist" data-k="${a.k}" aria-expanded="false" style="--c:${a.c};--v:${a.r}%"><b>${a.r}</b><span>${a.l}</span><i></i></button>`).join('')}</div>
    <div class="pc-dist" hidden></div>
    ${hon.length?`<div class="pc-hon">${hon.map(h=>`<span>${h}</span>`).join('')}</div>`:''}
    <p class="pc-note">${note}</p></div>`;
}
function playerCard(p,o){
  const g=k=>get(p,k), t=T(), h=t.pc.hon;
  const hon=[['ring',g('ring')],['fmvp',g('fmvp')],['mvp',g('mvp')],['dpoy',g('dpoy')],['ast',g('ast')]].filter(x=>x[1]>0).map(x=>h[x[0]](x[1]));
  if(g('adn')>0) hon.push(h.adef(g('adn'),g('adn1')));
  const line=pov&&g('pog')?{cap:t.pc.pgPO,v:[g('po'),g('porpg'),g('poapg'),g('pospg'),g('pobpg')]}
                         :{cap:t.pc.pgRS,v:[g('ppg'),g('rpg'),g('apg'),g('spg'),g('bpg')]};
  const teams=(g('tm')||[]).join(' · ');
  const pol=pov&&g('pog')?t.pc.poLine(mil(g('pog')),mil(Math.round(g('pomp')||0))):'';
  return pcard({head:{sc:Math.round(o.s),rk:o.rk,n:g('n'),
      l:[[t.posOne[g('pos')],`${g('y0')}–${g('y1')}`,t.pc.seas(g('sea'))].filter(Boolean).join(' · '), teams+(g('lg')&&g('lg')!=='NBA'?' · '+g('lg'):''), pol].filter(Boolean)},
    att:BLOCKS.map(b=>({k:b.k,c:b.c,l:bn(b.k),r:RATE(g(b.k))})), hon, line, note:pov?t.pc.ponote:t.pc.note, ctx:{kind:'p',id:g('id')}});
}
function seasonCard(r,o){
  const g=k=>sg(r,k), t=T(), h=t.pc.shon;
  const ex=g('live')?new Set(BLOCKS.map(b=>b.k).filter(k=>!liveKeys().includes(k))):new Set();
  const hon=[g('champ')&&h.champ, g('fmvp')&&h.fmvp, g('mvp')&&h.mvp, g('dpoy')&&h.dpoy, g('anba')&&h.anba(g('anba')), g('adt')&&h.adef(g('adt')), g('as')&&h.as].filter(Boolean);
  return pcard({head:{sc:Math.round(o.s),rk:o.rk,n:g('n'),
      l:[[t.posOne[g('pos')],seasonLabel(g('y'))].filter(Boolean).join(' · '), g('tm')+(g('lg')&&g('lg')!=='NBA'?' · '+g('lg'):'')].filter(Boolean)},
    att:BLOCKS.map(b=>({k:b.k,c:b.c,l:bn(b.k),r:ex.has(b.k)?'—':RATE(g(b.k))})), hon,
    line:{cap:t.pc.pgS,v:[g('ppg'),g('rpg'),g('apg'),g('spg'),g('bpg')]}, note:t.pc.snote, ctx:{kind:'s',id:g('id'),y:g('y')}});
}
/* ---------- gráfico de puntos de un bloque: cada punto es un jugador ---------- */
function toggleDist(btn){
  const card=btn.closest('.pcard'), box=card.querySelector('.pc-dist'), k=btn.dataset.k;
  const open=btn.getAttribute('aria-expanded')==='true';
  card.querySelectorAll('.pa[data-act]').forEach(b=>b.setAttribute('aria-expanded','false'));
  if(open){ box.hidden=true; box.innerHTML=''; card.dataset.k=''; return; }
  btn.setAttribute('aria-expanded','true'); box.hidden=false; card.dataset.k=k;
  const {kind,id,y}=card.dataset;
  if(kind==='p'){
    drawDist(card, k, P.map(p=>({id:get(p,'id'),n:get(p,'n'),v:get(p,k)})), id, null);
  } else {
    box.innerHTML=`<p class="pnote">${T().card.dx.loading}</p>`;
    loadYear(+y).then(rows=>{ if(card.dataset.k!==k) return;
      drawDist(card, k, (rows||[]).map(r=>({id:sg(r,'id'),n:sg(r,'n'),v:sg(r,k)})), id, +y); });
  }
}
const pctTxt=x=>(x>=99&&x<100?x.toFixed(1):String(Math.floor(x))).replace('.',LANG==='es'?',':'.')+' %';
function drawDist(card,k,pts,id,y){
  const box=card.querySelector('.pc-dist'), t=T(), b=BLOCKS.find(x=>x.k===k);
  pts=pts.filter(p=>p.v!=null&&Number.isFinite(p.v));
  if(!pts.length){ box.innerHTML=`<p class="pnote">${t.evoNone}</p>`; return; }
  const me=pts.find(p=>p.id===id), mean=pts.reduce((a,p)=>a+RATEC(p.v),0)/pts.length;
  let pc='';
  if(me){ const lo=pts.filter(p=>p.v<me.v-1e-9).length, eq=pts.filter(p=>Math.abs(p.v-me.v)<=1e-9).length, n=pts.length;
    if(lo===n-1&&eq===1) pc=t.pc.best;
    else if(lo===0&&eq>1) pc=t.pc.tie(pctTxt(100*eq/n));
    else pc=t.pc.better(pctTxt(100*lo/n)); }
  const W0=Math.max(260,Math.min(640,box.clientWidth||600)), H0=W0<480?132:146, L=12, R=W0-12, T0=26, B=H0-26;
  const X=r=>L+(R-L)*r/100, hash=i=>{ let x=Math.sin(i*12.9898+78.233)*43758.5453; return x-Math.floor(x); };
  const r0=W0<480?2:2.4;
  const dots=pts.map((p,i)=>p===me?'':`<circle data-i="${i}" cx="${X(RATEC(p.v)).toFixed(1)}" cy="${(T0+10+(B-T0-20)*hash(i)).toFixed(1)}" r="${r0}" fill="${b.c}" fill-opacity=".32"><title>${p.n} · ${RATE(p.v)}</title></circle>`).join('');
  const ticks=[0,25,50,75,100].map(v=>`<line x1="${X(v)}" x2="${X(v)}" y1="${B}" y2="${B+4}" stroke="currentColor" stroke-opacity=".5"/><text x="${X(v)}" y="${B+16}" text-anchor="middle">${v===100?99:v}</text>`).join('');
  const mx=X(mean), my=me?X(RATEC(me.v)):0, anchor=my<L+70?'start':my>R-70?'end':'middle';
  box.innerHTML=`<p class="pd-h"><b style="color:${b.c}">${bn(k)}</b> · ${me?`${card.dataset.n} <b>${RATE1(me.v)}</b> · <b>${pc}</b> · `:''}${t.pc.mean} <b>${Math.round(mean)}</b> · ${t.pc.npts(pts.length,y)}</p>
    <svg class="pd-svg" width="${W0}" height="${H0}" viewBox="0 0 ${W0} ${H0}" role="img" aria-label="${bn(k)}">
      <line x1="${L}" x2="${R}" y1="${B}" y2="${B}" stroke="currentColor" stroke-opacity=".35"/>${ticks}
      <line x1="${mx}" x2="${mx}" y1="${T0-4}" y2="${B}" stroke="currentColor" stroke-dasharray="3 3" stroke-opacity=".7"/>
      <text x="${mx}" y="${T0-8}" text-anchor="middle" class="pd-m">${t.pc.mean}</text>
      <g>${dots}</g>
      ${me?`<circle cx="${my}" cy="${(T0+B)/2}" r="7" fill="${b.c}" stroke="#1f1a14" stroke-width="2"/>
      <text x="${my}" y="${(T0+B)/2-12}" text-anchor="${anchor}" class="pd-me">${card.dataset.n}</text>`:''}
    </svg>
    <p class="pd-tap" aria-live="polite">${t.pc.tap}</p>`;
  box.querySelector('svg').addEventListener('click',e=>{
    const c=e.target.closest('circle[data-i]'); if(!c) return;
    const p=pts[+c.dataset.i], tp=box.querySelector('.pd-tap');
    tp.innerHTML=`${p.n} · <b>${RATE1(p.v)}</b> <button type="button" class="pd-go" data-act="${y?'season':'player'}" data-id="${p.id}" data-y="${y||''}">${t.pc.open} ›</button>`;
  });
}
/* ---------- último partido (temporada en curso) ---------- */
function lastGame(pid){
  const v=LGM[pid]; if(!v) return '';
  const g=k=>v[LGI[k]], t=T().card.lg, dec=x=>x==null?'—':String(x).replace('.',LANG==='es'?',':'.');
  const fd=x=>new Date(x+'T12:00:00Z').toLocaleDateString(LANG==='es'?'es-ES':'en-US',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
  const d=fd(g('date')), pend=g('pd')?`<p class="lg-pend">${t.pend(fd(g('pd')),`${g('phome')?t.vs:t.at} ${g('popp')}`)}</p>`:'';
  const sgn=x=>(x>0?'+':'')+dec(x);
  const won=g('tp')>g('op'), col=k=>(BLOCKS.find(b=>b.k===k)||{}).c||'var(--ink)';
  const cmp=(x,a,inv,suf='')=>a==null?'':`<i class="${(inv?x<a:x>a)?'up':(inv?x>a:x<a)?'dn':''}">${(inv?x<a:x>a)?'▲':(inv?x>a:x<a)?'▼':'='} ${dec(a)}${suf}</i>`;
  const st=(k,a,inv)=>`<span>${g(k)} ${t.u[k]} ${cmp(g(k),g(a),inv)}</span>`;
  const sh=(m,a,lab)=>`<span>${lab} ${m}/${a}</span>`;
  const tsa=g('fga')+.44*g('fta'), ts=tsa?Math.round(g('pts')/(2*tsa)*1000)/10:null;
  return `<div class="card lgame" style="grid-column:1/-1">${pend}<h4>${g('pd')?t.prevT:t.title}</h4>
    <p class="lg-head"><b>${d}</b> · ${g('home')?t.vs:t.at} ${g('opp')} (${g('home')?t.home:t.away}) · <b class="${won?'up':'dn'}">${won?t.w:t.l} ${g('tp')}-${g('op')}</b> · ${g('mp')} ${t.min} ${cmp(g('mp'),g('a_mp'))}</p>
    <div class="lg-r"><b style="--c:${col('PROD')}">${t.rows.PROD}</b><div>${st('pts','a_pts')}${st('trb','a_trb')}${st('ast','a_ast')}${st('stl','a_stl')}${st('blk','a_blk')}</div></div>
    <div class="lg-r"><b style="--c:${col('EFIC')}">${t.rows.EFIC}</b><div><span>${t.u.ts} ${ts==null?'—':dec(ts)+' %'} ${ts==null?'':cmp(ts,g('a_ts'),false,' %')}</span>${sh(g('fg'),g('fga'),t.u.fg)}${sh(g('x3p'),g('x3pa'),t.u.x3p)}${sh(g('ft'),g('fta'),t.u.ft)}${st('tov','a_tov',true)}</div></div>
    ${g('bpm')!=null||g('pm')!=null?`<div class="lg-r"><b style="--c:${col('IMPACTO')}">${t.rows.IMPACTO}</b><div>${g('bpm')!=null?`<span>BPM ${sgn(g('bpm'))} ${cmp(g('bpm'),g('a_bpm'))}</span>`:''}${g('pm')!=null?`<span>${t.pm} ${sgn(g('pm'))}</span>`:''}</div></div>`:''}
    <div class="lg-r"><b style="--c:${col('DEF')}">${t.rows.DEF}</b><div>${st('stl','a_stl')}${st('blk','a_blk')}${st('drb','a_drb')}</div></div>
    <div class="lg-r"><b style="--c:var(--ink)">${t.rows.GS}</b><div><span>${t.gs} ${dec(g('gs'))} ${cmp(g('gs'),g('a_gs'))}</span></div></div>
    <p class="pnote">${t.note}</p></div>`;
}
const moreBtn=()=>`<button type="button" class="pc-more" data-act="more" aria-expanded="${FULLD}">${FULLD?T().pc.less:T().pc.more}</button>`;
function toggleFull(btn){
  FULLD=!FULLD;
  const box=btn.closest('.dgrid').querySelector('.dfull');
  if(box) box.hidden=!FULLD;
  btn.setAttribute('aria-expanded',FULLD); btn.textContent=FULLD?T().pc.less:T().pc.more;
}
function xblocks(p,o){
  const c=T().card, d=c.dx, id=get(p,'id');
  if(OPENX_ID!==id){ OPENX.clear(); OPENX_ID=id; }
  loadDet(id);
  const sc=useBonus?97:100, base=sc*(0-SCN.lo)/((SCN.hi-SCN.lo)||1);
  const rows=BLOCKS.map(b=>{
    const v=get(p,b.k), w=Math.min(50,Math.abs(v)/7*50), ct=contrib(p,b.k), op=OPENX.has(b.k);
    return `<button type="button" class="xr" data-k="${b.k}" data-id="${id}" aria-expanded="${op}">
      <span class="bl">${bn(b.k)}</span>
      <span class="bb"><i style="background:${b.c};${v>=0?`left:50%;width:${w}%`:`right:50%;width:${w}%`}"></i></span>
      <span class="bv">${v>=0?'+':''}${v.toFixed(2)}</span>
      <span class="xc">${ct>=0?'+':'−'}${Math.abs(ct).toFixed(1)}</span></button>
      <div class="xp" data-k="${b.k}"${op?'':' hidden'}>${op?'<p class="pnote">'+d.loading+'</p>':''}</div>`;}).join('');
  if(OPENX.size) loadDet(id).then(det=>{ for(const k of OPENX) fillX(id,k,det); });
  const bt=useBonus?get(p,'bt'):0;
  return `<div class="card xb" style="grid-column:1/-1"><h4>${d.title}</h4>
    <p class="pnote" style="margin:0 0 10px">${d.hint}</p>${era?`<p class="pnote" style="margin:0 0 10px"><b>${T().eraNote}</b></p>`:''}${rows}
    <p class="pnote">${d.base}: ${base.toFixed(1)}${useBonus&&bt?` · ${d.bonus}: +${bt.toFixed(1)}`:''} · <b>${d.total}: ${o.s.toFixed(1)}</b></p>
    <p class="pnote">${c.strengthNote(P.length.toLocaleString(loc()))}${get(p,'cov')<0.75?'<br>'+c.partialNote:''}</p></div>`;
}
function fillX(id,k,det){
  const box=document.querySelector(`.xp[data-k="${k}"]`), btn=document.querySelector(`.xr[data-k="${k}"][data-id="${id}"]`);
  if(!box||!btn) return;
  const p=P.find(q=>get(q,'id')===id), d=T().card.dx;
  box.innerHTML=det? xpanel(p,k,detView(det)) : `<p class="pnote">${d.fail}</p>`;
}
function toggleX(btn){
  const k=btn.dataset.k, id=btn.dataset.id, box=btn.nextElementSibling, open=btn.getAttribute('aria-expanded')!=='true';
  btn.setAttribute('aria-expanded',open); box.hidden=!open;
  if(open){ OPENX.add(k); box.innerHTML=`<p class="pnote">${T().card.dx.loading}</p>`;
    loadDet(id).then(det=>btn.dataset.y?fillS(id,btn.dataset.y,k,det):fillX(id,k,det)); }
  else OPENX.delete(k);
}
function teamDet(det){
  const fr=TEAM, ok=t=>TFRM[t]===fr, split=new Set((det.sf||[]).map(r=>r[0]+'|'+r[2]));
  const s=[...(det.s||[]).filter(r=>!split.has(r[0]+'|'+r[2])&&ok(r[1])), ...(det.sf||[]).filter(r=>ok(r[1]))].sort((a,b)=>a[0]-b[0]);
  const main=new Map();
  for(const r of [...(det.s||[]), ...(det.sf||[])]){ if(!TFRM[r[1]]) continue; const p=main.get(r[0]); if(!p||(r[4]||0)>(p[4]||0)) main.set(r[0],r); }
  const yrs=new Set(s.map(r=>r[0])), mine=y=>main.has(y)&&ok(main.get(y)[1]), f=(det.f||{})[fr]||{};
  return {...det, s, c:f.c||det.c, pq:f.pq||det.pq, po:(det.po||[]).filter(r=>ok(r[1])), r:(det.r||[]).filter(x=>ok(x[1])),
    fm:(det.fm||[]).filter(mine), a:(det.a||[]).filter(x=>mine(x[0])), ss:(det.ss||[]).filter(x=>yrs.has(x[0]))};
}
const detView=det=>det&&TEAM?teamDet(det):!era||!det?det:{...det,
  s:(det.s||[]).filter(r=>r[0]>=Y0), c:(det.e||{}).c||det.c,
  po:(det.po||[]).filter(r=>r[0]>=Y0), pq:(det.e||{}).pq||det.pq,
  r:(det.r||[]).filter(x=>x[0]>=Y0), fm:(det.fm||[]).filter(y=>y>=Y0), a:(det.a||[]).filter(x=>x[0]>=Y0),
  ss:(det.ss||[]).filter(x=>x[0]>=Y0)};
function xtable(head,rows,bold){
  return `<div class="xt"><table class="seas"><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${
    rows.map((r,i)=>`<tr${bold&&bold(i)?' class="xbold"':''}>${r.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function xpanel(p,k,det){
  const d=T().card.dx, sl=y=>seasonLabel(y);
  const rk=`<p class="xrk">${d.rankIn(th(blockRank(p,k)),th(P.length))}</p>`;
  if(['PROD','EFIC','IMPACTO','DEF'].includes(k)){
    const bi={PROD:6,EFIC:7,IMPACTO:8,DEF:9}[k];
    const ss=(det.s||[]).filter(r=>r[5]&&r[bi]!=null).sort((a,b)=>b[bi]-a[bi]);
    const stat={PROD:r=>[nf(r[10]),nf(r[11]),nf(r[12]),nf(r[13]),nf(r[14])],
      EFIC:r=>[pf(r[15]),r[16]==null?'—':(r[16]>=0?'+':'')+nf(r[16]),nf(r[17])],
      IMPACTO:r=>[r[19]==null?'—':r[19].toFixed(3),nf(r[20])],
      DEF:r=>[nf(r[21]),r[22]==null?'—':r[22].toFixed(3),nf(r[23]),nf(r[24]),nf(r[25])]}[k];
    const cc=(det.c||{})[k]||[];
    let h=rk+`<p class="pnote">${d.career(zf(cc[0]),zf(cc[1]),zf(cc[2]),zf(cc[3]))}</p>`;
    if(k==='DEF'){
      const a=det.a||[]; const a1=a.filter(x=>x[5]===1).length, a2=a.filter(x=>x[5]===2).length;
      const dw=a.filter(x=>x[8]).length, dv=a.filter(x=>x[7]).length;
      h+=`<p class="pnote">${d.defRec(a1,a2,dw,dv)}</p>`;
    }
    if(k==='DEF'){
      const aw=new Map((det.a||[]).map(x=>[x[0],x]));
      const adc=y=>{ const x=aw.get(y)||[]; return (d.tierS[x[5]]||'—')+(x[8]?' · DPOY':''); };
      h+=`<p class="pnote">${d.allSeasons(ss.length)}</p>`;
      h+=xtable([d.season,d.team,d.value,d.defX[3],...d.defX.slice(0,3),...d.cols[k]], ss.map(r=>[sl(r[0]),r[1]+(r[2]==='ABA'?' · ABA':''),zf(r[bi]),
        adc(r[0]),nf(r[13]),nf(r[14]),nf(r[41]),...stat(r)]), i=>i<3);
      return h;
    }
    h+=`<p class="pnote">${d.seasonsNote(ss.length)}</p>`;
    h+=xtable([d.season,d.team,d.value,...d.cols[k]], ss.slice(0,7).map(r=>[sl(r[0]),r[1]+(r[2]==='ABA'?' · ABA':''),zf(r[bi]),...stat(r)]), i=>i<3);
    if(ss.length>7) h+=`<p class="pnote">${d.more(ss.length-7)}</p>`;
    return h;
  }
  if(k==='PLAYOFFS'){
    const pq=det.pq, po=(det.po||[]).filter(r=>r[9]!=null).sort((a,b)=>b[9]-a[9]);
    if(!po.length) return rk+`<p class="pnote">${d.poNone}</p>`;
    let acc=0; const cnt=po.map(r=>{ const inb=acc<4000; acc+=(r[3]!=null?r[3]:(r[2]||0)*30); return inb; });
    let h=rk+`<p class="pnote">${d.poSum(zf(pq[0]),zf(pq[1]),zf(pq[2]),th(pq[3]),nf(pq[4]))}</p><p class="pnote">${d.poMark}</p>`;
    h+=xtable(d.poCols, po.slice(0,12).map(r=>[sl(r[0]),r[1],r[2]??'—',mil(r[3]),nf(r[4]),nf(r[5]),nf(r[6]),nf(r[7]),nf(r[8]),zf(r[9])]), i=>cnt[i]);
    if(po.length>12) h+=`<p class="pnote">${d.more(po.length-12)}</p>`;
    return h;
  }
  if(k==='TITULOS'){
    const r=det.r||[], fm=r.filter(x=>x[5]).length+(det.fm||[]).length;
    let h=rk;
    if(!r.length) h+=`<p class="pnote">${d.rNone}</p>`;
    else{
      const sum=r.reduce((s,x)=>s+(x[3]||0),0);
      h+=`<p class="pnote">${d.rSum(r.length,sum.toFixed(2),fm)}</p>`;
      h+=xtable(d.rCols, r.map(x=>[sl(x[0])+(x[5]?' ★':''),x[1],x[2]==null?d.noShare:pf(x[2])+'%'+(x[4]?` <small>(${d.best})</small>`:''),x[3].toFixed(2)]));
      h+=`<p class="pnote">${d.rNote}</p>`;
    }
    if((det.fm||[]).length) h+=`<p class="pnote">${d.fmvpLoss(det.fm.map(sl).join(', '))}</p>`;
    return h;
  }
  if(k==='PREMIOS'){
    const a=(det.a||[]).filter(x=>x[1]||x[4]||x[6]);
    if(!a.length) return rk+`<p class="pnote">${d.aNone}</p>`;
    const ms=a.reduce((s,x)=>s+(x[2]||0),0), an=a.filter(x=>x[4]).length, as=a.filter(x=>x[6]).length;
    return rk+`<p class="pnote">${d.aSum(ms.toFixed(2),an,as)}</p>`+
      xtable(d.aCols, a.map(x=>[sl(x[0]), x[1]?(x[3]?`<b>${d.mvpWin}</b> (${pf(x[2])}%)`:`${d.place(x[1])} (${pf(x[2])}%)`):'—', d.tier[x[4]]||'—', x[6]?'✓':'—']), i=>a[i][3]);
  }
  return '';
}
function poPanel(p){
  const id=get(p,'id'), t=T().poT;
  loadDet(id).then(det=>{
    const box=document.querySelector(`.popanel[data-id="${id}"]`); if(!box) return;
    const po=(det&&det.po)||[];
    if(!po.length){ box.innerHTML=`<p class="pnote">${t.none}</p>`; return; }
    const cell=v=>v==null?'<td>—</td>':`<td><b style="color:var(--ink)">${RATE(v)}</b></td>`;
    box.innerHTML=`<div class="xt"><table class="seas"><thead><tr>${t.h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${
      po.map(r=>`<tr${r[14]>0?' class="cnt"':''}><td>${seasonLabel(r[0])}</td><td>${r[1]}</td><td>${r[2]==null?'—':mil(Math.round(r[2]))}</td><td>${r[3]==null?'—':mil(Math.round(r[3]))}</td>${cell(r[10])}${cell(r[11])}${cell(r[12])}${cell(r[13])}<td>${r[14]>0?mil(r[14]):'—'}</td></tr>`).join('')}</tbody></table></div><p class="pnote">${t.note}</p>`;
  });
  return `<div class="card" style="grid-column:1/-1"><h4>${t.title}</h4><div class="popanel" data-id="${id}"><p class="pnote">${T().card.dx.loading}</p></div></div>`;
}
function detail(p,o){
  if(pov) return `<tr class="det"><td colspan="4"><div class="dgrid">
    ${fbar([])}
    <div class="ptop">${playerCard(p,o)}</div>
    ${lastGame(get(p,'id'))}
    ${moreBtn()}
    <div class="dfull"${FULLD?'':' hidden'}>${poPanel(p)}</div>
    ${fend()}
  </div></td></tr>`;
  const g=k=>get(p,k), c=T().card, n=P.length.toLocaleString(loc());
  const blocks=BLOCKS.map(b=>{
    const v=g(b.k), w=Math.min(50,Math.abs(v)/7*50);
    return `<div class="blk"><span class="bl">${bn(b.k)}</span>
      <span class="bb"><i style="background:${b.c};${v>=0?`left:50%;width:${w}%`:`right:50%;width:${w}%`}"></i></span>
      <span class="bv">${v>=0?'+':''}${v.toFixed(2)}</span></div>`;}).join('');

  const seas=(g('seas')||[]).map(s=>`<tr class="go" data-act="season" data-id="${g('id')}" data-y="${s[0]}"><td>${seasonLabel(s[0])} ›</td><td>${s[1]}</td><td>${nf(s[2])}</td>
    <td>${nf(s[3])}</td><td>${nf(s[4])}</td><td>${nf(s[5])}</td><td>${s[6]==null?'—':s[6].toFixed(3)}</td>
    <td>${nf(s[7])}</td></tr>`).join('');

  const lift = g('po')!=null&&g('ppg')!=null ? g('po')-g('ppg') : null;
  const plus = g('poplus');
  const poCard = !g('pog')
    ? `<div class="card"><h4>${c.po}</h4><p class="pnote" style="margin-top:0">${c.poNone}</p></div>`
    : `<div class="card"><h4>${c.po}</h4><dl class="kv">
      <dt>${c.games}</dt><dd>${mil(g('pog'))} <small>(${g('poruns')} ${c.poRuns})</small></dd>
      <dt>${c.minutes}</dt><dd>${mil(g('pomp'))}</dd>
      <dt>${c.pts}</dt><dd>${nf(g('po'))}${lift==null?'':` <small>(${lift>=0?'+':''}${nf(lift)} ${c.vsReg})</small>`}</dd>
      <dt>${c.reb}</dt><dd>${nf(g('porpg'))}</dd>
      <dt>${c.ast}</dt><dd>${nf(g('poapg'))}</dd>
      <dt>TS%</dt><dd>${pc(g('pots'))}</dd>
      <dt>PER</dt><dd>${nf(g('poper'))}</dd>
      <dt>WS</dt><dd>${nf(g('pows'))}</dd>
      <dt>BPM</dt><dd>${nf(g('pobpm'))}</dd>
      ${plus==null?'':`<dt>${c.poPlus}</dt><dd>${plus>=0?'+':'−'}${Math.abs(plus).toFixed(2)} <small>(${plus>=.1?c.plusUp:plus<=-.1?c.plusDown:c.plusEq})</small></dd>`}
    </dl></div>`;

  return `<tr class="det"><td colspan="4"><div class="dgrid">
    ${fbar([])}
    <div class="ptop">${playerCard(p,o)}${evo(p)}</div>
    ${lastGame(get(p,"id"))}
    ${moreBtn()}
    <div class="dfull"${FULLD?'':' hidden'}>
    ${xblocks(p,o)}

    <div class="card"><h4>${c.career}</h4><dl class="kv">
      <dt>${c.active}</dt><dd>${g('y0')}–${g('y1')} · ${g('sea')} ${c.seasons}</dd>
      <dt>${c.games}</dt><dd>${mil(g('g'))}</dd>
      <dt>${c.minutes}</dt><dd>${mil(g('mp'))} <small>(${nf(g('mpg'))}/${c.perGame})</small></dd>
      <dt>${c.teams}</dt><dd>${(g('tm')||[]).join(' · ')||'—'}</dd>
      <dt>${c.league}</dt><dd>${g('lg')}</dd>
      <dt>${T().posLab}</dt><dd>${T().posOne[g('pos')]||'—'}</dd>
      ${g('r10')?`<dt>${T().margin}</dt><dd>${g('r10')===g('r90')?ord(g('r10')):ord(g('r10'))+' – '+ord(g('r90'))} <small>(${T().marginNote}${g('t1')>0?' · '+T().top1(Math.round(g('t1')*100)):''})</small></dd>`:''}
    </dl></div>

    <div class="card"><h4>${c.pg}</h4><dl class="kv">
      <dt>${c.pts}</dt><dd>${nf(g('ppg'))}</dd>
      <dt>${c.reb}</dt><dd>${nf(g('rpg'))}</dd>
      <dt>${c.ast}</dt><dd>${nf(g('apg'))}</dd>
      <dt>${c.stl}</dt><dd>${nf(g('spg'))}</dd>
      <dt>${c.blk}</dt><dd>${nf(g('bpg'))}</dd>
      <dt>${c.tov}</dt><dd>${nf(g('topg'))}</dd>
    </dl></div>

    ${poCard}

    <div class="card"><h4>${c.effImp}</h4><dl class="kv">
      <dt>TS%</dt><dd>${pc(g('ts'))}</dd>
      <dt>USG%</dt><dd>${nf(g('usg'))}%</dd>
      <dt>TOV%</dt><dd>${nf(g('tovp'))}%</dd>
      <dt>PER</dt><dd>${nf(g('per'))} <small>(${c.perAvg})</small></dd>
      <dt>WS</dt><dd>${nf(g('ws'))}</dd>
      <dt>WS/48</dt><dd>${g('ws48')==null?'—':g('ws48').toFixed(3)} <small>(${c.wsAvg})</small></dd>
      <dt>BPM</dt><dd>${nf(g('bpm'))} <small>(${c.off} ${nf(g('obpm'))} · ${c.def} ${nf(g('dbpm'))})</small></dd>
      <dt>VORP</dt><dd>${nf(g('vorp'))}</dd>
    </dl></div>

    <div class="card"><h4>${c.pct}</h4><dl class="kv">
      <dt>${c.stlP}</dt><dd>${nf(g('stlp'))}%</dd>
      <dt>${c.blkP}</dt><dd>${nf(g('blkp'))}%</dd>
      <dt>${c.drbP}</dt><dd>${nf(g('drbp'))}%</dd>
      <dt>${c.orbP}</dt><dd>${nf(g('orbp'))}%</dd>
      <dt>${c.astP}</dt><dd>${nf(g('astp'))}%</dd>
    </dl>
    <h4 style="margin-top:14px">${c.totals}</h4><dl class="kv">
      <dt>${c.pts}</dt><dd>${mil(g('tpts'))}</dd>
      <dt>${c.reb}</dt><dd>${mil(g('trb'))}</dd>
      <dt>${c.ast}</dt><dd>${mil(g('tast'))}</dd>
      <dt>${c.stl}</dt><dd>${mil(g('tstl'))}</dd>
      <dt>${c.blk}</dt><dd>${mil(g('tblk'))}</dd>
      <dt>${c.tpm}</dt><dd>${mil(g('tx3p'))}</dd>
      ${recs(p).length?`<dt>${c.top5}</dt><dd>${recs(p).map(x=>`${c.cat[x.k]} ${ord(x.r)}`).join(' · ')} <small>(+${nf(g('bt'))} ${c.withBonus})</small></dd>`:''}
    </dl></div>

    <div class="card"><h4>${c.honors}</h4><dl class="kv">
      <dt>${c.rings}</dt><dd>${g('ring')}${g('best')?` <small>(${g('best')} ${c.asBest})</small>`:''}</dd>
      <dt>FINALS MVP</dt><dd>${g('fmvp')}</dd>
      <dt>MVP</dt><dd>${g('mvp')} <small>(${nf(g('mvps_v'),2)} ${c.mvpShare})</small></dd>
      <dt>DPOY</dt><dd>${g('dpoy')}</dd>
      <dt>ALL-NBA</dt><dd>${nf(g('anba'))} pts <small>(${c.anbaScale})</small></dd>
      <dt>ALL-DEF.</dt><dd>${nf(g('adef'))} pts <small>(${c.adefScale})</small></dd>
      <dt>ALL-STAR</dt><dd>${g('ast')}</dd>
    </dl></div>

    <div class="card" style="grid-column:1/-1"><h4>${c.best3}</h4>
      <table class="seas"><thead><tr>${c.cols.map(x=>`<th>${x}</th>`).join('')}</tr></thead>
      <tbody>${seas||'<tr><td colspan="8">—</td></tr>'}</tbody></table>
      <p class="pnote">${c.best3Note} ${T().goSeasons}</p>
    </div>
    </div>
    ${fend()}
  </div></td></tr>`;
}

/* ---------- pestaña Especialistas: un ranking por disciplina, aparte del índice (esp/<disciplina>.json) ---------- */
// Cada disciplina: una nota en desviaciones hecha con Dominio (z frente a su época), Por partido y Total
// (en bruto, pasados a desviaciones por percentil) y, en las de tiro, Acierto. Se enseña en la escala de la carta.
const ESPK=['pts','trb','ast','stl','blk','x3p','fta','ts','orb'], ESHOT=['x3p','fta','ts'];
const EW={D:50,PG:25,TOT:25}, EWS={D:40,PG:20,TOT:20,AC:20};
const ESPC=new Map(), ESPD={}, ESPF={};
let espK='pts', espV='c', eShown=CHUNK, openE=null;
const PBYID=new Map(PALL.map(p=>[get(p,'id'),p])), ENAME=new Map();
const enm=id=>{ const p=PBYID.get(id); return p?get(p,'n'):id; };
const enorm=id=>{ if(!ENAME.has(id)) ENAME.set(id,norm(enm(id))); return ENAME.get(id); };
function loadEsp(k){
  if(!ESPC.has(k)) ESPC.set(k, fetch(`esp/${k}.json`).then(r=>r.ok?r.json():null).catch(()=>null).then(j=>{ ESPD[k]=j; ESPF[k]=!j; return j; }));
  return ESPC.get(k);
}
// fila -> objeto (carreras y temporadas tienen columnas distintas)
const erow=(r,car)=>car?{id:r[0],rk:r[1],v:r[2],D:r[3],PG:r[4],TOT:r[5],AC:r[6],pg:r[7],tot:r[8],pct:r[9],att:r[10],n:r[11]}
  :{id:r[0],rk:r[1],y:r[2],tm:r[3],lg:r[4],pos:r[5],v:r[6],D:r[7],PG:r[8],TOT:r[9],AC:r[10],pg:r[11],tot:r[12],pct:r[13],att:r[14]};
const eNum=(v,d=1)=>v==null?'—':Number(v).toLocaleString(loc(),{minimumFractionDigits:d,maximumFractionDigits:d,useGrouping:true});
const eSgn=(v,d=1)=>v==null?'—':(v>0?'+':v<0?'−':'')+eNum(Math.abs(v),d);
const ePct=v=>v==null?'—':LANG==='es'?eNum(v)+' %':eNum(v)+'%';
function espCell(k,o){
  const e=T().esp;
  if(k==='ts') return `<b>${ePct(o.pct)}</b> TS<small>${eSgn(o.pg,1)} ${e.add}${e.pg} · ${eSgn(o.tot,0)} ${e.tot}</small>`;
  if(k==='x3p'||k==='fta') return `<b>${eNum(o.pg)}</b> ${e.u[k]}${e.pg}<small>${ePct(o.pct)} · ${eNum(o.tot,0)} ${e.tot}</small>`;
  return `<b>${eNum(o.pg)}</b> ${e.u[k]}${e.pg}<small>${eNum(o.tot,0)} ${e.tot}</small>`;
}
// lo que se enseña de cada parte en bruto
function espRaw(k,o,part,car){
  const e=T().esp;
  if(part==='D') return e.pd[car?'c':'s'];
  if(part==='PG') return k==='ts'?`${eSgn(o.pg,1)} ${e.add}${e.pg}`:`${eNum(o.pg)} ${e.u[k]}${e.pg}`;
  if(part==='TOT') return `${k==='ts'?eSgn(o.tot,0):eNum(o.tot,0)} ${e.ptot[car?'c':'s']}`;
  const att=k==='ts'?'':` · ${eNum(o.att)} ${LANG==='es'?'intentos':'att'}${e.pg}`;
  return o.AC==null?`${ePct(o.pct)}${att}. ${e.noAC(e.min[car?'c':'s'][k])}`:`${ePct(o.pct)}${k==='ts'?' TS':''}${att}`;
}
function espDetail(k,o,car){
  const t=T(), e=t.esp, w={...(ESHOT.includes(k)?EWS:EW)};
  if(o.AC==null) delete w.AC;
  const tw=Object.values(w).reduce((a,b)=>a+b,0);
  const parts=['D','PG','TOT',...(ESHOT.includes(k)?['AC']:[])].map(p=>{
    const v=o[p], on=p in w, bw=v==null?0:Math.max(2,Math.min(100,(RATEC(v)-50)/49*100));
    return `<div class="epr${on?'':' off'}"><span class="epl">${e.p[p]}${on?` <i>${Math.round(100*w[p]/tw)}${LANG==='es'?'\u00a0%':'%'}</i>`:''}</span>
      <span class="ebar"><i style="width:${bw.toFixed(1)}%"></i></span><b class="epv">${v==null?'—':RATE1(v)}</b>
      <span class="epx">${espRaw(k,o,p,car)}</span></div>`; }).join('');
  const btn=car?`<button type="button" data-act="player" data-id="${o.id}">${e.open} ›</button>`
               :`<button type="button" data-act="season" data-id="${o.id}" data-y="${o.y}">${e.openS} ›</button>`;
  return `<tr class="det"><td colspan="4"><div class="epanel">${parts}
    <p class="epf"><b>${e.formula} ${RATE1(o.v)}</b></p><div class="fbar">${btn}</div></div></td></tr>`;
}
function renderEsp(){
  const t=T(), e=t.esp, car=espV==='c', k=espK;
  $('#espk').innerHTML=ESPK.map(x=>`<button type="button" data-k="${x}" aria-pressed="${x===k}">${e.k[x]}</button>`).join('');
  $('#espv').innerHTML=['c','s'].map(v=>`<button type="button" data-v="${v}" aria-pressed="${v===espV}">${e.v[v]}</button>`).join('');
  $('#espnote').innerHTML=`${e.d[k]} ${e.how} <button type="button" class="lnk" data-open="how">${t.howto} ›</button>`;
  const D=ESPD[k];
  if(!D){
    $('#tb').innerHTML=`<tr><td colspan="4"><p class="pnote">${ESPF[k]?e.fail:t.card.dx.loading}</p></td></tr>`;
    $('#count').textContent=''; $('#more').hidden=true;
    if(!ESPF[k]) loadEsp(k).then(()=>{ if(mode==='esp'&&espK===k) renderTable(); });
    return;
  }
  const rows=(car?D.c:D.s)||[], N=(D.n||[0,0])[car?0:1];
  const q=norm(query.trim()), isP=posF!=='all', ml=v=>Number(v).toLocaleString(loc(),{useGrouping:true});
  let list=rows.map(r=>({o:erow(r,car)}));
  if(isP){ list=list.filter(x=>okPos(car?get(PBYID.get(x.o.id)||[],'pos'):x.o.pos)); list.forEach((x,i)=>x.fp=i+1); }
  if(q) list=list.filter(x=>enorm(x.o.id).includes(q));
  $('#count').textContent=e.count(ml(N),car)+(isP||q?' · '+e.inList(ml(list.length)):'');
  if(!list.length){
    $('#tb').innerHTML=`<tr><td colspan="4"><p class="pnote">${q?e.none(car):'—'}</p></td></tr>`;
    $('#more').hidden=true; return;
  }
  $('#tb').innerHTML=list.slice(0,eShown).map(x=>{
    const o=x.o, p=PBYID.get(o.id), key=car?o.id:o.id+'-'+o.y, op=openE===key, w=Math.max(2,Math.min(100,(RATEC(o.v)-50)/49*100));
    const sub=car?`${get(p||[],'y0')}–${get(p||[],'y1')} · ${o.n} ${e.sea}${p&&get(p,'lg')==='ABA'?' · ABA':''}`
                 :`${seasonLabel(o.y)} · ${o.tm}${o.lg==='ABA'?' · ABA':''}`;
    return `<tr class="main${op?' open':''}" data-ek="${key}">
      <td class="rk num">${isP?x.fp:o.rk}</td>
      <td class="nm">${enm(o.id)}<small>${sub}${isP?` · #${o.rk} ${t.overall}`:''}</small></td>
      <td class="rw"><div class="ew"><span class="ebar"><i style="width:${w.toFixed(1)}%"></i></span><span class="ev">${espCell(k,o)}</span></div></td>
      <td class="sc num">${RATE1(o.v)}</td></tr>`+(op?espDetail(k,o,car):'');
  }).join('');
  $('#tb').querySelectorAll('tr.main').forEach(tr=>tr.onclick=()=>{ openE=openE===tr.dataset.ek?null:tr.dataset.ek; renderTable(); });
  $('#more').hidden=list.length<=eShown;
  $('#more').textContent=(car?t.more:t.smore)(ml(list.length-eShown));
}
$('#espk').addEventListener('click',ev=>{ const b=ev.target.closest('button[data-k]'); if(!b||b.dataset.k===espK) return;
  espK=b.dataset.k; eShown=CHUNK; openE=null; renderTable(); });
$('#espv').addEventListener('click',ev=>{ const b=ev.target.closest('button[data-v]'); if(!b||b.dataset.v===espV) return;
  espV=b.dataset.v; eShown=CHUNK; openE=null; renderTable(); });
$('#espnote').addEventListener('click',ev=>{ const b=ev.target.closest('[data-open]'); if(b) openInfo(b.dataset.open); });

/* ---------- arranque ---------- */
bindOnce();
applyStatic();
scored=score(); BASE_ORDER=scored.map(o=>o.i);   // orden base, antes de leer la dirección
const ST=readURL();
if(ST.era) setEra(true,true);
if(ST.po) setPO(true,true);
buildControls(); syncEra(); syncPO();
syncP(); recalc();
if(ST.seasons) setMode('seasons');
if(ST.year){ const m=(ST.s||'').match(/^(.+)-(\d{4})$/); if(m&&+m[2]===YEAR) PENDY=m[1]; setMode('year'); }
if(ST.esp) setMode('esp');
syncTeam();
if(ST.tm) setTeam(ST.tm).then(()=>openFromURL(ST)); else openFromURL(ST);

/* ---------- página de información (botón ?): cómo funciona, épocas y fuentes ---------- */
const IKEYS=['how','eras','src'];
function openInfo(k, fromURL){
  const was=INFO;
  INFO=IKEYS.includes(k)?k:'how';
  $('#info').hidden=false; document.body.classList.add('infoopen');
  document.querySelectorAll('.itabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.i===INFO));
  document.querySelectorAll('#info [data-ip]').forEach(el=>el.hidden=el.dataset.ip!==INFO);
  $('#info').scrollTop=0;
  if(!was&&!fromURL){ try{history.pushState(null,'',stateURL()); infoPushed=true;}catch(e){syncURL();} }   // el "atrás" del móvil cierra la información
  else syncURL();
}
function closeInfo(viaPop){
  if(!INFO) return;
  $('#info').hidden=true; document.body.classList.remove('infoopen'); INFO=null;
  if(infoPushed&&!viaPop){ infoPushed=false; history.back(); }
  else { infoPushed=false; syncURL(); }
  $('#infobtn').focus({preventScroll:true});
}
$('#infobtn').onclick=()=>openInfo('how');
document.querySelectorAll('.itabs button').forEach(b=>b.onclick=()=>openInfo(b.dataset.i));
document.querySelectorAll('footer [data-open]').forEach(b=>b.onclick=()=>openInfo(b.dataset.open));
$('#iclose').onclick=()=>closeInfo();
$('#iback').onclick=()=>closeInfo();
window.addEventListener('popstate',()=>{ if(INFO) closeInfo(true); });
document.addEventListener('keydown',e=>{if(e.key==='Escape') closeInfo();});
if(ST.i) openInfo(ST.i,true);

/* ---------- bienvenida: primera visita ---------- */
function openWelcome(){ $('#welcome').hidden=false; $('#wl_btn').focus(); }
function closeWelcome(){
  if($('#welcome').hidden) return;
  $('#welcome').hidden=true;
  try{localStorage.setItem('statgoat_welcome','1');}catch(e){}
}
$('#wl_more').onclick=()=>{ closeWelcome(); openInfo('how'); };
$('#wl_btn').onclick=closeWelcome;
$('#welcome').addEventListener('click',e=>{if(e.target.id==='welcome') closeWelcome();});
document.addEventListener('keydown',e=>{if(e.key==='Escape') closeWelcome();});
// Si la dirección ya abre una vista concreta, no tapar la tabla; si es primera visita, mostrar la tarjeta
(function(){
  const sp=URL0;
  const linked=['w','b','t','f','sf','pos','p','s','e','po','tm','i'].some(k=>sp.has(k));
  let seen=false; try{seen=localStorage.getItem('statgoat_welcome')==='1';}catch(e){seen=true;}
  if(!linked && !seen) openWelcome();
})();
