import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { EVENT_SOURCE, type LoyaltyCardEvents, type LoyaltyCardEventType } from '@ug-platform/contracts';

export const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});

export const env = {
  table: process.env.TABLE_NAME ?? '',
  secretArn: process.env.TOKEN_SECRET_ARN ?? '',
  groupId: process.env.GROUP_ID ?? '',
  /** SSM parameter with the member app's URL (written by the loyalty-card-app service). */
  appUrlParam: process.env.APP_URL_PARAM ?? '',
  eventBusName: process.env.EVENT_BUS_NAME ?? '',
  joinLinkDays: Number(process.env.JOIN_LINK_DAYS ?? '1'),
  defaultPrizeSlots: (process.env.DEFAULT_PRIZE_SLOTS ?? '').split(',').filter(Boolean).map(Number),
  defaultSlots: Number(process.env.DEFAULT_SLOTS ?? '7'),
  /** Cognito user pool, to find registered members by email (admin only). */
  userPoolId: process.env.USER_POOL_ID ?? '',
};

const sm = new SecretsManagerClient({});
let cachedKey: string | undefined;

/** HMAC key for QR/NFC tokens, cached for the life of the Lambda container. */
export async function tokenKey(): Promise<string> {
  if (!cachedKey) {
    const res = await sm.send(new GetSecretValueCommand({ SecretId: env.secretArn }));
    if (!res.SecretString) throw new Error('Token secret is empty');
    cachedKey = res.SecretString;
  }
  return cachedKey;
}

const ssm = new SSMClient({});
let cachedAppUrl: { value: string; at: number } | undefined;

/**
 * The member app's URL, for join and NFC links. Read at run time (not deploy time)
 * so loyalty-card-api and loyalty-card-app can be deployed in any order.
 */
export async function appUrl(): Promise<string> {
  if (!cachedAppUrl || Date.now() - cachedAppUrl.at > 5 * 60_000) {
    const res = await ssm.send(new GetParameterCommand({ Name: env.appUrlParam }));
    cachedAppUrl = { value: (res.Parameter?.Value ?? '').replace(/\/$/, ''), at: Date.now() };
  }
  return cachedAppUrl.value;
}

const eventBridge = new EventBridgeClient({});

/**
 * Tells the rest of the platform what happened. Best effort: a failure is logged
 * and never fails the member's request.
 */
export async function publish<T extends LoyaltyCardEventType>(type: T, detail: LoyaltyCardEvents[T]): Promise<void> {
  if (!env.eventBusName) return;
  try {
    await eventBridge.send(
      new PutEventsCommand({
        Entries: [{ EventBusName: env.eventBusName, Source: EVENT_SOURCE.loyaltyCard, DetailType: type, Detail: JSON.stringify(detail) }],
      }),
    );
  } catch (err) {
    console.error('publish failed', type, err);
  }
}
