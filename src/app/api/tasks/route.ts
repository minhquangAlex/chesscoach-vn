import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const singleTaskSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().min(2).max(600),
  drillText: z.string().trim().min(2).max(400),
  category: z.string().trim().min(1).max(80).default("Lộ trình cá nhân"),
  eloTierKey: z.string().trim().min(1).max(40).default("developing"),
});

const createTasksSchema = z.union([
  z.object({ tasks: z.array(singleTaskSchema).min(1).max(10) }),
  singleTaskSchema,
]);

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Bạn chưa đăng nhập." }, { status: 401 });
  }

  try {
    const tasks = await prisma.trainingTask.findMany({
      where: { userId: user.id },
      orderBy: [{ isCompleted: "asc" }, { createdAt: "desc" }],
      take: 50,
    });
    return NextResponse.json({ tasks });
  } catch (err) {
    console.error("[tasks GET]", err);
    return NextResponse.json(
      { error: "Không thể tải danh sách nhiệm vụ." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập để lưu nhiệm vụ luyện tập." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const parsed = createTasksSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
        { status: 400 }
      );
    }

    const items = "tasks" in parsed.data ? parsed.data.tasks : [parsed.data];

    // Avoid inserting exact duplicate active titles
    const existing = await prisma.trainingTask.findMany({
      where: { userId: user.id, isCompleted: false },
      select: { title: true },
    });
    const existingTitles = new Set(existing.map((e) => e.title.toLowerCase()));
    const toInsert = items.filter(
      (item) => !existingTitles.has(item.title.toLowerCase())
    );

    if (toInsert.length === 0) {
      return NextResponse.json({
        createdCount: 0,
        message: "Các nhiệm vụ này đã có sẵn trong bảng học tập của bạn.",
      });
    }

    const result = await prisma.trainingTask.createMany({
      data: toInsert.map((item) => ({
        userId: user.id,
        title: item.title,
        description: item.description,
        drillText: item.drillText,
        category: item.category,
        eloTierKey: item.eloTierKey,
      })),
    });

    const tasks = await prisma.trainingTask.findMany({
      where: { userId: user.id },
      orderBy: [{ isCompleted: "asc" }, { createdAt: "desc" }],
      take: 50,
    });

    return NextResponse.json(
      { createdCount: result.count, tasks },
      { status: 201 }
    );
  } catch (err) {
    console.error("[tasks POST]", err);
    return NextResponse.json(
      { error: "Không thể lưu nhiệm vụ lúc này." },
      { status: 500 }
    );
  }
}
