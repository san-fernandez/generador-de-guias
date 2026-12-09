/**
 * Cypress para las capturas de las guías. Lo usa `guia capturas`, que corre Cypress con
 * --project <carpeta del proyecto> y exporta:
 *   GUIA_PROYECTO  carpeta del proyecto (la de guia.json)
 *   GUIA_ID        la guía, una de las claves de "guias"
 *   GUIA_IDIOMA    el idioma de la guía
 *   GUIA_CRUDAS    carpeta donde quedan las capturas sin anotar y sus marcas (.json)
 *
 * El spec de la guía es capturas/<guía>.cy.js en el proyecto. Si el proyecto tiene
 * capturas/tareas.js, se cargan sus tareas de Node (cy.task): module.exports = (config) => ({ … }).
 * "capturas" de guia.json y "capturas" de cada guía (que la pisa) definen:
 *   url         dirección base de la aplicación (baseUrl de Cypress); sin ella, cy.visit() abre archivos
 *   ancho       ancho de la vista del navegador, en píxeles CSS (1280)
 *   escala      densidad de píxeles de las capturas (1.5: nítidas en el PDF sin pesar demasiado)
 *   reemplazos  [[de, a], …]: textos del entorno de pruebas que se cambian en pantalla antes de cada
 *               captura (por ejemplo, "http://localhost:8080" → "https://app.example.org")
 *   ocultar     selectores que se quitan antes de cada captura (avisos emergentes, banners)
 *   barraFija   selector de una barra superior fija, para desplazar el recorte por debajo de ella
 *   env         valores extra para el spec, en Cypress.env()
 */
const { defineConfig } = require('cypress');
const fs = require('fs');
const path = require('path');
const { leerProyecto } = require('../lib/config');

const raiz = path.resolve(process.env.GUIA_PROYECTO || process.cwd());
const proyecto = leerProyecto(raiz);
const guiaId = process.env.GUIA_ID || Object.keys(proyecto.guias)[0];
const idioma = process.env.GUIA_IDIOMA || Object.keys(proyecto.idiomas)[0];
const guia = proyecto.guias[guiaId];
if (!guia) throw new Error(`No hay una guía "${guiaId}" en guia.json.`);
const C = { ...proyecto.capturas, ...(guia.capturas || {}) };
const crudas = process.env.GUIA_CRUDAS || path.join(raiz, `.trabajo/${guia.carpeta}-${idioma}/crudas`);
const archivoTareas = path.join(raiz, 'capturas/tareas.js');

module.exports = defineConfig({
  e2e: {
    baseUrl: C.url || null,
    specPattern: path.join(raiz, 'capturas', `${guiaId}.cy.js`),
    supportFile: path.join(__dirname, 'soporte/e2e.js'),
    screenshotsFolder: crudas,
    downloadsFolder: path.join(raiz, '.trabajo/descargas'),
    fixturesFolder: false,
    trashAssetsBeforeRuns: false,
    video: false,
    viewportWidth: C.ancho,
    viewportHeight: 1000,
    defaultCommandTimeout: 20000,
    // Las etapas son tramos de un mismo recorrido: cada una sigue en la página donde quedó la anterior.
    testIsolation: false,
    env: {
      ...(C.env || {}),
      guia: guiaId,
      idioma,
      locale: proyecto.idiomas[idioma],
      variables: guia.variables || {},
      proyecto: raiz,
      captura: { ancho: C.ancho, reemplazos: C.reemplazos, ocultar: C.ocultar, barraFija: C.barraFija },
    },
    setupNodeEvents(on, config) {
      on('task', {
        /** Guarda las marcas y el recorte de una captura, para anotarla después. */
        guardarMarcas({ nombre, datos }) {
          fs.mkdirSync(crudas, { recursive: true });
          fs.writeFileSync(path.join(crudas, `${nombre}.json`), JSON.stringify(datos, null, 1));
          return null;
        },
        ...(fs.existsSync(archivoTareas) ? require(archivoTareas)({ proyecto, guia, idioma, raiz }) : {}),
      });
      on('before:browser:launch', (browser, opciones) => {
        if (browser.family === 'chromium') {
          opciones.args.push(`--force-device-scale-factor=${C.escala}`, '--window-size=1400,3000');
        }
        return opciones;
      });
      on('after:screenshot', (detalles) => {
        // Cypress guarda cada captura en una carpeta con el nombre del spec: se deja todo junto.
        // Las que saca solo cuando una prueba falla van aparte, para no mezclarlas con las de la guía.
        const carpeta = detalles.testFailure ? path.join(raiz, '.trabajo/fallas') : crudas;
        const destino = path.join(carpeta, path.basename(detalles.path));
        if (detalles.path !== destino) {
          fs.mkdirSync(carpeta, { recursive: true });
          fs.renameSync(detalles.path, destino);
        }
        return { path: destino };
      });
      return config;
    },
  },
});
