"""Tiny pixel-art engine: a grid canvas and a 5x7 bitmap font with Spanish accents.

Colours can be a PAL key ('O'), a hex string ('#F0960A') or an RGB tuple."""
from PIL import Image, ImageDraw

PAL = {
    'K': (18, 24, 32),      # contorno
    'N': (34, 43, 60),      # azul marino (cuerpo Boqui)
    'G': (200, 210, 220),   # gris claro (banda)
    'W': (242, 245, 248),   # blanco roto (vientre)
    'P': (240, 140, 140),   # moflete
    'B': (156, 196, 228),   # azul cielo
    'O': (240, 150, 10),    # naranja AWS
    'Y': (248, 200, 72),    # amarillo
    'R': (232, 72, 80),     # rojo
    'L': (156, 140, 240),   # lila
    'C': (210, 218, 226),   # borde troquel
    'T': (196, 140, 80),    # caña clara
    'D': (122, 80, 40),     # caña oscura
    'S': (120, 140, 160),   # sardina lomo
    'A': (210, 160, 90),    # tostado
    'F': (255, 255, 255),   # blanco puro
    'E': (90, 100, 115),    # gris medio
}

FONT = {
 'A': [".###.","#...#","#...#","#####","#...#","#...#","#...#"],
 'B': ["####.","#...#","####.","#...#","#...#","#...#","####."],
 'C': [".###.","#...#","#....","#....","#....","#...#",".###."],
 'D': ["####.","#...#","#...#","#...#","#...#","#...#","####."],
 'E': ["#####","#....","####.","#....","#....","#....","#####"],
 'F': ["#####","#....","####.","#....","#....","#....","#...."],
 'G': [".###.","#...#","#....","#.###","#...#","#...#",".###."],
 'H': ["#...#","#...#","#####","#...#","#...#","#...#","#...#"],
 'I': ["#####","..#..","..#..","..#..","..#..","..#..","#####"],
 'J': ["..###","...#.","...#.","...#.","#..#.","#..#.",".##.."],
 'K': ["#...#","#..#.","###..","#..#.","#...#","#...#","#...#"],
 'L': ["#....","#....","#....","#....","#....","#....","#####"],
 'M': ["#...#","##.##","#.#.#","#...#","#...#","#...#","#...#"],
 'N': ["#...#","##..#","#.#.#","#..##","#...#","#...#","#...#"],
 'O': [".###.","#...#","#...#","#...#","#...#","#...#",".###."],
 'P': ["####.","#...#","#...#","####.","#....","#....","#...."],
 'Q': [".###.","#...#","#...#","#...#","#.#.#","#..#.",".##.#"],
 'R': ["####.","#...#","#...#","####.","#..#.","#...#","#...#"],
 'S': [".####","#....","#....",".###.","....#","....#","####."],
 'T': ["#####","..#..","..#..","..#..","..#..","..#..","..#.."],
 'U': ["#...#","#...#","#...#","#...#","#...#","#...#",".###."],
 'V': ["#...#","#...#","#...#","#...#",".#.#.",".#.#.","..#.."],
 'W': ["#...#","#...#","#...#","#.#.#","#.#.#","##.##","#...#"],
 'X': ["#...#",".#.#.","..#..","..#..",".#.#.","#...#","#...#"],
 'Y': ["#...#",".#.#.","..#..","..#..","..#..","..#..","..#.."],
 'Z': ["#####","...#.","..#..",".#...","#....","#....","#####"],
 '0': [".###.","#..##","#.#.#","#.#.#","##..#","#...#",".###."],
 '1': ["..#..",".##..","..#..","..#..","..#..","..#..",".###."],
 '2': [".###.","#...#","....#","...#.","..#..",".#...","#####"],
 '3': ["####.","....#","....#",".###.","....#","....#","####."],
 '4': ["...#.","..##.",".#.#.","#..#.","#####","...#.","...#."],
 '5': ["#####","#....","####.","....#","....#","#...#",".###."],
 '6': [".###.","#....","#....","####.","#...#","#...#",".###."],
 '7': ["#####","....#","...#.","..#..",".#...",".#...",".#..."],
 '8': [".###.","#...#","#...#",".###.","#...#","#...#",".###."],
 '9': [".###.","#...#","#...#",".####","....#","....#",".###."],
 ' ': [".....","....."," ....",".....",".....",".....","....."],
 '.': [".",".",".",".",".",".","#"],
 ',': ["..","..","..","..","..",".#","#."],
 ':': [".",".","#",".",".","#","."],
 '!': ["#","#","#","#","#",".","#"],
 '¡': ["#",".","#","#","#","#","#"],
 '?': [".###.","#...#","....#","...#.","..#..",".....","..#.."],
 '¿': ["..#..",".....","..#..",".#...","#....","#...#",".###."],
 '-': ["...","...","...","###","...","...","..."],
 '·': [".",".",".","#",".",".","."],
 '_': [".....",".....",".....",".....",".....",".....","#####"],
 '/': ["....#","....#","...#.","..#..",".#...","#....","#...."],
 '#': [".#.#.",".#.#.","#####",".#.#.","#####",".#.#.",".#.#."],
 "'": ["#","#",".",".",".",".","."],
 '"': ["#.#","#.#","...","...","...","...","..."],
 '(': [".#","#.","#.","#.","#.","#.",".#"],
 ')': ["#.",".#",".#",".#",".#",".#","#."],
 '+': [".....","..#..","..#..","#####","..#..","..#..","....."],
 '&': [".##..","#..#.","#.#..",".#...","#.#.#","#..#.",".##.#"],
 '@': [".###.","#...#","#.###","#.#.#","#.###","#....",".###."],
 '%': ["##..#","##.#.","...#.","..#..",".#...",".#.##","#..##"],
}
ACC = {'Á': 'A', 'É': 'E', 'Í': 'I', 'Ó': 'O', 'Ú': 'U', 'À': 'A', 'È': 'E', 'Ò': 'O'}
UMLAUT = {'Ü': 'U', 'Ï': 'I'}
TILDE_UMLAUT = [".#.#.", "....."]
TILDE_ACUTE = ["...#.", "..#.."]
TILDE_N = [".#.#.", "#.#.."]


def glyph(ch):
    """Devuelve (filas, top) con 2 filas extra arriba para tildes (alto 9)."""
    ch = ch.upper()
    if ch in ACC:
        base = FONT[ACC[ch]]
        w = len(base[0])
        return [r[:w] for r in TILDE_ACUTE] + base
    if ch in UMLAUT:
        base = FONT[UMLAUT[ch]]
        w = len(base[0])
        return [r[:w] for r in TILDE_UMLAUT] + base
    if ch == 'Ñ':
        return TILDE_N + FONT['N']
    base = FONT.get(ch, FONT['?'])
    w = len(base[0])
    return ['.' * w, '.' * w] + base


def unsupported(s):
    """Characters the font can't draw (they would come out as '?')."""
    ok = set(FONT) | set(ACC) | set(UMLAUT) | {'Ñ'}
    return sorted({c for c in s.upper() if c not in ok})


def col(c):
    """PAL key, '#RRGGBB' or (r, g, b) -> (r, g, b)."""
    if isinstance(c, tuple):
        return c
    if isinstance(c, str) and c.startswith('#') and len(c) == 7:
        return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))
    return PAL[c]


def text_width(s, sp=1):
    return sum(len(glyph(c)[0]) + sp for c in s) - sp


class Canvas:
    def __init__(self, w, h, unit, bg=(255, 255, 255)):
        self.w, self.h, self.u = w, h, unit
        self.img = Image.new('RGB', (w * unit, h * unit), bg)
        self.d = ImageDraw.Draw(self.img)

    def px(self, x, y, c):
        c = col(c)
        u = self.u
        self.d.rectangle([x * u, y * u, (x + 1) * u - 1, (y + 1) * u - 1], fill=c)

    def rect(self, x, y, w, h, c):
        c = col(c)
        u = self.u
        self.d.rectangle([x * u, y * u, (x + w) * u - 1, (y + h) * u - 1], fill=c)

    def frame(self, x, y, w, h, c, t=1):
        self.rect(x, y, w, t, c); self.rect(x, y + h - t, w, t, c)
        self.rect(x, y, t, h, c); self.rect(x + w - t, y, t, h, c)

    def dashed(self, x, y, w, h, c, on=2, off=2):
        for i in range(0, w, on + off):
            self.rect(x + i, y, min(on, w - i), 1, c)
            self.rect(x + i, y + h - 1, min(on, w - i), 1, c)
        for j in range(0, h, on + off):
            self.rect(x, y + j, 1, min(on, h - j), c)
            self.rect(x + w - 1, y + j, 1, min(on, h - j), c)

    def sprite(self, x, y, rows, s=1, flip=False):
        """rows: list of strings of PAL keys, or a Sprite grid (lists of RGB tuples / None)."""
        if rows and not isinstance(rows[0], str):
            for j, r in enumerate(rows):
                r = r[::-1] if flip else r
                for i, c in enumerate(r):
                    if c is not None:
                        self.rect(x + i * s, y + j * s, s, s, c)
            return
        for j, r in enumerate(rows):
            if flip:
                r = r[::-1]
            for i, ch in enumerate(r):
                if ch not in '. ':
                    for a in range(s):
                        for b in range(s):
                            self.px(x + i * s + a, y + j * s + b, ch)

    def text(self, x, y, s, c, scale=1, sp=1):
        """y = top of the accent area (total height 9*scale)."""
        cx = x
        for ch in s:
            g = glyph(ch)
            for j, r in enumerate(g):
                for i, v in enumerate(r):
                    if v == '#':
                        self.rect(cx + i * scale, y + j * scale, scale, scale, c)
            cx += (len(g[0]) + sp) * scale
        return cx

    def text_c(self, cx, y, s, c, scale=1, sp=1):
        w = text_width(s, sp) * scale
        self.text(cx - w // 2, y, s, c, scale, sp)
        return w

    def outline(self, color, dist=2, inner_bg=(255, 255, 255)):
        """1-cell die-cut line 'dist' cells away from the shape, like the ug-mascot stickers."""
        from PIL import ImageFilter
        small = self.img.resize((self.w, self.h), Image.NEAREST)
        mask = Image.new('L', small.size, 0)
        mp = mask.load(); sp = small.load()
        for x in range(self.w):
            for y in range(self.h):
                if sp[x, y] != inner_bg:
                    mp[x, y] = 255
        mask = mask.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
        a = mask.filter(ImageFilter.MaxFilter(2 * dist + 1))
        b = mask.filter(ImageFilter.MaxFilter(2 * dist + 3))
        ap, bp = a.load(), b.load()
        for x in range(self.w):
            for y in range(self.h):
                if bp[x, y] and not ap[x, y]:
                    self.px(x, y, color)
        return b
