import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  aEnlace, buscar, calcular, datos, deEnlace, efectosDeHabilidad, especie, estadisticas,
  estadoInicial, fraseKO, gen, ladoNuevo, limitarPuntos, naturaleza, STATS,
} from '../src/logica.js';

test('las estadísticas cumplen las fórmulas de Champions', () => {
  const puntos = [2, 32, 0, 5, 7, 20];
  for (const nombre of Object.keys(datos.pokemon)) {
    for (const nat of ['Jolly', 'Careful', 'Serious']) {
      const real = estadisticas({...ladoNuevo(nombre), naturaleza: nat, puntos});
      const {plus, minus} = naturaleza(nat);
      STATS.forEach((s, i) => {
        const base = especie(nombre).baseStats[s];
        const mod = plus === minus ? 10 : s === plus ? 11 : s === minus ? 9 : 10;
        const esperado = s === 'hp'
          ? base === 1 ? 1 : base + puntos[i] + 75
          : Math.floor(((base + puntos[i] + 20) * mod) / 10);
        assert.equal(real[s], esperado, `${nombre} ${nat} ${s}`);
      });
    }
  }
});

test('todo lo que se ofrece existe en la generación 0 y no hay Z ni Dynamax', () => {
  const sinId = t => t.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const [tabla, grupo] of [['pokemon', 'species'], ['movimientos', 'moves'],
    ['habilidades', 'abilities'], ['objetos', 'items'], ['naturalezas', 'natures']]) {
    for (const n of Object.keys(datos[tabla])) assert.ok(gen[grupo].get(sinId(n)), `${tabla}: ${n}`);
  }
  for (const n of Object.keys(datos.movimientos)) {
    const m = gen.moves.get(sinId(n));
    assert.ok(!m.isZ && !m.isMax && m.type, n);
  }
  assert.ok(Object.keys(datos.pokemon).filter(n => n.includes('-Mega')).length > 50);
});

test('cada Pokémon calcula sin errores contra varios defensores', () => {
  for (const nombre of Object.keys(datos.pokemon)) {
    const e = estadoInicial();
    e.a = ladoNuevo(nombre);
    assert.ok(e.a.habilidad in datos.habilidades, `${nombre}: habilidad ${e.a.habilidad}`);
    assert.ok(e.a.movimientos[0], `${nombre}: sin movimientos`);
    for (const rival of ['Incineroar', 'Gengar', nombre]) {
      e.d = ladoNuevo(rival);
      for (let i = 0; i < 4; i++) {
        const r = calcular(e, i);
        assert.ok(r.frase && Number.isFinite(r.max) && r.min <= r.max, `${nombre} ${r.nombre}`);
      }
    }
  }
});

test('cada movimiento da un resultado y una frase en español', () => {
  const ingles = /chance|guaranteed|after|damage|recovery|approx\.|HKO/;
  for (const nombre of Object.keys(datos.movimientos)) {
    const e = estadoInicial();
    e.a.movimientos[0] = nombre;
    for (const [rival, estado, clima, objeto] of [
      ['Incineroar', 'brn', 'Sand', 'Leftovers'], ['Gengar', 'psn', 'Rain', ''],
      ['Garchomp', 'tox', 'Sun', 'Sitrus Berry'],
    ]) {
      e.d = {...ladoNuevo(rival), estado, objeto};
      e.clima = clima;
      e.campo = 'Grassy';
      const r = calcular(e, 0);
      assert.doesNotMatch(r.frase, ingles, `${nombre}: ${r.frase}`);
      if (r.tipo === 'ok') assert.ok(r.min > 0 && r.max >= r.min, nombre);
    }
  }
});

test('frases de KO', () => {
  const f = (n, text) => fraseKO({n, text});
  assert.equal(f(1, 'guaranteed OHKO'), 'KO en 1 golpe garantizado');
  assert.equal(f(3, 'guaranteed 3HKO after Leftovers recovery'),
    'KO en 3 golpes garantizado tras la recuperación de Restos');
  assert.equal(f(2, '12.5% chance to 2HKO after burn damage'),
    '12,5 % de probabilidad de KO en 2 golpes tras el daño por quemadura');
  assert.equal(f(1, '6.3% chance to OHKO (guaranteed OHKO after sandstorm damage)'),
    '6,3 % de probabilidad de KO en 1 golpe (garantizado tras el daño de la tormenta de arena)');
  assert.equal(f(1, 'approx. 6.3% chance to OHKO (approx. 12.5% chance to OHKO after burn damage and poison damage)'),
    'Aprox. 6,3 % de probabilidad de KO en 1 golpe (12,5 % tras el daño por quemadura y el daño por veneno)');
  assert.equal(f(5, 'possible 5HKO'), 'Posible KO en 5 golpes');
  assert.equal(f(0, ''), 'Hacen falta 10 golpes o más para el KO');
});

test('movimientos sin daño calculable e inmunidades', () => {
  const e = estadoInicial();
  const con = (mov, rival = 'Incineroar') => {
    e.a.movimientos[0] = mov;
    e.d = ladoNuevo(rival);
    return calcular(e, 0).tipo;
  };
  assert.equal(con('Protect'), 'estado');
  assert.equal(con('Guillotine'), 'variable');
  assert.equal(con('Guillotine', 'Gengar'), 'inmune');
  assert.equal(con('Seismic Toss'), 'ok');
});

test('66 puntos en total y 32 por característica', () => {
  assert.equal(limitarPuntos([0, 0, 0, 0, 0, 0], 1, 40), 32);
  assert.equal(limitarPuntos([2, 32, 0, 0, 0, 0], 5, 32), 32);
  assert.equal(limitarPuntos([4, 32, 0, 0, 0, 0], 5, 32), 30);
  assert.equal(limitarPuntos([2, 32, 0, 0, 0, 32], 2, 5), 0);
  assert.equal(limitarPuntos([2, 32, 0, 0, 0, 32], 0, -3), 0);
});

test('clima y campo automáticos, respetando los cambios manuales', () => {
  const e = estadoInicial();
  efectosDeHabilidad(e, 'Blaze', 'Drizzle', '');
  assert.equal(e.clima, 'Rain');
  efectosDeHabilidad(e, 'Drizzle', 'Blaze', 'Drought');
  assert.equal(e.clima, 'Sun');
  e.clima = 'Sand'; // cambio manual
  efectosDeHabilidad(e, 'Drought', 'Blaze', '');
  assert.equal(e.clima, 'Sand');
  efectosDeHabilidad(e, 'Blaze', 'Psychic Surge', '');
  assert.equal(e.campo, 'Psychic');
});

test('nombres en español', () => {
  assert.equal(datos.pokemon['Rotom-Wash'].n, 'Rotom Lavado');
  assert.equal(datos.pokemon['Charizard-Mega-Y'].n, 'Mega-Charizard Y');
  assert.equal(datos.movimientos.Earthquake, 'Terremoto');
  assert.equal(datos.movimientos['Heat Wave'], 'Onda Ígnea');
  assert.equal(datos.habilidades.Levitate, 'Levitación');
  assert.equal(datos.objetos.Leftovers, 'Restos');
});

test('el buscador acepta español e inglés, sin tildes ni mayúsculas', () => {
  const movs = Object.entries(datos.movimientos).map(([valor, texto]) => ({valor, texto}));
  for (const q of ['onda ignea', 'ONDA ÍGNEA', 'heat wave', 'heatwave']) {
    assert.equal(buscar(movs, q)[0].valor, 'Heat Wave', q);
  }
  const pokes = Object.entries(datos.pokemon).map(([valor, p]) => ({valor, texto: p.n}));
  assert.equal(buscar(pokes, 'charizard mega y')[0].valor, 'Charizard-Mega-Y');
  assert.equal(buscar(pokes, 'rotom wash')[0].valor, 'Rotom-Wash');
  assert.equal(buscar(movs, 'zzzz').length, 0);
});

test('el enlace guarda y recupera el cálculo completo', () => {
  const e = estadoInicial();
  Object.assign(e, {dobles: false, clima: 'Rain', campo: 'Misty', critico: true, velo: true, elegido: 2});
  Object.assign(e.a, {objeto: 'Life Orb', estado: 'brn', ps: 50, cambios: [1, -2, 0, 6, -6], activa: true});
  e.a.golpes = [0, 3, 0, 0];
  e.a.movimientos[3] = '';
  assert.deepEqual(deEnlace(aEnlace(e)), e);
  assert.deepEqual(deEnlace(aEnlace(estadoInicial())), estadoInicial());
});

test('un enlace manipulado no rompe nada', () => {
  assert.equal(deEnlace('a=nada&d=incineroar'), null);
  assert.equal(deEnlace(''), null);
  const e = deEnlace('a=garchomp&d=incineroar&apts=99.99.99.99.99.99&acam=50.x&dps=-4&aobj=<b>&mov=9&amov=xx');
  assert.deepEqual(e.a.puntos, [32, 32, 2, 0, 0, 0]);
  assert.deepEqual(e.a.cambios, [6, 0, 0, 0, 0]);
  assert.equal(e.a.objeto, '');
  assert.equal(e.d.ps, 1);
  assert.ok(calcular(e).frase);
});
