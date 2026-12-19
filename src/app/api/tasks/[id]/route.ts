import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const patchTaskSchema = z.object({
  isCompleted: z.boolean(),
});

export async function PATCH(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Bạn chưa đăng nhập." }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const body = await request.json();
    const parsed = patchTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dữ liệu cập nhật không hợp lệ." },
        { status: 400 }
      );
    }

    const updated = await prisma.trainingTask.updateMany({
      where: { id, userId: user.id },
      data: {
        isCompleted: parsed.data.isCompleted,
        completedAt: parsed.data.isCompleted ? new Date() : null,
      },
    });

    if (updated.count === 0) {
      return NextResponse.json(
        { error: "Không tìm thấy nhiệm vụ." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, isCompleted: parsed.data.isCompleted });
  } catch (err) {
    console.error("[tasks/[id] PATCH]", err);
    return NextResponse.json(
      { error: "Không thể cập nhật nhiệm vụ." },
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
    const deleted = await prisma.trainingTask.deleteMany({
      where: { id, userId: user.id },
    });
    if (deleted.count === 0) {
      return NextResponse.json(
        { error: "Không tìm thấy nhiệm vụ để xóa." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[tasks/[id] DELETE]", err);
    return NextResponse.json(
      { error: "Không thể xóa nhiệm vụ." },
      { status: 500 }
    );
  }
}
