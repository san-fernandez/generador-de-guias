/**
 * Lee la configuración de un proyecto de guías (guia.json) y sus textos (fuente/textos.json),
 * completando lo que falte con los valores por defecto del generador.
 *
 * Lo usan lib/construir.js y capturas/cypress.config.js.
 */
const fs = require('fs');
const path = require('path');

const GENERADOR = path.resolve(__dirname, '..');

const POR_DEFECTO = {
  nombre: 'guia',
  idiomas: { es: 'es' },
  chrome: process.env.GUIA_CHROME || '',
  marca: {
    color: '#7030a0',
    oscuro: '#57257d',
    suave: '#e8e2ee',
    medio: '#b3a2c7',
  },
  logos: [],
  licencia: { imagen: path.join(GENERADOR, 'plantilla/cc-by-nc-sa.png') },
  capturas: {
    ancho: 1280,
    escala: 1.5,
    reemplazos: [],
    ocultar: [],
    barraFija: '',
  },
};

const leerJson = (archivo) => JSON.parse(fs.readFileSync(archivo, 'utf8'));

/** Busca un Chrome o Chromium instalado si guia.json no indica cuál usar. */
function buscarChrome() {
  const candidatos = [
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  return candidatos.find((c) => fs.existsSync(c)) || '';
}

/**
 * Devuelve la configuración del proyecto ubicado en `raiz` (la carpeta con guia.json).
 * Las rutas relativas de guia.json se resuelven desde esa carpeta.
 */
function leerProyecto(raiz) {
  const archivo = path.join(raiz, 'guia.json');
  if (!fs.existsSync(archivo)) {
    throw new Error(`No hay guia.json en ${raiz}. Crealo a partir de ejemplo/guia.json.`);
  }
  const propio = leerJson(archivo);
  const config = {
    ...POR_DEFECTO,
    ...propio,
    marca: { ...POR_DEFECTO.marca, ...(propio.marca || {}) },
    licencia: propio.licencia === null ? null : { ...POR_DEFECTO.licencia, ...(propio.licencia || {}) },
    capturas: { ...POR_DEFECTO.capturas, ...(propio.capturas || {}) },
  };
  config.raiz = raiz;
  config.chrome = config.chrome || buscarChrome();
  const absoluta = (r) => (path.isAbsolute(r) ? r : path.join(raiz, r));
  config.logos = config.logos.map((l) => (typeof l === 'string' ? { archivo: l } : l))
    .map((l) => ({ ...l, archivo: absoluta(l.archivo) }));
  if (config.licencia) config.licencia.imagen = absoluta(config.licencia.imagen);
  if (!config.guias || !Object.keys(config.guias).length) {
    throw new Error('guia.json no define ninguna guía en "guias".');
  }
  for (const [id, guia] of Object.entries(config.guias)) {
    guia.id = id;
    guia.carpeta = guia.carpeta || id;
    guia.numerar = guia.numerar !== false;
  }
  return config;
}

/** Textos de portada, pie y créditos de una guía en un idioma: los del generador, pisados por los del proyecto. */
function leerTextos(config, guiaId, idioma) {
  const base = leerJson(path.join(GENERADOR, 'plantilla/textos.json'));
  const archivo = path.join(config.raiz, 'fuente/textos.json');
  const propios = fs.existsSync(archivo) ? leerJson(archivo) : {};
  return {
    ...(base.comun[idioma] || base.comun.es),
    ...((propios.comun || {})[idioma] || {}),
    ...((propios[guiaId] || {})[idioma] || {}),
  };
}

/** Convierte un objeto anidado en claves con puntos: { repo: { a: 1 } } → { "repo.a": 1 }. */
function aplanar(objeto, prefijo = '', destino = {}) {
  for (const [clave, valor] of Object.entries(objeto || {})) {
    const nombre = prefijo ? `${prefijo}.${clave}` : clave;
    if (valor && typeof valor === 'object' && !Array.isArray(valor)) aplanar(valor, nombre, destino);
    else destino[nombre] = valor;
  }
  return destino;
}

module.exports = { GENERADOR, leerProyecto, leerTextos, aplanar };
