/**
 * Arma una guía en HTML y PDF a partir de fuente/<carpeta>/<idioma>/guia.md.
 *
 * Uso (desde la carpeta del proyecto, la que tiene guia.json):
 *   node lib/construir.js <guía> <idioma> [--estricto]
 * Salida: salida/<carpeta>-<idioma>/<nombre>-<carpeta>-<idioma>.html y .pdf, con las capturas en img/.
 *   --estricto  falla si falta alguna captura (sin él, solo avisa).
 *
 * Además del Markdown común, guia.md admite:
 *   {{variable}}                            un valor de "variables" de la guía en guia.json (los objetos
 *                                           anidados se nombran con puntos: {{repo.servidor}}) o de textos.json
 *   {{ui:clave}}                            una etiqueta de la interfaz del programa documentado, tomada de
 *                                           fuente/<carpeta>/etiquetas.<idioma>.json (ver lib/etiquetas-po.js)
 *   # Título                                una parte de la guía
 *   ## Título                               un paso, numerado de corrido (salvo "numerar": false en la guía);
 *                                           los que empiezan con el texto "anexo" de textos.json no se numeran
 *   ### Título {indice}                     un apartado que además figura en el índice de la portada
 *   ![Epígrafe](captura:nombre "clase")     una figura con salida/…/img/nombre.png (clase opcional:
 *                                           chica, media, g o mini)
 *   ![Epígrafe](captura:otra/nombre)        una captura de la guía "otra" del mismo proyecto
 *   *texto*                                 un término de la interfaz (se muestra en el color de la marca)
 *   ::: nota Título / ::: aviso             recuadros; cierran con ":::"
 *   ::: lado / ::: dos                      figura y tabla lado a lado / dos figuras lado a lado
 * Lo que está antes de la primera parte (#) va en la portada.
 */
const fs = require('fs');
const path = require('path');
const { Marked } = require('marked');
const puppeteer = require('puppeteer-core');
const { GENERADOR, leerProyecto, leerTextos, aplanar } = require('./config');

const argumentos = process.argv.slice(2);
const opcion = (nombre) => {
  const i = argumentos.indexOf(nombre);
  return i >= 0 ? argumentos.splice(i, 2)[1] : undefined;
};
const raiz = path.resolve(opcion('--proyecto') || process.cwd());
const estricto = argumentos.includes('--estricto');
const [guiaId, idioma] = argumentos.filter((a) => !a.startsWith('--'));

const config = leerProyecto(raiz);
const guia = config.guias[guiaId];
if (!guia || !idioma) {
  console.error(`Uso: guia construir <${Object.keys(config.guias).join('|')}> <${Object.keys(config.idiomas).join('|')}> [--estricto]`);
  process.exit(1);
}
const textos = leerTextos(config, guiaId, idioma);
const carpetaSalida = (id) => path.join(raiz, 'salida', `${config.guias[id].carpeta}-${idioma}`);
const salida = carpetaSalida(guiaId);
const nombre = `${config.nombre}-${guia.carpeta}-${idioma}`;

// --- Variables ----------------------------------------------------------------------------------
const variables = aplanar(guia.variables);
const archivoEtiquetas = path.join(raiz, 'fuente', guia.carpeta, `etiquetas.${idioma}.json`);
const etiquetas = fs.existsSync(archivoEtiquetas) ? JSON.parse(fs.readFileSync(archivoEtiquetas, 'utf8')) : {};
const errores = [];
const completar = (texto) => String(texto || '').replace(/\{\{([\w.:/-]+)\}\}/g, (m, clave) => {
  if (clave.startsWith('ui:')) {
    const etiqueta = etiquetas[clave.slice(3)];
    if (etiqueta === undefined) {
      errores.push(`La etiqueta de interfaz "${clave.slice(3)}" no está en ${path.relative(raiz, archivoEtiquetas)}.`);
      return m;
    }
    return etiqueta;
  }
  if (clave in variables) return variables[clave];
  return clave in textos ? textos[clave] : m;
});

const escapar = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// --- Markdown -----------------------------------------------------------------------------------
let numeroPaso = 0;
const indice = [];
const faltantes = [];
const MARCA_INDICE = /\s*\{indice\}\s*$/;
const marked = new Marked();
marked.use({
  renderer: {
    heading({ tokens, depth, text }) {
      if (depth === 1) {
        indice.push({ tipo: 'parte', texto: text });
        return `<h1 class="parte" id="${slug(text)}"><span>${this.parser.parseInline(tokens)}</span></h1>\n`;
      }
      if (depth === 2) {
        const contenido = this.parser.parseInline(tokens);
        if (!guia.numerar || (textos.anexo && text.startsWith(textos.anexo))) {
          indice.push({ tipo: 'paso', texto: text, id: slug(text), apartados: [] });
          return `<h2 class="anexo" id="${slug(text)}">${contenido}</h2>\n`;
        }
        numeroPaso += 1;
        indice.push({ tipo: 'paso', numero: numeroPaso, texto: text, id: slug(text), apartados: [] });
        return `<h2 class="paso" id="${slug(text)}"><span class="num">${textos.paso} ${numeroPaso}</span><span class="cuadro"></span><span>${contenido}</span></h2>\n`;
      }
      let contenido = this.parser.parseInline(tokens);
      if (depth === 3 && MARCA_INDICE.test(text)) {
        contenido = contenido.replace(MARCA_INDICE, '');
        const paso = indice[indice.length - 1];
        if (paso && paso.tipo === 'paso') paso.apartados.push(text.replace(MARCA_INDICE, ''));
      }
      return `<h${depth}>${contenido}</h${depth}>\n`;
    },
    image({ href, title, text }) {
      if (!href.startsWith('captura:')) return false;
      // "captura:nombre" es de esta guía; "captura:otra/nombre" se toma de la salida de la guía "otra".
      const [, deOtra, base] = href.slice(8).match(/^(?:([\w-]+)\/)?(.+)$/);
      let archivo = `${base}.png`;
      if (deOtra) {
        if (!config.guias[deOtra]) errores.push(`captura:${deOtra}/${base}: no hay una guía "${deOtra}" en guia.json.`);
        const origen = config.guias[deOtra] && path.join(carpetaSalida(deOtra), 'img', archivo);
        archivo = `${deOtra}-${base}.png`;
        if (origen && fs.existsSync(origen)) {
          fs.mkdirSync(path.join(salida, 'img'), { recursive: true });
          fs.copyFileSync(origen, path.join(salida, 'img', archivo));
        }
      }
      if (!fs.existsSync(path.join(salida, 'img', archivo))) faltantes.push(archivo);
      return `<figure${title ? ` class="${escapar(title)}"` : ''}><img src="img/${archivo}" alt="${escapar(text.replace(/\s*\[\d+\]/g, ''))}"><figcaption>${escapar(text)}</figcaption></figure>`;
    },
    em({ tokens }) {
      return `<span class="v">${this.parser.parseInline(tokens)}</span>`;
    },
  },
});

/** Resuelve los bloques ::: (recursivos) y devuelve HTML. */
function renderizar(md) {
  const lineas = md.split('\n');
  let html = '';
  let pendiente = [];
  const volcar = () => {
    if (pendiente.length) {
      html += marked.parse(pendiente.join('\n'));
      pendiente = [];
    }
  };
  const BLOQUES = {
    nota: (interior, titulo) => `<div class="nota">${titulo ? `<strong class="t">${escapar(titulo)}</strong>` : ''}${interior}</div>`,
    aviso: (interior) => `<div class="aviso">${interior}</div>`,
    lado: (interior) => `<div class="form-y-tabla">${interior}</div>`,
    dos: (interior) => `<div class="dos">${interior}</div>`,
  };
  for (let i = 0; i < lineas.length; i += 1) {
    const apertura = lineas[i].match(/^:::\s*(\w+)\s*(.*)$/);
    if (!apertura) {
      pendiente.push(lineas[i]);
      continue;
    }
    volcar();
    // Busca el cierre que le corresponde, contando los bloques anidados.
    let nivel = 1;
    let j = i + 1;
    for (; j < lineas.length; j += 1) {
      if (/^:::\s*\w+/.test(lineas[j])) nivel += 1;
      else if (/^:::\s*$/.test(lineas[j])) nivel -= 1;
      if (nivel === 0) break;
    }
    if (nivel !== 0) throw new Error(`Bloque ":::${apertura[1]}" sin cerrar (línea ${i + 1}).`);
    const [, tipo, resto] = apertura;
    if (!BLOQUES[tipo]) throw new Error(`Bloque desconocido ":::${tipo}" (línea ${i + 1}).`);
    html += `${BLOQUES[tipo](renderizar(lineas.slice(i + 1, j).join('\n')), resto)}\n`;
    i = j;
  }
  volcar();
  return html.replace(/<p>\s*((?:<figure[\s\S]*?<\/figure>\s*)+)<\/p>/g, '$1');
}

const archivoFuente = path.join(raiz, 'fuente', guia.carpeta, idioma, 'guia.md');
if (!fs.existsSync(archivoFuente)) {
  console.error(`Falta el texto de la guía: ${path.relative(raiz, archivoFuente)}`);
  process.exit(1);
}
fs.mkdirSync(path.join(salida, 'img/logos'), { recursive: true });
const fuente = completar(fs.readFileSync(archivoFuente, 'utf8'));
const corte = fuente.search(/^# /m);
const portada = renderizar(corte > 0 ? fuente.slice(0, corte) : '');
const cuerpo = renderizar(corte >= 0 ? fuente.slice(corte) : fuente);

const indiceHtml = indice.map((e) => {
  if (e.tipo === 'parte') return `<li class="parte">${escapar(e.texto)}</li>`;
  const numero = e.numero ? `<span class="n">${textos.paso} ${e.numero}</span><span class="sq"></span>` : '<span class="n"></span><span class="sq"></span>';
  const apartados = e.apartados.length ? `<ul>${e.apartados.map((a) => `<li>${escapar(a)}</li>`).join('')}</ul>` : '';
  return `<li><a href="#${e.id}">${numero}${escapar(e.texto)}</a>${apartados}</li>`;
}).join('\n');

// --- Logos: se copian junto al HTML para que la salida sea autocontenida --------------------------
const copiarLogo = (archivo) => {
  if (!fs.existsSync(archivo)) {
    errores.push(`No existe el logo ${archivo}.`);
    return '';
  }
  fs.copyFileSync(archivo, path.join(salida, 'img/logos', path.basename(archivo)));
  return `img/logos/${path.basename(archivo)}`;
};
const logos = config.logos.map((l) => {
  const src = copiarLogo(l.archivo);
  const estilo = [l.alto && `max-height:${l.alto}`, l.ancho && `max-width:${l.ancho}`].filter(Boolean).join(';');
  const alto = estilo ? ` style="${escapar(estilo)}"` : '';
  return src ? `<img src="${src}" alt="${escapar(l.alt || '')}"${alto}>` : '';
}).join('\n    ');
const licencia = config.licencia && textos.licencia
  ? `<div class="licencia">${config.licencia.imagen ? `<img src="${copiarLogo(config.licencia.imagen)}" alt="">` : ''}<span>${escapar(textos.licencia)}</span></div>`
  : '';

const M = config.marca;
const archivoPlantilla = [path.join(raiz, 'fuente/plantilla.html'), path.join(GENERADOR, 'plantilla/plantilla.html')].find((p) => fs.existsSync(p));
const reemplazos = {
  idioma,
  marca: `--marca:${M.color};--marca-oscuro:${M.oscuro};--marca-suave:${M.suave};--marca-media:${M.medio};`,
  logos: logos ? `<div class="portada-logos">\n    ${logos}\n  </div>` : '',
  titulo: escapar(completar(textos.titulo)),
  subtitulo: escapar(completar(textos.subtitulo)),
  estado: textos.estado ? `<div class="estado-doc"><span>${escapar(completar(textos.estado))}</span></div>` : '',
  figura: textos.figura,
  portada,
  indice: indiceHtml,
  cuerpo,
  creditos: renderizar(completar(textos.creditos)),
  licencia,
};
const html = fs.readFileSync(archivoPlantilla, 'utf8')
  .replace(/\{\{(\w+)\}\}/g, (m, clave) => (clave in reemplazos ? reemplazos[clave] : m));

if (errores.length) {
  console.error([...new Set(errores)].join('\n'));
  process.exit(1);
}
const archivoHtml = path.join(salida, `${nombre}.html`);
fs.writeFileSync(archivoHtml, html);
console.log('ok', path.relative(raiz, archivoHtml));
if (faltantes.length) {
  const unicos = [...new Set(faltantes)];
  const mensaje = `faltan ${unicos.length} capturas: ${unicos.join(', ')}`;
  if (estricto) {
    console.error(`Error: ${mensaje}`);
    process.exit(1);
  }
  console.warn(`Aviso: ${mensaje}`);
}

// --- PDF, con el número de página "[ n ]" al pie --------------------------------------------------
(async () => {
  if (!config.chrome) throw new Error('No se encontró Chrome ni Chromium: indicá la ruta en "chrome" de guia.json o en GUIA_CHROME.');
  const navegador = await puppeteer.launch({ executablePath: config.chrome, headless: true, args: ['--no-sandbox'] });
  const pagina = await navegador.newPage();
  await pagina.goto(`file://${archivoHtml}`, { waitUntil: 'networkidle0' });
  const archivoPdf = path.join(salida, `${nombre}.pdf`);
  await pagina.pdf({
    path: archivoPdf,
    format: 'A4',
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate: `<div style="width:100%;font-family:Noto Sans,Arial,sans-serif;font-size:8px;color:#8a8a8a;display:flex;justify-content:space-between;padding:0 15mm 5mm 15mm;"><span>${escapar(completar(textos.pie))}</span><span style="color:${M.color};font-size:10px;">[ <span class="pageNumber"></span> ]</span></div>`,
  });
  await navegador.close();
  console.log('ok', path.relative(raiz, archivoPdf));
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
