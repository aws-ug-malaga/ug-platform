# ug-platform 🐟

**Everything AWS User Group Málaga runs, as independent services in one
repository:** the public website, the attendee API behind the `awsugm` CLI, and
the digital stamp loyalty card (in Málaga, the *Cartilla de Espetos*). Open source
so any user group can fork it and run its own.

> 🇪🇸 [Léelo en español](README.es.md)

## Services

| Service | What | Author |
| --- | --- | --- |
| [`website`](services/website) | Public website: static page, events synced from Meetup, contact form | Hugo ([hugojm](https://github.com/hugojm)) |
| [`attendee-api`](services/attendee-api) | API for the [`awsugm` CLI](services/attendee-api/cli): meetups, live Q&A, raffles, talk proposals | Hugo ([hugojm](https://github.com/hugojm)) |
| [`loyalty-card-identity`](services/loyalty-card-identity) | Member accounts (Cognito, `organizers` group) | Fer ([makinaone](https://github.com/makinaone)) |
| [`loyalty-card-api`](services/loyalty-card-api) | Loyalty cards, events, stamps and prizes | Fer ([makinaone](https://github.com/makinaone)) |
| [`loyalty-card-app`](services/loyalty-card-app) | Member PWA: join with a QR, stamp with NFC, every loyalty card in 3D | Fer ([makinaone](https://github.com/makinaone)) |
| [`loyalty-card-admin`](services/loyalty-card-admin) | Organisers panel: loyalty cards, events, activation windows, prizes | Fer ([makinaone](https://github.com/makinaone)) |
| [`platform-core`](services/platform-core) | Event bus and cost alarm shared by a group's services; GitHub deploy role | |

Each service has its own CDK stack, data, tests and deploy workflow, and can be
deployed alone. They find each other through SSM parameters and talk through an
EventBridge bus; nothing else is shared. See
[docs/architecture.md](docs/architecture.md).

```text
services/<service>/     one folder per microservice
packages/contracts/     SSM parameter names and event types: the only contract between services
packages/cdk-common/    CDK helpers (group config, static site hosting, SSM)
packages/web-common/    browser code shared by loyalty-card-app and loyalty-card-admin (config, i18n, 3D loyalty card)
groups/<group>/         one folder per user group: group.json + art. example/ is neutral, malaga/ is ours
docs/                   architecture, deploy, loyalty card docs
```

The art for loyalty cards and stickers is made with the `ug-loyalty-card` plugin of
[ug-skills](https://github.com/aws-ug-malaga/ug-skills), and the mascot with
`ug-mascot` from the same marketplace.

## The loyalty card in one minute

Members join a yearly loyalty card by scanning a QR code at an event and collect a
stamp by tapping an NFC tag while the organisers have the event's activation
window open. Some slots hide a prize (the app never says which). Every year and
every special loyalty card (a Community Day...) stays in the member's shelf, in 3D.
More in [docs/loyalty-card/architecture.md](docs/loyalty-card/architecture.md).

## Run your own loyalty card (about 15 minutes)

You need Node.js 22+, an AWS account and AWS credentials in your terminal.

```bash
git clone https://github.com/aws-ug-malaga/ug-platform && cd ug-platform
npm install
cp -r groups/example groups/my-ug        # then edit groups/my-ug/group.json and assets/
npx cdk bootstrap                         # once per account and region
UG_GROUP=my-ug npm run deploy:loyalty-card    # the five loyalty card services, in order
```

Then make yourself an organiser and create your first loyalty card:
[docs/deploy.md](docs/deploy.md). Make it yours:
[docs/loyalty-card/customization.md](docs/loyalty-card/customization.md).
Try it without AWS: `UG_GROUP=malaga npm run dev -w services/loyalty-card-app`, then
open http://localhost:5173/demo.

## What does it cost?

For a group with a few hundred members and one event a month, the loyalty card
costs roughly **$0 to $5 per month**: Cognito, Lambda, API Gateway, DynamoDB and
EventBridge stay within or close to the free tier at this size. Fixed costs:
Secrets Manager (~$0.40/month) and, if you use one, a custom domain (Route 53
~$0.50/month plus the domain). The website costs about a coffee a year.
Set `aws.budgetUsdPerMonth` and `aws.budgetAlertEmail` in `group.json` and
`platform-core` creates an AWS Budgets alert. Check the
[AWS Pricing Calculator](https://calculator.aws/) for your region.

## Remove everything

```bash
UG_GROUP=my-ug npm run destroy:loyalty-card
```

Members' data (table, user pool, token key) is kept unless you set
`aws.retainDataOnDestroy` to `false` first. Details in
[docs/deploy.md](docs/deploy.md#removing-it).

## Licences

- **Code:** [Apache License 2.0](LICENSE), except `services/website` and
  `services/attendee-api`, which are [MIT](services/website/LICENSE).
- **Loyalty card art** (espetos and loyalty card designs in `groups/malaga/`):
  [CC BY-NC-SA 4.0](LICENSE-ART). The art in `groups/example/` is Apache 2.0.
- **Boqui**, the mascot, comes from [ug-mascot](https://github.com/aws-ug-malaga/ug-mascot)
  by Hugo and keeps its licence. The website's logo and artwork belong to the
  group (see [services/website/LICENSE](services/website/LICENSE)).

This is a community project. It is not affiliated with or endorsed by Amazon
Web Services. See [NOTICE](NOTICE).
