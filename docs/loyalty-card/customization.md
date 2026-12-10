# Make it yours

Everything specific to a user group is in `groups/<folder>/`:

```
groups/my-ug/
  group.json      name, language, colours, stamp name, slots, AWS options
  assets/         logo, stamp image(s), loyalty card cover
```

Copy `groups/example`, edit it, and deploy with `UG_GROUP=my-ug`.
`groups/schema.json` documents every field, and editors like VS Code
autocomplete it.

## Common changes

| I want… | Change |
| --- | --- |
| Our group name and colours | `name`, `theme.colors` |
| Call stamps "stickers" / "sellos" | `stamp.singular`, `stamp.plural` |
| 10 slots, prizes at 5 and 10 | `loyaltyCard.slots`, `loyaltyCard.prizeSlots` |
| What the prizes are | **Admin panel**, when creating the loyalty card. Never in `group.json`: it is public. |
| A new loyalty card and stamp design each year, or a special one (Community Day) | Make the two styles with the `loyalty-card-art` skill (`art.py css`, see below) and upload them in the **admin panel** when you create the loyalty card. No deploy. |
| Loyalty card and sticker art (any point name, picture, mascot, texts) | `groups/<group>/art.json` + the `ug-loyalty-card` plugin of [ug-skills](https://github.com/aws-ug-malaga/ug-skills) (skill `loyalty-card-art`). |
| The 3D loyalty card in the app | `theme.loyaltyCardCover` (outside spread: back cover left, front cover right), `theme.loyaltyCardInterior` (inside spread) and `theme.loyaltyCardLayout` (slot boxes in % of the spread). Without images the app draws a plain loyalty card in your colours. This is the default for loyalty cards created without a style. |
| Join QR valid for a whole weekend | `loyaltyCard.joinLinkDays: 3` |
| English UI | `locale: "en"` |
| Budget alert | `aws.budgetUsdPerMonth`, `aws.budgetAlertEmail` |

## A design per loyalty card: styles from the skill

The `loyalty-card-art` skill packs a loyalty card's art into two small CSS files:

```bash
python3 <skill>/scripts/art.py css groups/my-ug/art.json --year 2028 --year-color L
# -> cartilla_2028.css (outside, inside, slots, prize slots, where each slot is)
#    espeto_2028.css   (the stamp)
```

In the admin panel, when creating the loyalty card, upload them under
"Estilo de la cartilla" and "Estilo del espeto". The panel previews the card in
3D, takes the number of slots and the prize slots from the style, and the app
draws that loyalty card with it. The pictures are inside the CSS (PNG `data:`
URLs, a few KB because they are pixel art), so nothing is uploaded to `assets/`.

Only the custom properties are read (`--lc-*`, `--st-*`, format in
[`packages/contracts/src/loyalty-card-style.ts`](../../packages/contracts/src/loyalty-card-style.ts)).
The CSS is never injected into the page and links to other sites are refused.

## Try it locally, no backend

```bash
UG_GROUP=my-ug npm run dev -w services/loyalty-card-app
# open http://localhost:5173/demo
```

`/demo` shows the 3D loyalty cards with fake stamps (development builds only). The Community Day one uses its own style.

## Not wired yet (good first issues)

- `auth.google`: Sign in with Google (Cognito identity provider + hosted UI).
- `aws.domainName`: custom domain (ACM certificate in us-east-1 + Route 53 alias).
- QR code rendering and printable PNG in the admin panel.
- Admin panel translations (currently Spanish only).
- Showing the member's name/email instead of their id in pending prizes.
- SES emails (welcome, prize unlocked).
