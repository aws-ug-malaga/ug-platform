"""Pasaporte de espetos. A6 cerrado (105x148 mm), díptico impreso en A5 apaisado a doble cara.
Uso: python3 pasaporte.py 2027 [color_año] [carpeta_salida]
     -> <carpeta_salida>/pasaporte_<año>_exterior.png y _interior.png (por defecto, la carpeta actual)
"""
import os
import sys
from pixel import Canvas, PAL, text_width
from sprites import BOQUI, REGALO, NUBE

YEAR = sys.argv[1] if len(sys.argv) > 1 else '2027'
YC = sys.argv[2] if len(sys.argv) > 2 else 'O'
OUTDIR = sys.argv[3] if len(sys.argv) > 3 else '.'
if not (YEAR.isdigit() and len(YEAR) == 4):
    sys.exit(f'Año no válido: {YEAR}')
if YC not in PAL:
    sys.exit(f'Color no válido: {YC}. Usa uno de: {" ".join(PAL)}')
os.makedirs(OUTDIR, exist_ok=True)
U = 6                     # 1 px de rejilla = 0,508 mm a 300 ppp
W, H = 413, 291           # A5 apaisado 2480x1748 px aprox.
PW = W // 2               # ancho de página
PREMIOS = {4, 7}          # casillas marcadas con regalo (sin decir qué es)
N_CASILLAS = 7

# ---------------- EXTERIOR: contraportada (izq) + portada (dcha) ----------------
c = Canvas(W, H, U, bg=PAL['N'])
# portada
x0 = PW + 1
cx = x0 + PW // 2
c.text_c(cx, 16, 'AWS USER GROUP MÁLAGA', 'G')
c.rect(x0 + 30, 30, PW - 60, 1, 'E')
c.text_c(cx, 40, 'PASAPORTE', 'F', scale=3)
c.text_c(cx, 72, 'DE ESPETOS', 'F', scale=2)
# Boqui en su nube
c.sprite(x0 + 16, 128, NUBE, s=2)
c.sprite(x0 + PW - 50, 100, NUBE, s=2)
bw = len(BOQUI[0]) * 4
for j, r in enumerate(BOQUI):  # contorno blanco como en la camiseta
    for i, ch in enumerate(r):
        if ch != '.':
            c.rect(cx - bw // 2 + i * 4 - 2, 108 + j * 4 - 2, 8, 8, 'F')
c.sprite(cx - bw // 2, 108, BOQUI, s=4)
# insignia del año
yw = text_width(YEAR) * 3 + 18
c.rect(cx - yw // 2, 170, yw, 34, 'K')
c.rect(cx - yw // 2 + 2, 172, yw - 4, 30, YC)
c.text_c(cx, 173, YEAR, 'K', scale=3)
# titular
c.text(x0 + 22, 232, 'TITULAR:', 'G')
c.rect(x0 + 72, 246, PW - 94, 1, 'G')
c.text_c(cx, 262, 'SÉ COMO BOQUI', 'L')

# contraportada
lx = 22
c.text(lx, 16, '¿CÓMO FUNCIONA?', 'F', scale=2)
pasos = [
    ('1', ['VEN A LOS EVENTOS', 'DEL AWS UG MÁLAGA...']),
    ('2', ['...O PARTICIPA EN UNA', 'ACTIVIDAD ESPECIAL.']),
    ('3', ['PEGA TU ESPETO EN', 'UNA CASILLA LIBRE.']),
    ('4', ['ALGUNAS CASILLAS', 'ESCONDEN PREMIO.']),
]
y = 52
for n, lineas in pasos:
    c.rect(lx, y + 1, 15, 15, YC)
    c.text(lx + 5, y + 3, n, 'K')
    for k, t in enumerate(lineas):
        c.text(lx + 24, y + k * 11, t, 'F')
    y += 34
c.rect(lx, 196, PW - 44, 1, 'E')
c.text(lx, 204, 'CADA EVENTO O ACTIVIDAD', 'G')
c.text(lx, 216, 'ESPECIAL SUMA UN ESPETO.', 'G')
c.text(lx, 228, 'VÁLIDO HASTA EL 31/12/' + YEAR + '.', 'G')
c.text(lx, 240, 'ENSEÑA EL PASAPORTE PARA', 'G')
c.text(lx, 252, 'RECLAMAR TU PREMIO.', 'G')
c.sprite(PW - 58, 256, BOQUI, s=2)
c.img.save(os.path.join(OUTDIR, f'pasaporte_{YEAR}_exterior.png'))

# ---------------- INTERIOR: casillas ----------------
c = Canvas(W, H, U)
CW, CH, GAP = 67, 94, 14   # casilla 34x48 mm


SLOTS = {}  # n -> (x, y): positions for the app's 3D viewer


def casilla(x, y, n):
    SLOTS[n] = (x, y)
    premio = n in PREMIOS
    if premio:
        c.frame(x, y, CW, CH, YC, 2)
    else:
        c.dashed(x, y, CW, CH, 'G', 3, 2)
    c.text_c(x + CW // 2, y + CH // 2 - 13, str(n), 'C', scale=3)
    c.text_c(x + CW // 2, y + CH - 18, 'PEGA AQUÍ', 'C')
    if premio:
        c.sprite(x + CW - 22, y - 6, REGALO, s=2)


# página izquierda
c.text_c(PW // 2, 10, 'MIS ESPETOS', 'N', scale=2)
c.text_c(PW // 2, 30, 'TEMPORADA ' + YEAR, YC)
mx = (PW - (2 * CW + GAP)) // 2
pos = [(mx, 52), (mx + CW + GAP, 52), (mx, 52 + CH + 12), (mx + CW + GAP, 52 + CH + 12)]
for i, (x, y) in enumerate(pos, start=1):
    casilla(x, y, i)
c.text_c(PW // 2, 268, 'AWS USER GROUP MÁLAGA', 'G')

# página derecha
x0 = PW + 1
mx = x0 + (PW - (2 * CW + GAP)) // 2
pos = [(mx, 52), (mx + CW + GAP, 52), (mx, 52 + CH + 12)]
for i, (x, y) in enumerate(pos, start=5):
    casilla(x, y, i)
c.text_c(x0 + PW // 2, 10, '¡SIGUE SUMANDO!', 'N', scale=2)
c.text_c(x0 + PW // 2, 30, 'EVENTOS Y ACTIVIDADES', 'E')
# caja de pista de premio
bx, by = mx + CW + GAP, 52 + CH + 12
c.frame(bx, by, CW, CH, 'N', 1)
c.sprite(bx + CW // 2 - 9, by + 10, REGALO, s=2)
for k, t in enumerate(['¡HAY', 'PREMIO!']):
    c.text_c(bx + CW // 2, by + 36 + k * 11, t, YC)
for k, t in enumerate(['¿CUÁL?', 'SORPRESA.']):
    c.text_c(bx + CW // 2, by + 64 + k * 11, t, 'E')
c.text_c(x0 + PW // 2, 268, 'SÉ COMO BOQUI', 'L')
c.img.save(os.path.join(OUTDIR, f'pasaporte_{YEAR}_interior.png'))
print(os.path.join(OUTDIR, f'pasaporte_{YEAR}_exterior.png'))
print(os.path.join(OUTDIR, f'pasaporte_{YEAR}_interior.png'))

# ---------------- LAYOUT para la vista 3D de la app ----------------
# Dónde está cada casilla en el interior, en % del díptico abierto: [x, y, ancho, alto].
# Va en theme.passportLayout de groups/<grupo>/group.json.
import json
layout = {
    'aspect': round(W / H, 3),
    'slots': [[round(SLOTS[n][0] / W * 100, 2), round(SLOTS[n][1] / H * 100, 2),
               round(CW / W * 100, 2), round(CH / H * 100, 2)] for n in sorted(SLOTS)],
}
lp = os.path.join(OUTDIR, f'pasaporte_{YEAR}_layout.json')
with open(lp, 'w') as f:
    json.dump(layout, f)
print(lp)
