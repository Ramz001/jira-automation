import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const IV_BYTES = 12;
const TAG_BYTES = 16;

/** Derives a 32-byte AES key from any secret string. */
function key(secret: string): Buffer {
  return createHash("sha256").update(secret).digest();
}

/**
 * Encrypts bytes with AES-256-GCM.
 * @param data Bytes to encrypt.
 * @param secret Key material.
 * @returns A base64url token that holds the IV, the auth tag, and the ciphertext.
 */
export function sealBytes(data: Buffer, secret: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key(secret), iv);
  const ciphertext = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url");
}

/**
 * Encrypts a string with AES-256-GCM.
 * @param plain Text to encrypt.
 * @param secret Key material.
 * @returns A base64url token.
 */
export function seal(plain: string, secret: string): string {
  return sealBytes(Buffer.from(plain, "utf8"), secret);
}

/**
 * Decrypts a token made by {@link seal} or {@link sealBytes}.
 * @param token Base64url token.
 * @param secret Key material.
 * @returns The plain bytes, or null when the token is invalid or the secret is wrong.
 */
export function unsealBytes(token: string, secret: string): Buffer | null {
  try {
    const raw = Buffer.from(token, "base64url");
    if (raw.length <= IV_BYTES + TAG_BYTES) return null;

    const iv = raw.subarray(0, IV_BYTES);
    const tag = raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
    const ciphertext = raw.subarray(IV_BYTES + TAG_BYTES);

    const decipher = createDecipheriv("aes-256-gcm", key(secret), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    return null;
  }
}

/**
 * Decrypts a token made by {@link seal}.
 * @param token Base64url token.
 * @param secret Key material.
 * @returns The plain text, or null when the token is invalid or the secret is wrong.
 */
export function unseal(token: string, secret: string): string | null {
  return unsealBytes(token, secret)?.toString("utf8") ?? null;
}
