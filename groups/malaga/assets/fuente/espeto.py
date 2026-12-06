"""Sticker de espeto. Uso: python3 espeto.py 2027 [color_año] [archivo_salida]"""
import sys
from pixel import Canvas, PAL, text_width
from sprites import SARDINA, LLAMA

YEAR = sys.argv[1] if len(sys.argv) > 1 else '2027'
YC = sys.argv[2] if len(sys.argv) > 2 else 'O'
OUT = sys.argv[3] if len(sys.argv) > 3 else f'espeto_{YEAR}.png'
if not (YEAR.isdigit() and len(YEAR) == 4):
    sys.exit(f'Año no válido: {YEAR}')
if YC not in PAL:
    sys.exit(f'Color no válido: {YC}. Usa uno de: {" ".join(PAL)}')

W, H, U = 52, 74, 12
c = Canvas(W, H, U)
sx = 18  # columna de la caña

# Caña (2 px, clara + sombra), con punta abajo
top, bot = 6, 66
c.rect(sx, top, 1, bot - top, 'T')
c.rect(sx + 1, top, 1, bot - top, 'D')
c.px(sx, bot, 'T'); c.px(sx + 1, bot, 'D'); c.px(sx, bot + 1, 'D')
for y in range(top, bot + 1):  # contorno caña
    c.px(sx - 1, y, 'K'); c.px(sx + 2, y, 'K')
c.px(sx - 1, bot + 1, 'K'); c.px(sx + 1, bot + 1, 'K'); c.px(sx, bot + 2, 'K')
c.rect(sx - 1, top - 1, 4, 1, 'K')

# Banderita con el año
fw = text_width(YEAR) + 6
c.rect(sx + 2, top, fw, 13, 'K')
c.rect(sx + 3, top + 1, fw - 2, 11, 'F')
c.text(sx + 5, top + 2, YEAR, YC)
c.rect(sx + 2, top + 13, 3, 1, 'K')  # sombrita de la tela

# Sardinas ensartadas (la caña las atraviesa por el centro)
ys = [21, 29, 37, 45]
for i, y in enumerate(ys):
    c.sprite(sx - 10, y, SARDINA)  # caña asomando por el lomo

# Brasas
c.sprite(sx - 3, 57, LLAMA)

c.outline((210, 218, 226), dist=2)

import os
os.makedirs(os.path.dirname(OUT) or '.', exist_ok=True)
c.img.save(OUT)
print(OUT, c.img.size)
