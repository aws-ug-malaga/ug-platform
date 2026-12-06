# passport-art

Generates a group's points sticker and passport (print + app 3D viewer) from
`groups/<group>/art.json`. Pixel art, Python 3 + Pillow.

```bash
pip install -r tools/passport-art/requirements.txt
python3 tools/passport-art/art.py check groups/example/art.json
python3 tools/passport-art/art.py build groups/example/art.json --year 2028 --year-color L --apply groups/example/group.json
python3 tools/passport-art/test_art.py
```

The full guide, with every option, is the Claude Code skill in
[`.claude/skills/passport-art/SKILL.md`](../../.claude/skills/passport-art/SKILL.md):
it reads fine as plain documentation too.

- `art.py`: the generator (stamp styles `badge` and `skewer`, passport layout for 1–16 slots, texts in `es`/`en`).
- `sources.py`: loads pictures from a [ug-mascot](https://github.com/hugojm/ug-mascot) spec or any image.
- `pixel.py`: grid canvas and 5x7 pixel font with accents.
- `builtin.json`: gift, cloud and flame sprites shared by every group.
