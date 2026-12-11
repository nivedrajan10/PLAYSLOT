import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  REMEMBER_ME_MAX_AGE_SEC,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
  type UserRole,
} from "@/lib/auth/jwt";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  city: string | null;
  avatarUrl: string | null;
  role: UserRole;
  status: string;
}

export async function getSessionUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      email: true,
      name: true,
      phone: true,
      city: true,
      avatarUrl: true,
      roleName: true,
      status: true,
    },
  });

  if (!user || user.status !== "ACTIVE") {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    city: user.city,
    avatarUrl: user.avatarUrl,
    role: user.roleName as UserRole,
    status: user.status,
  };
}

export async function requireRole(
  allowedRoles: UserRole[]
): Promise<
  | { user: AuthenticatedUser; error: null }
  | { user: null; error: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }
  if (!allowedRoles.includes(user.role)) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Forbidden: insufficient role permissions" },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}

export async function attachSessionCookie(
  response: NextResponse,
  payload: SessionPayload,
  options?: { rememberMe?: boolean }
): Promise<NextResponse> {
  const rememberMe = options?.rememberMe ?? payload.rememberMe ?? true;
  const token = await signSessionToken({ ...payload, rememberMe }, { rememberMe });
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(rememberMe ? { maxAge: REMEMBER_ME_MAX_AGE_SEC } : {}),
  });
  return response;
}

export function clearSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
