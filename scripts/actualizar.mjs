// npm run actualizar
// 1. Clona la rama master de smogon/damage-calc y compila la carpeta calc.
// 2. Descarga los CSV de PokeAPI y genera los nombres en español.
// 3. Pasa los tests. Si algo falla, restaura los datos anteriores.
import {execSync} from 'node:child_process';
import {
  copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'vite';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
// Fuera del proyecto: en Windows, las rutas largas hacen fallar a Git.
const CACHE = join(tmpdir(), 'calculadora-champions');
const REPO = join(CACHE, 'damage-calc');
const CALC = join(REPO, 'calc');
const MOTOR = join(RAIZ, 'motor');
const DATOS = join(RAIZ, 'src', 'datos.json');
const CSV = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/';
const ESPANOL = '7';
const INGLES = '9';

const ejecutar = (orden, cwd = RAIZ) => execSync(orden, {cwd, stdio: 'inherit'});
const id = texto => texto.toLowerCase().replace(/[^a-z0-9]/g, '');

// Creaciones de la comunidad (CAP) y restos que el motor arrastra en la generación 0,
// pero que no existen en Pokémon Champions.
const NO_OFICIALES = new Set([
  '(No Move)', 'Paleo Wave', 'Polar Flare', 'Shadow Strike',
  'Mountaineer', 'Persistent', 'Rebound', '???',
  // Forma ficticia del motor que mezcla las dos formas reales de Aegislash.
  'Aegislash-Both',
]);

// Formas cuyo identificador en PokeAPI no coincide con el nombre del motor.
const FORMAS = {
  'Aegislash-Blade': 'aegislash-blade',
  'Basculegion-F': 'basculegion-female',
  'Greninja-Bond': 'greninja-battle-bond',
  'Indeedee-F': 'indeedee-female',
  'Maushold-Four': 'maushold-family-of-four',
  'Meowstic-F': 'meowstic-female',
  'Meowstic-F-Mega': 'meowstic-female-mega',
  'Meowstic-M-Mega': 'meowstic-male-mega',
  'Squawkabilly-Blue': 'squawkabilly-blue-plumage',
  'Squawkabilly-White': 'squawkabilly-white-plumage',
  'Squawkabilly-Yellow': 'squawkabilly-yellow-plumage',
  'Tauros-Paldea-Aqua': 'tauros-paldea-aqua-breed',
  'Tauros-Paldea-Blaze': 'tauros-paldea-blaze-breed',
  'Tauros-Paldea-Combat': 'tauros-paldea-combat-breed',
  'Vivillon-Pokeball': 'vivillon-poke-ball',
};

function leerCSV(texto) {
  const filas = [];
  let fila = [], celda = '', comillas = false;
  texto = texto.replace(/\r/g, '');
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c !== '"') celda += c;
      else if (texto[i + 1] === '"') { celda += '"'; i++; } else comillas = false;
    } else if (c === '"') comillas = true;
    else if (c === ',') { fila.push(celda); celda = ''; }
    else if (c === '\n') { fila.push(celda); filas.push(fila); fila = []; celda = ''; }
    else celda += c;
  }
  if (celda || fila.length) { fila.push(celda); filas.push(fila); }
  const cabecera = filas.shift();
  return filas.filter(f => f.length === cabecera.length)
    .map(f => Object.fromEntries(cabecera.map((k, i) => [k, f[i]])));
}

async function bajar(nombre) {
  const r = await fetch(`${CSV}${nombre}.csv`);
  if (!r.ok) throw new Error(`No se pudo descargar ${nombre}.csv (${r.status})`);
  return leerCSV(await r.text());
}

// ---------------------------------------------------------------- motor

async function actualizarMotor() {
  console.log('\n— Motor: smogon/damage-calc (master)');
  mkdirSync(CACHE, {recursive: true});
  if (existsSync(join(REPO, '.git'))) {
    ejecutar('git fetch --depth 1 origin master', REPO);
    ejecutar('git reset --hard FETCH_HEAD', REPO);
  } else {
    ejecutar(`git clone --depth 1 --branch master https://github.com/smogon/damage-calc "${REPO}"`);
  }
  rmSync(join(CALC, 'dist'), {recursive: true, force: true});
  rmSync(join(CALC, '.tsbuildinfo'), {force: true});
  ejecutar('npm ci --ignore-scripts --no-audit --no-fund', CALC);
  ejecutar('npx tsc -p .', CALC);

  // El motor compilado es CommonJS: se agrupa en un único módulo ES para el navegador.
  const entrada = join(CACHE, 'entrada.mjs');
  writeFileSync(entrada,
    "import motor from './damage-calc/calc/dist/index.js';\n" +
    'export const {calculate, Generations, Pokemon, Move, Field} = motor;\n');
  await build({
    configFile: false,
    root: CACHE,
    logLevel: 'warn',
    publicDir: false,
    build: {
      outDir: MOTOR,
      emptyOutDir: true,
      minify: false,
      lib: {entry: entrada, formats: ['es'], fileName: () => 'calc.mjs'},
    },
  });
  copyFileSync(join(REPO, 'LICENSE'), join(MOTOR, 'LICENSE'));
  const [commit, fecha] = execSync('git log -1 --format=%H,%cI', {cwd: REPO})
    .toString().trim().split(',');
  return {commit, fecha: fecha.slice(0, 10)};
}

// ---------------------------------------------------------------- nombres

function leerSets() {
  const texto = readFileSync(join(REPO, 'src', 'js', 'data', 'sets', 'champions.js'), 'utf8');
  const json = texto.slice(texto.indexOf('{'), texto.lastIndexOf('}') + 1)
    .replace(/,(\s*[}\]])/g, '$1');
  return JSON.parse(json);
}

async function generarDatos(motor) {
  console.log('\n— Nombres: PokeAPI');
  const {Generations} = await import(`${pathToFileURL(join(MOTOR, 'calc.mjs')).href}?${Date.now()}`);
  const gen = Generations.get(0);
  const tablas = {};
  const nombres = [
    'moves', 'move_names', 'abilities', 'ability_names', 'items', 'item_names', 'natures',
    'nature_names', 'types', 'type_names', 'pokemon', 'pokemon_species', 'pokemon_species_names',
    'pokemon_forms', 'pokemon_form_names', 'pokemon_abilities', 'pokemon_moves', 'version_groups',
  ];
  await Promise.all(nombres.map(async n => { tablas[n] = await bajar(n); }));

  const licencia = await fetch('https://raw.githubusercontent.com/PokeAPI/pokeapi/master/LICENSE.md');
  if (!licencia.ok) throw new Error('No se pudo descargar la licencia de PokeAPI');
  writeFileSync(join(RAIZ, 'public', 'licencias.txt'),
    '\uFEFFMotor de cálculo: https://github.com/smogon/damage-calc\n\n' +
    readFileSync(join(MOTOR, 'LICENSE'), 'utf8') +
    '\n\n----------------------------------------\n\n' +
    'Nombres en español: https://github.com/PokeAPI/pokeapi\n\n' + await licencia.text());

  const faltan = {};
  const usable = x => !NO_OFICIALES.has(x.name);

  function traducir(tipo, entidades, tabla, tablaNombres) {
    const clave = Object.keys(tablas[tablaNombres][0])[0];
    const porId = new Map(tablas[tabla].map(x => [id(x.identifier), x.id]));
    const es = new Map(), en = new Map();
    for (const x of tablas[tablaNombres]) {
      if (x.local_language_id === ESPANOL) es.set(x[clave], x.name);
      if (x.local_language_id === INGLES) en.set(id(x.name), x[clave]);
    }
    faltan[tipo] = [];
    return Object.fromEntries(entidades.map(e => {
      const nombre = es.get(porId.get(e.id) ?? en.get(e.id));
      if (!nombre) faltan[tipo].push(e.name);
      return [e.name, nombre || e.name];
    }).sort((a, b) => a[1].localeCompare(b[1], 'es')));
  }

  // Los registros sin tipo son restos de movimientos que no están en Champions.
  const movimientosMotor = [...gen.moves].filter(m => usable(m) && m.type);
  const habilidadesMotor = [...gen.abilities].filter(usable);
  const movimientos = traducir('movimientos', movimientosMotor, 'moves', 'move_names');
  const habilidades = traducir('habilidades', habilidadesMotor, 'abilities', 'ability_names');
  const objetos = traducir('objetos', [...gen.items].filter(usable), 'items', 'item_names');
  const naturalezas = traducir('naturalezas', [...gen.natures], 'natures', 'nature_names');
  const tipos = traducir('tipos', [...gen.types].filter(usable), 'types', 'type_names');

  // Pokémon y sus formas
  const especies = new Map(tablas.pokemon_species.map(s => [id(s.identifier), s.id]));
  const nombreEspecie = new Map(tablas.pokemon_species_names
    .filter(x => x.local_language_id === ESPANOL).map(x => [x.pokemon_species_id, x.name]));
  const formas = new Map(tablas.pokemon_forms.map(f => [f.identifier, f]));
  const porDefecto = new Map(tablas.pokemon.filter(p => p.is_default === '1')
    .map(p => [p.species_id, p.id]));
  const nombresForma = {[ESPANOL]: new Map(), [INGLES]: new Map()};
  for (const x of tablas.pokemon_form_names) {
    nombresForma[x.local_language_id]?.set(x.pokemon_form_id, x);
  }

  // Habilidades y repertorio de movimientos de cada Pokémon
  const idHabilidad = new Map(tablas.abilities.map(a => [a.id, id(a.identifier)]));
  const idMovimiento = new Map(tablas.moves.map(m => [m.id, id(m.identifier)]));
  const grupoChampions = tablas.version_groups.find(v => v.identifier === 'champions')?.id;
  const ordenGrupo = new Map(tablas.version_groups.map(v => [v.id, Number(v.order)]));
  const agrupar = (lista, valor) => {
    const m = new Map();
    for (const x of lista) {
      if (!m.has(x.pokemon_id)) m.set(x.pokemon_id, new Set());
      m.get(x.pokemon_id).add(valor(x));
    }
    return m;
  };
  const habilidadesDe = agrupar(tablas.pokemon_abilities, x => idHabilidad.get(x.ability_id));
  const repertorio = agrupar(
    tablas.pokemon_moves.filter(x => x.version_group_id === grupoChampions),
    x => idMovimiento.get(x.move_id));
  const ultimoGrupo = new Map();
  for (const x of tablas.pokemon_moves) {
    const orden = ordenGrupo.get(x.version_group_id);
    if (!(ultimoGrupo.get(x.pokemon_id) >= orden)) ultimoGrupo.set(x.pokemon_id, orden);
  }
  const repertorioReciente = agrupar(
    tablas.pokemon_moves.filter(
      x => ordenGrupo.get(x.version_group_id) === ultimoGrupo.get(x.pokemon_id)),
    x => idMovimiento.get(x.move_id));

  const claveMovimiento = Object.keys(movimientos);
  const indice = new Map(claveMovimiento.map((n, i) => [id(n), i]));
  const habilidadPorId = new Map(habilidadesMotor.map(h => [h.id, h.name]));
  const sets = leerSets();
  const setDe = nombre => {
    const s = sets[nombre] || sets[nombre.replace(/-(Shield|Blade)$/, '')];
    if (!s) return undefined;
    const clave = Object.keys(s).find(k => k.startsWith('VGC')) || Object.keys(s)[0];
    return s[clave];
  };

  function elegirMovimientos(especie, pool) {
    const fisico = especie.baseStats.atk >= especie.baseStats.spa;
    const candidatos = movimientosMotor
      .filter(m => m.basePower >= 50 && m.category && (!pool || pool.has(m.id)))
      .map(m => ({
        m,
        valor: Math.min(m.basePower, 120) * (especie.types.includes(m.type) ? 1.5 : 1) *
          ((m.category === 'Physical') === fisico ? 1 : 0.5) * (m.self || m.recoil ? 0.8 : 1),
      }))
      .sort((a, b) => b.valor - a.valor);
    const elegidos = [], vistos = new Set();
    for (const {m} of candidatos) {
      if (vistos.has(m.type)) continue;
      vistos.add(m.type);
      elegidos.push(m.name);
      if (elegidos.length === 4) break;
    }
    return elegidos;
  }

  faltan.pokemon = [];
  const sinRepertorio = [];
  const pokemon = {};
  for (const e of [...gen.species].filter(usable)) {
    const base = e.baseSpecies || e.name;
    let especieId = especies.get(id(e.name));
    const forma = formas.get(FORMAS[e.name] || e.name.toLowerCase());
    especieId ??= especies.get(id(base)) ?? especies.get(id(e.name.split('-')[0]));
    const nombreBase = nombreEspecie.get(especieId);
    let es = nombreBase;
    if (!especies.has(id(e.name))) {
      const f = forma && nombresForma[ESPANOL].get(forma.id);
      const nombreForma = f?.pokemon_name || f?.form_name;
      if (nombreForma && nombreBase) {
        es = nombreForma.includes(nombreBase) ? nombreForma : `${nombreBase} (${nombreForma})`;
      } else {
        es = (forma && nombresForma[INGLES].get(forma.id)?.pokemon_name) || e.name;
        faltan.pokemon.push(`${e.name} → ${es}`);
      }
    }
    // Megas que solo se distinguen por el sexo: se añade Macho o Hembra, también de PokeAPI.
    const sexo = e.name.match(/^(.*)-([FM])-Mega$/);
    if (sexo) {
      const f = formas.get(`${sexo[1].toLowerCase()}-${sexo[2] === 'F' ? 'fe' : ''}male`);
      const nombreSexo = f && nombresForma[ESPANOL].get(f.id)?.form_name;
      es += ` (${nombreSexo || sexo[2]})`;
    }
    const pokemonId = forma?.pokemon_id ?? porDefecto.get(especieId);
    const idBase = porDefecto.get(especieId);

    const habs = new Set([e.abilities?.[0]]);
    for (const h of habilidadesDe.get(pokemonId) || []) habs.add(habilidadPorId.get(h));
    habs.delete(undefined);
    habs.delete('');
    const lista = [...habs];

    const pool = repertorio.get(pokemonId) ||
      (/-Mega/.test(e.name) ? repertorio.get(idBase) : undefined);
    if (!pool) sinRepertorio.push(e.name);
    const set = setDe(e.name) || (/-Mega/.test(e.name) ? setDe(base) : undefined);
    // Primero los que hacen daño: es una calculadora de daño.
    let movs = (set?.moves || []).filter(m => movimientos[m])
      .sort((a, b) => Number(esEstado(gen, a)) - Number(esEstado(gen, b)));
    if (!movs.length) {
      movs = elegirMovimientos(e, pool || repertorioReciente.get(pokemonId) ||
        repertorioReciente.get(idBase));
    }
    const hab = !/-Mega/.test(e.name) && lista.includes(set?.ability) ? set.ability : lista[0];
    pokemon[e.name] = {
      n: es,
      h: [hab, ...lista.filter(h => h !== hab)],
      m: movs.map(m => indice.get(id(m))),
      ...(pool && {r: [...pool].map(m => indice.get(m)).filter(i => i !== undefined)
        .sort((a, b) => a - b)}),
    };
  }

  const repetidos = Object.values(pokemon).map(p => p.n).filter((n, i, l) => l.indexOf(n) !== i);
  if (repetidos.length) throw new Error(`Nombres repetidos: ${repetidos.join(', ')}`);

  const datos = {
    fecha: new Date().toISOString().slice(0, 10),
    motor,
    tipos,
    naturalezas,
    habilidades,
    objetos,
    movimientos,
    pokemon: Object.fromEntries(
      Object.entries(pokemon).sort((a, b) => a[1].n.localeCompare(b[1].n, 'es'))),
  };
  writeFileSync(DATOS, JSON.stringify(datos));

  console.log(`Pokémon ${Object.keys(pokemon).length}, movimientos ${claveMovimiento.length}, ` +
    `habilidades ${habilidadesMotor.length}, objetos ${Object.keys(objetos).length}`);
  for (const [tipo, lista] of Object.entries(faltan)) {
    if (lista.length) console.log(`Sin traducir (${tipo}, ${lista.length}): ${lista.join(', ')}`);
  }
  if (sinRepertorio.length) {
    console.log(`Sin repertorio de Champions en PokeAPI (${sinRepertorio.length}): ` +
      sinRepertorio.join(', '));
  }
}

function esEstado(gen, nombre) {
  const m = gen.moves.get(id(nombre));
  return !m.category || m.category === 'Status';
}

// ---------------------------------------------------------------- proceso

const COPIA = join(CACHE, 'copia');
rmSync(COPIA, {recursive: true, force: true});
mkdirSync(COPIA, {recursive: true});
const habia = existsSync(DATOS) && existsSync(MOTOR);
if (habia) {
  cpSync(MOTOR, join(COPIA, 'motor'), {recursive: true});
  copyFileSync(DATOS, join(COPIA, 'datos.json'));
}
try {
  await generarDatos(await actualizarMotor());
  console.log('\n— Tests');
  ejecutar('npm test');
  console.log('\nDatos actualizados y tests correctos.');
} catch (error) {
  console.error(`\nActualización cancelada: ${error.message}`);
  if (habia) {
    rmSync(MOTOR, {recursive: true, force: true});
    cpSync(join(COPIA, 'motor'), MOTOR, {recursive: true});
    copyFileSync(join(COPIA, 'datos.json'), DATOS);
    console.error('Se han restaurado los datos anteriores.');
  }
  process.exitCode = 1;
}
