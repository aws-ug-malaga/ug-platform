import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { loadGroupConfig } from '@ug-platform/cdk-common';
import { WebAppStack } from '../lib/app-stack.js';

describe.each(['example', 'malaga'])('WebAppStack loyalty-card-admin (%s)', (folder) => {
  const group = loadGroupConfig(folder);
  const stack = new WebAppStack(new App(), `Test-${folder}`, {
    group,
    groupFolder: folder,
    env: { region: 'eu-west-1' },
    service: 'loyalty-card-admin',
    distDir: '/nonexistent',
  });
  const t = Template.fromStack(stack);
  const json = JSON.stringify(t.toJSON());

  it('serves the app from a private bucket through CloudFront', () => {
    t.resourceCountIs('AWS::CloudFront::Distribution', 1);
    t.hasResourceProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: { BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true },
    });
  });

  it('reads the API and the user pool from SSM and publishes its URL', () => {
    expect(json).toContain(`/ug-platform/${group.id}/loyalty-card-api/url`);
    expect(json).toContain(`/ug-platform/${group.id}/loyalty-card-identity/user-pool-id`);
    t.hasResourceProperties('AWS::SSM::Parameter', { Name: `/ug-platform/${group.id}/loyalty-card-admin/url` });
  });

  it('does not publish the aws block (emails, budget) to the browser', () => {
    expect(json).not.toMatch(/budgetAlertEmail/);
  });
});
