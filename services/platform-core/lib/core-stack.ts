import { CfnOutput, Duration, Stack, type StackProps, aws_budgets as budgets, aws_events as events } from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import { param } from '@ug-platform/contracts';
import { publishParam, type GroupConfig } from '@ug-platform/cdk-common';

export interface CoreStackProps extends StackProps {
  group: GroupConfig;
}

/**
 * What every service of a group shares, and nothing else:
 *  - the event bus services publish to (and subscribe to, if they want);
 *  - the monthly cost alarm (whole AWS account).
 */
export class CoreStack extends Stack {
  constructor(scope: Construct, id: string, props: CoreStackProps) {
    super(scope, id, props);
    const { group } = props;

    const bus = new events.EventBus(this, 'Bus', { eventBusName: `ug-platform-${group.id}` });
    // Keep a week of events so a new subscriber can replay them.
    bus.archive('Archive', { eventPattern: { source: events.Match.prefix('ug-platform.') }, retention: Duration.days(7) });

    publishParam(this, 'BusNameParam', param(group.id, 'platform-core', 'eventBusName'), bus.eventBusName);
    publishParam(this, 'BusArnParam', param(group.id, 'platform-core', 'eventBusArn'), bus.eventBusArn);

    if (group.aws?.budgetUsdPerMonth && group.aws.budgetAlertEmail) {
      new budgets.CfnBudget(this, 'Budget', {
        budget: {
          budgetType: 'COST',
          timeUnit: 'MONTHLY',
          budgetLimit: { amount: group.aws.budgetUsdPerMonth, unit: 'USD' },
        },
        notificationsWithSubscribers: [80, 100].map((threshold) => ({
          notification: { notificationType: 'ACTUAL', comparisonOperator: 'GREATER_THAN', threshold },
          subscribers: [{ subscriptionType: 'EMAIL', address: group.aws!.budgetAlertEmail! }],
        })),
      });
    }

    new CfnOutput(this, 'EventBusName', { value: bus.eventBusName });
  }
}
