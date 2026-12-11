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
}) {
  const from = process.env.EMAIL_FROM || "PlaySlot <noreply@playslot.local>";
  let provider = "DEV_INBOX";

  try {
    if (process.env.RESEND_API_KEY) {
      provider = "RESEND";
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: params.to,
          subject: params.subject,
          html: params.html,
        }),
      });
    } else if (process.env.SMTP_HOST && process.env.SMTP_USER) {
      provider = "SMTP";
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
      await transporter.sendMail({
        from,
        to: params.to,
        subject: params.subject,
        html: params.html,
      });
    }
  } catch (err) {
    console.error("Email send fallback to log:", err);
  }

  await prisma.emailLog.create({
    data: {
      toEmail: params.to,
      subject: params.subject,
      htmlBody: params.html,
      provider,
      status: "SENT",
    },
  });
}
