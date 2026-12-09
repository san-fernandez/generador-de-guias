# Generador de guías de uso

Arma guías de uso en HTML y PDF a partir de Markdown, con capturas de pantalla que se sacan solas recorriendo la aplicación con Cypress y llamadas numeradas ([1], [2]…) dibujadas sobre cada captura. Si la aplicación cambia, se vuelven a sacar las capturas y a armar la guía con un solo comando.

No está atado a ninguna aplicación: cada guía es un **proyecto** aparte (una carpeta con `guia.json`) que trae su texto, sus colores, sus logos y su recorrido de capturas.

## Qué hace

```
fuente/<guía>/<idioma>/guia.md ──┐
capturas/<guía>.cy.js ── Cypress ─┤── capturas crudas + marcas (.json) ── anotar ── img/*.png ──┐
                                  │                                                              ├── HTML ── PDF (Chrome)
fuente/textos.json, guia.json ────┴──────────────────────────────────────────────────────────────┘
```

- **Texto**: Markdown con algunos agregados (pasos numerados, recuadros, figuras con capturas, variables, etiquetas de la interfaz en cada idioma).
- **Capturas**: un spec de Cypress recorre la aplicación y, en cada pantalla, `cy.captura()` guarda la vista, el recorte y la posición de las marcas. Antes de capturar se quitan los avisos emergentes y se reemplazan los datos del entorno de pruebas (direcciones locales, por ejemplo) por datos de ejemplo.
- **Anotación**: `lib/anotar.py` recorta cada captura y dibuja los recuadros numerados, con el número afuera para no tapar lo señalado.
- **PDF**: A4, portada con logos e índice de pasos, «PASO n» de corrido, pie con número de página `[ n ]`.

## Requisitos

- Node.js 18 o superior y `npm`.
- Python 3 con Pillow (`pip install pillow`).
- Google Chrome o Chromium (para Cypress y para el PDF).
- `pdftoppm` (poppler-utils), solo para `guia pagina-pdf`.

```
git clone <este repo> generador-de-guias
cd generador-de-guias
npm install
ln -s "$PWD/bin/guia" ~/.local/bin/guia     # opcional: el comando guia en el PATH
```

## Prueba rápida

```
bin/guia -C ejemplo generar biblioteca es
```

Saca las capturas de una aplicación ficticia (`ejemplo/sitio/index.html`), las anota y deja la guía en `ejemplo/salida/biblioteca-es/`.

## Un proyecto nuevo

```
guia nuevo ~/guias/mi-aplicacion
cd ~/guias/mi-aplicacion
```

Queda una copia del ejemplo para adaptar:

```
guia.json                         configuración: guías, idiomas, colores, logos, capturas
fuente/textos.json                portada, pie y créditos de cada guía e idioma
fuente/<guía>/<idioma>/guia.md    el texto
fuente/fijas/                     capturas hechas a mano (de otros programas): PNG + JSON de marcas
fuente/plantilla.html             opcional: reemplaza a plantilla/plantilla.html
capturas/<guía>.cy.js             el recorrido de capturas
capturas/tareas.js                opcional: tareas de Node para cy.task (consultas a la base, etc.)
ganchos/*.sh                      opcional: preparar y restaurar el entorno
img/logos/                        logos de la portada
salida/  .trabajo/                generados (no se versionan)
```

### Comandos

Desde la carpeta del proyecto (o con `guia -C <carpeta> …`):

| Comando | Qué hace |
|---|---|
| `guia construir <guía> <idioma> [--estricto]` | Arma el HTML y el PDF. Con `--estricto` falla si falta alguna captura. |
| `guia capturas <guía> <idioma> [etapas]` | Corre el spec y anota las capturas. Con `etapas` (`a,b`) corre solo esas. |
| `guia anotar <guía> <idioma>` | Vuelve a anotar las capturas ya sacadas (por ejemplo, tras ajustar un JSON a mano). |
| `guia generar <guía> <idioma>` | Todo: ganchos, capturas, anotación y construcción estricta. |
| `guia etiquetas <guía> <idioma>` | Junta las etiquetas de la interfaz desde los archivos de traducción de la aplicación. |
| `guia pagina-pdf <pdf> <png> [1,3]` | Imagen con páginas de un PDF lado a lado (para mostrar un PDF que genera la aplicación). |

### guia.json

```json
{
  "nombre": "guia-mi-app",
  "idiomas": { "es": "es", "en": "en", "pt": "pt_BR" },
  "chrome": "/usr/bin/google-chrome",
  "marca": { "color": "#1f5c7a", "oscuro": "#163f54", "suave": "#e3eef4", "medio": "#9fc3d4" },
  "logos": [{ "archivo": "img/logos/mi-app.png", "alt": "Mi aplicación", "alto": "16mm" }],
  "licencia": { "imagen": "img/logos/cc-by.png" },
  "capturas": {
    "url": "http://localhost:8080",
    "ancho": 1280,
    "escala": 1.5,
    "reemplazos": [["http://localhost:8080", "https://app.example.org"]],
    "ocultar": [".toast", ".cookie-banner"],
    "barraFija": "header.app-bar"
  },
  "guias": {
    "admin": {
      "carpeta": "admin",
      "variables": { "version": "4.2", "repo": { "servidor": "https://git.example.org/mi-app" } },
      "capturas": { "url": "http://localhost:8081" },
      "etiquetas": { "archivos": ["../mi-app/locale/{locale}/messages.po"], "respaldo": "en" }
    },
    "cambios": { "numerar": false }
  }
}
```

- `nombre`: prefijo de los archivos de salida.
- `idiomas`: idioma de la guía → locale de la aplicación (se usa para las etiquetas y queda en `Cypress.env('locale')`).
- `chrome`: si falta, se busca en las rutas habituales o en la variable `GUIA_CHROME`.
- `licencia`: `null` para no mostrar licencia; si no se indica, CC BY-NC-SA 4.0.
- `capturas`: generales del proyecto; cada guía puede pisarlas con su propio `capturas`. `env` agrega valores para el spec (`Cypress.env()`).
- `numerar: false`: los `##` no se numeran como pasos (útil para un anexo o un documento de cambios).

### fuente/textos.json

Por guía e idioma: `titulo`, `subtitulo`, `estado` (el sello bajo el título; vacío para no mostrarlo), `pie` y `creditos` (Markdown). En `comun.<idioma>` se pueden pisar `paso`, `anexo`, `figura` y `licencia`. Todos admiten `{{variables}}`. Los valores por defecto (es, en, pt) están en `plantilla/textos.json`.

### El texto: guia.md

```markdown
Texto de la portada: todo lo que va antes de la primera parte.

# Parte I. Instalación

## Requisitos                          ← PASO 1 (numerado de corrido en toda la guía)

### Base de datos {indice}             ← apartado que además figura en el índice de la portada

En *Ajustes ▸ General* [1] se elige…  ← *texto*: término de la interfaz, en el color de la marca

![Ajustes [1] y Guardar [2]](captura:a01_ajustes)
![Captura más chica](captura:a02_dialogo "media")      ← clases: chica, media, g, mini
![Una captura de otra guía](captura:admin/a01_ajustes)

La versión es {{version}} y el botón dice *{{ui:settings.save}}*.

::: nota Título opcional
Recuadro de color.
:::

::: aviso
Recuadro de advertencia.
:::

::: dos
![Antes](captura:viejo/x) ![Después](captura:nuevo/x)
:::

- [ ] Lista de verificación

## Anexo: problemas frecuentes        ← los ## que empiezan con "Anexo" no se numeran
```

### Las capturas: capturas/\<guía\>.cy.js

```js
describe('Guía de administración', () => {
  etapa('ajustes', () => {
    cy.visit('/admin/settings');
    cy.captura('a01_ajustes', '#settings-form', [
      { sel: 'nav .settings', n: '1' },
      { sel: 'button[type=submit]', n: '2' },
    ]);
  });

  etapa('usuarios', () => {
    // sigue en la página donde quedó la etapa anterior
  });
});
```

- `etapa(nombre, cuerpo)`: un tramo del recorrido. Corren en orden y en la misma página; para desarrollar se corren solo algunas con `guia capturas admin es usuarios`.
- `cy.captura(nombre, recorte, marcas, opciones)`:
  - `recorte`: selector, elemento, función que devuelve elementos, lista de ellos, o `{ x, y, w, h }` en píxeles CSS de la vista.
  - `marcas`: `{ sel, n, margen, todos }`. `sel` acepta lo mismo que el recorte; con `todos: true` el recuadro abarca todos los elementos que coinciden (si no, el primero visible).
  - `opciones`: `alto` de la vista (para recortes altos), `margen` alrededor del recorte, `espera` antes de capturar, `fijo: true` para no desplazar la página (diálogos, recortes por coordenadas).
- `caja(doc, objetivo)`: el rectángulo que usa `cy.captura`, para cálculos propios.
- `cypress-real-events` está cargado (`realClick`, `realType`, `realPress`) para editores que no responden a eventos sintéticos.
- Las capturas que Cypress saca cuando una prueba falla quedan en `.trabajo/fallas/`.

Una captura que no sale del navegador (un procesador de textos, una terminal) va en `fuente/fijas/` como `nombre.png` + `nombre.json`:

```json
{ "vista": { "ancho": 1280 }, "recorte": { "x": 0, "y": 0, "w": 1280, "h": 700 },
  "marcas": [{ "n": "1", "x": 40, "y": 120, "w": 300, "h": 36 }] }
```

`vista.ancho` es el ancho de la imagen en las mismas unidades que las coordenadas.

### Ganchos

`guia generar` llama, si existen y son ejecutables, a `ganchos/antes.sh`, `ganchos/despues-capturas.sh` y `ganchos/al-final.sh`, con `<guía> <idioma>` como argumentos. `al-final.sh` corre siempre, aunque algo falle.

Usos habituales:

- **antes**: comprobar que el entorno esté levantado y en la versión esperada, respaldar la base y los archivos, sembrar datos de ejemplo.
- **despues-capturas**: imágenes que no son capturas, por ejemplo `guia pagina-pdf` con un PDF que generó la aplicación, guardado en `salida/<carpeta>-<idioma>/img/`.
- **al-final**: restaurar el respaldo para dejar el entorno como estaba.

### capturas/tareas.js

```js
const { execFileSync } = require('child_process');
module.exports = ({ proyecto, guia, idioma, raiz }) => ({
  sql(consulta) {
    return execFileSync('docker', ['exec', '-i', 'db', 'mysql', '-N', 'app'], { input: consulta, encoding: 'utf8' });
  },
});
```

En el spec: `cy.task('sql', 'select id from users where …')`.

## Consejos

- **Datos de ejemplo**: inventados pero verosímiles (nombres, instituciones, identificadores). Nunca datos reales ni relleno evidente; `reemplazos` cambia en pantalla lo que delata el entorno de pruebas.
- **Recortes**: ajustados a la zona útil y con alto no mucho mayor que el ancho; un recorte muy alto queda diminuto en la página. Si hace falta, se divide en dos capturas.
- **Revisión**: después de cada corrida conviene mirar las capturas anotadas en hojas de contacto y el PDF entero, y confirmar que cada `[n]` del texto exista en su captura y señale lo que dice el epígrafe.
- **Etapas no repetibles**: si una etapa cambia datos de la aplicación, para repetirla hay que partir del mismo estado (un respaldo en `ganchos/antes.sh`, o un registro nuevo en cada corrida).
- **Etiquetas por idioma**: citar los botones con `{{ui:clave}}` en lugar de escribirlos hace que la guía traducida coincida con la interfaz en ese idioma.
