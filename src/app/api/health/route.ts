import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const [sportsCount, venuesCount] = await Promise.all([
      prisma.sport.count({ where: { isActive: true } }),
      prisma.venue.count({ where: { status: "APPROVED" } }),
    ]);
    return NextResponse.json({
      status: "ok",
      sportsCount,
      venuesCount,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Healthcheck error:", err);
    return NextResponse.json({ status: "error" }, { status: 500 });
  }
}
