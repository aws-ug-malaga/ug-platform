---
name: passport-art
description: Create a user group's points sticker (espeto, stamp, sello... any name and any picture) and its passport, both the printable paper version and the images the app's 3D passport uses, with tools/passport-art. Use when someone wants the passport or sticker for a new year, a special passport (Community Day...), a new group, a different point name or picture, their mascot on it, or any text changed. Pairs with the ug-mascot skill (https://github.com/hugojm/ug-mascot) for the mascot.
---

# Passport and points art

Every group's passport art comes from one file, `groups/<group>/art.json`, and one
script, `tools/passport-art/art.py` (Python 3 + Pillow). The script draws pixel art
on a grid and writes three things into `groups/<group>/assets/`:

| File | What |
| --- | --- |
| `<point>_<year>.png` | The points sticker, die-cut line included (Málaga: `espeto_2027.png`) |
| `<passport>_<year>_exterior.png` | Outside of the passport, open: back cover left, front cover right. A5 landscape at 300 dpi, folds to A6 |
| `<passport>_<year>_interior.png` | Inside of the passport: the slots |
| `<passport>_<year>_layout.json` | Where each slot is, for the app's 3D viewer |

The same images go to the printer and to the app, so the paper passport and the
one people open in the app always match.

Answer in the user's language. Málaga's organisers write in Spanish.

## 1. Find out what they want (ask only what you can't infer)

- **Which group** (`groups/<folder>`). A new group: copy `groups/example/art.json`
  and `groups/example/art/` to `groups/<new>/` and start from there.
- **The point**: what is it called (espeto, stamp, sello, churro, pin...), singular
  and plural, and what does it look like? Options, best first:
  1. A sprite from their **ug-mascot** spec (a pose or a prop).
  2. **Any image** they give you (PNG, JPG, WEBP). It's reduced to pixel art
     automatically: pixel art keeps its pixels, photos and drawings are reduced to
     16 colours. Put the file in `groups/<group>/art/`.
  3. Málaga's style: items on a skewer (`"style": "skewer"`) with any item sprite.
- **The mascot**: normally from the group's ug-mascot spec
  (https://github.com/hugojm/ug-mascot, where Boqui came from). If they don't have
  one yet, suggest making it with that skill first, or use any image.
- **Year and year colour**: the year colour changes every year so stickers from
  different seasons don't mix. Palette keys: `O` orange, `L` lilac, `R` red,
  `B` sky blue, `Y` yellow, `N` navy, `S` slate, or any `#RRGGBB`.
- **Texts**: passport name, subtitle, slogan, steps, back note, inside titles...
  Every text can change. Defaults exist in Spanish (`locale: "es"`) and English
  (`"en"`) and use the group name and the point name.
- **Slots and prizes**: how many slots (up to 16) and which ones hide a prize.
  **Never write what the prize is**, only that there is one. This is a rule of the
  project: prizes are set in the admin panel and stay secret.

## 2. Edit art.json

```jsonc
{
  "locale": "es",                          // es | en: default texts and file names
  "group": "AWS USER GROUP MÁLAGA",        // {GROUP} in texts
  "groupShort": "AWS UG MÁLAGA",           // {GROUPSHORT}
  "point": { "singular": "espeto", "plural": "espetos" },  // {POINT} {POINTS}
  "slots": 7,
  "prizeSlots": [4, 7],
  "year": 2027,                            // {YEAR}; usually passed with --year
  "yearColor": "O",
  "mascot": { "spec": "art/mascot.json", "sprite": "base", "outline": "#FFFFFF" },
  //   or  { "image": "art/mascot.png" }; optional "scale" (cells per pixel on the cover)
  "clouds": true,                          // little clouds on the cover
  "stamp": { "style": "badge", "image": { "spec": "art/mascot.json", "sprite": "happy" } },
  //   badge: any picture with a year ribbon. "image": { "image": "art/point.png" } for a file.
  //   skewer: { "style": "skewer", "item": { "spec": ..., "sprite": "sardina" }, "count": 4 }
  //   "label": "CD27" replaces the year on the sticker (special passports)
  "colors": { "cover": "N", "accent": "L" },   // see COLORS in art.py for every key
  "texts": { "coverTitle": "PASAPORTE", "coverSubtitle": "DE {POINTS}", "slogan": "SÉ COMO BOQUI" }
}
```

Texts: a string is wrapped automatically; a list of strings is used line by line
(use it when the wrapping matters). Every key is in `TEXTS` in `art.py`:
`coverTop`, `coverTitle`, `coverSubtitle`, `holder`, `slogan`, `backTitle`,
`steps` (4), `backNote`, `insideLeftTitle`, `insideLeftSub`, `insideLeftFooter`,
`insideRightTitle`, `insideRightSub`, `insideRightFooter`, `slotLabel`,
`prizeBox`, `prizeBoxSub`. The pixel font is upper case only and covers A–Z,
0–9, Spanish accents, Ñ, Ü, ¡¿ and common punctuation. `check` tells you about
anything else.

A ug-mascot spec can be used as is: copy their `<mascot>.json` into
`groups/<group>/art/`. Any sprite in it (poses, props) can be the mascot or the point.

## 3. Check, build, look

```bash
pip install -r tools/passport-art/requirements.txt   # once
python3 tools/passport-art/art.py check groups/<group>/art.json
python3 tools/passport-art/art.py build groups/<group>/art.json --year 2028 --year-color L
```

For a one-off change without editing the file: `--set slogan="..."`,
`--set slots=9 --set 'prizeSlots=[5,9]'`.

A **special passport** (Community Day...) keeps the group's file and changes a few
things, with `--id` so the file names don't clash:

```bash
python3 tools/passport-art/art.py build groups/malaga/art.json --year 2027 --id community-day \
  --year-color B --set coverSubtitle="COMMUNITY DAY"
```

Open every PNG and check before you show them:
- Titles and the year fit and read well; accents don't touch the line above.
- The sticker's die-cut line goes all the way round, with no holes.
- The right number of slots, and only the prize slots have the gift and the coloured frame.
- **No text says what the prize is.**
- On the back cover the note doesn't run into the small mascot.

Iterate on art.json, not on the PNGs.

## 4. Put it in the app (3D passport)

- **New default design** (new year, new group): run `build` with
  `--apply groups/<group>/group.json`. It points `theme.stampImage`,
  `theme.passportCover`, `theme.passportInterior` and `theme.passportLayout` to the
  new files and syncs `passport.slots` and `passport.prizeSlots`. Passports from
  earlier years without their own images will switch to the new look, so give
  them their own images (next point).
- **One passport only** (an earlier year, a special passport): don't use `--apply`.
  When creating the passport in the admin panel, fill in the stamp, outside and
  inside file names.
- The slot layout is one per group. If you change the number of slots, older
  passports with a different number won't line up any more: say so first.

Try it without a backend:

```bash
UG_GROUP=<group> npm run dev -w app   # then open http://localhost:5173/demo
```

Open the passport and check every stamp falls inside its slot. Then
`npm test -w backend` (validates group.json) and
`python3 tools/passport-art/test_art.py` (Málaga's art must stay pixel-identical).

## 5. Print and licences

- Print at 100%, no resampling or smoothing. The passport is A5 landscape, both
  sides, folded to A6. Stickers: about 5×7 cm.
- Art in `groups/malaga/` is CC BY-NC-SA 4.0 (see LICENSE-ART). Another group's
  art is theirs: ask which licence they want and write it in their group README.
- Don't put third-party logos (AWS logo, service icons) in the art. Name the group in text.
