/**
 * Options shared by the session and settings cookies.
 * In production the cookies are HTTPS only, which also works on `localhost`
 * because browsers treat it as a secure origin.
 * @param maxAge Lifetime in seconds.
 * @returns Cookie options for `cookies().set`.
 */
export function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}
