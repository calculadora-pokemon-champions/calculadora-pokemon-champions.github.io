// Los cuatro casos que deben cumplirse siempre: si alguno falla, no se publica.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calcular, efectosDeHabilidad, estadoInicial, ladoNuevo, porcentaje} from '../src/logica.js';

function lado(pokemon, naturaleza, puntos, extra = {}) {
  return {...ladoNuevo(pokemon), naturaleza, puntos, ...extra};
}
const garchomp = extra => lado('Garchomp', 'Jolly', [2, 32, 0, 0, 0, 32], extra);

function caso(a, d, movimiento, extra = {}) {
  a.movimientos = [movimiento, '', '', ''];
  return {...estadoInicial(), a, d, elegido: 0, ...extra};
}

test('1. Terremoto de Garchomp a Incineroar en dobles', () => {
  const r = calcular(caso(garchomp(), lado('Incineroar', 'Careful', [32, 0, 0, 0, 0, 0]),
    'Earthquake', {dobles: true}));
  assert.deepEqual([r.min, r.max, r.psMax], [138, 164, 202]);
  assert.equal(porcentaje(r.pctMin), '68,3 %');
  assert.equal(porcentaje(r.pctMax), '81,1 %');
  assert.equal(r.frase, 'KO en 2 golpes garantizado');
});

test('2. Lo mismo en individual', () => {
  const r = calcular(caso(garchomp(), lado('Incineroar', 'Careful', [32, 0, 0, 0, 0, 0]),
    'Earthquake', {dobles: false}));
  assert.deepEqual([r.min, r.max], [186, 222]);
  assert.equal(porcentaje(r.pctMin), '92 %');
  assert.equal(porcentaje(r.pctMax), '109,9 %');
  assert.equal(r.frase, '56,3 % de probabilidad de KO en 1 golpe');
});

test('3. Onda Ígnea de Mega-Charizard Y con sol a Garchomp en dobles', () => {
  const a = lado('Charizard-Mega-Y', 'Timid', [2, 0, 0, 32, 0, 32]);
  const e = caso(a, garchomp(), 'Heat Wave', {dobles: true});
  // El sol lo pone la aplicación al elegir Sequía.
  assert.equal(a.habilidad, 'Drought');
  efectosDeHabilidad(e, '', a.habilidad, e.d.habilidad);
  assert.equal(e.clima, 'Sun');
  const r = calcular(e);
  assert.deepEqual([r.min, r.max, r.psMax], [60, 72, 185]);
  assert.deepEqual([r.pctMin, r.pctMax], [32.4, 38.9]);
});

test('4. Terremoto a Rotom Lavado con Levitación: no le afecta', () => {
  const r = calcular(caso(garchomp(),
    lado('Rotom-Wash', 'Serious', [0, 0, 0, 0, 0, 0], {habilidad: 'Levitate'}), 'Earthquake'));
  assert.equal(r.max, 0);
  assert.equal(r.frase, 'No le afecta');
});
