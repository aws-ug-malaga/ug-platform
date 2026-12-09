import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { loadGroupConfig } from '@ug-platform/cdk-common';
import { LoyaltyCardApiStack } from '../lib/loyalty-card-api-stack.js';

describe.each(['example', 'malaga'])('LoyaltyCardApiStack (%s)', (folder) => {
  const group = loadGroupConfig(folder);
  const stack = new LoyaltyCardApiStack(new App(), `Test-${folder}`, { group, env: { region: 'eu-west-1' } });
  const t = Template.fromStack(stack);
  const json = JSON.stringify(t.toJSON());

  it('creates the single table with GSI1', () => {
    t.hasResourceProperties('AWS::DynamoDB::GlobalTable', {
      KeySchema: [
        { AttributeName: 'PK', KeyType: 'HASH' },
        { AttributeName: 'SK', KeyType: 'RANGE' },
      ],
      GlobalSecondaryIndexes: [Match.objectLike({ IndexName: 'GSI1' })],
    });
  });

  it('protects every API route with Cognito', () => {
    const routes = t.findResources('AWS::ApiGatewayV2::Route');
    expect(Object.keys(routes).length).toBe(21);
    for (const r of Object.values(routes)) expect(r.Properties.AuthorizationType).toBe('JWT');
  });

  it('finds the other services through SSM only', () => {
    expect(json).toContain(`/ug-platform/${group.id}/loyalty-card-identity/user-pool-id`);
    expect(json).toContain(`/ug-platform/${group.id}/platform-core/event-bus-name`);
    expect(json).not.toMatch(/Fn::ImportValue/);
    t.hasResourceProperties('AWS::SSM::Parameter', { Name: `/ug-platform/${group.id}/loyalty-card-api/url` });
  });

  it('keeps the token key out of the template', () => {
    t.hasResourceProperties('AWS::SecretsManager::Secret', {
      GenerateSecretString: Match.objectLike({ PasswordLength: 64 }),
    });
  });

  it('does not publish the aws block (emails, budget)', () => {
    expect(json).not.toMatch(/budgetAlertEmail/);
  });
});
