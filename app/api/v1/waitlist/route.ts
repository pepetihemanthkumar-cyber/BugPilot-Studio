import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { waitlistSchema } from "@/lib/validators/waitlist";

export async function POST(request: Request): Promise<NextResponse> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = waitlistSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message ?? "Please enter a valid email address.",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  const { email, source } = parsed.data;

  try {
    const existing = await prisma.waitlistEntry.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      return NextResponse.json(
        { error: "This email is already on the beta waitlist." },
        { status: 409 },
      );
    }

    const entry = await prisma.waitlistEntry.create({
      data: {
        email,
        source: source ?? "landing_hero",
      },
      select: {
        id: true,
        email: true,
        source: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ entry }, { status: 201 });
  } catch (error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "This email is already on the beta waitlist." },
        { status: 409 },
      );
    }

    console.error("Waitlist capture error:", error);
    return NextResponse.json(
      { error: "Unable to join the waitlist right now." },
      { status: 500 },
    );
  }
}
