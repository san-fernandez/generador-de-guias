/**
 * Junta las etiquetas de la interfaz del programa documentado, tal como están en sus archivos de
 * traducción, para citarlas en la guía con {{ui:clave}}. Así el texto coincide con la pantalla en
 * cada idioma.
 *
 * Uso (desde la carpeta del proyecto): node lib/etiquetas.js <guía> <idioma>
 * Salida: fuente/<carpeta>/etiquetas.<idioma>.json  ({ "clave": "texto" })
 *
 * En guia.json, cada guía indica sus archivos de traducción con la marca {locale}:
 *   "etiquetas": {
 *     "archivos": ["../mi-app/locale/{locale}/messages.po", "../mi-app/i18n/{locale}.json"],
 *     "respaldo": "en"
 *   }
 * {locale} se reemplaza por el locale del idioma ("idiomas" de guia.json: { "pt": "pt_BR" }); si no
 * existe, se prueba sin región (pt) y, por último, con el locale de respaldo, que suele ser lo que la
 * aplicación muestra cuando falta una traducción. Esas claves se listan en "_sinTraducir".
 * Admite archivos gettext (.po) y JSON (planos o anidados: las claves anidadas se unen con puntos).
 */
const fs = require('fs');
const path = require('path');
const { leerProyecto, aplanar } = require('./config');

const raiz = process.cwd();
const [guiaId, idioma] = process.argv.slice(2);
const config = leerProyecto(raiz);
const guia = config.guias[guiaId];
if (!guia || !config.idiomas[idioma] || !guia.etiquetas || !guia.etiquetas.archivos) {
  console.error('Uso: guia etiquetas <guía> <idioma> (la guía necesita "etiquetas.archivos" en guia.json)');
  process.exit(1);
}

/** Lee un .po y devuelve { msgid: msgstr }. Tolera comillas sin escapar dentro de la cadena. */
function leerPo(archivo) {
  const escapes = { n: '\n', t: '\t', '"': '"', '\\': '\\' };
  const cadena = (t) => t.slice(1, -1).replace(/\\(.)/g, (m, c) => (c in escapes ? escapes[c] : m));
  const resultado = {};
  let id = null;
  let texto = null;
  let campo = null;
  const cerrar = () => {
    if (id) resultado[id] = texto || '';
    id = null;
    texto = null;
    campo = null;
  };
  for (const linea of fs.readFileSync(archivo, 'utf8').split(/\r?\n/)) {
    let m;
    if ((m = linea.match(/^msgid\s+(".*")\s*$/))) {
      cerrar();
      id = cadena(m[1]);
      campo = 'id';
    } else if ((m = linea.match(/^msgstr\s+(".*")\s*$/))) {
      texto = cadena(m[1]);
      campo = 'str';
    } else if ((m = linea.match(/^(".*")\s*$/)) && campo) {
      if (campo === 'id') id += cadena(m[1]);
      else texto += cadena(m[1]);
    } else if (!linea.trim()) {
      cerrar();
    }
  }
  cerrar();
  return resultado;
}

const leerArchivo = (archivo) => (archivo.endsWith('.json')
  ? aplanar(JSON.parse(fs.readFileSync(archivo, 'utf8')))
  : leerPo(archivo));

const locale = config.idiomas[idioma];
const respaldo = guia.etiquetas.respaldo || 'en';
const etiquetas = {};
const sinTraducir = [];
for (const patron of guia.etiquetas.archivos) {
  const leer = (loc) => {
    const archivo = path.resolve(raiz, patron.replace(/\{locale\}/g, loc));
    return fs.existsSync(archivo) ? leerArchivo(archivo) : null;
  };
  const propio = leer(locale) || leer(locale.split(/[_-]/)[0]);
  const deRespaldo = leer(respaldo) || {};
  if (!propio && !Object.keys(deRespaldo).length) {
    console.error(`No se encontró ${patron} para ${locale} ni para ${respaldo}.`);
    process.exit(1);
  }
  for (const clave of new Set([...Object.keys(propio || {}), ...Object.keys(deRespaldo)])) {
    if (propio && propio[clave]) {
      etiquetas[clave] = propio[clave];
    } else {
      etiquetas[clave] = deRespaldo[clave];
      sinTraducir.push(clave);
    }
  }
  console.log(`${patron}: ${propio ? `locale ${locale}` : `solo ${respaldo}`}`);
}
const salida = path.join(raiz, 'fuente', guia.carpeta, `etiquetas.${idioma}.json`);
fs.mkdirSync(path.dirname(salida), { recursive: true });
const ordenado = Object.fromEntries(Object.keys(etiquetas).sort().map((k) => [k, etiquetas[k]]));
if (sinTraducir.length) ordenado._sinTraducir = sinTraducir.sort();
fs.writeFileSync(salida, `${JSON.stringify(ordenado, null, 1)}\n`);
console.log('ok', path.relative(raiz, salida), `${Object.keys(etiquetas).length} etiquetas, ${sinTraducir.length} sin traducir`);
