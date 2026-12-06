import { fetchAuthSession } from 'aws-amplify/auth';
import { config } from './config.js';

export class ApiError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

/** Calls the HTTP API with the Cognito ID token (it carries cognito:groups). */
export async function api<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const session = await fetchAuthSession();
  const token = session.tokens?.idToken?.toString();
  const res = await fetch(`${config().apiUrl}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'internal');
  return data as T;
}
