import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { profileUpdateSchema } from "@/lib/validation";

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Bạn chưa đăng nhập." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = profileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message || "Thông tin cập nhật không hợp lệ.",
        },
        { status: 400 }
      );
    }

    const { name, chessComUsername, lichessUsername, targetElo } = parsed.data;
    const cleanChessUser =
      chessComUsername === undefined
        ? undefined
        : chessComUsername.trim() || null;
    const cleanLichessUser =
      lichessUsername === undefined
        ? undefined
        : lichessUsername.trim() || null;

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(cleanChessUser !== undefined
          ? { chessComUsername: cleanChessUser }
          : {}),
        ...(cleanLichessUser !== undefined
          ? { lichessUsername: cleanLichessUser }
          : {}),
        ...(targetElo !== undefined ? { targetElo } : {}),
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        chessComUsername: true,
        lichessUsername: true,
        targetElo: true,
        createdAt: true,
      },
    });

    if (cleanChessUser) {
      await prisma.linkedAccount.upsert({
        where: {
          userId_platform_username: {
            userId: user.id,
            platform: "chesscom",
            username: cleanChessUser,
          },
        },
        update: { lastSyncedAt: new Date() },
        create: {
          userId: user.id,
          platform: "chesscom",
          username: cleanChessUser,
          lastSyncedAt: new Date(),
        },
      });
    }

    if (cleanLichessUser) {
      await prisma.linkedAccount.upsert({
        where: {
          userId_platform_username: {
            userId: user.id,
            platform: "lichess",
            username: cleanLichessUser,
          },
        },
        update: { lastSyncedAt: new Date() },
        create: {
          userId: user.id,
          platform: "lichess",
          username: cleanLichessUser,
          lastSyncedAt: new Date(),
        },
      });
    }

    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("[profile PATCH]", err);
    return NextResponse.json(
      { error: "Không thể cập nhật hồ sơ lúc này." },
      { status: 500 }
    );
  }
}
