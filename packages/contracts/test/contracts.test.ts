import { describe, expect, it } from 'vitest';
import { param, paramName } from '../src/index.js';

describe('parameter names', () => {
  it('follow /ug-platform/<group>/<service>/<key>', () => {
    expect(param('malaga', 'passport-api', 'url')).toBe('/ug-platform/malaga/passport-api/url');
    expect(param('example', 'passport-identity', 'webClientId')).toBe('/ug-platform/example/passport-identity/web-client-id');
  });
  it('reject odd group ids', () => {
    expect(() => paramName('Málaga', 'website', 'url')).toThrow();
    expect(() => paramName('a/b', 'website', 'url')).toThrow();
  });
});
