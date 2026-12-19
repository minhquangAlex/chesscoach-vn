import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  createSessionToken,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { loginSchema } from "@/lib/validation";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`login:${ip}`, 12, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Bạn thử đăng nhập quá nhiều lần. Vui lòng chờ ${rl.retryAfterSec} giây.`,
      },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message || "Thông tin đăng nhập không hợp lệ.";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const { email, password } = parsed.data;
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      return NextResponse.json(
        { error: "Email hoặc mật khẩu không chính xác." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Email hoặc mật khẩu không chính xác." },
        { status: 401 }
      );
    }

    const { token, jti, expiresAt } = await createSessionToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    await prisma.session.create({
      data: {
        token: jti,
        userId: user.id,
        expiresAt,
      },
    });

    await setSessionCookie(token, expiresAt);

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        chessComUsername: user.chessComUsername,
        lichessUsername: user.lichessUsername,
        targetElo: user.targetElo,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    console.error("[auth/login]", err);
    return NextResponse.json(
      {
        error:
          "Không thể đăng nhập lúc này. Vui lòng kiểm tra kết nối PostgreSQL (DATABASE_URL).",
      },
      { status: 500 }
    );
  }
}
