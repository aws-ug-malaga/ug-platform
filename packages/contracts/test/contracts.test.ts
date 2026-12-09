import { describe, expect, it } from 'vitest';
import { param, paramName } from '../src/index.js';

describe('parameter names', () => {
  it('follow /ug-platform/<group>/<service>/<key>', () => {
    expect(param('malaga', 'loyalty-card-api', 'url')).toBe('/ug-platform/malaga/loyalty-card-api/url');
    expect(param('example', 'loyalty-card-identity', 'webClientId')).toBe('/ug-platform/example/loyalty-card-identity/web-client-id');
  });
  it('reject odd group ids', () => {
    expect(() => paramName('Málaga', 'website', 'url')).toThrow();
    expect(() => paramName('a/b', 'website', 'url')).toThrow();
  });
});
