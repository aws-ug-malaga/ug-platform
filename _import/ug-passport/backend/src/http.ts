import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';

export type ApiEvent = APIGatewayProxyEventV2WithJWTAuthorizer;
export type ApiResult = APIGatewayProxyStructuredResultV2;

export const json = (statusCode: number, body: unknown): ApiResult => ({
  statusCode,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

/** Error codes are stable strings so the app can translate them. */
export const fail = (statusCode: number, code: string) => json(statusCode, { error: code });

export function parseBody<T>(event: ApiEvent): T | undefined {
  if (!event.body) return undefined;
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

export function userId(event: ApiEvent): string {
  const sub = event.requestContext.authorizer.jwt.claims['sub'];
  if (typeof sub !== 'string') throw new Error('Missing sub claim');
  return sub;
}

/** Email from the ID token, so organisers can tell who a prize belongs to. */
export function userEmail(event: ApiEvent): string | undefined {
  const email = event.requestContext.authorizer.jwt.claims['email'];
  return typeof email === 'string' ? email : undefined;
}

/** HTTP APIs flatten cognito:groups to a string like "[organizers admins]". */
export function groups(event: ApiEvent): string[] {
  const raw = event.requestContext.authorizer.jwt.claims['cognito:groups'];
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw !== 'string') return [];
  return raw.replace(/^\[|\]$/g, '').split(/[\s,]+/).filter(Boolean);
}

export const ORGANIZERS_GROUP = 'organizers';
