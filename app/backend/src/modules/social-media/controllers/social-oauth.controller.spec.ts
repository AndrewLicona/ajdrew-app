import type { Request, Response } from 'express';
import { SocialOAuthController } from './social-oauth.controller';
import { sealCredential } from '../services/social-credentials';
import { SocialOAuthService, SocialProvider } from '../services/social-oauth.service';

describe('Social OAuth', () => {
  const state = 'a'.repeat(64);
  const stateCookie = 'ajdrew_oauth_facebook_admin';
  const pendingCookie = 'ajdrew_facebook_pending';
  let oldKey: string | undefined;
  let oldFrontend: string | undefined;
  let provider: {
    exchangeFacebookCode: jest.Mock;
    facebookPages: jest.Mock;
    connectFacebook: jest.Mock;
  };
  let controller: SocialOAuthController;

  beforeEach(() => {
    oldKey = process.env.SOCIAL_CREDENTIALS_KEY;
    oldFrontend = process.env.FRONTEND_URL;
    process.env.SOCIAL_CREDENTIALS_KEY = '9'.repeat(64);
    process.env.FRONTEND_URL = 'https://ajdrew.example';
    provider = {
      exchangeFacebookCode: jest.fn().mockResolvedValue('private-user-token'),
      facebookPages: jest.fn().mockResolvedValue([
        { id: '1', name: 'Primera página', access_token: 'private-page-token' },
        { id: '2', name: 'Segunda página', access_token: 'other-page-token' },
      ]),
      connectFacebook: jest.fn(),
    };
    controller = new SocialOAuthController(provider as unknown as SocialOAuthService);
  });

  afterEach(() => {
    if (oldKey === undefined) delete process.env.SOCIAL_CREDENTIALS_KEY;
    else process.env.SOCIAL_CREDENTIALS_KEY = oldKey;
    if (oldFrontend === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = oldFrontend;
  });

  function response() {
    return { cookie: jest.fn(), clearCookie: jest.fn(), set: jest.fn(), redirect: jest.fn() };
  }

  function request(cookies: Record<string, string>, query: Record<string, string> = {}) {
    return { cookies, query, user: { id: 'admin' } } as unknown as Request & { user: { id: string } };
  }

  it('ignores a callback that does not match the authorization started in the browser', async () => {
    const res = response();
    await controller.callback(SocialProvider.Facebook, request({ [stateCookie]: state }, {
      code: 'test-code', state: 'b'.repeat(64),
    }), res as unknown as Response);
    expect(provider.exchangeFacebookCode).not.toHaveBeenCalled();
    expect(res.redirect).toHaveBeenCalledWith('https://ajdrew.example/admin/facebook?oauth=error');
  });

  it('asks which page to use and exposes only the authorized page names and IDs', async () => {
    const res = response();
    await controller.callback(SocialProvider.Facebook, request({ [stateCookie]: state }, {
      code: 'test-code', state,
    }), res as unknown as Response);
    expect(provider.connectFacebook).not.toHaveBeenCalled();
    expect(res.redirect).toHaveBeenCalledWith('https://ajdrew.example/admin/facebook?oauth=choose');
    const [, encrypted, options] = res.cookie.mock.calls[0];
    expect(encrypted).not.toContain('private-user-token');
    expect(options.httpOnly).toBe(true);
    expect(await controller.pages(request({ [pendingCookie]: encrypted }))).toEqual([
      { id: '1', name: 'Primera página' }, { id: '2', name: 'Segunda página' },
    ]);
    await expect(controller.select('999', request({ [pendingCookie]: encrypted }), res as unknown as Response)).rejects.toThrow();
    expect(provider.connectFacebook).not.toHaveBeenCalled();
  });

  it('rejects an expired choice', async () => {
    const encrypted = sealCredential(JSON.stringify({ token: 'private', owner: 'admin', expiresAt: Date.now() - 1000 }));
    await expect(controller.pages(request({ [pendingCookie]: encrypted }))).rejects.toThrow('La autorización venció');
    expect(provider.facebookPages).not.toHaveBeenCalled();
  });
});
