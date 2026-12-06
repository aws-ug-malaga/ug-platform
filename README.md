# UG Passport 🐟

**A digital stamp passport for AWS User Groups.** Members join a yearly
passport by scanning a QR code at an event and collect a stamp (in Málaga, an
*espeto*) by tapping an NFC tag. Some slots hide a prize. Organisers decide
when stamps can be collected from a small admin panel.

Built by [AWS User Group Málaga](groups/malaga/), where it is the *Pasaporte
de Espetos*, and designed so any user group can fork it, change one config file and deploy it to their own AWS account
with one command.

> 🇪🇸 [Léelo en español](README.es.md)

> **Status: early skeleton.** The backend, API and a minimal app work end to
> end, but expect rough edges. Contributions welcome, see
> [CONTRIBUTING.md](CONTRIBUTING.md).

## How it works

```
 QR code (join)            NFC tag (stamp)
      │                          │
      ▼                          ▼
 ┌─────────────── PWA (React) on S3 + CloudFront ───────────────┐
 │   /            my passports          /admin   organiser panel│
 └───────────────────────────┬──────────────────────────────────┘
                             │ JWT (Amazon Cognito)
                    API Gateway HTTP API
                     │                │
               Lambda (member)   Lambda (admin, "organizers" group)
                     │                │
              DynamoDB (single table) + Secrets Manager (HMAC key)
```

- **Join only with the QR.** A passport appears in someone's app only after
  they scan its join QR. Join links expire (1 day by default).
- **Stamps only while the window is open.** Organisers open and close each
  event's activation window. Outside it, a shared NFC URL is useless.
- **One stamp per person and event**, enforced by a DynamoDB transaction.
- **Prizes stay secret.** The app only says "you won a prize". What the prize
  is lives in the database and only organisers see it.
- **A 3D passport.** Members see all their passports and can open, close and
  turn each one around, with their stamps stuck in the slots.
- **History forever.** Each year (and each special passport, e.g. a Community
  Day) is a separate passport; old ones stay visible.

More in [docs/architecture.md](docs/architecture.md).

## Repository layout

| Folder | What |
| --- | --- |
| `backend/` | AWS CDK app (TypeScript) and the Lambda handlers |
| `app/` | Member PWA (React + Vite) |
| `admin/` | Organiser panel (React + Vite), served at `/admin` |
| `packages/web-common/` | Config loader, theme, API client and translations shared by both apps |
| `groups/` | One folder per user group: `group.json` + art. `example/` is neutral, `malaga/` is ours |
| `docs/` | Architecture, deployment, customisation, NFC tags |

## Deploy your own (about 15 minutes)

You need Node.js 22+, an AWS account and AWS credentials in your terminal.

```bash
git clone https://github.com/<you>/ug-passport && cd ug-passport
npm install
cp -r groups/example groups/my-ug      # then edit groups/my-ug/group.json and assets/
npx cdk bootstrap                       # once per account and region
UG_GROUP=my-ug npm run deploy
```

The output prints `SiteUrl` (the app) and `AdminUrl`. Then make yourself an
organiser:

```bash
# Sign up in the app first, then:
aws cognito-idp admin-add-user-to-group \
  --user-pool-id <UserPoolId> --username <your-email> --group-name organizers
```

Full guide: [docs/deploy.md](docs/deploy.md). Make it yours:
[docs/customization.md](docs/customization.md).

## What does it cost?

For a group with a few hundred members and one event a month, roughly
**$0 to $5 per month**. Cognito, Lambda, API Gateway and DynamoDB stay within
or close to the free tier at this size. The main fixed costs are Secrets
Manager (~$0.40/month per secret) and, if you use one, a custom domain
(Route 53 hosted zone ~$0.50/month plus the domain). NFC tags cost
€0.30–1 each (NTAG213). These are estimates: check the
[AWS Pricing Calculator](https://calculator.aws/) for your region.

Set `aws.budgetUsdPerMonth` and `aws.budgetAlertEmail` in `group.json` and the
stack creates an AWS Budgets alert for you.

## Remove everything

```bash
UG_GROUP=my-ug npm run destroy
```

By default (`aws.retainDataOnDestroy: true`) the DynamoDB table, the user pool
and the token key are **kept** so you never lose members' stamps by accident.
To delete them too, set `retainDataOnDestroy` to `false`, deploy once, then
destroy. CloudWatch log groups and the `cdk bootstrap` stack are also left
behind; delete them in the console if you want a clean account.

## Licences

- **Code:** [Apache License 2.0](LICENSE).
- **Art** (the espetos and passport designs in `groups/malaga/`):
  [CC BY-NC-SA 4.0](LICENSE-ART). The art in `groups/example/` is Apache 2.0.
- **Boqui**, the mascot, comes from [ug-mascot](https://github.com/hugojm/ug-mascot)
  by Hugo ([hugojm](https://github.com/hugojm)) and keeps its licence,
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Still, please make
  your own mascot for your group!

This is a community project. It is not affiliated with or endorsed by Amazon
Web Services. See [NOTICE](NOTICE).
