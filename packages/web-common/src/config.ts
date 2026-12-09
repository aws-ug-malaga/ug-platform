import { Amplify } from 'aws-amplify';

/** Shape of /config.json, written by the CDK stack at deploy time. */
export interface RuntimeConfig {
  region: string;
  apiUrl: string;
  userPoolId: string;
  userPoolClientId: string;
  group: {
    id: string;
    name: string;
    shortName?: string;
    locale: 'es' | 'en';
    website?: string;
    contactEmail?: string;
    stamp: { singular: string; plural: string; emoji?: string };
    loyaltyCard: { slots: number; prizeSlots: number[] };
    theme: {
      colors: Record<'background' | 'surface' | 'text' | 'primary' | 'accent', string>;
      font?: string;
      logo?: string;
      stampImage?: string;
      loyaltyCardCover?: string;
      loyaltyCardInterior?: string;
      loyaltyCardLayout?: { aspect: number; slots: [number, number, number, number][] };
    };
  };
}

let current: RuntimeConfig | undefined;

/** Loads /config.json, configures Amplify Auth and applies the group theme. */
export async function loadConfig(base = '/'): Promise<RuntimeConfig> {
  const res = await fetch(`${base}config.json`, { cache: 'no-store' });
  if (!res.ok) throw new Error('config.json not found. Deploy the backend or copy public/config.example.json.');
  current = (await res.json()) as RuntimeConfig;

  Amplify.configure({
    Auth: { Cognito: { userPoolId: current.userPoolId, userPoolClientId: current.userPoolClientId } },
  });
  applyTheme(current);
  return current;
}

export function config(): RuntimeConfig {
  if (!current) throw new Error('loadConfig() has not run yet');
  return current;
}

export function assetUrl(file?: string): string | undefined {
  return file ? `/group-assets/${file}` : undefined;
}

function applyTheme(c: RuntimeConfig): void {
  const root = document.documentElement;
  for (const [name, value] of Object.entries(c.group.theme.colors)) root.style.setProperty(`--color-${name}`, value);
  if (c.group.theme.font) root.style.setProperty('--font', c.group.theme.font);
  root.lang = c.group.locale;
  document.title = c.group.name;
}
