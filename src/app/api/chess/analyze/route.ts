import { NextRequest, NextResponse } from "next/server";
import {
  ChessComApiError,
  fetchPlayerAnalysis,
} from "@/lib/chess/chesscom-api";
import {
  fetchLichessPlayerAnalysis,
  LichessApiError,
} from "@/lib/chess/lichess-api";
import { chessUsernameSchema } from "@/lib/validation";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`analyze:${ip}`, 25, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Bạn gửi quá nhiều yêu cầu phân tích. Vui lòng thử lại sau ${rl.retryAfterSec} giây.`,
      },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(request.url);
  const platformRaw = (searchParams.get("platform") || "chesscom").toLowerCase();
  const platform = platformRaw === "lichess" ? "lichess" : "chesscom";
  const rawUsername = searchParams.get("username") || "";
  const monthsRaw = parseInt(searchParams.get("months") || "3", 10);
  const months = Number.isFinite(monthsRaw)
    ? Math.max(1, Math.min(12, monthsRaw))
    : 3;

  const parsedUser = chessUsernameSchema.safeParse(rawUsername);
  if (!parsedUser.success) {
    return NextResponse.json(
      { error: parsedUser.error.issues[0]?.message || "Username không hợp lệ." },
      { status: 400 }
    );
  }

  try {
    const payload =
      platform === "lichess"
        ? await fetchLichessPlayerAnalysis(parsedUser.data, months)
        : await fetchPlayerAnalysis(parsedUser.data, months);

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch (err) {
    if (err instanceof ChessComApiError || err instanceof LichessApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[chess/analyze]", err);
    return NextResponse.json(
      {
        error:
          "Không thể kết nối tới máy chủ cờ vua lúc này. Vui lòng thử lại sau ít giây.",
      },
      { status: 502 }
    );
  }
}
