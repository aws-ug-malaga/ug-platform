# Make it yours

Everything specific to a user group is in `groups/<folder>/`:

```
groups/my-ug/
  group.json      name, language, colours, stamp name, slots, AWS options
  assets/         logo, stamp image(s), passport cover
```

Copy `groups/example`, edit it, and deploy with `UG_GROUP=my-ug`.
`groups/schema.json` documents every field, and editors like VS Code
autocomplete it.

## Common changes

| I want… | Change |
| --- | --- |
| Our group name and colours | `name`, `theme.colors` |
| Call stamps "stickers" / "sellos" | `stamp.singular`, `stamp.plural` |
| 10 slots, prizes at 5 and 10 | `passport.slots`, `passport.prizeSlots` |
| What the prizes are | **Admin panel**, when creating the passport. Never in `group.json`: it is public. |
| A new stamp design each year | Upload it to `assets/` and set it per passport (`stampImage`) |
| Passport and sticker art (any point name, picture, mascot, texts) | `groups/<group>/art.json` + the `ug-passport` plugin of [ug-skills](https://github.com/aws-ug-malaga/ug-skills) (skill `passport-art`). |
| The 3D passport in the app | `theme.passportCover` (outside spread: back cover left, front cover right), `theme.passportInterior` (inside spread) and `theme.passportLayout` (slot boxes in % of the spread). Without images the app draws a plain passport in your colours. Per-passport designs: admin panel. |
| Join QR valid for a whole weekend | `passport.joinLinkDays: 3` |
| English UI | `locale: "en"` |
| Budget alert | `aws.budgetUsdPerMonth`, `aws.budgetAlertEmail` |

## Try it locally, no backend

```bash
UG_GROUP=my-ug npm run dev -w services/passport-app
# open http://localhost:5173/demo
```

`/demo` shows the 3D passports with fake stamps (development builds only).

## Not wired yet (good first issues)

- `auth.google`: Sign in with Google (Cognito identity provider + hosted UI).
- `aws.domainName`: custom domain (ACM certificate in us-east-1 + Route 53 alias).
- QR code rendering and printable PNG in the admin panel.
- Admin panel translations (currently Spanish only).
- Showing the member's name/email instead of their id in pending prizes.
- SES emails (welcome, prize unlocked).
