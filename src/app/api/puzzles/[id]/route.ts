import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const patchPuzzleSchema = z.object({
  solved: z.boolean().optional(),
  incrementAttempt: z.boolean().optional(),
});

export async function PATCH(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Bạn chưa đăng nhập." }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const body = await request.json();
    const parsed = patchPuzzleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dữ liệu cập nhật không hợp lệ." },
        { status: 400 }
      );
    }

    const existing = await prisma.blunderPuzzle.findFirst({
      where: { id, userId: user.id },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Không tìm thấy bài tập." },
        { status: 404 }
      );
    }

    const updated = await prisma.blunderPuzzle.update({
      where: { id: existing.id },
      data: {
        ...(parsed.data.incrementAttempt
          ? { attempts: { increment: 1 } }
          : {}),
        ...(parsed.data.solved !== undefined
          ? {
              solved: parsed.data.solved,
              solvedAt: parsed.data.solved ? new Date() : null,
            }
          : {}),
      },
    });

    return NextResponse.json({ puzzle: updated });
  } catch (err) {
    console.error("[puzzles/[id] PATCH]", err);
    return NextResponse.json(
      { error: "Không thể cập nhật tiến độ bài tập." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Bạn chưa đăng nhập." }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const deleted = await prisma.blunderPuzzle.deleteMany({
      where: { id, userId: user.id },
    });
    if (deleted.count === 0) {
      return NextResponse.json(
        { error: "Không tìm thấy bài tập để xóa." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[puzzles/[id] DELETE]", err);
    return NextResponse.json(
      { error: "Không thể xóa bài tập." },
      { status: 500 }
    );
  }
}
