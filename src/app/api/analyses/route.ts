import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { saveAnalysisSchema } from "@/lib/validation";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập để xem lịch sử phân tích." },
      { status: 401 }
    );
  }

  try {
    const reports = await prisma.analysisReport.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        platform: true,
        chessComUsername: true,
        timeClass: true,
        monthsCount: true,
        ratedOnly: true,
        representativeElo: true,
        eloTierKey: true,
        eloTierLabel: true,
        totalGames: true,
        winRate: true,
        avgAccuracy: true,
        archetypeTitle: true,
        summaryJson: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ reports });
  } catch (err) {
    console.error("[analyses GET]", err);
    return NextResponse.json(
      { error: "Không thể tải lịch sử phân tích từ cơ sở dữ liệu." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập để lưu báo cáo phân tích." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const parsed = saveAnalysisSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message || "Dữ liệu báo cáo không hợp lệ.",
        },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const report = await prisma.analysisReport.create({
      data: {
        userId: user.id,
        platform: d.platform,
        chessComUsername: d.chessComUsername,
        timeClass: d.timeClass,
        monthsCount: d.monthsCount,
        ratedOnly: d.ratedOnly,
        representativeElo: d.representativeElo,
        eloTierKey: d.eloTierKey,
        eloTierLabel: d.eloTierLabel,
        totalGames: d.totalGames,
        winRate: d.winRate,
        avgAccuracy: d.avgAccuracy ?? null,
        archetypeTitle: d.archetypeTitle,
        summaryJson: d.summaryJson as Prisma.InputJsonValue,
      },
    });

    return NextResponse.json({ report }, { status: 201 });
  } catch (err) {
    console.error("[analyses POST]", err);
    return NextResponse.json(
      { error: "Không thể lưu báo cáo vào cơ sở dữ liệu." },
      { status: 500 }
    );
  }
}
