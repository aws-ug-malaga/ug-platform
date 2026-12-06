# Deploy

## Prerequisites

- Node.js 22+ and npm
- An AWS account. We recommend a **dedicated account** for the passport (AWS
  Organizations makes it free and easy), so costs and permissions are isolated.
- AWS credentials in your terminal (`aws configure sso` or similar)

## First deploy

```bash
npm install
npx cdk bootstrap aws://<account-id>/eu-west-1
UG_GROUP=<your-folder> npm run deploy
```

`npm run deploy` builds `app/` and `admin/`, then runs `cdk deploy`. Outputs
are written to `backend/cdk-outputs.json`.

## First organiser

1. Open `SiteUrl` and sign up with your email.
2. Add yourself to the organisers group:

   ```bash
   aws cognito-idp admin-add-user-to-group \
     --user-pool-id <UserPoolId> --username <email> --group-name organizers
   ```

3. Sign out and in again, then open `AdminUrl`.

## Your first passport and event

1. In the admin panel, create a passport (e.g. `espetos-2027`) and name the prizes.
2. Create an event inside it.
3. Get the **NFC tag URL** and write it to your tags (see [nfc.md](nfc.md)).
4. On the day: get the **join QR link**, print or show it, and press
   **Open window** when the event starts. **Close** it when it ends.

## Deploying from GitHub Actions (optional)

`.github/workflows/deploy.yml` deploys on every push to `main` using
**OIDC**, so no AWS access keys are stored in GitHub.

1. In your AWS account, create the GitHub OIDC identity provider
   (`token.actions.githubusercontent.com`) and a role that trusts your
   repository, e.g. with this trust condition:

   ```json
   "StringLike": { "token.actions.githubusercontent.com:sub": "repo:<owner>/<repo>:ref:refs/heads/main" }
   ```

   Give the role permission to assume the CDK bootstrap roles
   (`arn:aws:iam::<account>:role/cdk-*`).
2. In the GitHub repo, set the variables `AWS_DEPLOY_ROLE_ARN`, `AWS_REGION`
   and `UG_GROUP` (Settings → Secrets and variables → Actions → Variables).
3. The workflow does nothing until `AWS_DEPLOY_ROLE_ARN` is set, so forks
   don't fail.

## Removing it

See "Remove everything" in the [README](../README.md#remove-everything).
