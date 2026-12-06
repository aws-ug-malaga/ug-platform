import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

export const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});

export const env = {
  table: process.env.TABLE_NAME ?? '',
  secretArn: process.env.TOKEN_SECRET_ARN ?? '',
  siteUrl: process.env.SITE_URL ?? '',
  joinLinkDays: Number(process.env.JOIN_LINK_DAYS ?? '1'),
  defaultPrizeSlots: (process.env.DEFAULT_PRIZE_SLOTS ?? '').split(',').filter(Boolean).map(Number),
  defaultSlots: Number(process.env.DEFAULT_SLOTS ?? '7'),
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
