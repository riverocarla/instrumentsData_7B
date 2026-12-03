import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const SESSION_COOKIE = "instruments_admin_session";
const SESSION_DURATION_SECONDS = 8 * 60 * 60;

function getSessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET debe tener al menos 32 caracteres.");
  }
  return secret;
}

function signExpiration(expiration: string) {
  return createHmac("sha256", getSessionSecret()).update(expiration).digest("base64url");
}

export async function isAdminAuthenticated() {
  const session = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!session) return false;

  const [expiration, signature, extra] = session.split(".");
  if (!expiration || !signature || extra || !/^\d+$/.test(expiration)) return false;
  if (Number(expiration) <= Math.floor(Date.now() / 1000)) return false;

  try {
    const expected = signExpiration(expiration);
    if (signature.length !== expected.length) return false;
    return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  } catch {
    return false;
  }
}

export async function createAdminSession() {
  const expiration = String(Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS);
  (await cookies()).set(SESSION_COOKIE, `${expiration}.${signExpiration(expiration)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export async function clearAdminSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export function verifyAdminPassword(password: string) {
  const configuredPassword = process.env.ADMIN_PASSWORD;
  if (!configuredPassword || configuredPassword.length < 12) {
    throw new Error("ADMIN_PASSWORD debe tener al menos 12 caracteres.");
  }

  const attemptedHash = createHash("sha256").update(password).digest();
  const configuredHash = createHash("sha256").update(configuredPassword).digest();
  return timingSafeEqual(attemptedHash, configuredHash);
}
