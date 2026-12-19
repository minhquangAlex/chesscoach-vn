import { NextResponse } from "next/server";
import { clearSessionCookie, getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST() {
  try {
    const session = await getCurrentSession();
    if (session) {
      await prisma.session
        .deleteMany({ where: { token: session.jti } })
        .catch(() => {});
    }
    await clearSessionCookie();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[auth/logout]", err);
    await clearSessionCookie();
    return NextResponse.json({ ok: true });
  }
}
