import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** packages/cdk-common/src -> repository root */
export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** Mirrors groups/schema.json. Keep both in sync. */
export interface GroupConfig {
  id: string;
  name: string;
  shortName?: string;
  locale: 'es' | 'en';
  website?: string;
  contactEmail?: string;
  stamp: { singular: string; plural: string; emoji?: string };
  passport: { slots: number; prizeSlots: number[]; joinLinkDays?: number };
  theme: {
    colors: { background: string; surface: string; text: string; primary: string; accent: string };
    font?: string;
    logo?: string;
    stampImage?: string;
    passportCover?: string;
    passportInterior?: string;
    /** Slot boxes on passportInterior, [x, y, w, h] in % of the open spread */
    passportLayout?: { aspect: number; slots: [number, number, number, number][] };
  };
  auth?: { google?: boolean };
  aws?: {
    region?: string;
    domainName?: string;
    hostedZoneName?: string;
    budgetUsdPerMonth?: number;
    budgetAlertEmail?: string;
    retainDataOnDestroy?: boolean;
  };
}

export function groupDir(folder: string): string {
  return join(REPO_ROOT, 'groups', folder);
}

export function loadGroupConfig(folder: string): GroupConfig {
  const file = join(groupDir(folder), 'group.json');
  if (!existsSync(file)) {
    throw new Error(`Group config not found: ${file}. Set UG_GROUP to a folder inside groups/.`);
  }
  const config = JSON.parse(readFileSync(file, 'utf8')) as GroupConfig;
  validate(config);
  return config;
}

/** Minimal checks so a typo fails at synth time instead of at the event. */
function validate(c: GroupConfig): void {
  const errors: string[] = [];
  if (!/^[a-z0-9-]{2,30}$/.test(c.id ?? '')) errors.push('id must match ^[a-z0-9-]{2,30}$');
  if (!c.name) errors.push('name is required');
  if (!c.stamp?.singular || !c.stamp?.plural) errors.push('stamp.singular and stamp.plural are required');
  if (!Number.isInteger(c.passport?.slots) || c.passport.slots < 1) errors.push('passport.slots must be >= 1');
  for (const s of c.passport?.prizeSlots ?? []) {
    if (s < 1 || s > c.passport.slots) errors.push(`prize slot ${s} is outside 1..${c.passport.slots}`);
  }
  for (const [k, v] of Object.entries(c.theme?.colors ?? {})) {
    if (!/^#[0-9a-fA-F]{6}$/.test(v)) errors.push(`theme.colors.${k} must be a #RRGGBB colour`);
  }
  const layout = c.theme?.passportLayout;
  if (layout && layout.slots.length !== c.passport.slots) {
    errors.push(`theme.passportLayout has ${layout.slots.length} slots but passport.slots is ${c.passport.slots}`);
  }
  if (errors.length) throw new Error(`Invalid group.json for "${c.id}":\n - ${errors.join('\n - ')}`);
}

/** The part of the config that is safe to publish to the browser (no aws block). */
export function publicGroupConfig(c: GroupConfig) {
  const { aws: _aws, ...rest } = c;
  return rest;
}
