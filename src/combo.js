// Lista desplegable con buscador, manejable con teclado y lector de pantalla.
import {buscar} from './logica.js';

let abierto = null;

/**
 * @param {HTMLElement} caja  contenedor (.combo) con un <input> dentro
 * @param {() => {valor: string, texto: string, grupo?: string, tipo?: string, nota?: string}[]} opciones
 */
export function crearCombo(caja, {opciones, alElegir}) {
  const input = caja.querySelector('input');
  const lista = document.createElement('ul');
  lista.id = `${input.id}-lista`;
  lista.className = 'lista';
  lista.setAttribute('role', 'listbox');
  lista.setAttribute('aria-label', caja.dataset.nombre);
  lista.hidden = true;
  caja.append(lista);
  for (const [k, v] of Object.entries({
    role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false',
    'aria-controls': lista.id, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
  })) input.setAttribute(k, v);

  let actual = {valor: '', texto: ''};
  let visibles = [];
  let activo = -1;

  function pintar(consulta) {
    const todas = opciones();
    visibles = consulta ? buscar(todas, consulta) : todas;
    const nodos = [];
    let grupo;
    visibles.forEach((o, i) => {
      // Los grupos solo ayudan con la lista completa; al buscar manda la coincidencia.
      if (!consulta && o.grupo && o.grupo !== grupo) {
        grupo = o.grupo;
        const g = document.createElement('li');
        g.className = 'grupo';
        g.setAttribute('role', 'presentation');
        g.textContent = grupo;
        nodos.push(g);
      }
      const li = document.createElement('li');
      li.id = `${lista.id}-${i}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(o.valor === actual.valor));
      li.dataset.i = i;
      if (o.tipo) li.dataset.tipo = o.tipo;
      const t = document.createElement('span');
      t.textContent = o.texto;
      li.append(t);
      if (o.nota) {
        const n = document.createElement('small');
        n.textContent = o.nota;
        li.append(n);
      }
      nodos.push(li);
    });
    if (!visibles.length) {
      const li = document.createElement('li');
      li.className = 'grupo';
      li.textContent = 'Sin resultados. Prueba con otro nombre, en español o en inglés.';
      nodos.push(li);
    }
    lista.replaceChildren(...nodos);
    const elegido = visibles.findIndex(o => o.valor === actual.valor);
    marcar(consulta ? (visibles.length ? 0 : -1) : elegido, !consulta);
  }

  function marcar(i, centrar) {
    lista.querySelector('.activo')?.classList.remove('activo');
    activo = i;
    const li = i >= 0 ? document.getElementById(`${lista.id}-${i}`) : null;
    if (!li) { input.removeAttribute('aria-activedescendant'); lista.scrollTop = 0; return; }
    li.classList.add('activo');
    input.setAttribute('aria-activedescendant', li.id);
    // Se desplaza solo la lista, nunca la página.
    const arriba = li.offsetTop, abajo = arriba + li.offsetHeight;
    if (centrar) lista.scrollTop = arriba - lista.clientHeight / 2;
    else if (arriba < lista.scrollTop + 32) lista.scrollTop = arriba - 32;
    else if (abajo > lista.scrollTop + lista.clientHeight) lista.scrollTop = abajo - lista.clientHeight;
  }

  function abrir(consulta = '') {
    if (abierto && abierto !== cerrar) abierto();
    abierto = cerrar;
    lista.hidden = false;
    caja.classList.add('abierto');
    input.setAttribute('aria-expanded', 'true');
    pintar(consulta);
  }

  function cerrar() {
    if (abierto === cerrar) abierto = null;
    lista.hidden = true;
    lista.replaceChildren();
    caja.classList.remove('abierto');
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    input.value = actual.texto;
  }

  function elegir(i) {
    const o = visibles[i];
    if (!o) return;
    const cambia = o.valor !== actual.valor;
    actual = {valor: o.valor, texto: o.valor ? o.texto : ''};
    cerrar();
    if (cambia) alElegir(o.valor);
  }

  input.addEventListener('click', () => {
    if (lista.hidden) { input.select(); abrir(); }
  });
  input.addEventListener('focus', () => input.select());
  input.addEventListener('input', () => abrir(input.value));
  input.addEventListener('blur', () => { if (!lista.hidden) cerrar(); else input.value = actual.texto; });
  input.addEventListener('keydown', e => {
    const cerrada = lista.hidden;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (cerrada) return abrir();
      if (!visibles.length) return;
      const paso = e.key === 'ArrowDown' ? 1 : -1;
      marcar(activo < 0 ? (paso > 0 ? 0 : visibles.length - 1)
        : (activo + paso + visibles.length) % visibles.length);
    } else if ((e.key === 'PageDown' || e.key === 'PageUp') && !cerrada && visibles.length) {
      e.preventDefault();
      marcar(Math.max(0, Math.min(visibles.length - 1, activo + (e.key === 'PageDown' ? 8 : -8))));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (cerrada) abrir(); else elegir(activo);
    } else if (e.key === 'Escape' && !cerrada) {
      e.preventDefault();
      cerrar();
      input.select();
    }
  });
  // mousedown quitaría el foco del campo antes de poder elegir.
  lista.addEventListener('mousedown', e => e.preventDefault());
  lista.addEventListener('click', e => {
    const li = e.target.closest('[data-i]');
    if (li) elegir(Number(li.dataset.i));
  });

  return {
    poner(valor, texto) {
      actual = {valor, texto};
      if (document.activeElement !== input || lista.hidden) input.value = texto;
    },
  };
}
