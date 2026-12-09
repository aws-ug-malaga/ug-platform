# AWS User Group Málaga

Configuración y arte del AWS UG Málaga.

**Licencia del arte:** los espetos y las cartillas de `assets/` están bajo
[CC BY-NC-SA 4.0](../../LICENSE-ART), no bajo Apache 2.0. Boqui viene de
[ug-mascot](https://github.com/hugojm/ug-mascot), de Hugo, y mantiene su
licencia CC BY 4.0.
Puedes inspirarte en él, pero no usarlo con fines comerciales, y si lo adaptas
tienes que citar al AWS UG Málaga y compartirlo con la misma licencia.
Si montas tu propio grupo, usa `groups/example` como punto de partida y crea tu
propio arte.

Los espetos y la cartilla se generan con la skill `loyalty-card-art` (plugin
`ug-loyalty-card` de [ug-skills](https://github.com/aws-ug-malaga/ug-skills)) a partir de
[`art.json`](art.json) y de los sprites de [`art/sprites.json`](art/sprites.json):

```bash
python3 <ug-skills>/plugins/ug-loyalty-card/skills/loyalty-card-art/scripts/art.py \
  build groups/malaga/art.json --year 2028 --year-color L --out groups/malaga/assets
```

Con Claude Code (`/plugin marketplace add aws-ug-malaga/ug-skills`), la skill lo hace por ti: pídele, por ejemplo,
"genera el espeto y la cartilla de 2028 en lila" o "una cartilla del Community
Day en azul".

Pendiente: añadir `boqui.png` (logo de la app), y poner en `group.json` la web y el email de contacto reales (ahora `hola@example.org`).
