# AWS User Group Málaga

Configuración y arte del AWS UG Málaga.

**Licencia del arte:** los espetos y los pasaportes de `assets/` están bajo
[CC BY-NC-SA 4.0](../../LICENSE-ART), no bajo Apache 2.0. Boqui viene de
[ug-mascot](https://github.com/hugojm/ug-mascot), de Hugo, y mantiene su
licencia CC BY 4.0.
Puedes inspirarte en él, pero no usarlo con fines comerciales, y si lo adaptas
tienes que citar al AWS UG Málaga y compartirlo con la misma licencia.
Si montas tu propio grupo, usa `groups/example` como punto de partida y crea tu
propio arte.

Los espetos y el pasaporte se generan con `tools/passport-art` a partir de
[`art.json`](art.json) y de los sprites de [`art/sprites.json`](art/sprites.json):

```bash
python3 tools/passport-art/art.py build groups/malaga/art.json --year 2028 --year-color L
```

Con Claude Code, la skill `passport-art` lo hace por ti: pídele, por ejemplo,
"genera el espeto y el pasaporte de 2028 en lila" o "un pasaporte del Community
Day en azul".

Pendiente: añadir `boqui.png` (logo de la app), y poner en `group.json` la web y el email de contacto reales (ahora `hola@example.org`).
