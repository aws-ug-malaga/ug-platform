import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { describe, it } from 'vitest';
import { loadGroupConfig } from '@ug-platform/cdk-common';
import { CoreStack } from '../lib/core-stack.js';

describe.each(['example', 'malaga'])('CoreStack (%s)', (folder) => {
  const group = loadGroupConfig(folder);
  const t = Template.fromStack(new CoreStack(new App(), `Test-${folder}`, { group, env: { region: 'eu-west-1' } }));

  it('creates the group event bus and publishes its name', () => {
    t.hasResourceProperties('AWS::Events::EventBus', { Name: `ug-platform-${group.id}` });
    t.hasResourceProperties('AWS::SSM::Parameter', { Name: `/ug-platform/${group.id}/platform-core/event-bus-name` });
  });
});
