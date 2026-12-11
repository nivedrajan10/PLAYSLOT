import { NextResponse } from "next/server";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";

/**
 * SMS OTP requires an external SMS provider; disabled by default so users must
 * register and sign in with verified Email + Password credentials.
 */
export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  return NextResponse.json(
    { error: "SMS OTP is not enabled. Please sign in using your email and password." },
    { status: 503 }
  );
}
