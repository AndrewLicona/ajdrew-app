import { discordWebhook } from './admin-discord.controller';

describe('discordWebhook', () => {
  const saved = 'https://discord.com/api/webhooks/123456/abc_DEF-1';

  it.each([
    saved,
    `  ${saved}\n`,
    `${saved}?wait=true`,
    'https://ptb.discord.com/api/webhooks/123456/abc_DEF-1',
    'https://canary.discord.com/api/v10/webhooks/123456/abc_DEF-1',
    'https://discordapp.com/api/webhooks/123456/abc_DEF-1/',
  ])('accepts the URL as Discord gives it: %s', url => {
    expect(discordWebhook(url)).toBe(saved);
  });

  it.each([
    undefined,
    'https://discord.gg/abc',
    'http://discord.com/api/webhooks/123456/abc',
    'https://discord.com.example.test/api/webhooks/123456/abc',
    'https://discord.com@example.test/api/webhooks/123456/abc',
  ])('rejects anything else: %s', url => {
    expect(() => discordWebhook(url)).toThrow('Usa la URL del webhook de Discord');
  });
});
