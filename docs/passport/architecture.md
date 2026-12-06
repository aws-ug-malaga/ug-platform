# Passport architecture

The full design document (in Spanish, with diagram) lives in the AWS UG Málaga
docs. This page is the reference for the code.

## Components

| Piece | AWS service | Code |
| --- | --- | --- |
| Member app (PWA) | S3 + CloudFront | `services/passport-app/` |
| Organiser panel | Its own S3 + CloudFront | `services/passport-admin/` |
| Identity | Amazon Cognito user pool, group `organizers` | `services/passport-identity/` |
| API | API Gateway HTTP API, JWT authorizer | `services/passport-api/` |
| Logic | 2 Lambdas (Node.js 22, arm64) | `services/passport-api/src/handlers/` |
| Data | DynamoDB, one on-demand table + `GSI1` | `services/passport-api/src/keys.ts` |
| Token key | Secrets Manager, generated at deploy | `services/passport-api/src/tokens.ts` |
| Group art | S3 under `/group-assets/` | `groups/<name>/assets/` |
| Runtime config | `/config.json` written at deploy | `packages/web-common/src/config.ts` |

> The design doc suggested Amplify Hosting for the PWA. The code uses S3 +
> CloudFront instead so that every service deploys with `cdk deploy` and no
> Git connection is needed in the forker's AWS account. How the services fit
> together: [../architecture.md](../architecture.md).

## Data model (single table)

| Entity | PK | SK | GSI1PK / GSI1SK |
| --- | --- | --- | --- |
| Passport | `PASSPORT#<id>` | `META` | `PASSPORTS` / `<year>#<id>` |
| Event | `EVENT#<id>` | `META` | `PASSPORT#<id>` / `EVENT#<date>` |
| Enrollment | `USER#<sub>` | `PASSPORT#<id>` | `PASSPORT#<id>` / `USER#<sub>` |
| Stamp | `USER#<sub>` | `STAMP#<passport>#<event>` | `EVENT#<id>` / `USER#<sub>` |
| Prize | `USER#<sub>` | `PRIZE#<passport>#<slot>` | `PRIZES#<passport>` / `<status>#<date>` |

(The Spanish design doc uses `USUARIO#`, `ESPETO#`… The code uses English
prefixes so other groups can read it.)

| Query | How |
| --- | --- |
| My passports, stamps and prizes, all years | Query `PK = USER#<sub>` |
| Passports by year (admin) | Query GSI1 `PASSPORTS` |
| Events of a passport | Query GSI1 `PASSPORT#<id>`, SK begins with `EVENT#` |
| Members of a passport | Query GSI1 `PASSPORT#<id>`, SK begins with `USER#` |
| Attendees of an event | Query GSI1 `EVENT#<id>` |
| Pending prizes | Query GSI1 `PRIZES#<passport>`, SK begins with `pending#` |

## Claiming a stamp

`POST /stamps/claim { eventId, token }` checks, in order:

1. HMAC signature of the token (`kind = stamp`, `id = eventId`).
2. The event's activation window is open (manual switch or scheduled window).
3. One `TransactWriteItems` (`services/passport-api/src/claim.ts`):
   - put the Stamp if it doesn't exist (one per person and event),
   - set the Enrollment total to `n+1` if the Enrollment exists and the total is still `n`,
   - if `n+1` is a prize slot, put a pending Prize.

The member API only ever returns *where* the prizes are (slot numbers) and
whether one is pending. Prize names live in the Passport item and are returned
only by the admin API.

## Tokens

`base64url(JSON{k, id, exp?}) . base64url(HMAC-SHA256)`, key in Secrets
Manager. Join tokens expire (`passport.joinLinkDays`); NFC stamp tokens don't,
because the activation window protects them. Rotating the secret invalidates
every printed QR and written tag.

## API

All routes require a Cognito JWT. `/admin/*` also requires the
`organizers` group (checked in the Lambda). See the comments at the top of
`services/passport-api/src/handlers/member.ts` and `admin.ts`.
