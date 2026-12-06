# AWS User Group Málaga

Configuración y arte del AWS UG Málaga.

**Licencia del arte:** todo lo que hay en `assets/` (Boqui, los espetos y los
pasaportes) está bajo [CC BY-NC-SA 4.0](../../LICENSE-ART), no bajo Apache 2.0.
Puedes inspirarte en él, pero no usarlo con fines comerciales, y si lo adaptas
tienes que citar al AWS UG Málaga y compartirlo con la misma licencia.
Si montas tu propio grupo, usa `groups/example` como punto de partida y crea tu
propio arte.

`assets/fuente/` contiene los scripts de Python que generan el sticker del
espeto y el pasaporte en papel de cada año:

```bash
cd groups/malaga/assets/fuente
python3 espeto.py 2028 O     # sticker del espeto de 2028, color naranja
python3 pasaporte.py 2028 O  # pasaporte en papel de 2028
```

Pendiente: añadir `boqui.png` (logo de la app), y poner en `group.json` la web y el email de contacto reales (ahora `hola@example.org`).

Si usas Claude Code en este repo, la skill `espetos-y-pasaportes`
(`.claude/skills/`) hace todo esto por ti: pídele, por ejemplo, "genera el
espeto y el pasaporte de 2028 en lila".
