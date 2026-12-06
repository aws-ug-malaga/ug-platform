/**
 * Contracts between ug-platform services.
 *
 * Services never import each other's code or CloudFormation exports. They meet
 * in two places only:
 *  - SSM Parameter Store, to find each other (URLs, ids). A service writes its
 *    own parameters and reads the ones it needs at deploy time.
 *  - The platform EventBridge bus, to tell others what happened, without caring
 *    who listens.
 * Changing anything here is a contract change: keep it backwards compatible.
 */

export const PLATFORM = 'ug-platform';

/** Service names, also the folder names under services/. */
export type ServiceName =
  | 'platform-core'
  | 'website'
  | 'attendee-api'
  | 'passport-identity'
  | 'passport-api'
  | 'passport-app'
  | 'passport-admin';

/** `/ug-platform/<group>/<service>/<key>`. SSM names can't start with "aws", so this prefix is safe. */
export function paramName(group: string, service: ServiceName, key: string): string {
  if (!/^[a-z0-9-]+$/.test(group)) throw new Error(`Invalid group id: ${group}`);
  if (!/^[a-zA-Z0-9-]+$/.test(key)) throw new Error(`Invalid parameter key: ${key}`);
  return `/${PLATFORM}/${group}/${service}/${key}`;
}

/** Every parameter a service publishes, so readers and writers use the same names. */
export const PARAMS = {
  'platform-core': { eventBusName: 'event-bus-name', eventBusArn: 'event-bus-arn' },
  website: { url: 'url' },
  'attendee-api': { url: 'url' },
  'passport-identity': { userPoolId: 'user-pool-id', userPoolArn: 'user-pool-arn', webClientId: 'web-client-id' },
  'passport-api': { url: 'url' },
  'passport-app': { url: 'url' },
  'passport-admin': { url: 'url' },
} as const satisfies Record<ServiceName, Record<string, string>>;

export function param<S extends ServiceName>(group: string, service: S, key: keyof (typeof PARAMS)[S]): string {
  return paramName(group, service, PARAMS[service][key] as string);
}

// ---------- Events on the platform bus ----------

/** EventBridge `source` of each service's events. */
export const EVENT_SOURCE = {
  passport: 'ug-platform.passport',
} as const;

export interface PassportJoined {
  groupId: string;
  passportId: string;
  userId: string;
  at: string;
}
export interface StampClaimed {
  groupId: string;
  passportId: string;
  eventId: string;
  userId: string;
  total: number;
  at: string;
}
export interface PrizeEarned {
  groupId: string;
  passportId: string;
  userId: string;
  slot: number;
  at: string;
}
export interface PrizeDelivered {
  groupId: string;
  passportId: string;
  userId: string;
  slot: number;
  at: string;
}

/** `detail-type` → `detail`. Never put emails or prize names in events. */
export interface PassportEvents {
  'Passport Joined': PassportJoined;
  'Stamp Claimed': StampClaimed;
  'Prize Earned': PrizeEarned;
  'Prize Delivered': PrizeDelivered;
}
export type PassportEventType = keyof PassportEvents;
