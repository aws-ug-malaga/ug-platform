"""Load pictures as pixel grids: from a ug-mascot spec (https://github.com/hugojm/ug-mascot)
or from any image file (PNG, JPG, WEBP...).

A grid is a list of rows; each cell is an (r, g, b) tuple or None (transparent).
"""
import json
import os

from PIL import Image

from pixel import col


def from_spec(path, sprite):
    """A sprite from a ug-mascot style spec: {"palette": {char: "#hex"}, "sprites": {name: [rows]}}."""
    with open(path, encoding='utf-8') as f:
        spec = json.load(f)
    sprites = spec.get('sprites', {})
    if sprite not in sprites:
        raise SystemExit(f'{path}: no sprite "{sprite}". Available: {", ".join(sprites)}')
    pal = {k: col(v) for k, v in spec['palette'].items()}
    grid = []
    for j, row in enumerate(sprites[sprite]):
        out = []
        for i, ch in enumerate(row):
            if ch in '. ':
                out.append(None)
            elif ch in pal:
                out.append(pal[ch])
            else:
                raise SystemExit(f'{path}: sprite "{sprite}" row {j} col {i}: colour "{ch}" is not in the palette')
        grid.append(out)
    return grid


def from_image(path, max_cells=40):
    """Any image, reduced to at most max_cells on its longest side.

    Pixel art keeps its pixels (nearest neighbour). Photos and drawings are
    resized smoothly and reduced to 16 colours so they read as pixel art.
    """
    img = Image.open(path).convert('RGBA')
    bbox = img.getchannel('A').point(lambda a: 255 if a >= 128 else 0).getbbox()
    if bbox:
        img = img.crop(bbox)
    w, h = img.size
    k = max(w, h) / max_cells
    if k > 1:
        size = (max(1, round(w / k)), max(1, round(h / k)))
        few_colours = len(img.getcolors(maxcolors=64) or []) > 0
        if few_colours and _is_upscaled_pixel_art(img):
            img = img.resize(size, Image.NEAREST)
        else:
            alpha = img.getchannel('A').resize(size, Image.LANCZOS)
            rgb = img.convert('RGB').resize(size, Image.LANCZOS).quantize(16).convert('RGB')
            img = rgb.convert('RGBA')
            img.putalpha(alpha)
    px = img.load()
    return [[px[x, y][:3] if px[x, y][3] >= 128 else None for x in range(img.width)] for y in range(img.height)]


def _is_upscaled_pixel_art(img):
    """True when the image is made of flat blocks (an upscaled sprite)."""
    small = img.resize((max(1, img.width // 4), max(1, img.height // 4)), Image.NEAREST)
    back = small.resize(img.size, Image.NEAREST)
    diff = sum(1 for a, b in zip(img.getdata(), back.getdata()) if a != b)
    return diff / (img.width * img.height) < 0.2


def load(ref, base_dir, max_cells=40):
    """ref: {"spec": "file.json", "sprite": "base"} or {"image": "file.png"}. Paths relative to base_dir."""
    if 'spec' in ref:
        return from_spec(os.path.join(base_dir, ref['spec']), ref.get('sprite', 'base'))
    if 'image' in ref:
        return from_image(os.path.join(base_dir, ref['image']), ref.get('maxCells', max_cells))
    raise SystemExit(f'Picture needs "spec"+"sprite" or "image": {ref}')


def size(grid):
    return (len(grid[0]) if grid else 0), len(grid)


def outlined(grid, colour):
    """Grid with a 1-cell ring around the shape (for dark mascots on dark backgrounds)."""
    w, h = size(grid)
    c = col(colour)
    out = [[None] * (w + 2) for _ in range(h + 2)]
    for y in range(h):
        for x in range(w):
            if grid[y][x] is not None:
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        out[y + 1 + dy][x + 1 + dx] = out[y + 1 + dy][x + 1 + dx] or c
    for y in range(h):
        for x in range(w):
            if grid[y][x] is not None:
                out[y + 1][x + 1] = grid[y][x]
    return out
