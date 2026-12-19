import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Bạn chưa đăng nhập." }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const report = await prisma.analysisReport.findFirst({
      where: { id, userId: user.id },
    });
    if (!report) {
      return NextResponse.json(
        { error: "Không tìm thấy báo cáo." },
        { status: 404 }
      );
    }
    return NextResponse.json({ report });
  } catch (err) {
    console.error("[analyses/[id] GET]", err);
    return NextResponse.json(
      { error: "Lỗi tải báo cáo từ cơ sở dữ liệu." },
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
    const deleted = await prisma.analysisReport.deleteMany({
      where: { id, userId: user.id },
    });
    if (deleted.count === 0) {
      return NextResponse.json(
        { error: "Không tìm thấy báo cáo để xóa." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[analyses/[id] DELETE]", err);
    return NextResponse.json(
      { error: "Không thể xóa báo cáo lúc này." },
      { status: 500 }
    );
  }
}
