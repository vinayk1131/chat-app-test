import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const SCRYPT_N = 32_768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEY_LENGTH = 64;

async function derivePasswordKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      SCRYPT_KEY_LENGTH,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: 64 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derivePasswordKey(password, salt);
  return `$scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, encoded: string | null): Promise<boolean> {
  let salt = Buffer.alloc(16, 0x5a);
  let expected = Buffer.alloc(SCRYPT_KEY_LENGTH);
  let hasStoredHash = false;

  if (encoded) {
    const parts = encoded.split('$');
    if (
      parts.length === 7 &&
      parts[0] === '' &&
      parts[1] === 'scrypt' &&
      parts[2] === String(SCRYPT_N) &&
      parts[3] === String(SCRYPT_R) &&
      parts[4] === String(SCRYPT_P)
    ) {
      const parsedSalt = Buffer.from(parts[5]!, 'base64');
      const parsedHash = Buffer.from(parts[6]!, 'base64');
      if (parsedSalt.length === 16 && parsedHash.length === SCRYPT_KEY_LENGTH) {
        salt = parsedSalt;
        expected = parsedHash;
        hasStoredHash = true;
      }
    }
  }

  const actual = await derivePasswordKey(password, salt);
  return hasStoredHash && timingSafeEqual(actual, expected);
}
