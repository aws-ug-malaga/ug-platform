#!/usr/bin/env node
import { App, Tags } from "aws-cdk-lib";
import { ApiStack } from "../lib/api-stack";

const app = new App();
const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: "us-east-1" };

// Attendee API (awsugm CLI / MCP). Reads events.json from the public site, so it doesn't depend on the website stack.
// Stack id kept from the original website repo so deploys update the live stack in place.
new ApiStack(app, "AwsUgMalagaApi", {
  env,
  siteUrl: app.node.tryGetContext("siteUrl") || "https://d3vlo92j3y9mzv.cloudfront.net",
  extraOrigins: ["https://awsugmalaga.es", "https://www.awsugmalaga.es"],
});

Tags.of(app).add("project", "aws-ug-malaga-website");
Tags.of(app).add("service", "attendee-api");
