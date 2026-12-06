#!/usr/bin/env python3
"""Generate a user group's stamp sticker and paper passport, plus the slot layout
the app's 3D viewer needs, from one config file (groups/<group>/art.json).

  python3 tools/passport-art/art.py check groups/malaga/art.json
  python3 tools/passport-art/art.py build groups/malaga/art.json --year 2028 --year-color L
  python3 tools/passport-art/art.py build groups/malaga/art.json --year 2027 --id community-day \
      --set coverSubtitle="COMMUNITY DAY" --year-color B
  python3 tools/passport-art/art.py build ... --apply groups/malaga/group.json

Everything is drawn on a grid as pixel art (Pillow only). The mascot and the stamp
picture come from a ug-mascot spec (https://github.com/hugojm/ug-mascot) or any image.
See README.md in this folder for every option.
"""
import argparse
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from pixel import Canvas, col, text_width, unsupported  # noqa: E402
import sources  # noqa: E402

BUILTIN = os.path.join(HERE, 'builtin.json')

# ---------------------------------------------------------------- defaults

TEXTS = {
    'es': {
        'coverTop': '{GROUP}',
        'coverTitle': 'PASAPORTE',
        'coverSubtitle': 'DE {POINTS}',
        'holder': 'TITULAR:',
        'slogan': '',
        'backTitle': '¿CÓMO FUNCIONA?',
        'steps': [
            'VEN A LOS EVENTOS DEL {GROUPSHORT}...',
            '...O PARTICIPA EN UNA ACTIVIDAD ESPECIAL.',
            'PEGA TU {POINT} EN UNA CASILLA LIBRE.',
            'ALGUNAS CASILLAS ESCONDEN PREMIO.',
        ],
        'backNote': 'CADA EVENTO O ACTIVIDAD ESPECIAL SUMA UN {POINT}. VÁLIDO HASTA EL 31/12/{YEAR}. '
                    'ENSEÑA EL PASAPORTE PARA RECLAMAR TU PREMIO.',
        'insideLeftTitle': 'MIS {POINTS}',
        'insideLeftSub': 'TEMPORADA {YEAR}',
        'insideLeftFooter': '{GROUP}',
        'insideRightTitle': '¡SIGUE SUMANDO!',
        'insideRightSub': 'EVENTOS Y ACTIVIDADES',
        'insideRightFooter': '{SLOGAN}',
        'slotLabel': 'PEGA AQUÍ',
        'prizeBox': ['¡HAY', 'PREMIO!'],
        'prizeBoxSub': ['¿CUÁL?', 'SORPRESA.'],
    },
    'en': {
        'coverTop': '{GROUP}',
        'coverTitle': 'PASSPORT',
        'coverSubtitle': '{POINTS}',
        'holder': 'NAME:',
        'slogan': '',
        'backTitle': 'HOW IT WORKS',
        'steps': [
            'COME TO {GROUPSHORT} EVENTS...',
            '...OR TAKE PART IN A SPECIAL ACTIVITY.',
            'STICK YOUR {POINT} IN A FREE SLOT.',
            'SOME SLOTS HIDE A PRIZE.',
        ],
        'backNote': 'EVERY EVENT OR ACTIVITY GETS YOU A {POINT}. VALID UNTIL 31/12/{YEAR}. '
                    'SHOW THIS PASSPORT TO CLAIM YOUR PRIZE.',
        'insideLeftTitle': 'MY {POINTS}',
        'insideLeftSub': 'SEASON {YEAR}',
        'insideLeftFooter': '{GROUP}',
        'insideRightTitle': 'KEEP GOING!',
        'insideRightSub': 'EVENTS AND ACTIVITIES',
        'insideRightFooter': '{SLOGAN}',
        'slotLabel': 'STICK HERE',
        'prizeBox': ['THERE IS', 'A PRIZE!'],
        'prizeBoxSub': ['WHICH ONE?', 'SURPRISE.'],
    },
}

COLORS = {
    'cover': 'N',        # outside background
    'coverText': 'F',    # big titles on the cover
    'coverMuted': 'G',   # small text on the cover
    'rule': 'E',         # thin lines
    'accent': 'L',       # slogan
    'ink': 'K',          # outlines, text on the year badge
    'paper': 'F',        # inside background
    'paperInk': 'N',     # inside titles
    'paperMuted': 'G',   # inside small text, empty slot lines
    'slotNumber': 'C',   # big slot numbers
    'cloud': None,       # unused, clouds use their own colours
}

FILES = {
    'es': {'stamp': '{point}_{year}.png', 'passport': 'pasaporte_{year}'},
    'en': {'stamp': '{point}_{year}.png', 'passport': 'passport_{year}'},
}

# Print geometry (1 cell = 0.508 mm at 300 dpi, unit 6 px)
U = 6
W, H = 413, 291          # open A5 landscape spread
PW = W // 2              # one A6 page
CW, CH, GAP, VGAP = 67, 94, 14, 12   # slot 34x48 mm


# ---------------------------------------------------------------- config

def load_config(path, args):
    with open(path, encoding='utf-8') as f:
        cfg = json.load(f)
    cfg['_dir'] = os.path.dirname(os.path.abspath(path))
    loc = cfg.get('locale', 'es')
    if loc not in TEXTS:
        raise SystemExit(f'locale must be one of {", ".join(TEXTS)}')
    cfg['texts'] = {**TEXTS[loc], **cfg.get('texts', {})}
    cfg['colors'] = {**COLORS, **cfg.get('colors', {})}
    cfg['files'] = {**FILES[loc], **cfg.get('files', {})}
    for kv in args.set or []:
        k, _, v = kv.partition('=')
        target = cfg['texts'] if k in cfg['texts'] else cfg
        try:
            target[k] = json.loads(v)
        except json.JSONDecodeError:
            target[k] = v
    if args.year:
        cfg['year'] = args.year
    if args.year_color:
        cfg['yearColor'] = args.year_color
    cfg.setdefault('year', 2027)
    cfg.setdefault('yearColor', 'O')
    cfg.setdefault('slots', 7)
    cfg.setdefault('prizeSlots', [])
    return cfg


def fill(text, cfg):
    p = cfg.get('point', {'singular': 'stamp', 'plural': 'stamps'})
    rep = {
        '{GROUP}': cfg.get('group', ''),
        '{GROUPSHORT}': cfg.get('groupShort', cfg.get('group', '')),
        '{POINT}': p['singular'],
        '{POINTS}': p['plural'],
        '{YEAR}': str(cfg['year']),
        '{SLOGAN}': cfg['texts'].get('slogan', ''),
    }
    for k, v in rep.items():
        text = text.replace(k, v).replace(k.lower(), v)
    return text.upper()


def lines(value, cfg, width):
    """A text field as wrapped lines: a string is wrapped, a list is used as is."""
    if isinstance(value, list):
        return [fill(x, cfg) for x in value]
    words, out, cur = fill(value, cfg).split(), [], ''
    for w in words:
        nxt = f'{cur} {w}'.strip()
        if text_width(nxt) <= width or not cur:
            cur = nxt
        else:
            out.append(cur)
            cur = w
    return out + ([cur] if cur else [])


def fit_scale(text, max_w, scale):
    while scale > 1 and text_width(text) * scale > max_w:
        scale -= 1
    return scale


def picture(ref, cfg, max_cells=40):
    if not ref:
        return None
    base = HERE if ref.get('builtin') else cfg['_dir']
    ref = {**ref, 'spec': BUILTIN} if ref.get('builtin') else ref
    return sources.load(ref, base, max_cells)


def builtin(name):
    return sources.from_spec(BUILTIN, name)


# ---------------------------------------------------------------- check

def check(cfg):
    problems = []
    for k, v in cfg['texts'].items():
        for t in (v if isinstance(v, list) else [v]):
            for s in (t if isinstance(t, list) else [t]):
                bad = unsupported(fill(s, cfg))
                if bad:
                    problems.append(f'texts.{k}: the pixel font has no {" ".join(bad)} (it would print "?")')
    for k in ('group', 'groupShort'):
        bad = unsupported(cfg.get(k, ''))
        if bad:
            problems.append(f'{k}: the pixel font has no {" ".join(bad)}')
    for s in cfg['prizeSlots']:
        if not 1 <= s <= cfg['slots']:
            problems.append(f'prizeSlots: {s} is outside 1..{cfg["slots"]}')
    if cfg['slots'] > 16:
        problems.append('slots: at most 16 fit in an A6 passport')
    for k, v in cfg['colors'].items():
        if v is not None:
            try:
                col(v)
            except KeyError:
                problems.append(f'colors.{k}: "{v}" is not a palette key or #RRGGBB')
    try:
        col(cfg['yearColor'])
    except KeyError:
        problems.append(f'yearColor: "{cfg["yearColor"]}" is not a palette key or #RRGGBB')
    for key in ('mascot',):
        try:
            picture(cfg.get(key), cfg)
        except (SystemExit, OSError) as e:
            problems.append(f'{key}: {e}')
    st = cfg.get('stamp', {})
    for key in ('item', 'image'):
        if key in st:
            try:
                picture(st[key], cfg)
            except (SystemExit, OSError) as e:
                problems.append(f'stamp.{key}: {e}')
    try:
        m = cfg.get('mascot')
        small = None
        if m:
            pic = picture(m, cfg)
            small = pic if sources.size(pic)[0] <= 24 else picture(m, cfg, max_cells=24)
        if len(back_note_lines(cfg, small)) > 6:
            problems.append('texts.backNote: too long for the back cover (6 lines at most)')
        for i, st_ in enumerate(cfg['texts']['steps'][:4], start=1):
            if len(lines(st_, cfg, PW - 22 - 24 - 12)) > 2:
                problems.append(f'texts.steps[{i}]: too long (2 lines at most)')
    except (SystemExit, OSError):
        pass
    for label, txt, scale in [('coverTitle', cfg['texts']['coverTitle'], 3), ('coverSubtitle', cfg['texts']['coverSubtitle'], 2)]:
        if text_width(fill(txt, cfg)) > PW - 16:
            problems.append(f'texts.{label}: too long for the cover even at the smallest size')
    return problems


# ---------------------------------------------------------------- stamp

def stamp(cfg, out):
    st = cfg.get('stamp', {'style': 'badge'})
    yc = cfg['yearColor']
    year = str(st.get('label', cfg['year']))
    if st.get('style') == 'skewer':
        c = skewer(st, cfg, year, yc)
    else:
        c = badge(st, cfg, year, yc)
    c.outline(col(cfg['colors'].get('dieCut', 'C')), dist=2)
    c.img.save(out)
    return out


def skewer(st, cfg, year, yc):
    """Málaga's espeto: items on a stick with a flag and embers. Works with any item sprite."""
    item = picture(st['item'], cfg)
    n = st.get('count', 4)
    iw, ih = sources.size(item)
    step = ih + 1
    sx = max(10, iw // 2 + 8)
    top = 6
    bot = 21 + n * step + 13
    fw = text_width(year) + 6
    Wc = max(sx + 2 + fw + 3, sx + iw // 2 + 8)
    Hc = bot + 8
    c = Canvas(Wc, Hc, 12)
    c.rect(sx, top, 1, bot - top, 'T')
    c.rect(sx + 1, top, 1, bot - top, 'D')
    c.px(sx, bot, 'T'); c.px(sx + 1, bot, 'D'); c.px(sx, bot + 1, 'D')
    for y in range(top, bot + 1):
        c.px(sx - 1, y, 'K'); c.px(sx + 2, y, 'K')
    c.px(sx - 1, bot + 1, 'K'); c.px(sx + 1, bot + 1, 'K'); c.px(sx, bot + 2, 'K')
    c.rect(sx - 1, top - 1, 4, 1, 'K')
    c.rect(sx + 2, top, fw, 13, 'K')
    c.rect(sx + 3, top + 1, fw - 2, 11, 'F')
    c.text(sx + 5, top + 2, year, yc)
    c.rect(sx + 2, top + 13, 3, 1, 'K')
    for i in range(n):
        c.sprite(sx - iw // 2, 21 + i * step, item)
    if st.get('flame', True):
        flame = builtin('flame')
        c.sprite(sx - 3, bot - 9, flame)
    return c


def badge(st, cfg, year, yc):
    """Any picture with a ribbon showing the year: the default stamp for a new group."""
    pic = picture(st.get('image') or cfg.get('mascot'), cfg, max_cells=st.get('maxCells', 40))
    if st.get('outline'):
        pic = sources.outlined(pic, st['outline'])
    pw, ph = sources.size(pic)
    rw = text_width(year) + 8
    Wc = max(pw, rw) + 12
    Hc = ph + 22
    c = Canvas(Wc, Hc, 12)
    c.sprite((Wc - pw) // 2, 4, pic)
    rx, ry = (Wc - rw) // 2, ph + 3
    c.rect(rx, ry, rw, 13, 'K')
    c.rect(rx + 1, ry + 1, rw - 2, 11, 'W')  # off-white, so the die-cut line doesn't see a hole
    c.text(rx + 4, ry + 2, year, yc)
    return c


# ---------------------------------------------------------------- passport

def slot_grid(n_cells, page_x):
    """Positions for n_cells boxes on one page, row by row, centred."""
    cols = 2 if n_cells <= 4 else 3
    rows = math.ceil(n_cells / cols)
    aw, ah = PW - 40, 262 - 52
    s = min(1, (aw - (cols - 1) * GAP) / (cols * CW), (ah - (rows - 1) * VGAP) / (rows * CH))
    cw, ch = int(CW * s), int(CH * s)
    mx = page_x + (PW - (cols * cw + (cols - 1) * GAP)) // 2
    # centre vertically, with a small bias to the top (Málaga's 2x2 grid starts right at 52)
    my = 52 + max(0, (ah - (rows * ch + (rows - 1) * VGAP)) // 2 - 5)
    return [(mx + (i % cols) * (cw + GAP), my + (i // cols) * (ch + VGAP)) for i in range(n_cells)], cw, ch


def back_note_lines(cfg, small_mascot):
    """The note on the back cover. When it's wrapped automatically, keep it clear of the small mascot."""
    width = PW - 2 * 22 - 4
    if small_mascot and not isinstance(cfg['texts']['backNote'], list):
        width = PW - 22 - 20 - sources.size(small_mascot)[0] * 2 - 6
    return lines(cfg['texts']['backNote'], cfg, width)


def passport(cfg, out_prefix):
    t, k, yc = cfg['texts'], cfg['colors'], cfg['yearColor']
    year = str(cfg['year'])
    gift = builtin('gift')
    cloud = builtin('cloud')

    # ---------- outside: back cover (left) + front cover (right)
    c = Canvas(W, H, U, bg=col(k['cover']))
    x0 = PW + 1
    cx = x0 + PW // 2
    c.text_c(cx, 16, fill(t['coverTop'], cfg), k['coverMuted'])
    c.rect(x0 + 30, 30, PW - 60, 1, k['rule'])
    title = fill(t['coverTitle'], cfg)
    c.text_c(cx, 40, title, k['coverText'], scale=fit_scale(title, PW - 16, 3))
    sub = fill(t['coverSubtitle'], cfg)
    if sub:
        c.text_c(cx, 72, sub, k['coverText'], scale=fit_scale(sub, PW - 16, 2))
    if cfg.get('clouds', True):
        c.sprite(x0 + 16, 128, cloud, s=2)
        c.sprite(x0 + PW - 50, 100, cloud, s=2)
    m = cfg.get('mascot')
    mascot = picture(m, cfg) if m else None
    if mascot:
        mw, mh = sources.size(mascot)
        s = m.get('scale') or max(1, min(100 // mw, 56 // mh))
        bw, bh = mw * s, mh * s
        mx, my = cx - bw // 2, 124 - bh // 2
        if m.get('outline'):
            o = col(m['outline'])
            for j, r in enumerate(mascot):
                for i, v in enumerate(r):
                    if v is not None:
                        c.rect(mx + i * s - 2, my + j * s - 2, s + 4, s + 4, o)
        c.sprite(mx, my, mascot, s=s)
    yw = text_width(year) * 3 + 18
    c.rect(cx - yw // 2, 170, yw, 34, k['ink'])
    c.rect(cx - yw // 2 + 2, 172, yw - 4, 30, yc)
    c.text_c(cx, 173, year, k['ink'], scale=3)
    holder = fill(t['holder'], cfg)
    if holder:
        c.text(x0 + 22, 232, holder, k['coverMuted'])
        hx = x0 + 22 + text_width(holder) + 6
        c.rect(max(hx, x0 + 72), 246, x0 + PW - 22 - max(hx, x0 + 72), 1, k['coverMuted'])
    slogan = fill(t.get('slogan', ''), cfg)
    if slogan:
        c.text_c(cx, 262, slogan, k['accent'])

    lx = 22
    bt = fill(t['backTitle'], cfg)
    c.text(lx, 16, bt, k['coverText'], scale=fit_scale(bt, PW - lx - 4, 2))
    y = 52
    for n, step in enumerate(t['steps'][:4], start=1):
        c.rect(lx, y + 1, 15, 15, yc)
        c.text(lx + 5, y + 3, str(n), k['ink'])
        for j, line in enumerate(lines(step, cfg, PW - lx - 24 - 12)[:2]):
            c.text(lx + 24, y + j * 11, line, k['coverText'])
        y += 34
    c.rect(lx, 196, PW - 44, 1, k['rule'])
    small = None
    if mascot:
        small = mascot if sources.size(mascot)[0] <= 24 else picture(m, cfg, max_cells=24)
    for j, line in enumerate(back_note_lines(cfg, small)):
        c.text(lx, 204 + j * 12, line, k['coverMuted'])
    if small:
        sw, sh = sources.size(small)
        c.sprite(PW - 20 - sw * 2, 272 - sh * 2, small, s=2)
    ext = f'{out_prefix}_exterior.png'
    c.img.save(ext)

    # ---------- inside: slots
    c = Canvas(W, H, U, bg=col(k['paper']))
    n = cfg['slots']
    prizes = set(cfg['prizeSlots'])
    cells = n + (1 if prizes else 0)
    left_n = math.ceil(cells / 2)
    lpos, cw, ch = slot_grid(left_n, 0)
    rpos, _, _ = slot_grid(cells - left_n, PW + 1)
    positions = (lpos + rpos)[:n]
    num_scale = 3 if cw >= 50 else 2

    def draw_slot(x, yy, num):
        prize = num in prizes
        if prize:
            c.frame(x, yy, cw, ch, yc, 2)
        else:
            c.dashed(x, yy, cw, ch, k['paperMuted'], 3, 2)
        c.text_c(x + cw // 2, yy + ch // 2 - 13, str(num), k['slotNumber'], scale=num_scale)
        label = fill(t['slotLabel'], cfg)
        if label and text_width(label) <= cw - 4:
            c.text_c(x + cw // 2, yy + ch - 18, label, k['slotNumber'])
        if prize:
            c.sprite(x + cw - 22, yy - 6, gift, s=2)

    for i, (x, yy) in enumerate(positions, start=1):
        draw_slot(x, yy, i)

    def head(px0, title_key, sub_key, sub_colour):
        tt = fill(t[title_key], cfg)
        c.text_c(px0 + PW // 2, 10, tt, k['paperInk'], scale=fit_scale(tt, PW - 16, 2))
        c.text_c(px0 + PW // 2, 30, fill(t[sub_key], cfg), sub_colour)

    head(0, 'insideLeftTitle', 'insideLeftSub', yc)
    head(PW + 1, 'insideRightTitle', 'insideRightSub', k['rule'])
    c.text_c(PW // 2, 268, fill(t['insideLeftFooter'], cfg), k['paperMuted'])
    c.text_c(PW + 1 + PW // 2, 268, fill(t['insideRightFooter'], cfg), k['accent'])

    if prizes:
        bx, by = rpos[cells - left_n - 1]
        c.frame(bx, by, cw, ch, k['paperInk'], 1)
        c.sprite(bx + cw // 2 - 9, by + 10, gift, s=2)
        main = lines(' '.join(t['prizeBox']), cfg, cw - 4) if any(text_width(fill(x, cfg)) > cw - 4 for x in t['prizeBox']) else [fill(x, cfg) for x in t['prizeBox']]
        sub = lines(' '.join(t['prizeBoxSub']), cfg, cw - 4) if any(text_width(fill(x, cfg)) > cw - 4 for x in t['prizeBoxSub']) else [fill(x, cfg) for x in t['prizeBoxSub']]
        y0 = by + 36 if ch >= 90 else by + 30
        for j, line in enumerate(main):
            c.text_c(bx + cw // 2, y0 + j * 11, line, yc)
        ys = max(by + 64, y0 + len(main) * 11 + 6) if ch >= 90 else y0 + len(main) * 11 + 4
        if ys + len(sub) * 11 <= by + ch - 2:
            for j, line in enumerate(sub):
                c.text_c(bx + cw // 2, ys + j * 11, line, k['rule'])
    inside = f'{out_prefix}_interior.png'
    c.img.save(inside)

    layout = {
        'aspect': round(W / H, 3),
        'slots': [[round(x / W * 100, 2), round(yy / H * 100, 2), round(cw / W * 100, 2), round(ch / H * 100, 2)]
                  for x, yy in positions],
    }
    lay = f'{out_prefix}_layout.json'
    with open(lay, 'w') as f:
        json.dump(layout, f)
    return ext, inside, lay, layout


# ---------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('command', choices=['check', 'build', 'stamp', 'passport'])
    ap.add_argument('config', help='groups/<group>/art.json')
    ap.add_argument('--year', type=int)
    ap.add_argument('--year-color', help='palette key (O, L, R, B, Y...) or #RRGGBB')
    ap.add_argument('--id', help='name for a special passport, e.g. community-day (goes in the file names)')
    ap.add_argument('--set', action='append', metavar='KEY=VALUE', help='override a text or option')
    ap.add_argument('--out', help='output folder (default: assets/ next to the config)')
    ap.add_argument('--apply', metavar='GROUP_JSON', help='point theme.* in this group.json to the new files')
    args = ap.parse_args()

    cfg = load_config(args.config, args)
    problems = check(cfg)
    if problems:
        print('Problems:\n - ' + '\n - '.join(problems), file=sys.stderr)
        sys.exit(1)
    if args.command == 'check':
        print('OK')
        return

    out = args.out or os.path.join(cfg['_dir'], 'assets')
    os.makedirs(out, exist_ok=True)
    point = cfg.get('point', {}).get('singular', 'stamp').lower().replace(' ', '-')
    year = str(cfg['year'])
    suffix = f'_{args.id}' if args.id else ''
    made = {}
    if args.command in ('build', 'stamp'):
        name = cfg['files']['stamp'].format(point=point, year=year).replace('.png', f'{suffix}.png')
        made['stampImage'] = os.path.basename(stamp(cfg, os.path.join(out, name)))
    if args.command in ('build', 'passport'):
        prefix = cfg['files']['passport'].format(year=year).replace(f'_{year}', f'{suffix}_{year}')
        ext, inside, lay, layout = passport(cfg, os.path.join(out, prefix))
        made.update(passportCover=os.path.basename(ext), passportInterior=os.path.basename(inside))
        made['_layout'] = layout
    for k, v in made.items():
        if not k.startswith('_'):
            print(f'{k}: {os.path.join(out, v)}')

    if args.apply:
        with open(args.apply, encoding='utf-8') as f:
            group = json.load(f)
        theme = group.setdefault('theme', {})
        for k in ('stampImage', 'passportCover', 'passportInterior'):
            if k in made:
                theme[k] = made[k]
        if '_layout' in made:
            theme['passportLayout'] = made['_layout']
            group.setdefault('passport', {})['slots'] = cfg['slots']
            group['passport']['prizeSlots'] = cfg['prizeSlots']
        with open(args.apply, 'w', encoding='utf-8') as f:
            json.dump(group, f, indent=2, ensure_ascii=False)
            f.write('\n')
        print(f'updated {args.apply}')


if __name__ == '__main__':
    main()
