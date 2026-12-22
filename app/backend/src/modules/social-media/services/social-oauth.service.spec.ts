import { PrismaService } from '../../../prisma/prisma.service';
import { SocialOAuthService, SocialProvider } from './social-oauth.service';

describe('SocialOAuthService setup', () => {
  const names = ['FRONTEND_URL', 'META_CLIENT_ID', 'META_CLIENT_SECRET', 'SOCIAL_CREDENTIALS_KEY'];
  const original = Object.fromEntries(names.map(name => [name, process.env[name]]));
  const service = new SocialOAuthService({} as PrismaService);

  beforeEach(() => {
    names.forEach(name => delete process.env[name]);
    process.env.FRONTEND_URL = 'https://ajdrew.example/';
  });

  afterAll(() => {
    for (const name of names) {
      if (original[name] === undefined) delete process.env[name];
      else process.env[name] = original[name];
    }
  });

  it('names what is missing and gives the exact redirect URL', () => {
    process.env.META_CLIENT_ID = '123';
    expect(service.setup(SocialProvider.Facebook)).toEqual({
      available: false,
      missing: ['META_CLIENT_SECRET', 'SOCIAL_CREDENTIALS_KEY'],
      redirectUri: 'https://ajdrew.example/api/admin/social/connect/facebook/callback',
    });
  });

  it('is available once everything is set and never exposes the values', () => {
    process.env.META_CLIENT_ID = '123';
    process.env.META_CLIENT_SECRET = 'secreto-de-meta';
    process.env.SOCIAL_CREDENTIALS_KEY = 'a'.repeat(64);
    const setup = service.setup(SocialProvider.Facebook);
    expect(setup).toMatchObject({ available: true, missing: [] });
    expect(JSON.stringify(setup)).not.toMatch(/secreto-de-meta|a{64}/);
    const url = new URL(service.authorizationUrl(SocialProvider.Facebook, 'estado'));
    expect(url.searchParams.get('redirect_uri')).toBe(setup.redirectUri);
  });
});
