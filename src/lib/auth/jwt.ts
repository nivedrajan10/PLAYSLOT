import { SignJWT, jwtVerify } from "jose";

export type UserRole = "USER" | "VENUE_ADMIN" | "SUPER_ADMIN";

export interface SessionPayload {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
  status: string;
}

export const SESSION_COOKIE_NAME = "playslot_session";

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ?? "playslot-fallback-dev-secret-change-me-32chars";
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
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
    };
  } catch {
    return null;
  }
}
