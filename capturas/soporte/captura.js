/**
 * Captura con marcas: guarda la vista completa del navegador (nombre.png) y un nombre.json con el
 * recorte y las marcas en píxeles CSS; lib/anotar.py recorta y dibuja los números.
 *
 * En el spec quedan disponibles, sin importar nada:
 *   etapa(nombre, cuerpo)   un tramo del recorrido. Las etapas se ejecutan en orden y cada una parte de
 *                           lo que dejó la anterior. Para desarrollar se corren solo algunas:
 *                           `guia capturas <guía> <idioma> etapa1,etapa2`.
 *   cy.captura(nombre, recorte, marcas, opciones)
 *   caja(doc, objetivo)     rectángulo que abarca uno o varios elementos (para cálculos propios)
 */

function etapa(nombre, cuerpo) {
  const elegidas = Cypress.env('etapas');
  const correr = !elegidas || String(elegidas).split(',').includes(nombre);
  (correr ? it : it.skip)(nombre, cuerpo);
}

const ajustes = () => Cypress.env('captura') || {};

/** Quita lo que no va en las capturas y reemplaza los textos y valores del entorno de pruebas. */
function preparar(doc) {
  const { ocultar = [], reemplazos = [] } = ajustes();
  ocultar.forEach((sel) => doc.querySelectorAll(sel).forEach((e) => e.remove()));
  if (!reemplazos.length) return;
  const cambiar = (texto) => reemplazos.reduce((t, [de, a]) => (de ? t.split(de).join(a) : t), texto);
  const recorrido = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  for (let nodo = recorrido.nextNode(); nodo; nodo = recorrido.nextNode()) {
    const nuevo = cambiar(nodo.nodeValue);
    if (nuevo !== nodo.nodeValue) nodo.nodeValue = nuevo;
  }
  doc.querySelectorAll('input, textarea').forEach((campo) => {
    const nuevo = cambiar(campo.value);
    if (nuevo !== campo.value) campo.value = nuevo;
  });
}

/**
 * Rectángulo (en la vista) que abarca los elementos indicados. objetivo: selector, elemento, función
 * que devuelve elementos, o una lista de cualquiera de ellos. Con todos: false, solo el primero.
 */
function caja(doc, objetivo, { todos = true } = {}) {
  const $ = Cypress.$;
  const lista = Array.isArray(objetivo) ? objetivo : [objetivo];
  let elementos = lista.flatMap((o) => {
    if (typeof o === 'function') return $(o()).toArray();
    return typeof o === 'string' ? $(o, doc).filter(':visible').toArray() : $(o).toArray();
  });
  if (!todos) elementos = elementos.slice(0, 1);
  if (!elementos.length) throw new Error(`Captura: no se encontró ${String(objetivo)}`);
  const r = elementos.map((e) => e.getBoundingClientRect());
  const x = Math.min(...r.map((b) => b.left));
  const y = Math.min(...r.map((b) => b.top));
  return { x, y, w: Math.max(...r.map((b) => b.right)) - x, h: Math.max(...r.map((b) => b.bottom)) - y };
}

/**
 * Saca una captura.
 *   recorte: selector, elemento, función, lista, o {x, y, w, h} en la vista.
 *   marcas:  [{ sel, n, margen, todos }]: recuadro numerado alrededor de sel (con todos: true, de
 *            todos los elementos que coinciden; si no, del primero visible).
 *   opciones: alto (de la vista), margen (alrededor del recorte), espera (ms antes de capturar),
 *             fijo (no desplazar la página: el recorte está en un diálogo o es fijo).
 */
Cypress.Commands.add('captura', (nombre, recorte, marcas = [], opciones = {}) => {
  const { alto = 1000, margen = 10, espera = 600, fijo = false } = opciones;
  cy.viewport(ajustes().ancho || 1280, alto);
  cy.wait(espera, { log: false });
  cy.document({ log: false }).then((doc) => {
    preparar(doc);
    if (!fijo && recorte.w === undefined) {
      const r = caja(doc, recorte);
      // Una barra superior fija tapa lo que queda debajo al desplazar: el recorte va por debajo.
      const barra = ajustes().barraFija && doc.querySelector(ajustes().barraFija);
      const esFija = barra && ['fixed', 'sticky'].includes(doc.defaultView.getComputedStyle(barra).position);
      doc.defaultView.scrollBy(0, r.y - margen - 4 - (esFija ? barra.getBoundingClientRect().height : 0));
    }
  });
  cy.wait(300, { log: false });
  cy.document({ log: false }).then((doc) => {
    const win = doc.defaultView;
    let r = recorte.w !== undefined ? recorte : caja(doc, recorte);
    r = { x: Math.max(0, r.x - margen), y: Math.max(0, r.y - margen), w: r.w + 2 * margen, h: r.h + 2 * margen };
    r.w = Math.min(r.w, win.innerWidth - r.x);
    if (r.y + r.h > win.innerHeight + 1) {
      throw new Error(`Captura ${nombre}: el recorte (${Math.round(r.y + r.h)} px) no entra en la vista (${win.innerHeight} px); aumentar "alto".`);
    }
    const lista = marcas.map((m) => {
      const b = caja(doc, m.sel, { todos: !!m.todos });
      const p = m.margen ?? 4;
      return { n: m.n, x: b.x - p, y: b.y - p, w: b.w + 2 * p, h: b.h + 2 * p };
    });
    cy.task('guardarMarcas', { nombre, datos: { vista: { ancho: win.innerWidth }, recorte: r, marcas: lista } }, { log: false });
  });
  cy.screenshot(nombre, { capture: 'viewport', overwrite: true });
});

module.exports = { etapa, caja };
