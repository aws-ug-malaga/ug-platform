# passport-admin

The organisers panel (React + Vite): passports, events, activation windows, join QR and NFC links, pending prizes. Only users in the `organizers` group can use it. Its hosting is in `infra/`, on its own CloudFront distribution. Locally: `UG_GROUP=malaga npm run dev -w services/passport-admin` (port 5174).

*Service of [ug-platform](../../README.md). Author: Fer ([makinaone](https://github.com/makinaone)).*

| | |
| --- | --- |
| Needs | passport-identity, passport-api (deploy time) |
| Publishes (SSM) | `url` |
| Events | none |
| Stack | `UgPlatform-<group>-PassportAdmin` |

```bash
UG_GROUP=<folder> npm run deploy -w services/passport-admin
npm test -w services/passport-admin
```

How the services fit together: [docs/architecture.md](../../docs/architecture.md).
