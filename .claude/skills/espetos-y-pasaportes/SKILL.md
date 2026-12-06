---
name: espetos-y-pasaportes
description: Genera las pegatinas de espeto y el pasaporte en papel del AWS UG Málaga para un año (o un pasaporte especial) con los scripts de groups/malaga/assets/fuente. Úsala cuando pidan el espeto o el pasaporte de un año nuevo, cambiar su color, o reimprimirlos. Generates the yearly espeto sticker and paper passport.
---

# Pegatinas de espeto y pasaporte en papel

El arte de Málaga se genera con código: pixel art dibujado con Pillow a partir de
una rejilla, sin imágenes de partida. Así cada año sale igual de nítido y con el
mismo estilo que Boqui.

| Archivo | Qué hace |
| --- | --- |
| `groups/malaga/assets/fuente/espeto.py` | Pegatina del espeto (caña, banderita con el año, 4 sardinas, brasas, línea de troquel) |
| `groups/malaga/assets/fuente/pasaporte.py` | Pasaporte A6 en díptico: exterior (portada + "¿Cómo funciona?") e interior (7 casillas) |
| `groups/malaga/assets/fuente/pixel.py` | Motor: lienzo, fuente 5x7 con tildes y `PAL` (paleta) |
| `groups/malaga/assets/fuente/sprites.py` | Boqui, sardina, regalo, llama y nube |

## Antes de empezar

1. Pregunta (o deduce de la petición) **el año** y **el color del año**. Si no lo
   dicen, propón uno distinto al del año anterior: cada año cambia de color para
   que no se mezclen espetos de temporadas distintas. 2027 es naranja `O`.
2. Comprueba Pillow: `python3 -c "import PIL"`. Si falta:
   `pip install -r groups/malaga/assets/fuente/requirements.txt`.

Colores válidos para el año (código de `PAL` en `pixel.py`):

| Código | Color | Notas |
| --- | --- | --- |
| `O` | Naranja AWS | 2027 |
| `L` | Lila | El acento de la camiseta ("Sé como Boqui") |
| `R` | Rojo | |
| `B` | Azul cielo | Poco contraste sobre blanco en la banderita: revísalo |
| `Y` | Amarillo | Poco contraste sobre blanco en la banderita: revísalo |
| `N` | Azul marino | Se confunde con el fondo de la portada |

## Generar

Ejecuta desde la carpeta de los scripts, porque importan `pixel` y `sprites`
de su propia carpeta:

```bash
cd groups/malaga/assets/fuente
python3 espeto.py <AÑO> <COLOR> ../espeto_<AÑO>.png
python3 pasaporte.py <AÑO> <COLOR> ..
```

Salen en `groups/malaga/assets/`:

- `espeto_<AÑO>.png`: 624x888 px, unos 52x74 mm a 300 ppp.
- `pasaporte_<AÑO>_exterior.png` y `pasaporte_<AÑO>_interior.png`: A5 apaisado
  (unos 2478x1746 px a 300 ppp), para imprimir a doble cara y doblar a A6.

## Revisar antes de entregar

Abre cada PNG y mira:

- El año se lee bien en la banderita del espeto y en la insignia de la portada.
- La línea de troquel gris claro rodea toda la pegatina sin cortarse.
- En el interior hay 7 casillas, y **solo** la 4 y la 7 llevan el regalo y el
  marco de color.
- **Ningún texto dice qué premio es.** El pasaporte dice "¡Hay premio!" y
  "¿Cuál? Sorpresa." y nada más. Si alguien pide poner "camiseta" o "vaso",
  recuérdale que la regla del grupo es no decirlo.
- Las tildes y la Ñ se ven bien ("MÁLAGA", "ENSEÑA", "AQUÍ").

## Cambios habituales

- **Pasaporte especial** (por ejemplo, un Community Day): copia `pasaporte.py`
  a `pasaporte_<nombre>.py`, cambia los textos de portada ("PASAPORTE" /
  "DE ESPETOS") y los pasos, y deja la rejilla y las casillas igual salvo que
  pidan otro número. Genera también el espeto con el texto que toque en la
  banderita (máximo unos 5 caracteres para que quepa).
- **Otro número de casillas o premios**: `N_CASILLAS` y `PREMIOS` en
  `pasaporte.py`. La maqueta actual está pensada para 7 (4 + 3 y la caja
  "¡Hay premio!"): si cambia, hay que recolocar `pos` en las dos páginas.
  Mantén `passport.slots` y `passport.prizeSlots` de `groups/malaga/group.json`
  iguales al papel, para que la app y el pasaporte coincidan.
- **Textos**: están en mayúsculas en el propio script. La fuente solo tiene
  mayúsculas, números, `¿?¡!.,:/-` y tildes. Un carácter que no está sale como `?`.

## Después

- Si es el espeto del año en curso, actualiza `theme.stampImage` en
  `groups/malaga/group.json` para que la app lo muestre.
- Al crear el pasaporte del año en el panel de organización, usa el mismo año.
- Arte de `groups/malaga/` = CC BY-NC-SA 4.0. Las imágenes nuevas también.
