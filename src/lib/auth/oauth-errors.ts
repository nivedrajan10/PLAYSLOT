const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  google_not_configured:
    "Google Sign-In is waiting for GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel environment settings.",
  google_cancelled: "Google sign-in was cancelled.",
  google_state_invalid: "Your Google sign-in session expired. Please try again.",
  google_unverified: "Your Google email address must be verified before signing in.",
  google_auth_failed: "Google authentication could not be completed. Please try again.",
  not_admin: "This Google email does not have Venue Admin access.",
  super_admin_password_only:
    "Super Admin accounts must sign in with email and password at /super-admin/login.",
  pending_approval: "Your Venue Admin account is awaiting approval.",
  account_inactive: "This account is currently suspended or inactive.",
};

export function getOAuthErrorMessage(code: string | null): string | null {
  if (!code) return null;
  return OAUTH_ERROR_MESSAGES[code] ?? "Authentication failed. Please try again.";
}
