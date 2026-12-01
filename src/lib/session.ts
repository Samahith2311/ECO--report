// Signed admin session cookie (a JWT signed with SESSION_SECRET). Used by proxy.ts,
// src/lib/auth.ts and the login action. No database access, so the proxy can use it.
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "eco_admin_session";
export const SESSION_HOURS = 8;

function key() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be set to at least 32 characters.");
  return new TextEncoder().encode(secret);
}

export function signSession(adminId: string) {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(adminId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(key());
}

// Admin id from a valid, unexpired cookie, or null. Never throws: a missing, forged or
// expired cookie (or a missing secret) all simply mean "not signed in".
export async function verifySession(token: string | undefined) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}
