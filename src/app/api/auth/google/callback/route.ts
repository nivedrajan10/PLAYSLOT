import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit";
import {
  GOOGLE_OAUTH_COOKIE_NAME,
  verifyGoogleOAuthState,
  type UserRole,
} from "@/lib/auth/jwt";
import {
  getGoogleOAuthConfig,
  getRequestOrigin,
  sanitizeNextPath,
} from "@/lib/auth/oauth";
import { getClientIp } from "@/lib/auth/rate-limit";
import { attachSessionCookie } from "@/lib/auth/session";

interface GoogleTokenResponse {
  access_token?: string;
  id_token?: string;
  error?: string;
}

interface GoogleUserInfo {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

function redirectWithError(
  origin: string,
  loginPath: string,
  errorCode: string
): NextResponse {
  const errUrl = new URL(loginPath, origin);
  errUrl.searchParams.set("error", errorCode);
  const response = NextResponse.redirect(errUrl);
  response.cookies.set(GOOGLE_OAUTH_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}

export async function GET(request: Request) {
  const origin = getRequestOrigin(request);
  const url = new URL(request.url);
  const cookieStore = await cookies();
  const stateCookie = cookieStore.get(GOOGLE_OAUTH_COOKIE_NAME)?.value;
  const oauthState = stateCookie
    ? await verifyGoogleOAuthState(stateCookie)
    : null;

  const loginPath =
    oauthState?.portal === "VENUE_ADMIN" ? "/admin/login" : "/login";

  const googleError = url.searchParams.get("error");
  if (googleError) {
    return redirectWithError(origin, loginPath, "google_cancelled");
  }

  const code = url.searchParams.get("code");
  const returnedState = url.searchParams.get("state");
  if (!oauthState || !code || !returnedState || returnedState !== oauthState.state) {
    return redirectWithError(origin, loginPath, "google_state_invalid");
  }

  const config = getGoogleOAuthConfig();
  if (!config) {
    return redirectWithError(origin, loginPath, "google_not_configured");
  }

  try {
    const redirectUri = `${origin}/api/auth/google/callback`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    const tokenData = (await tokenRes.json()) as GoogleTokenResponse;
    if (!tokenRes.ok || !tokenData.access_token) {
      return redirectWithError(origin, loginPath, "google_auth_failed");
    }

    const userInfoRes = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      }
    );
    const profile = (await userInfoRes.json()) as GoogleUserInfo;
    if (!userInfoRes.ok || !profile.email || !profile.sub) {
      return redirectWithError(origin, loginPath, "google_auth_failed");
    }

    if (!profile.email_verified) {
      return redirectWithError(origin, loginPath, "google_unverified");
    }

    const email = profile.email.toLowerCase().trim();
    const ip = getClientIp(request);

    let user = await prisma.user.findFirst({
      where: {
        OR: [{ googleId: profile.sub }, { email }],
      },
    });

    let auditAction = "USER_GOOGLE_LOGIN";

    if (user) {
      if (user.roleName === "SUPER_ADMIN") {
        return redirectWithError(origin, "/login", "super_admin_password_only");
      }

      if (oauthState.portal === "VENUE_ADMIN" && user.roleName !== "VENUE_ADMIN") {
        return redirectWithError(origin, "/admin/login", "not_admin");
      }

      if (user.status === "PENDING_APPROVAL") {
        return redirectWithError(origin, loginPath, "pending_approval");
      }

      if (user.status !== "ACTIVE") {
        return redirectWithError(origin, loginPath, "account_inactive");
      }

      if (!user.googleId || (!user.avatarUrl && profile.picture)) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: {
            googleId: user.googleId ?? profile.sub,
            avatarUrl: user.avatarUrl ?? profile.picture ?? null,
          },
        });
      }
    } else {
      if (oauthState.portal === "VENUE_ADMIN") {
        return redirectWithError(origin, "/admin/login", "not_admin");
      }

      const configuredAdminEmail = process.env.ADMIN_EMAIL?.toLowerCase().trim();
      const configuredSuperEmail = process.env.SUPER_ADMIN_EMAIL?.toLowerCase().trim();
      if (configuredSuperEmail && email === configuredSuperEmail) {
        return redirectWithError(origin, "/login", "super_admin_password_only");
      }

      const roleName: UserRole =
        configuredAdminEmail && email === configuredAdminEmail
          ? "VENUE_ADMIN"
          : "USER";

      const role = await prisma.role.upsert({
        where: { name: roleName },
        update: {},
        create: {
          name: roleName,
          description:
            roleName === "VENUE_ADMIN"
              ? "Authorized Venue Admin"
              : "Player",
        },
      });

      user = await prisma.user.create({
        data: {
          email,
          name: profile.name?.trim() || email.split("@")[0] || "PlaySlot User",
          googleId: profile.sub,
          avatarUrl: profile.picture ?? null,
          roleId: role.id,
          roleName,
          status: "ACTIVE",
        },
      });
      auditAction = "USER_GOOGLE_SIGNUP";
    }

    await writeAuditLog({
      actorId: user.id,
      actorRole: user.roleName,
      action: auditAction,
      entityType: "User",
      entityId: user.id,
      metadata: {
        portal: oauthState.portal,
        rememberMe: oauthState.rememberMe,
      },
      ipAddress: ip,
    });

    const destination =
      user.roleName === "VENUE_ADMIN"
        ? "/admin/dashboard"
        : sanitizeNextPath(oauthState.next);

    const response = NextResponse.redirect(new URL(destination, origin));
    response.cookies.set(GOOGLE_OAUTH_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });

    return attachSessionCookie(
      response,
      {
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.roleName as UserRole,
        status: user.status,
      },
      { rememberMe: oauthState.rememberMe }
    );
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    return redirectWithError(origin, loginPath, "google_auth_failed");
  }
}
