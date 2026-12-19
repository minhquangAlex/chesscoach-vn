import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const puzzleItemSchema = z.object({
  platform: z.enum(["chesscom", "lichess"]).default("chesscom"),
  sourceGameUrl: z.string().max(400).optional().nullable(),
  openingName: z.string().trim().min(1).max(160),
  fen: z.string().trim().min(10).max(120),
  playedMoveUci: z.string().trim().min(4).max(6),
  playedMoveSan: z.string().trim().min(1).max(16),
  bestMoveUci: z.string().trim().min(4).max(6),
  bestMoveSan: z.string().trim().min(1).max(16),
  cpLoss: z.number().int().min(50).max(20000),
  moveNumber: z.number().int().min(1).max(300),
  side: z.enum(["w", "b"]),
  eloTierKey: z.string().trim().min(1).max(40).default("developing"),
});

const createPuzzlesSchema = z.object({
  puzzles: z.array(puzzleItemSchema).min(1).max(20),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Bạn chưa đăng nhập." }, { status: 401 });
  }

  try {
    const puzzles = await prisma.blunderPuzzle.findMany({
      where: { userId: user.id },
      orderBy: [{ solved: "asc" }, { createdAt: "desc" }],
      take: 100,
    });
    return NextResponse.json({ puzzles });
  } catch (err) {
    console.error("[puzzles GET]", err);
    return NextResponse.json(
      { error: "Không thể tải danh sách bài tập Blunder." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập để lưu bài tập Blunder." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const parsed = createPuzzlesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu bài tập không hợp lệ." },
        { status: 400 }
      );
    }

    const result = await prisma.blunderPuzzle.createMany({
      skipDuplicates: true,
      data: parsed.data.puzzles.map((p) => ({
        userId: user.id,
        platform: p.platform,
        sourceGameUrl: p.sourceGameUrl ?? null,
        openingName: p.openingName,
        fen: p.fen,
        playedMoveUci: p.playedMoveUci,
        playedMoveSan: p.playedMoveSan,
        bestMoveUci: p.bestMoveUci,
        bestMoveSan: p.bestMoveSan,
        cpLoss: p.cpLoss,
        moveNumber: p.moveNumber,
        side: p.side,
        eloTierKey: p.eloTierKey,
      })),
    });

    return NextResponse.json({ savedCount: result.count }, { status: 201 });
  } catch (err) {
    console.error("[puzzles POST]", err);
    return NextResponse.json(
      { error: "Không thể lưu bài tập Blunder lúc này." },
      { status: 500 }
    );
  }
}
