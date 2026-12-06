#!/usr/bin/env node
import { App, Tags } from "aws-cdk-lib";
import { SiteStack } from "../lib/site-stack";

const app = new App();

// us-east-1 so a custom-domain certificate can sit in the same stack as CloudFront.
const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: "us-east-1" };

// The deployed attendee API (AwsUgMalagaApi ApiUrl output); website talk proposals are forwarded there.
const attendeeApiUrl: string = app.node.tryGetContext("attendeeApiUrl") || "https://22kre80udc.execute-api.us-east-1.amazonaws.com/v1";

// Custom domain: -c domainName=example.com, or the DOMAIN_NAME variable in GitHub Actions.
const domainName: string | undefined = app.node.tryGetContext("domainName") || process.env.DOMAIN_NAME || undefined;

// Stack id kept from the original website repo so deploys update the live stack in place.
new SiteStack(app, "AwsUgMalagaSite", {
  env,
  domainName,
  meetupGroup: app.node.tryGetContext("meetupGroup") || undefined,
  contactConfigParam: app.node.tryGetContext("contactConfigParam") || undefined,
  attendeeApiUrl,
});

Tags.of(app).add("project", "aws-ug-malaga-website");
Tags.of(app).add("service", "website");
