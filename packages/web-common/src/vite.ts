import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Local development without a deployed backend:
 *  - /group-assets/* is served from groups/<UG_GROUP>/assets
 *  - /config.json falls back to groups/<UG_GROUP>/group.json (unless public/config.json exists)
 * Used by loyalty-card-app and loyalty-card-admin. Infrastructure for `vite dev` only.
 */
export function devGroup(appDir: string): Plugin {
  const group = process.env.UG_GROUP ?? 'example';
  const groupDir = resolve(appDir, '..', '..', 'groups', group);
  const types: Record<string, string> = { '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
  return {
    name: 'dev-group',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0]!;
        if (url.startsWith('/group-assets/')) {
          const file = normalize(join(groupDir, 'assets', decodeURIComponent(url.slice('/group-assets/'.length))));
          if (!file.startsWith(join(groupDir, 'assets')) || !existsSync(file)) return next();
          res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
          return res.end(readFileSync(file));
        }
        if (url === '/config.json' && !existsSync(resolve(appDir, 'public', 'config.json'))) {
          const { aws: _aws, ...publicGroup } = JSON.parse(readFileSync(join(groupDir, 'group.json'), 'utf8'));
          res.setHeader('content-type', 'application/json');
          return res.end(
            JSON.stringify({ region: 'eu-west-1', apiUrl: '', userPoolId: 'eu-west-1_demo', userPoolClientId: 'demo', group: publicGroup }),
          );
        }
        next();
      });
    },
  };
}

