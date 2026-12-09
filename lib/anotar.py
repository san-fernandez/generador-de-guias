"""Recorta las capturas y dibuja los recuadros de señalización con sus números.

Uso: anotar.py <carpeta-crudas> <carpeta-salida> [color, por defecto #7030a0]

Cada captura cruda (nombre.png) es la vista completa del navegador; su nombre.json, escrito por
cy.captura() (capturas/soporte/captura.js) o a mano para capturas que no salen del navegador, indica en píxeles CSS de la vista el recorte y las marcas:
  {"vista": {"ancho": 1280}, "recorte": {x, y, w, h}, "marcas": [{"n": "1", x, y, w, h}]}

El número va siempre fuera del recuadro, arriba a la izquierda, para no tapar el botón o el texto
señalado. Si no entra en la captura, se agrega un margen blanco a la izquierda o arriba.
"""
import glob
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

CRUDAS, SALIDA = sys.argv[1], sys.argv[2]
_color = (sys.argv[3] if len(sys.argv) > 3 else '#7030a0').lstrip('#')
COLOR = tuple(int(_color[i:i + 2], 16) for i in (0, 2, 4))
R = 20                 # radio del número
OFF = 0.5 * R          # el número apenas monta sobre la esquina superior izquierda del recuadro
FUENTES = [
    '/usr/share/fonts/google-noto-vf/NotoSans[wght].ttf',
    '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
    '/usr/share/fonts/noto/NotoSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/Library/Fonts/Arial Bold.ttf',
]
FUENTE = next((f for f in FUENTES if os.path.exists(f)), None)
fuente = ImageFont.truetype(FUENTE, 27) if FUENTE else ImageFont.load_default()
try:
    fuente.set_variation_by_name('Bold')
except Exception:
    pass

os.makedirs(SALIDA, exist_ok=True)
for js in sorted(glob.glob(os.path.join(CRUDAS, '*.json'))):
    png = js[:-5] + '.png'
    if not os.path.exists(png):
        print('  aviso: falta la imagen de', os.path.basename(js))
        continue
    meta = json.load(open(js))
    vista = Image.open(png).convert('RGB')
    s = vista.width / meta['vista']['ancho']
    r = meta['recorte']
    caja = [round(r['x'] * s), round(r['y'] * s), round((r['x'] + r['w']) * s), round((r['y'] + r['h']) * s)]
    caja = [max(0, caja[0]), max(0, caja[1]), min(vista.width, caja[2]), min(vista.height, caja[3])]
    captura = vista.crop(caja)
    marcas = [(m['n'], (m['x'] - r['x']) * s, (m['y'] - r['y']) * s, m['w'] * s, m['h'] * s) for m in meta['marcas']]

    # Margen necesario para que todos los números entren
    pad_l = max([0] + [int(R + OFF - x) + 4 for _, x, y, w, h in marcas])
    pad_t = max([0] + [int(R + OFF - y) + 4 for _, x, y, w, h in marcas])
    im = Image.new('RGB', (captura.width + pad_l, captura.height + pad_t), 'white')
    im.paste(captura, (pad_l, pad_t))
    d = ImageDraw.Draw(im)
    d.rectangle([pad_l, pad_t, im.width - 1, im.height - 1], outline=(210, 210, 215), width=2)
    for n, x, y, w, h in marcas:
        x += pad_l
        y += pad_t
        # El recuadro no puede salirse de la captura
        x0, y0 = max(x, pad_l + 2), max(y, pad_t + 2)
        x1, y1 = min(x + w, im.width - 3), min(y + h, im.height - 3)
        if x1 <= x0 or y1 <= y0:
            print('  aviso: la marca', n, 'de', os.path.basename(png), 'queda fuera de la captura')
            continue
        d.rounded_rectangle([x0, y0, x1, y1], radius=6, outline=COLOR, width=5)
        cx, cy = x0 - OFF, y0 - OFF
        d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=COLOR, outline='white', width=3)
        d.text((cx, cy), str(n), fill='white', font=fuente, anchor='mm')
    im.save(os.path.join(SALIDA, os.path.basename(png)), optimize=True)
    print('ok', os.path.basename(png), im.size)
