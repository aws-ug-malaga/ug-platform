# website

*Service of [ug-platform](../../README.md). Author: Hugo ([hugojm](https://github.com/hugojm)). Moved here from aws-ug-malaga/website with its history.*

# AWS User Group Málaga · website

The website of the AWS User Group Málaga, a free, volunteer-run community for people building on AWS in Málaga and the Costa del Sol. It is a single static page (Spanish first, English toggle) styled after the re:Invent 2026 AWS look, with Boqui, our pixel-art anchovy, swimming through a glyph mosaic.

The whole thing runs on AWS for about the cost of a coffee a year, and the infrastructure is code in this repo.

## Architecture

```
GitHub (push to main)
   │  OIDC, short-lived credentials (no AWS keys stored anywhere)
   ▼
GitHub Actions ──cdk deploy──▶ CloudFormation (us-east-1)
                                 ├─ S3 bucket (private, encrypted, TLS only)
                                 ├─ CloudFront (Origin Access Control, HTTP/2+3, security headers, price class 100)
                                 ├─ BucketDeployment (uploads site/, invalidates the cache)
                                 ├─ Lambda "MeetupSync" (hourly via EventBridge, and after each deploy)
                                 │    reads meetup.com/aws-user-group-malaga → events.json + event photos in the bucket
                                 └─ /api/contact (CloudFront behavior) → HTTP API (throttled) → Lambda "Contact"
                                      → DynamoDB "Submissions" (TTL 18 months) + SES email to the co-organizers
                                 └─ optional: ACM certificate + Route 53 records for a custom domain
```

| Path | What |
|---|---|
| `site/` | The page: `index.html` and `assets/`. No build step. |
| `lib/site-stack.ts` | Bucket, CloudFront, headers, deployment, optional domain. |
| `lambda/meetup-sync/` | The sync: `feed.mjs` parses the group's public Meetup pages (pure, testable), `index.mjs` writes to S3. |
| `lambda/contact/` | Talk proposals, sponsor offers and "help organise" messages from the site form. |
| `scripts/sync-local.mjs` | Writes the same `events.json` and photos into `site/` for local preview. |
| `.github/workflows/deploy-website.yml` (repo root) | Deploys on every push to `main` that touches this folder. |

## Events come from Meetup

Nobody edits events here. Publish the meetup on [Meetup](https://www.meetup.com/aws-user-group-malaga/) and within the hour the site shows it as the next meetup, with date, venue, RSVPs and photo; afterwards it moves to "Meetups anteriores" and counts in the stats.

How: Meetup's API needs OAuth and a Pro plan, and its iCal feed only lists upcoming events. The public group pages embed every event in their Next.js data (`__NEXT_DATA__` → Apollo cache), so the `MeetupSync` Lambda reads those pages hourly, copies each event photo once into `events/img/`, and writes `events.json` (cached 5 minutes). If Meetup changes its page format and nothing parses, the Lambda fails without touching the last good `events.json`. The site deploy never uploads or prunes `events.json` and `events/`.

Preview locally:

```bash
npm run preview -w services/website   # syncs Meetup into site/ (gitignored), serves http://localhost:8000
```

## Contact form

"Envía tu propuesta", "Hablemos", "Escríbenos" and the footer "Contacto" open one on-site form (talk / sponsor / help organise). It posts to `/api/contact` on the same CloudFront, so the page's CSP stays `'self'`. The Lambda validates the input, stores it in DynamoDB (kept 18 months) and emails the co-organizers with Reply-To set to the sender. Bots are filtered with a hidden field and a minimum fill time; API Gateway throttles to 2 req/s (burst 10).

Recipients and sender are **not in this repo**. They live in SSM:

```bash
aws ssm put-parameter --name /ugmalaga/contact/config --type String --overwrite \
  --value '{"recipients":["organizer1@example.com","organizer2@example.com"],"sender":"AWS UG Málaga web <organizer1@example.com>"}'
```

(SSM reserves names starting with "aws", hence `/ugmalaga/...`.) While SES is in sandbox, every recipient and the sender must be verified identities: `aws sesv2 create-email-identity --email-identity <address>`, then click the email.

## Updating the rest

The other content that changes lives in the `SITE` object at the top of the script in `site/index.html` (LinkedIn and contact links, talk topics, stickers). Edit, push to `main`, and it is live in about a minute.

## First-time setup (once per AWS account)

The GitHub deploy role now lives in `services/platform-core` (`UgPlatformGithubDeploy`), shared by every service. See [docs/deploy.md](../../docs/deploy.md). Then:

```bash
npx cdk bootstrap aws://<account-id>/us-east-1
npm run deploy -w services/website      # prints SiteUrl
```

The stack id is still `AwsUgMalagaSite`, so deploying from here updates the live site in place.

## Custom domain

1. Create (or transfer) a Route 53 hosted zone for the domain in the same account.
2. Set the repository variable `DOMAIN_NAME` to `example.com`, or deploy locally with `DOMAIN_NAME=example.com npm run deploy -w services/website`.

The stack then issues the certificate, attaches `example.com` and `www.example.com` to CloudFront and creates the alias records.

## Cost

A static site at meetup-sized traffic stays inside the CloudFront always-free tier (1 TB and 10M requests a month) and S3 pennies. The sync Lambda runs 720 times a month for a few seconds each, well inside the Lambda free tier. With a custom domain add the Route 53 hosted zone ($0.50 a month) and the domain itself.

## Licence

Code: MIT. The logo and the Boqui artwork are not covered by the licence; see [LICENSE](LICENSE).

---
An independent, volunteer-run user group. Not an official Amazon Web Services site.
