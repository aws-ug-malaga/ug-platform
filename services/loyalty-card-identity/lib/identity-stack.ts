import { Annotations, CfnOutput, RemovalPolicy, Stack, type StackProps, aws_cognito as cognito } from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import { param } from '@ug-platform/contracts';
import { publishParam, type GroupConfig } from '@ug-platform/cdk-common';

export interface IdentityStackProps extends StackProps {
  group: GroupConfig;
}

/**
 * Who people are: the Cognito user pool for members, with an "organizers" group.
 * Its own service so the user pool (people's accounts) outlives any redeploy of
 * the loyalty card, and so other services can reuse the same login later.
 */
export class IdentityStack extends Stack {
  constructor(scope: Construct, id: string, props: IdentityStackProps) {
    super(scope, id, props);
    const { group } = props;
    const retain = group.aws?.retainDataOnDestroy ?? true;

    const userPool = new cognito.UserPool(this, 'Users', {
      userPoolName: `${group.id}-loyalty-card`,
      selfSignUpEnabled: true,
      // Free-form username chosen by each member; the email is also accepted to
      // sign in and is where codes and password resets go. Changing this
      // replaces the user pool, so only do it while it has no members.
      signInAliases: { username: true, email: true },
      signInCaseSensitive: false,
      autoVerify: { email: true },
      standardAttributes: { email: { required: true, mutable: true } },
      passwordPolicy: { minLength: 10, requireSymbols: false },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: retain ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });
    new cognito.CfnUserPoolGroup(this, 'Organizers', {
      userPoolId: userPool.userPoolId,
      groupName: 'organizers',
      description: 'Can manage loyalty cards, events, activation windows and prizes',
    });
    const client = userPool.addClient('WebClient', {
      authFlows: { userSrp: true },
      preventUserExistenceErrors: true,
    });
    if (group.auth?.google) {
      Annotations.of(this).addWarning(
        'auth.google is true but Google sign-in is not wired yet. See docs/loyalty-card/customization.md (good first issue).',
      );
    }

    publishParam(this, 'UserPoolIdParam', param(group.id, 'loyalty-card-identity', 'userPoolId'), userPool.userPoolId);
    publishParam(this, 'UserPoolArnParam', param(group.id, 'loyalty-card-identity', 'userPoolArn'), userPool.userPoolArn);
    publishParam(this, 'WebClientIdParam', param(group.id, 'loyalty-card-identity', 'webClientId'), client.userPoolClientId);

    new CfnOutput(this, 'UserPoolId', { value: userPool.userPoolId });
    new CfnOutput(this, 'UserPoolClientId', { value: client.userPoolClientId });
  }
}
