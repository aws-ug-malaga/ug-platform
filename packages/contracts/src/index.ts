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
  | 'loyalty-card-identity'
  | 'loyalty-card-api'
  | 'loyalty-card-app'
  | 'loyalty-card-admin';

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
  'loyalty-card-identity': { userPoolId: 'user-pool-id', userPoolArn: 'user-pool-arn', webClientId: 'web-client-id' },
  'loyalty-card-api': { url: 'url' },
  'loyalty-card-app': { url: 'url' },
  'loyalty-card-admin': { url: 'url' },
} as const satisfies Record<ServiceName, Record<string, string>>;

export function param<S extends ServiceName>(group: string, service: S, key: keyof (typeof PARAMS)[S]): string {
  return paramName(group, service, PARAMS[service][key] as string);
}

// ---------- Events on the platform bus ----------

/** EventBridge `source` of each service's events. */
export const EVENT_SOURCE = {
  loyaltyCard: 'ug-platform.loyalty-card',
} as const;

export interface LoyaltyCardJoined {
  groupId: string;
  loyaltyCardId: string;
  userId: string;
  at: string;
}
export interface StampClaimed {
  groupId: string;
  loyaltyCardId: string;
  eventId: string;
  userId: string;
  total: number;
  at: string;
}
export interface PrizeEarned {
  groupId: string;
  loyaltyCardId: string;
  userId: string;
  slot: number;
  at: string;
}
export interface PrizeDelivered {
  groupId: string;
  loyaltyCardId: string;
  userId: string;
  slot: number;
  at: string;
}

/** `detail-type` → `detail`. Never put emails or prize names in events. */
export interface LoyaltyCardEvents {
  'Loyalty Card Joined': LoyaltyCardJoined;
  'Stamp Claimed': StampClaimed;
  'Prize Earned': PrizeEarned;
  'Prize Delivered': PrizeDelivered;
}
export type LoyaltyCardEventType = keyof LoyaltyCardEvents;

export * from './loyalty-card-style.js';
