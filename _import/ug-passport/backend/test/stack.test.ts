import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { loadGroupConfig } from '../lib/group-config.js';
import { PassportStack } from '../lib/passport-stack.js';

describe.each(['example', 'malaga'])('PassportStack (%s)', (folder) => {
  const group = loadGroupConfig(folder);
  const app = new App();
  const stack = new PassportStack(app, `Test-${folder}`, { group, groupFolder: folder, env: { region: 'eu-west-1' } });
  const t = Template.fromStack(stack);

  it('creates the single table with GSI1', () => {
    t.hasResourceProperties('AWS::DynamoDB::GlobalTable', {
      KeySchema: [
        { AttributeName: 'PK', KeyType: 'HASH' },
        { AttributeName: 'SK', KeyType: 'RANGE' },
      ],
      GlobalSecondaryIndexes: [Match.objectLike({ IndexName: 'GSI1' })],
    });
  });

  it('creates the organizers group', () => {
    t.hasResourceProperties('AWS::Cognito::UserPoolGroup', { GroupName: 'organizers' });
  });

  it('protects every API route with Cognito', () => {
    const routes = t.findResources('AWS::ApiGatewayV2::Route');
    expect(Object.keys(routes).length).toBe(13);
    for (const r of Object.values(routes)) expect(r.Properties.AuthorizationType).toBe('JWT');
  });

  it('keeps the token key out of the template', () => {
    t.hasResourceProperties('AWS::SecretsManager::Secret', {
      GenerateSecretString: Match.objectLike({ PasswordLength: 64 }),
    });
  });

  it('does not publish the aws block (emails, budget) to the browser', () => {
    expect(JSON.stringify(t.toJSON())).not.toMatch(/budgetAlertEmail/);
  });
});
