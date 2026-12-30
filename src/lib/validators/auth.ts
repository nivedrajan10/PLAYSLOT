import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").transform((v) => v.toLowerCase()),
  password: z.string().min(6, "Password must be at least 6 characters"),
  portal: z.enum(["USER", "VENUE_ADMIN", "SUPER_ADMIN"]),
  rememberMe: z.boolean().optional().default(true),
});

export const signupSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Enter a valid email address").transform((v) => v.toLowerCase()),
  phone: z
    .string()
    .regex(/^[0-9+\-\s]{8,15}$/, "Enter a valid phone number")
    .optional()
    .or(z.literal("")),
  city: z.string().max(60).optional(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  portal: z.enum(["USER"]).default("USER"),
  rememberMe: z.boolean().optional().default(true),
});

export const otpRequestSchema = z.object({
  phone: z.string().regex(/^[0-9+\-\s]{8,15}$/, "Enter a valid phone number"),
});

export const otpVerifySchema = z.object({
  phone: z.string().regex(/^[0-9+\-\s]{8,15}$/, "Enter a valid phone number"),
  code: z.string().length(6, "Enter the 6-digit OTP"),
  name: z.string().min(2).max(80).optional(),
});

export const googleDevLoginSchema = z.object({
  email: z.string().email().transform((v) => v.toLowerCase().trim()),
  name: z.string().min(2).max(80).optional(),
});

export const forgotPasswordRequestSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .transform((v) => v.toLowerCase()),
});

export const forgotPasswordVerifySchema = z.object({
  email: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .transform((v) => v.toLowerCase()),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code"),
});

export const resetPasswordSchema = z.object({
  resetToken: z.string().min(10, "Verification session expired. Please try again."),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(100, "Password is too long"),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().optional().default(""),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(100, "Password is too long"),
});
