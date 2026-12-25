// Ejemplos de la guía. Se calculan con el motor al compilar, así que nunca quedan desfasados.
import {
  aEnlace, calcular, datos, efectosDeHabilidad, estadoInicial, ladoNuevo, NOMBRES_MOVIMIENTO,
  porcentaje,
} from '../src/logica.js';

const FISICO = [2, 32, 0, 0, 0, 32];
const ESPECIAL = [2, 0, 0, 32, 0, 32];
const PS = [32, 0, 0, 0, 0, 0];

// [atacante, naturaleza, puntos, movimiento, defensor, naturaleza, puntos, dobles]
const CASOS = [
  ['Garchomp', 'Jolly', FISICO, 'Earthquake', 'Incineroar', 'Careful', PS, true],
  ['Garchomp', 'Jolly', FISICO, 'Earthquake', 'Incineroar', 'Careful', PS, false],
  ['Charizard-Mega-Y', 'Timid', ESPECIAL, 'Heat Wave', 'Garchomp', 'Jolly', FISICO, true],
  ['Incineroar', 'Adamant', FISICO, 'Flare Blitz', 'Kingambit', 'Adamant', PS, true],
  ['Kingambit', 'Adamant', FISICO, 'Sucker Punch', 'Gengar', 'Timid', ESPECIAL, false],
  ['Gholdengo', 'Modest', ESPECIAL, 'Make It Rain', 'Sylveon', 'Calm', PS, true],
];

export function ejemplos() {
  return CASOS.map(([a, natA, ptsA, mov, d, natD, ptsD, dobles]) => {
    const repertorio = datos.pokemon[a].r?.map(i => NOMBRES_MOVIMIENTO[i]);
    if (repertorio && !repertorio.includes(mov)) throw new Error(`${a} no aprende ${mov}`);
    const e = estadoInicial();
    e.dobles = dobles;
    e.a = {...ladoNuevo(a), naturaleza: natA, puntos: [...ptsA]};
    e.d = {...ladoNuevo(d), naturaleza: natD, puntos: [...ptsD]};
    e.a.movimientos = [mov, ...e.a.movimientos.filter(m => m !== mov)].slice(0, 4);
    efectosDeHabilidad(e, '', e.a.habilidad, e.d.habilidad);
    const r = calcular(e, 0);
    if (r.tipo !== 'ok') throw new Error(`Ejemplo sin daño: ${a} ${mov} ${d}`);
    return {
      titulo: `${datos.movimientos[mov]} de ${datos.pokemon[a].n} contra ${datos.pokemon[d].n}` +
        `, combate ${dobles ? 'doble' : 'individual'}`,
      dano: `${porcentaje(r.pctMin)} - ${porcentaje(r.pctMax)}`,
      ko: r.frase,
      enlace: `#${aEnlace(e)}`,
    };
  });
}

export const ejemplosHTML = () => ejemplos().map(x =>
  `<li><a href="${x.enlace.replaceAll('&', '&amp;')}">${x.titulo}</a>: <strong>${x.dano}</strong>. ${x.ko}.</li>`)
  .join('\n      ');
