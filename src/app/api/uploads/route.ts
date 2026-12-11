import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};
const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { error } = await requireRole(["VENUE_ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No image file provided" }, { status: 400 });
    }

    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported file type. Use JPEG, PNG, or WebP." },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Image exceeds 4MB limit" },
        { status: 400 }
      );
    }

    const fileName = `venues/${crypto.randomUUID()}${ext}`;

    if (process.env.BLOB_READ_WRITE_TOKEN) {
      const blob = await put(fileName, file, { access: "public" });
      return NextResponse.json({ url: blob.url }, { status: 201 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const localName = `${crypto.randomUUID()}${ext}`;
    const uploadDir = path.join(process.cwd(), "public", "uploads");
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.writeFile(path.join(uploadDir, localName), buffer);

    return NextResponse.json({ url: `/uploads/${localName}` }, { status: 201 });
  } catch (err) {
    console.error("Upload error:", err);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
