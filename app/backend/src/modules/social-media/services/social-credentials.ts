import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const PREFIX = 'ajdrew:v1:';

function encryptionKey() {
  const value = process.env.SOCIAL_CREDENTIALS_KEY;
  if (!value) return;
  if (!/^[\da-f]{64}$/i.test(value)) throw new Error('SOCIAL_CREDENTIALS_KEY debe tener 64 caracteres hexadecimales');
  return Buffer.from(value, 'hex');
}

export function sealCredential(value: string) {
  const key = encryptionKey();
  if (!key) return value;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return PREFIX + [iv, cipher.getAuthTag(), encrypted].map(part => part.toString('base64url')).join('.');
}

export function readCredential(value: string) {
  if (!value.startsWith(PREFIX)) return value;
  const key = encryptionKey();
  if (!key) throw new Error('Falta SOCIAL_CREDENTIALS_KEY para recuperar las conexiones');
  const [iv, tag, encrypted] = value.slice(PREFIX.length).split('.').map(part => Buffer.from(part, 'base64url'));
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}
