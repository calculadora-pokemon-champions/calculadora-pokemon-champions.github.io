// Lógica de la calculadora, sin interfaz: es lo que comprueban los tests.
// Todo el daño lo calcula el motor de Smogon; aquí solo se preparan los datos y los textos.
import {calculate, Field, Generations, Move, Pokemon} from '../motor/calc.mjs';
import datos from './datos.json' with {type: 'json'};

export {datos};
export const gen = Generations.get(0);
export const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
export const MAX_PUNTOS = 66;
export const MAX_POR_STAT = 32;

const id = texto => texto.toLowerCase().replace(/[^a-z0-9]/g, '');
const memo = (tabla, cache = new Map()) => nombre => {
  if (!cache.has(nombre)) cache.set(nombre, gen[tabla].get(id(nombre)));
  return cache.get(nombre);
};
export const especie = memo('species');
export const movimiento = memo('moves');
export const objeto = memo('items');
export const naturaleza = memo('natures');

export const NOMBRES_MOVIMIENTO = Object.keys(datos.movimientos);

// ---------------------------------------------------------------- reglas

/** Estadística final a nivel 50, tal como la calcula el motor. */
export function estadisticas(lado) {
  return crearPokemon(lado).rawStats;
}

export const puntosUsados = puntos => puntos.reduce((a, b) => a + b, 0);

/** Limita un cambio de puntos a 32 por característica y 66 en total. */
export function limitarPuntos(puntos, i, valor) {
  const libres = MAX_PUNTOS - (puntosUsados(puntos) - puntos[i]);
  return Math.max(0, Math.min(MAX_POR_STAT, libres, Math.trunc(valor) || 0));
}

const CLIMA_DE = {
  'Drought': 'Sun', 'Drizzle': 'Rain', 'Sand Stream': 'Sand', 'Snow Warning': 'Snow',
};
const CAMPO_DE = {
  'Electric Surge': 'Electric', 'Grassy Surge': 'Grassy',
  'Misty Surge': 'Misty', 'Psychic Surge': 'Psychic',
};

/**
 * El motor no activa solo el clima ni el campo de las habilidades. Al cambiar una habilidad se
 * pone el suyo; al quitarla, se retira si seguía puesto (o vuelve el del otro Pokémon).
 */
export function efectosDeHabilidad(estado, anterior, nueva, otra) {
  const siguiente = (mapa, actual) =>
    mapa[nueva] || (mapa[anterior] && mapa[anterior] === actual ? mapa[otra] || '' : actual);
  estado.clima = siguiente(CLIMA_DE, estado.clima);
  estado.campo = siguiente(CAMPO_DE, estado.campo);
}

/** Habilidades cuyo efecto depende de una situación que el usuario debe indicar. */
export const ACTIVABLES = {
  'Intimidate': 'Baja el Ataque del rival',
  'Slow Start': 'Sigue activa',
  'Flash Fire': 'Ya ha recibido un ataque de Fuego',
  'Minus': 'Aliado compatible en el campo',
  'Plus': 'Aliado compatible en el campo',
  'Unburden': 'Ya ha perdido el objeto',
  'Analytic': 'Ataca el último',
  'Stakeout': 'El rival acaba de entrar',
  'Electromorphosis': 'Ya ha recibido un golpe',
};

/** Megapiedra que corresponde a una megaevolución. */
const PIEDRAS = {};
for (const o of gen.items) {
  for (const mega of Object.values(o.megaStone || {})) PIEDRAS[mega] = o.name;
}
export const piedraDe = nombre => PIEDRAS[nombre];

export function ladoNuevo(nombre) {
  const p = datos.pokemon[nombre];
  return {
    pokemon: nombre,
    naturaleza: 'Serious',
    habilidad: p.h[0],
    activa: false,
    caidos: 0,
    rivalidad: 0,
    objeto: piedraDe(nombre) || '',
    estado: '',
    ps: null, // null = todos los PS
    puntos: [0, 0, 0, 0, 0, 0],
    cambios: [0, 0, 0, 0, 0],
    movimientos: [0, 1, 2, 3].map(i => NOMBRES_MOVIMIENTO[p.m[i]] || ''),
    golpes: [0, 0, 0, 0], // 0 = lo habitual según el motor
  };
}

export function estadoInicial() {
  const a = ladoNuevo('Garchomp');
  a.naturaleza = 'Jolly';
  a.puntos = [2, 32, 0, 0, 0, 32];
  const d = ladoNuevo('Incineroar');
  d.naturaleza = 'Careful';
  d.puntos = [32, 0, 0, 0, 0, 0];
  a.movimientos = ['Earthquake', ...a.movimientos.filter(m => m !== 'Earthquake')].slice(0, 4);
  return {
    dobles: true, clima: '', campo: '', critico: false, refuerzo: false,
    reflejo: false, pantalla: false, velo: false, elegido: 0, a, d,
  };
}

// ---------------------------------------------------------------- cálculo

function crearPokemon(lado, extra = {}) {
  const tabla = (nombres, valores) => Object.fromEntries(nombres.map((s, i) => [s, valores[i]]));
  return new Pokemon(gen, lado.pokemon, {
    nature: lado.naturaleza,
    ability: lado.habilidad,
    abilityOn: lado.activa && lado.habilidad in ACTIVABLES,
    alliesFainted: lado.habilidad === 'Supreme Overlord' ? lado.caidos : 0,
    item: lado.objeto || undefined,
    status: lado.estado,
    toxicCounter: lado.estado === 'tox' ? 1 : 0,
    evs: tabla(STATS, lado.puntos),
    boosts: tabla(STATS.slice(1), lado.cambios),
    curHP: lado.ps ?? undefined,
    ...extra,
  });
}

function sexos(lado, rival) {
  if (lado.habilidad !== 'Rivalry') return [];
  if (!lado.rivalidad || especie(rival.pokemon).gender === 'N') return ['N', 'N'];
  return ['M', lado.rivalidad === 1 ? 'M' : 'F'];
}

export function golpesPosibles(lado, nombre) {
  const m = movimiento(nombre)?.multihit;
  if (!m) return [];
  if (Array.isArray(m)) {
    if (lado.habilidad === 'Skill Link') return [];
    return Array.from({length: m[1] - m[0] + 1}, (_, i) => m[0] + i);
  }
  return movimiento(nombre).multiaccuracy ? Array.from({length: m}, (_, i) => i + 1) : [];
}

function lanzar(estado, i, sustituir) {
  const {a, d} = estado;
  const nombre = a.movimientos[i];
  const [sexoA, sexoD] = sexos(a, d);
  const hits = golpesPosibles(a, nombre).includes(a.golpes[i]) ? a.golpes[i] : undefined;
  const field = new Field({
    gameType: estado.dobles ? 'Doubles' : 'Singles',
    weather: estado.clima || undefined,
    terrain: estado.campo || undefined,
    attackerSide: {
      isHelpingHand: estado.dobles && estado.refuerzo,
      isFireBoost: a.habilidad === 'Flash Fire' && a.activa,
    },
    defenderSide: {
      isReflect: estado.reflejo, isLightScreen: estado.pantalla, isAuroraVeil: estado.velo,
    },
  });
  return calculate(gen,
    crearPokemon(a, {gender: sexoA}), crearPokemon(d, {gender: sexoD}),
    new Move(gen, nombre, {
      ability: a.habilidad, item: a.objeto || undefined, isCrit: estado.critico, hits,
      overrides: sustituir,
    }), field);
}

/** Calcula uno de los cuatro movimientos del atacante contra el defensor. */
export function calcular(estado, i = estado.elegido) {
  const nombre = estado.a.movimientos[i];
  const defensor = crearPokemon(estado.d);
  const psMax = defensor.maxHP(), ps = defensor.curHP();
  const vacio = {nombre, min: 0, max: 0, pctMin: 0, pctMax: 0, psMax, ps, ko: null, avisos: []};
  if (!nombre) return {...vacio, tipo: 'vacio', frase: 'Elige un movimiento'};

  const datosMov = movimiento(nombre);
  if (!datosMov.category || datosMov.category === 'Status') {
    return {...vacio, tipo: 'estado', frase: 'Movimiento de estado: no hace daño'};
  }
  const r = lanzar(estado, i);
  const [min, max] = r.range();

  // fullDesc() y kochance() dan error con daño 0, así que se resuelve antes.
  if (max === 0) {
    if (nombre === 'Poltergeist' && !estado.d.objeto) {
      return {...vacio, tipo: 'inmune', frase: 'Falla: el defensor no lleva objeto'};
    }
    if (nombre === 'Steel Roller' && !estado.campo) {
      return {...vacio, tipo: 'inmune', frase: 'Falla: no hay ningún campo activo'};
    }
    // Contraataque, Guillotina...: sin potencia fija. Se distinguen de una inmunidad real
    // repitiendo el cálculo con una potencia cualquiera.
    if (!datosMov.basePower && lanzar(estado, i, {basePower: 50}).range()[1] > 0) {
      return {
        ...vacio, tipo: 'variable',
        frase: nombre === 'Fling' ? 'Sin objeto que lanzar no hace daño'
          : 'Daño variable: el motor no lo calcula',
      };
    }
    return {...vacio, tipo: 'inmune', frase: 'No le afecta'};
  }

  const pct = x => Math.floor((x * 1000) / psMax) / 10;
  const ko = r.kochance(false);
  return {
    nombre, tipo: 'ok', min, max, pctMin: pct(min), pctMax: pct(max), psMax, ps, ko,
    tipoMovimiento: r.move.type,
    frase: fraseKO(ko),
    avisos: avisos(r, min, max, ps, psMax),
  };
}

function avisos(r, min, max, ps, psMax) {
  const lista = [];
  if (max >= ps && ps === psMax && r.move.hits === 1 && !r.attacker.hasAbility('Parental Bond')) {
    if (r.defender.hasItem('Focus Sash')) {
      lista.push(`${datos.objetos['Focus Sash']} le dejaría con 1 PS`);
    } else if (r.defender.hasAbility('Sturdy')) {
      lista.push(`${datos.habilidades.Sturdy} le dejaría con 1 PS`);
    }
  }
  return lista;
}

// ---------------------------------------------------------------- textos

const hasta1 = new Intl.NumberFormat('es-ES', {maximumFractionDigits: 1});
export const porcentaje = x => `${hasta1.format(x)} %`;

const h = n => datos.habilidades[n] || n;
const EFECTOS = {
  'Leftovers recovery': () => `la recuperación de ${datos.objetos.Leftovers}`,
  'sandstorm damage': () => 'el daño de la tormenta de arena',
  'Grassy Terrain recovery': () => `la recuperación de ${datos.movimientos['Grassy Terrain']}`,
  'poison damage': () => 'el daño por veneno',
  'toxic damage': () => 'el daño por veneno grave',
  'burn damage': () => 'el daño por quemadura',
  'reduced burn damage': () => 'el daño reducido por quemadura',
  'trapping damage': () => 'el daño por atrapamiento',
  'Bad Dreams': () => h('Bad Dreams'),
  'Poison Heal': () => h('Poison Heal'),
};

function traducirEfecto(texto) {
  if (EFECTOS[texto]) return EFECTOS[texto]();
  const [, nombre, tipo] = texto.match(/^(.*) (damage|recovery)$/) || [];
  if (!nombre) return texto;
  return `${tipo === 'damage' ? 'el daño' : 'la recuperación'} de ${h(nombre)}`;
}

function traducirDespues(texto) {
  const partes = texto.split(/, and |, | and /).map(traducirEfecto);
  const ultima = partes.pop();
  return partes.length ? `${partes.join(', ')} y ${ultima}` : ultima;
}

/** Pasa al español el texto de probabilidad de KO del motor. */
export function fraseKO({n, text}) {
  if (!n || !text) return 'Hacen falta 10 golpes o más para el KO';
  const golpes = `${n} ${n === 1 ? 'golpe' : 'golpes'}`;
  const KO = '(?:OHKO|\\d+HKO)';
  const pie = despues => (despues ? ` tras ${traducirDespues(despues)}` : '');
  let m;
  if ((m = text.match(new RegExp(`^guaranteed ${KO}(?: after (.*))?$`)))) {
    return `KO en ${golpes} garantizado${pie(m[1])}`;
  }
  if (/possible/.test(text)) return `Posible KO en ${golpes}`;
  m = text.match(new RegExp(`^(approx\\. )?([\\d.]+)% chance to ${KO}(.*)$`));
  if (!m) return `KO en ${golpes}`;
  const [, aprox, pct, resto] = m;
  const prob = x => `${hasta1.format(Number(x))} %`;
  let frase = `${aprox ? 'Aprox. ' : ''}${prob(pct)} de probabilidad de KO en ${golpes}`;
  // Caso doble: "X% chance to OHKO (Y% chance to OHKO after ...)"
  const doble = resto.match(
    new RegExp(`\\((guaranteed|(?:approx\\. )?([\\d.]+)% chance to) ${KO} after (.*)\\)$`));
  if (doble) {
    frase += doble[2] ? ` (${prob(doble[2])}${pie(doble[3])})` : ` (garantizado${pie(doble[3])})`;
  } else {
    frase += pie(resto.match(/^ after (.*)$/)?.[1]);
  }
  return frase;
}

// ---------------------------------------------------------------- buscador

export const normalizar = texto => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();

/** Busca en español e inglés sin tildes ni mayúsculas; todas las palabras deben aparecer. */
export function buscar(opciones, consulta) {
  const q = normalizar(consulta);
  if (!q) return opciones;
  const palabras = q.split(' ');
  const junta = q.replace(/ /g, '');
  const puntuadas = [];
  opciones.forEach((o, orden) => {
    o.busca ??= [normalizar(o.texto), normalizar(o.valor)];
    const todo = o.busca.join(' ');
    if (!palabras.every(p => todo.includes(p)) && !o.busca.some(b => b.replace(/ /g, '').includes(junta))) return;
    const puntos = o.busca.some(b => b === q) ? 0 : o.busca.some(b => b.startsWith(q)) ? 1
      : todo.includes(` ${q}`) ? 2 : 3;
    puntuadas.push([puntos, orden, o]);
  });
  return puntuadas.sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[2]);
}

// ---------------------------------------------------------------- enlace

const CLAVES = {
  clima: ['Sun', 'Rain', 'Sand', 'Snow'],
  campo: ['Electric', 'Grassy', 'Misty', 'Psychic'],
  estado: ['brn', 'par', 'psn', 'tox', 'slp', 'frz'],
};
export const CLIMAS = CLAVES.clima, CAMPOS = CLAVES.campo, ESTADOS = CLAVES.estado;
const INTERRUPTORES = ['critico', 'refuerzo', 'reflejo', 'pantalla', 'velo'];

/** Guarda el cálculo completo en un texto corto y legible para la URL. */
export function aEnlace(e) {
  const q = new URLSearchParams();
  q.set('modo', e.dobles ? 'dobles' : 'individual');
  if (e.clima) q.set('clima', id(e.clima));
  if (e.campo) q.set('campo', id(e.campo));
  const activos = INTERRUPTORES.filter(k => e[k]);
  if (activos.length) q.set('con', activos.join('.'));
  if (e.elegido) q.set('mov', e.elegido + 1);
  for (const k of ['a', 'd']) {
    const l = e[k];
    q.set(k, id(l.pokemon));
    q.set(`${k}nat`, id(l.naturaleza));
    q.set(`${k}hab`, id(l.habilidad));
    if (l.activa) q.set(`${k}act`, 1);
    if (l.caidos) q.set(`${k}cai`, l.caidos);
    if (l.rivalidad) q.set(`${k}riv`, l.rivalidad);
    if (l.objeto) q.set(`${k}obj`, id(l.objeto));
    if (l.estado) q.set(`${k}est`, l.estado);
    if (l.ps !== null) q.set(`${k}ps`, l.ps);
    q.set(`${k}pts`, l.puntos.join('.'));
    if (l.cambios.some(Boolean)) q.set(`${k}cam`, l.cambios.join('.'));
    q.set(`${k}mov`, l.movimientos.map(id).join('.'));
    if (l.golpes.some(Boolean)) q.set(`${k}gol`, l.golpes.join('.'));
  }
  return q.toString();
}

const indices = {};
for (const tabla of ['pokemon', 'naturalezas', 'habilidades', 'objetos', 'movimientos']) {
  indices[tabla] = new Map(Object.keys(datos[tabla]).map(n => [id(n), n]));
}

/** Lee un enlace. Cualquier valor desconocido o fuera de rango se ignora. */
export function deEnlace(texto) {
  const q = new URLSearchParams(texto);
  if (!indices.pokemon.has(q.get('a')) || !indices.pokemon.has(q.get('d'))) return null;
  const entero = (v, min, max, defecto = 0) => {
    const x = Number.parseInt(v, 10);
    return Number.isFinite(x) ? Math.max(min, Math.min(max, x)) : defecto;
  };
  const lista = (v, n, min, max) => {
    const p = (v || '').split('.');
    return Array.from({length: n}, (_, i) => entero(p[i], min, max));
  };
  const e = estadoInicial();
  e.dobles = q.get('modo') !== 'individual';
  e.clima = CLAVES.clima.find(c => id(c) === q.get('clima')) || '';
  e.campo = CLAVES.campo.find(c => id(c) === q.get('campo')) || '';
  const con = (q.get('con') || '').split('.');
  for (const k of INTERRUPTORES) e[k] = con.includes(k);
  e.elegido = entero(q.get('mov'), 1, 4, 1) - 1;
  for (const k of ['a', 'd']) {
    const l = ladoNuevo(indices.pokemon.get(q.get(k)));
    l.naturaleza = indices.naturalezas.get(q.get(`${k}nat`)) || l.naturaleza;
    l.habilidad = indices.habilidades.get(q.get(`${k}hab`)) || l.habilidad;
    l.activa = q.get(`${k}act`) === '1';
    l.caidos = entero(q.get(`${k}cai`), 0, 5);
    l.rivalidad = entero(q.get(`${k}riv`), 0, 2);
    l.objeto = indices.objetos.get(q.get(`${k}obj`)) || '';
    l.estado = CLAVES.estado.find(s => s === q.get(`${k}est`)) || '';
    const pedidos = lista(q.get(`${k}pts`), 6, 0, MAX_POR_STAT);
    pedidos.forEach((v, i) => { l.puntos[i] = limitarPuntos(l.puntos, i, v); });
    l.cambios = lista(q.get(`${k}cam`), 5, -6, 6);
    if (q.has(`${k}mov`)) {
      const m = q.get(`${k}mov`).split('.');
      l.movimientos = [0, 1, 2, 3].map(i => indices.movimientos.get(m[i]) || '');
    }
    l.golpes = lista(q.get(`${k}gol`), 4, 0, 10);
    const max = estadisticas(l).hp;
    const ps = q.has(`${k}ps`) ? entero(q.get(`${k}ps`), 1, max, max) : max;
    l.ps = ps === max ? null : ps;
    e[k] = l;
  }
  return e;
}
