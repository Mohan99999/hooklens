import { createHash, randomBytes } from "node:crypto";
import { sign } from "hono/jwt";

export const ACCESS_TTL_SECONDS = 15 * 60;
export const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;

/** Signed, not encrypted: anyone holding it can read the payload, so it carries only the user id. */
export function createAccessToken(userId: string, secret: string) {
  const now = Math.floor(Date.now() / 1000);
  return sign({ sub: userId, iat: now, exp: now + ACCESS_TTL_SECONDS }, secret, "HS256");
}

/** Random value for the browser; only its hash is stored, so a database leak yields no usable token. */
export function createRefreshToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashToken(token) };
}

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
