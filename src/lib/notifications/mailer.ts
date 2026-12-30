import nodemailer from "nodemailer";
import { prisma } from "@/lib/prisma";

interface SendNotificationParams {
  userId: string;
  email?: string | null;
  type: string;
  title: string;
  message: string;
  link?: string;
  emailSubject?: string;
  emailHtml?: string;
}

export function isEmailDeliveryConfigured(): boolean {
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  const hasSmtp = Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
  return hasResend || hasSmtp;
}

export async function dispatchNotification(params: SendNotificationParams) {
  const notification = await prisma.notification.create({
    data: {
      userId: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      link: params.link ?? null,
    },
  });

  if (params.email && params.emailSubject) {
    const html =
      params.emailHtml ??
      `<div style="font-family:sans-serif;padding:16px"><h2>${params.title}</h2><p>${params.message}</p></div>`;
    await sendEmail({
      to: params.email,
      subject: params.emailSubject,
      html,
    });
  }

  return notification;
}

export async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ delivered: boolean; provider: string; error?: string }> {
  const from = process.env.EMAIL_FROM || "PlaySlot <noreply@playslot.local>";
  let provider = "DEV_INBOX";
  let delivered = false;
  let deliveryError: string | undefined;

  try {
    const resendKey = process.env.RESEND_API_KEY?.trim();
    const smtpHost = process.env.SMTP_HOST?.trim();
    const smtpUser = process.env.SMTP_USER?.trim();
    const smtpPass = process.env.SMTP_PASS?.trim();

    if (resendKey) {
      provider = "RESEND";
      const resendFrom =
        !process.env.EMAIL_FROM || process.env.EMAIL_FROM.includes(".local")
          ? "PlaySlot <onboarding@resend.dev>"
          : from;
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: resendFrom,
          to: params.to,
          subject: params.subject,
          html: params.html,
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Resend API error (${res.status}): ${errText}`);
      }
      delivered = true;
    } else if (smtpHost && smtpUser && smtpPass) {
      provider = "SMTP";
      const port = Number(process.env.SMTP_PORT || 587);
      const smtpFrom =
        !process.env.EMAIL_FROM || process.env.EMAIL_FROM.includes(".local")
          ? `PlaySlot <${smtpUser}>`
          : from;
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port,
        secure: port === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });
      await transporter.sendMail({
        from: smtpFrom,
        to: params.to,
        subject: params.subject,
        html: params.html,
      });
      delivered = true;
    }
  } catch (err) {
    deliveryError = err instanceof Error ? err.message : "Email delivery failed";
    console.error("Email send fallback to log:", err);
  }

  await prisma.emailLog.create({
    data: {
      toEmail: params.to,
      subject: params.subject,
      htmlBody: params.html,
      provider,
      status: deliveryError ? "FAILED" : delivered ? "SENT" : "LOGGED_DEV",
    },
  });

  return { delivered, provider, error: deliveryError };
}
