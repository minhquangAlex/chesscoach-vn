import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  createSessionToken,
  hashPassword,
  setSessionCookie,
} from "@/lib/auth";
import { registerSchema } from "@/lib/validation";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`register:${ip}`, 8, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Bạn gửi yêu cầu đăng ký quá nhanh. Vui lòng chờ ${rl.retryAfterSec} giây.`,
      },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message || "Thông tin đăng ký không hợp lệ.";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const { name, email, password, chessComUsername } = parsed.data;
    const cleanChessUser = chessComUsername?.trim() || null;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "Email này đã được đăng ký. Vui lòng đăng nhập." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        chessComUsername: cleanChessUser,
        ...(cleanChessUser
          ? {
              linkedAccounts: {
                create: {
                  platform: "chesscom",
                  username: cleanChessUser,
                },
              },
            }
          : {}),
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        chessComUsername: true,
        targetElo: true,
        createdAt: true,
      },
    });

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

    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    console.error("[auth/register]", err);
    return NextResponse.json(
      {
        error:
          "Không thể đăng ký lúc này. Vui lòng kiểm tra kết nối PostgreSQL (DATABASE_URL).",
      },
      { status: 500 }
    );
  }
}
