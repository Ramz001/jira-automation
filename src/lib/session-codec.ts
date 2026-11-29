import { deflateSync, inflateSync } from "node:zlib";
import { sealBytes, unsealBytes } from "./seal.ts";

/**
 * Packs a session into one compressed, encrypted cookie value.
 * @param session Session to pack.
 * @param secret Cookie key material.
 * @returns A base64url token; deflating first keeps the size flat as sites are added.
 */
export function packSession(session: unknown, secret: string): string {
  return sealBytes(deflateSync(Buffer.from(JSON.stringify(session), "utf8")), secret);
}

/**
 * Unpacks a cookie value made by {@link packSession}.
 * @param token Base64url token.
 * @param secret Cookie key material.
 * @returns The parsed session, or null when the token is unusable.
 */
export function unpackSession<T>(token: string, secret: string): T | null {
  const bytes = unsealBytes(token, secret);
  if (!bytes) return null;

  try {
    // Cookies written before compression start with `{`, so keep them readable.
    const json = bytes.subarray(0, 1).toString("utf8") === "{" ? bytes : inflateSync(bytes);
    return JSON.parse(json.toString("utf8")) as T;
  } catch {
    return null;
  }
}
