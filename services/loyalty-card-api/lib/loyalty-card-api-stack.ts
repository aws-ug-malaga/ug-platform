import { join } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CfnOutput,
  Duration,
  RemovalPolicy,
  Stack,
  type StackProps,
  aws_apigatewayv2 as apigw,
  aws_apigatewayv2_authorizers as authorizers,
  aws_apigatewayv2_integrations as integrations,
  aws_cognito as cognito,
  aws_dynamodb as dynamodb,
  aws_events as events,
  aws_iam as iam,
  aws_lambda as lambda,
  aws_lambda_nodejs as nodejs,
  aws_logs as logs,
  aws_secretsmanager as secretsmanager,
} from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import { param } from '@ug-platform/contracts';
import { publishParam, readParam, type GroupConfig } from '@ug-platform/cdk-common';

const SERVICE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export interface LoyaltyCardApiStackProps extends StackProps {
  group: GroupConfig;
}

/**
 * The loyalty card's business logic and data: HTTP API + 2 Lambdas, DynamoDB single
 * table, Secrets Manager (token key).
 *
 * Needs (SSM, deploy time): loyalty-card-identity (user pool), platform-core (event bus).
 * Needs (SSM, run time): loyalty-card-app's URL, for join and NFC links.
 * Publishes: its URL. Events: Loyalty Card Joined, Stamp Claimed, Prize Earned, Prize Delivered.
 */
export class LoyaltyCardApiStack extends Stack {
  constructor(scope: Construct, id: string, props: LoyaltyCardApiStackProps) {
    super(scope, id, props);
    const { group } = props;
    const retain = group.aws?.retainDataOnDestroy ?? true;
    const dataPolicy = retain ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY;

    // ---------- Other services ----------
    const userPool = cognito.UserPool.fromUserPoolId(
      this,
      'Users',
      readParam(this, param(group.id, 'loyalty-card-identity', 'userPoolId')),
    );
    const client = cognito.UserPoolClient.fromUserPoolClientId(
      this,
      'WebClient',
      readParam(this, param(group.id, 'loyalty-card-identity', 'webClientId')),
    );
    const bus = events.EventBus.fromEventBusName(
      this,
      'Bus',
      readParam(this, param(group.id, 'platform-core', 'eventBusName')),
    );
    const appUrlParam = param(group.id, 'loyalty-card-app', 'url');

    // ---------- Data ----------
    const table = new dynamodb.TableV2(this, 'Table', {
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billing: dynamodb.Billing.onDemand(),
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      globalSecondaryIndexes: [
        {
          indexName: 'GSI1',
          partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
          sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
        },
      ],
      removalPolicy: dataPolicy,
    });

    // HMAC key for QR and NFC tokens. Generated at deploy time, never in git.
    const tokenSecret = new secretsmanager.Secret(this, 'TokenKey', {
      description: `HMAC key for ${group.name} loyalty card QR/NFC tokens`,
      generateSecretString: { passwordLength: 64, excludePunctuation: true },
      removalPolicy: dataPolicy,
    });

    // ---------- Functions ----------
    const lambdaDefaults: nodejs.NodejsFunctionProps = {
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(10),
      logRetention: logs.RetentionDays.ONE_MONTH,
      bundling: { format: nodejs.OutputFormat.ESM, minify: true, sourceMap: true },
      environment: {
        GROUP_ID: group.id,
        TABLE_NAME: table.tableName,
        TOKEN_SECRET_ARN: tokenSecret.secretArn,
        APP_URL_PARAM: appUrlParam,
        EVENT_BUS_NAME: bus.eventBusName,
        JOIN_LINK_DAYS: String(group.loyaltyCard.joinLinkDays ?? 1),
        DEFAULT_SLOTS: String(group.loyaltyCard.slots),
        DEFAULT_PRIZE_SLOTS: group.loyaltyCard.prizeSlots.join(','),
        NODE_OPTIONS: '--enable-source-maps',
      },
    };
    const srcDir = join(SERVICE_ROOT, 'src', 'handlers');
    const memberFn = new nodejs.NodejsFunction(this, 'MemberFn', { ...lambdaDefaults, entry: join(srcDir, 'member.ts') });
    const adminFn = new nodejs.NodejsFunction(this, 'AdminFn', {
      ...lambdaDefaults,
      entry: join(srcDir, 'admin.ts'),
      environment: { ...lambdaDefaults.environment, USER_POOL_ID: userPool.userPoolId },
    });
    for (const fn of [memberFn, adminFn]) {
      table.grantReadWriteData(fn);
      tokenSecret.grantRead(fn);
      bus.grantPutEventsTo(fn);
    }
    adminFn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['ssm:GetParameter'],
        resources: [`arn:${this.partition}:ssm:${this.region}:${this.account}:parameter${appUrlParam}`],
      }),
    );
    // Organisers look up registered members by email to give them a loyalty card.
    adminFn.addToRolePolicy(new iam.PolicyStatement({ actions: ['cognito-idp:ListUsers'], resources: [userPool.userPoolArn] }));

    // ---------- API ----------
    const api = new apigw.HttpApi(this, 'Api', {
      // Any origin: the API uses bearer tokens, never cookies, so CORS adds no protection here
      // and loyalty-card-app / loyalty-card-admin can live on any domain.
      corsPreflight: {
        allowOrigins: ['*'],
        allowMethods: [apigw.CorsHttpMethod.GET, apigw.CorsHttpMethod.POST, apigw.CorsHttpMethod.DELETE],
        allowHeaders: ['authorization', 'content-type'],
        maxAge: Duration.hours(1),
      },
    });
    // Rate limit: enough for an event, too low for a script that spams the API.
    const stage = api.defaultStage?.node.defaultChild as apigw.CfnStage;
    stage.defaultRouteSettings = { throttlingBurstLimit: 50, throttlingRateLimit: 20 };

    const authorizer = new authorizers.HttpUserPoolAuthorizer('Cognito', userPool, { userPoolClients: [client] });
    const member = new integrations.HttpLambdaIntegration('Member', memberFn);
    const admin = new integrations.HttpLambdaIntegration('Admin', adminFn);
    const route = (method: apigw.HttpMethod, path: string, integration: apigw.HttpRouteIntegration) =>
      api.addRoutes({ path, methods: [method], integration, authorizer });

    route(apigw.HttpMethod.GET, '/me', member);
    route(apigw.HttpMethod.DELETE, '/me', member);
    route(apigw.HttpMethod.POST, '/loyalty-cards/{id}/join', member);
    route(apigw.HttpMethod.POST, '/stamps/claim', member);

    route(apigw.HttpMethod.GET, '/admin/loyalty-cards', admin);
    route(apigw.HttpMethod.POST, '/admin/loyalty-cards', admin);
    route(apigw.HttpMethod.GET, '/admin/loyalty-cards/{id}/events', admin);
    route(apigw.HttpMethod.POST, '/admin/loyalty-cards/{id}/events', admin);
    route(apigw.HttpMethod.POST, '/admin/events/{id}/window', admin);
    route(apigw.HttpMethod.GET, '/admin/loyalty-cards/{id}/join-link', admin);
    route(apigw.HttpMethod.GET, '/admin/events/{id}/tag-link', admin);
    route(apigw.HttpMethod.GET, '/admin/loyalty-cards/{id}/prizes', admin);
    route(apigw.HttpMethod.POST, '/admin/prizes/deliver', admin);
    route(apigw.HttpMethod.GET, '/admin/loyalty-cards/{id}/members', admin);
    route(apigw.HttpMethod.POST, '/admin/loyalty-cards/{id}/members', admin);
    route(apigw.HttpMethod.DELETE, '/admin/loyalty-cards/{id}/members/{userId}', admin);
    route(apigw.HttpMethod.GET, '/admin/users', admin);
    route(apigw.HttpMethod.GET, '/admin/loyalty-cards/{id}/members/{userId}', admin);
    route(apigw.HttpMethod.POST, '/admin/loyalty-cards/{id}/members/{userId}/stamps', admin);
    route(apigw.HttpMethod.POST, '/admin/loyalty-cards/{id}/members/{userId}/stamps/{eventId}', admin);
    route(apigw.HttpMethod.DELETE, '/admin/loyalty-cards/{id}/members/{userId}/stamps/{eventId}', admin);

    publishParam(this, 'UrlParam', param(group.id, 'loyalty-card-api', 'url'), api.apiEndpoint);

    new CfnOutput(this, 'ApiUrl', { value: api.apiEndpoint });
    new CfnOutput(this, 'TableName', { value: table.tableName });
    new CfnOutput(this, 'AppUrlParam', { value: appUrlParam });
  }
}

