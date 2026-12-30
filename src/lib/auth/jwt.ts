import { SignJWT, jwtVerify } from "jose";

export type UserRole = "USER" | "VENUE_ADMIN" | "SUPER_ADMIN";

export const REMEMBER_ME_DAYS = 30;
export const REMEMBER_ME_MAX_AGE_SEC = 60 * 60 * 24 * REMEMBER_ME_DAYS;
export const SESSION_LONG_EXPIRATION = "30d";
export const SESSION_SHORT_EXPIRATION = "24h";
export const GOOGLE_OAUTH_COOKIE_NAME = "playslot_google_oauth";
export const GOOGLE_OAUTH_MAX_AGE_SEC = 60 * 10;

export interface SessionPayload {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
  status: string;
  rememberMe?: boolean;
}

export interface GoogleOAuthStatePayload {
  state: string;
  rememberMe: boolean;
  next: string;
  portal: "USER" | "VENUE_ADMIN";
}

export const SESSION_COOKIE_NAME = "playslot_session";

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ?? "playslot-fallback-dev-secret-change-me-32chars";
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(
  payload: SessionPayload,
  options?: { rememberMe?: boolean }
): Promise<string> {
  const rememberMe = options?.rememberMe ?? payload.rememberMe ?? true;
  return new SignJWT({ ...payload, rememberMe })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(
      rememberMe ? SESSION_LONG_EXPIRATION : SESSION_SHORT_EXPIRATION
    )
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
      payload.purpose !== undefined ||
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.role !== "string"
    ) {
      return null;
    }
    return {
      sub: payload.sub,
      email: payload.email,
      name: typeof payload.name === "string" ? payload.name : "",
      role: payload.role as UserRole,
      status: typeof payload.status === "string" ? payload.status : "ACTIVE",
      rememberMe:
        typeof payload.rememberMe === "boolean" ? payload.rememberMe : true,
    };
  } catch {
    return null;
  }
}

export interface PasswordResetTokenPayload {
  sub: string;
  otpId: string;
  email: string;
}

export async function signPasswordResetToken(
  payload: PasswordResetTokenPayload
): Promise<string> {
  return new SignJWT({ ...payload, purpose: "password_reset" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(getJwtSecret());
}

export async function verifyPasswordResetToken(
  token: string
): Promise<PasswordResetTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
      payload.purpose !== "password_reset" ||
      typeof payload.sub !== "string" ||
      typeof payload.otpId !== "string" ||
      typeof payload.email !== "string"
    ) {
      return null;
    }
    return {
      sub: payload.sub,
      otpId: payload.otpId,
      email: payload.email,
    };
  } catch {
    return null;
  }
}

export async function signGoogleOAuthState(
  payload: GoogleOAuthStatePayload
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(getJwtSecret());
}

export async function verifyGoogleOAuthState(
  token: string
): Promise<GoogleOAuthStatePayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
      typeof payload.state !== "string" ||
      typeof payload.next !== "string" ||
      (payload.portal !== "USER" && payload.portal !== "VENUE_ADMIN")
    ) {
      return null;
    }
    return {
      state: payload.state,
      rememberMe:
        typeof payload.rememberMe === "boolean" ? payload.rememberMe : true,
      next: payload.next,
      portal: payload.portal,
    };
  } catch {
    return null;
  }
}
