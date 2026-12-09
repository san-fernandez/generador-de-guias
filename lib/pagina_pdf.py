#!/usr/bin/env python3
"""Arma una captura con páginas de un PDF, una al lado de la otra (para mostrar la galerada generada).

Uso: pagina_pdf.py <archivo.pdf> <salida.png> [páginas, por defecto 1,3]
"""
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageOps

pdf, salida = sys.argv[1], Path(sys.argv[2])
paginas = [int(p) for p in (sys.argv[3] if len(sys.argv) > 3 else '1,3').split(',')]
with tempfile.TemporaryDirectory() as tmp:
    hojas = []
    for pagina in paginas:
        base = Path(tmp) / f'p{pagina}'
        subprocess.run(['pdftoppm', '-r', '110', '-png', '-singlefile', '-f', str(pagina), '-l', str(pagina), pdf, str(base)], check=True)
        hojas.append(ImageOps.expand(Image.open(f'{base}.png').convert('RGB'), border=1, fill='#b8b8b8'))
separacion = 28
lienzo = Image.new('RGB', (sum(h.width for h in hojas) + separacion * (len(hojas) + 1), max(h.height for h in hojas) + 2 * separacion), '#eef0f2')
x = separacion
for hoja in hojas:
    lienzo.paste(hoja, (x, separacion))
    x += hoja.width + separacion
salida.parent.mkdir(parents=True, exist_ok=True)
lienzo.save(salida)
print(f'ok {salida.name}')
