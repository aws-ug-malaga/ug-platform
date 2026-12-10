import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { describe, it } from 'vitest';
import { loadGroupConfig } from '@ug-platform/cdk-common';
import { IdentityStack } from '../lib/identity-stack.js';

describe.each(['example', 'malaga'])('IdentityStack (%s)', (folder) => {
  const group = loadGroupConfig(folder);
  const t = Template.fromStack(new IdentityStack(new App(), `Test-${folder}`, { group, env: { region: 'eu-west-1' } }));

  it('creates the organizers group', () => {
    t.hasResourceProperties('AWS::Cognito::UserPoolGroup', { GroupName: 'organizers' });
  });
  it('lets members pick any username and also sign in with their email', () => {
    t.hasResourceProperties('AWS::Cognito::UserPool', {
      AliasAttributes: ['email'],
      UsernameConfiguration: { CaseSensitive: false },
    });
    const [pool] = Object.values(t.findResources('AWS::Cognito::UserPool'));
    if (pool?.Properties.UsernameAttributes) throw new Error('username must not be forced to be the email');
  });
  it('publishes the user pool for the other services', () => {
    t.hasResourceProperties('AWS::SSM::Parameter', { Name: `/ug-platform/${group.id}/loyalty-card-identity/user-pool-id` });
    t.hasResourceProperties('AWS::SSM::Parameter', { Name: `/ug-platform/${group.id}/loyalty-card-identity/web-client-id` });
  });
});
