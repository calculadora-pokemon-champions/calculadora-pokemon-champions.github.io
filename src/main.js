import {crearCombo} from './combo.js';
import {
  ACTIVABLES, aEnlace, calcular, CAMPOS, CLIMAS, datos, deEnlace, efectosDeHabilidad, especie,
  ESTADOS, estadisticas, estadoInicial, golpesPosibles, ladoNuevo, limitarPuntos, MAX_POR_STAT,
  MAX_PUNTOS, movimiento, naturaleza, objeto, piedraDe, porcentaje, puntosUsados, STATS,
} from './logica.js';

const $ = id => document.getElementById(id);
const html = String.raw;
const LADOS = {a: 'atacante', d: 'defensor'};
const NOMBRE_STAT = ['PS', 'Ataque', 'Defensa', 'At. Esp.', 'Def. Esp.', 'Velocidad'];
const CORTO = {atk: 'Atq', def: 'Def', spa: 'AtE', spd: 'DeE', spe: 'Vel'};
const NOMBRE_ESTADO = {
  brn: 'Quemado', par: 'Paralizado', psn: 'Envenenado', tox: 'Gravemente envenenado',
  slp: 'Dormido', frz: 'Congelado',
};
const CATEGORIA = {Physical: 'Físico', Special: 'Especial', Status: 'Estado'};
const mov = n => datos.movimientos[n];

let estado = deEnlace(location.hash.slice(1)) || estadoInicial();
const combos = {};

// ---------------------------------------------------------------- opciones de las listas

const opcion = (valor, texto, extra) => ({valor, texto, ...extra});
const POKEMON = Object.entries(datos.pokemon).map(([v, p]) => opcion(v, p.n, {
  tipo: especie(v).types[0], nota: especie(v).types.map(t => datos.tipos[t]).join(' / '),
}));
const esPiedra = n => !!objeto(n)?.megaStone;
const OBJETOS = [
  opcion('', 'Sin objeto'),
  ...Object.entries(datos.objetos).filter(([v]) => !esPiedra(v))
    .map(([v, t]) => opcion(v, t, {grupo: 'Objetos'})),
  ...Object.entries(datos.objetos).filter(([v]) => esPiedra(v))
    .map(([v, t]) => opcion(v, t, {grupo: 'Megapiedras'})),
];
const categoria = m => m.category || 'Status';
const MOVIMIENTOS = Object.entries(datos.movimientos).map(([v, t]) => {
  const m = movimiento(v);
  const potencia = m.basePower ? `, ${m.basePower}` : '';
  return opcion(v, t, {
    tipo: m.type, nota: `${datos.tipos[m.type] ?? ''}, ${CATEGORIA[categoria(m)].toLowerCase()}${potencia}`,
  });
});

function opcionesHabilidad(k) {
  const p = datos.pokemon[estado[k].pokemon];
  return [
    ...p.h.map(v => opcion(v, datos.habilidades[v], {grupo: `De ${p.n}`})),
    ...Object.entries(datos.habilidades).filter(([v]) => !p.h.includes(v))
      .map(([v, t]) => opcion(v, t, {grupo: 'Todas las demás'})),
  ];
}

function opcionesMovimiento() {
  const p = datos.pokemon[estado.a.pokemon];
  const vacio = opcion('', 'Sin movimiento');
  if (!p.r) return [vacio, ...MOVIMIENTOS];
  const propios = new Set(p.r);
  return [
    vacio,
    ...MOVIMIENTOS.filter((_, i) => propios.has(i)).map(o => ({...o, grupo: `De ${p.n}`})),
    ...MOVIMIENTOS.filter((_, i) => !propios.has(i)).map(o => ({...o, grupo: 'Todos los demás'})),
  ];
}

// ---------------------------------------------------------------- estructura

const opciones = pares => pares.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
const combo = (id, nombre) => html`
  <div class="combo" id="c-${id}" data-nombre="${nombre}">
    <input type="text" id="${id}" aria-label="${nombre}" enterkeyhint="done">
  </div>`;

function plantillaLado(k) {
  const L = LADOS[k];
  const Titulo = L[0].toUpperCase() + L.slice(1);
  const naturalezas = Object.entries(datos.naturalezas).map(([v, t]) => {
    const {plus, minus} = naturaleza(v);
    return [v, plus && plus !== minus ? `${t} (+${CORTO[plus]} −${CORTO[minus]})` : `${t} (neutra)`];
  });
  const cambios = Array.from({length: 13}, (_, i) => 6 - i)
    .map(n => [n, n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0']);
  return html`
    <div class="lado-cab">
      <h2 id="t-${k}">${Titulo}</h2>
      <p class="tipos" id="${k}-tipos"></p>
    </div>
    <div class="principal">${combo(`${k}-pokemon`, `Pokémon ${L}`)}</div>
    <div class="campos">
      <label class="dato"><span>Naturaleza</span>
        <select id="${k}-naturaleza">${opciones(naturalezas)}</select></label>
      <div class="dato"><span aria-hidden="true">Habilidad</span>${combo(`${k}-habilidad`, `Habilidad del ${L}`)}</div>
      <div class="dato"><span aria-hidden="true">Objeto</span>${combo(`${k}-objeto`, `Objeto del ${L}`)}</div>
      <label class="dato"><span>Estado</span>
        <select id="${k}-estado">${opciones([['', 'Sano'], ...ESTADOS.map(s => [s, NOMBRE_ESTADO[s]])])}</select></label>
    </div>
    <label class="casilla ancho" id="${k}-activa-caja" hidden>
      <input type="checkbox" id="${k}-activa"><span id="${k}-activa-texto"></span></label>
    <label class="dato linea" id="${k}-caidos-caja" hidden><span>Aliados debilitados</span>
      <select id="${k}-caidos">${opciones([0, 1, 2, 3, 4, 5].map(n => [n, n]))}</select></label>
    <label class="dato linea" id="${k}-rivalidad-caja" hidden><span>Sexo del rival</span>
      <select id="${k}-rivalidad">${opciones([[0, 'Sin sexo'], [1, 'El mismo'], [2, 'El contrario']])}</select></label>
    <div class="ps-actuales">
      <label for="${k}-ps">PS actuales</label>
      <input type="range" id="${k}-ps-barra" min="1" aria-label="PS actuales del ${L}">
      <input type="number" id="${k}-ps" min="1" inputmode="numeric">
      <span id="${k}-ps-max"></span>
    </div>
    <fieldset class="stats">
      <legend>Puntos de característica</legend>
      <output class="contador" id="${k}-contador"></output>
      <div class="stat cab" aria-hidden="true"><span></span><span></span><span>Puntos</span><span>Total</span><span>Cambio</span></div>
      ${STATS.map((s, i) => html`
        <div class="stat">
          <span class="nombre" id="${k}-n${i}">${NOMBRE_STAT[i]}</span>
          <input type="range" id="${k}-b${i}" min="0" max="${MAX_POR_STAT}" tabindex="-1" aria-label="${NOMBRE_STAT[i]}: puntos (deslizador)">
          <input type="number" id="${k}-p${i}" min="0" max="${MAX_POR_STAT}" inputmode="numeric" aria-label="${NOMBRE_STAT[i]}: puntos">
          <output id="${k}-t${i}"></output>
          ${i ? `<select id="${k}-c${i}" aria-label="${NOMBRE_STAT[i]}: cambio de nivel">${opciones(cambios)}</select>` : '<span></span>'}
        </div>`).join('')}
    </fieldset>`;
}

function radios(nombre, leyenda, pares) {
  return html`<fieldset class="grupo-radio"><legend>${leyenda}</legend><div class="segmentos">
    ${pares.map(([v, t]) => `<label><input type="radio" name="${nombre}" value="${v}"><span>${t}</span></label>`).join('')}
  </div></fieldset>`;
}
const casilla = (k, t) =>
  `<label class="casilla"><input type="checkbox" id="x-${k}"><span>${t}</span></label>`;

function montar() {
  $('atacante').innerHTML = plantillaLado('a');
  $('defensor').innerHTML = plantillaLado('d');
  $('movimientos').innerHTML = html`
    <div class="mov-cab"><h2 id="t-mov">Movimientos</h2>
      ${radios('modo', 'Tipo de combate', [['individual', 'Individual'], ['dobles', 'Doble']])}</div>
    <ol class="mov-lista">${[0, 1, 2, 3].map(i => html`
      <li class="mov" id="mov-${i}">
        <div class="mov-fila">${combo(`m-${i}`, `Movimiento ${i + 1}`)}
          <select id="g-${i}" aria-label="Número de golpes del movimiento ${i + 1}" hidden></select></div>
        <button type="button" class="mov-res" id="v-${i}" aria-pressed="false">
          <strong id="mp-${i}"></strong><span id="mk-${i}"></span></button>
      </li>`).join('')}</ol>`;
  $('campo').innerHTML = html`
    <h2 id="t-campo">Campo de batalla</h2>
    ${radios('clima', 'Clima', [['', 'Ninguno'], ['Sun', 'Sol'], ['Rain', 'Lluvia'], ['Sand', 'Arena'], ['Snow', 'Nieve']])}
    ${radios('campo', 'Campo', [['', 'Ninguno'], ...CAMPOS.map(c => [c, mov(`${c} Terrain`).replace(/^Campo (de )?/, '')])])}
    <div class="casillas">
      <fieldset><legend>Protegen al defensor</legend>
        ${casilla('reflejo', mov('Reflect'))}${casilla('pantalla', mov('Light Screen'))}${casilla('velo', mov('Aurora Veil'))}</fieldset>
      <fieldset><legend>Ayudan al atacante</legend>
        ${casilla('refuerzo', mov('Helping Hand'))}${casilla('critico', 'Golpe crítico')}</fieldset>
    </div>`;
  const [anio, mes, dia] = datos.fecha.split('-').map(Number);
  $('fecha').textContent = `Datos del ${new Intl.DateTimeFormat('es-ES', {dateStyle: 'long'})
    .format(new Date(anio, mes - 1, dia))}.`;
}

// ---------------------------------------------------------------- eventos

function cambiarPokemon(k, nombre) {
  const anterior = estado[k], otro = estado[k === 'a' ? 'd' : 'a'];
  const nuevo = ladoNuevo(nombre);
  // El reparto y la naturaleza se conservan al pasar de un Pokémon a su mega o viceversa.
  const base = n => especie(n).baseSpecies || n;
  if (base(anterior.pokemon) === base(nombre)) {
    for (const c of ['naturaleza', 'puntos', 'cambios', 'estado', 'movimientos', 'golpes']) nuevo[c] = anterior[c];
    if (!nuevo.objeto && anterior.objeto && !esPiedra(anterior.objeto)) nuevo.objeto = anterior.objeto;
  }
  estado[k] = nuevo;
  efectosDeHabilidad(estado, anterior.habilidad, nuevo.habilidad, otro.habilidad);
  if (k === 'a') estado.elegido = 0;
}

function escuchar() {
  for (const k of ['a', 'd']) {
    const L = () => estado[k];
    const alCambiar = (id, fn, evento = 'change') =>
      $(`${k}-${id}`).addEventListener(evento, e => { fn(e.target); actualizar(); });
    combos[`${k}-pokemon`] = crearCombo($(`c-${k}-pokemon`), {
      opciones: () => POKEMON, alElegir: v => { cambiarPokemon(k, v); actualizar(); },
    });
    combos[`${k}-habilidad`] = crearCombo($(`c-${k}-habilidad`), {
      opciones: () => opcionesHabilidad(k),
      alElegir: v => {
        efectosDeHabilidad(estado, L().habilidad, v, estado[k === 'a' ? 'd' : 'a'].habilidad);
        Object.assign(L(), {habilidad: v, activa: false, caidos: 0, rivalidad: 0});
        actualizar();
      },
    });
    combos[`${k}-objeto`] = crearCombo($(`c-${k}-objeto`), {
      opciones: () => OBJETOS, alElegir: v => { L().objeto = v; actualizar(); },
    });
    alCambiar('naturaleza', t => { L().naturaleza = t.value; });
    alCambiar('estado', t => { L().estado = t.value; });
    alCambiar('activa', t => { L().activa = t.checked; });
    alCambiar('caidos', t => { L().caidos = Number(t.value); });
    alCambiar('rivalidad', t => { L().rivalidad = Number(t.value); });
    const ponerPS = t => {
      const max = estadisticas(L()).hp;
      const v = Math.trunc(Number(t.value));
      if (!t.value || !Number.isFinite(v)) return;
      L().ps = v >= max ? null : Math.max(1, v);
    };
    alCambiar('ps', ponerPS, 'input');
    alCambiar('ps-barra', ponerPS, 'input');
    STATS.forEach((_, i) => {
      const poner = t => { L().puntos[i] = limitarPuntos(L().puntos, i, t.value); ajustarPS(L()); };
      alCambiar(`b${i}`, t => { poner(t); t.value = L().puntos[i]; }, 'input');
      alCambiar(`p${i}`, t => { poner(t); if (Number(t.value) > L().puntos[i]) t.value = L().puntos[i]; }, 'input');
      if (i) alCambiar(`c${i}`, t => { L().cambios[i - 1] = Number(t.value); });
    });
  }
  // Al salir de un campo numérico se muestra el valor que de verdad se está usando.
  document.addEventListener('focusout', e => { if (e.target.type === 'number') setTimeout(pintar); });
  document.addEventListener('focusin', e => { if (e.target.type === 'number') e.target.select(); });

  for (let i = 0; i < 4; i++) {
    combos[`m-${i}`] = crearCombo($(`c-m-${i}`), {
      opciones: opcionesMovimiento,
      alElegir: v => {
        estado.a.movimientos[i] = v;
        estado.a.golpes[i] = 0;
        if (v) estado.elegido = i;
        actualizar();
      },
    });
    $(`v-${i}`).addEventListener('click', () => { estado.elegido = i; actualizar(); });
    $(`g-${i}`).addEventListener('change', e => {
      estado.a.golpes[i] = Number(e.target.value);
      estado.elegido = i;
      actualizar();
    });
  }
  const radio = (nombre, fn) => document.querySelectorAll(`[name=${nombre}]`).forEach(r =>
    r.addEventListener('change', () => { fn(r.value); actualizar(); }));
  radio('modo', v => { estado.dobles = v === 'dobles'; });
  radio('clima', v => { estado.clima = v; });
  radio('campo', v => { estado.campo = v; });
  for (const x of ['reflejo', 'pantalla', 'velo', 'refuerzo', 'critico']) {
    $(`x-${x}`).addEventListener('change', e => { estado[x] = e.target.checked; actualizar(); });
  }

  $('intercambiar').addEventListener('click', () => {
    [estado.a, estado.d] = [estado.d, estado.a];
    estado.elegido = 0;
    actualizar();
  });
  $('reiniciar').addEventListener('click', () => {
    const anterior = estado;
    estado = estadoInicial();
    actualizar();
    avisar('Cálculo reiniciado', 'Deshacer', () => { estado = anterior; actualizar(); });
  });
  $('copiar').addEventListener('click', async () => {
    guardarEnlace();
    try {
      await navigator.clipboard.writeText(location.href);
      avisar('Enlace copiado');
    } catch {
      avisar('El navegador no deja copiar. Copia la dirección de la barra del navegador.');
    }
  });
  $('tema').addEventListener('click', () => {
    const oscuro = getComputedStyle(document.documentElement).colorScheme === 'dark';
    const tema = oscuro ? 'claro' : 'oscuro';
    document.documentElement.dataset.tema = tema;
    try { localStorage.setItem('tema', tema); } catch { /* navegación privada */ }
  });
  addEventListener('hashchange', () => {
    const leido = deEnlace(location.hash.slice(1));
    if (leido) { estado = leido; actualizar(); scrollTo(0, 0); }
  });

  $('resumen').addEventListener('click', () => {
    const suave = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollTo({top: 0, behavior: suave ? 'smooth' : 'auto'});
  });
  new IntersectionObserver(([x]) => { $('resumen').hidden = x.isIntersecting; }, {rootMargin: '-40px'})
    .observe($('resultado'));
}

/** Si bajan los PS máximos, los actuales no pueden superarlos. */
function ajustarPS(l) {
  if (l.ps !== null && l.ps >= estadisticas(l).hp) l.ps = null;
}

// ---------------------------------------------------------------- pintar

function poner(id, valor) {
  const e = $(id);
  if (e.type === 'number' && document.activeElement === e) return; // no molestar al escribir
  if (e.value !== String(valor)) e.value = valor;
}

function pintarLado(k) {
  const l = estado[k], p = datos.pokemon[l.pokemon], e = especie(l.pokemon);
  combos[`${k}-pokemon`].poner(l.pokemon, p.n);
  combos[`${k}-habilidad`].poner(l.habilidad, datos.habilidades[l.habilidad]);
  combos[`${k}-objeto`].poner(l.objeto, l.objeto ? datos.objetos[l.objeto] : 'Sin objeto');
  const caja = $(LADOS[k]);
  caja.dataset.tipo = e.types[0];
  $(`${k}-tipos`).replaceChildren(...e.types.map(t => {
    const s = document.createElement('span');
    s.dataset.tipo = t;
    s.textContent = datos.tipos[t];
    return s;
  }));
  poner(`${k}-naturaleza`, l.naturaleza);
  poner(`${k}-estado`, l.estado);
  $(`${k}-activa-caja`).hidden = !(l.habilidad in ACTIVABLES);
  $(`${k}-activa`).checked = l.activa;
  $(`${k}-activa-texto`).textContent =
    `${datos.habilidades[l.habilidad]}: ${(ACTIVABLES[l.habilidad] || '').toLowerCase()}`
      .replace('ataque del', 'Ataque del').replace('de fuego', 'de Fuego');
  $(`${k}-caidos-caja`).hidden = l.habilidad !== 'Supreme Overlord';
  poner(`${k}-caidos`, l.caidos);
  $(`${k}-rivalidad-caja`).hidden = l.habilidad !== 'Rivalry' || k !== 'a';
  poner(`${k}-rivalidad`, l.rivalidad);

  const totales = estadisticas(l);
  const {plus, minus} = naturaleza(l.naturaleza);
  $(`${k}-ps`).max = $(`${k}-ps-barra`).max = totales.hp;
  poner(`${k}-ps`, l.ps ?? totales.hp);
  poner(`${k}-ps-barra`, l.ps ?? totales.hp);
  $(`${k}-ps-max`).textContent = `de ${totales.hp}`;
  $(`${k}-contador`).textContent = `quedan ${MAX_PUNTOS - puntosUsados(l.puntos)} de ${MAX_PUNTOS}`;
  STATS.forEach((s, i) => {
    poner(`${k}-b${i}`, l.puntos[i]);
    $(`${k}-b${i}`).style.setProperty('--v', `${(l.puntos[i] / MAX_POR_STAT) * 100}%`);
    poner(`${k}-p${i}`, l.puntos[i]);
    $(`${k}-t${i}`).textContent = totales[s];
    const signo = plus !== minus && (s === plus ? 'sube' : s === minus ? 'baja' : '');
    $(`${k}-n${i}`).dataset.nat = signo || '';
    if (i) {
      poner(`${k}-c${i}`, l.cambios[i - 1]);
      $(`${k}-c${i}`).dataset.signo = Math.sign(l.cambios[i - 1]);
    }
  });
}

const rango = r => `${porcentaje(r.pctMin)} - ${porcentaje(r.pctMax)}`;
const golpesFijos = r => (r.min === r.max ? `${r.min}` : `${r.min}-${r.max}`);

function pintarMovimientos(resultados) {
  resultados.forEach((r, i) => {
    const nombre = estado.a.movimientos[i];
    combos[`m-${i}`].poner(nombre, nombre ? mov(nombre) : '');
    const li = $(`mov-${i}`);
    li.dataset.tipo = r.tipoMovimiento || (nombre && movimiento(nombre).type) || '';
    li.classList.toggle('elegido', i === estado.elegido);
    li.classList.toggle('nulo', r.tipo !== 'ok');
    $(`v-${i}`).setAttribute('aria-pressed', String(i === estado.elegido));
    $(`mp-${i}`).textContent = r.tipo === 'ok' ? rango(r) : r.tipo === 'inmune' ? '0 %' : '—';
    $(`mk-${i}`).textContent = r.frase;
    const g = $(`g-${i}`), posibles = golpesPosibles(estado.a, nombre);
    g.hidden = !posibles.length;
    if (posibles.length) {
      const porDefecto = posibles.length === 4 ? 3 : posibles.at(-1);
      g.innerHTML = opciones(posibles.map(n => [n, n === 1 ? '1 golpe' : `${n} golpes`]));
      g.value = posibles.includes(estado.a.golpes[i]) ? estado.a.golpes[i] : porDefecto;
    }
  });
}

let ultimoAnuncio;
function pintarResultado(r) {
  const nombre = r.nombre;
  const a = datos.pokemon[estado.a.pokemon].n, d = datos.pokemon[estado.d.pokemon].n;
  const caja = $('resultado');
  caja.dataset.tipo = $('resumen').dataset.tipo =
    r.tipoMovimiento || (nombre && movimiento(nombre).type) || 'Normal';
  caja.classList.toggle('nulo', r.tipo !== 'ok');
  $('r-titulo').textContent = nombre ? `${a} usa ${mov(nombre)} contra ${d}` : `${a} contra ${d}`;
  const grande = r.tipo === 'ok' ? rango(r) : r.tipo === 'inmune' ? '0 %' : '—';
  $('r-pct').textContent = grande;
  $('r-ko').textContent = r.frase;
  const min = Math.max(0, r.ps - r.max), max = Math.max(0, r.ps - r.min);
  $('r-dano').textContent = r.tipo === 'ok' ? `${golpesFijos(r)} de ${r.psMax} PS` : `0 de ${r.psMax} PS`;
  const quedan = max === 0 ? 'Le quedan 0 PS'
    : min === max ? `Le quedan ${max} PS` : `Le quedan ${min}-${max} PS`;
  $('r-quedan').textContent = quedan;
  const barra = $('barra');
  barra.style.setProperty('--min', `${(min / r.psMax) * 100}%`);
  barra.style.setProperty('--max', `${(max / r.psMax) * 100}%`);
  barra.dataset.nivel = max / r.psMax > 0.5 ? 'alto' : max / r.psMax > 0.2 ? 'medio' : 'bajo';
  barra.setAttribute('aria-label', `Barra de vida. ${quedan} de ${r.psMax}`);
  $('r-aviso').hidden = !r.avisos.length;
  $('r-aviso').textContent = r.avisos.join('. ');

  $('s-mov').textContent = nombre ? mov(nombre) : '';
  $('s-pct').textContent = grande;
  $('s-ko').textContent = r.frase;
  clearTimeout(ultimoAnuncio);
  ultimoAnuncio = setTimeout(() => {
    $('anuncio').textContent = `${$('r-titulo').textContent}: ${grande}. ${r.frase}`;
  }, 700);
}

function pintar() {
  pintarLado('a');
  pintarLado('d');
  const resultados = [0, 1, 2, 3].map(i => calcular(estado, i));
  pintarMovimientos(resultados);
  pintarResultado(resultados[estado.elegido]);
  const marcar = (nombre, valor) => document.querySelectorAll(`[name=${nombre}]`)
    .forEach(r => { r.checked = r.value === valor; });
  marcar('modo', estado.dobles ? 'dobles' : 'individual');
  marcar('clima', estado.clima);
  marcar('campo', estado.campo);
  for (const x of ['reflejo', 'pantalla', 'velo', 'refuerzo', 'critico']) $(`x-${x}`).checked = estado[x];
  $('x-refuerzo').disabled = !estado.dobles; // Refuerzo necesita un aliado
}

let espera;
function guardarEnlace() {
  clearTimeout(espera);
  history.replaceState(null, '', `#${aEnlace(estado)}`);
}
function actualizar() {
  pintar();
  // Safari limita los cambios de URL por segundo.
  clearTimeout(espera);
  espera = setTimeout(guardarEnlace, 200);
}

let avisoActivo;
function avisar(texto, accion, alPulsar) {
  const caja = $('mensaje');
  caja.replaceChildren(texto);
  if (accion) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = accion;
    b.addEventListener('click', () => { caja.hidden = true; alPulsar(); });
    caja.append(b);
  }
  caja.hidden = false;
  clearTimeout(avisoActivo);
  avisoActivo = setTimeout(() => { caja.hidden = true; }, accion ? 7000 : 3500);
}

montar();
escuchar();
pintar();
document.documentElement.classList.add('lista-para-usar');
