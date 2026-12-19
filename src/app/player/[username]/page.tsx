import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { AnalyzerClient } from "@/components/AnalyzerClient";
import type { ChessPlatform, TimeClassFilter } from "@/lib/chess/types";

interface PageProps {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ platform?: string; tc?: string; months?: string }>;
}

export async function generateMetadata({
  params,
  searchParams,
}: PageProps): Promise<Metadata> {
  const [{ username }, sp] = await Promise.all([params, searchParams]);
  const clean = decodeURIComponent(username).trim();
  const platformLabel = sp.platform === "lichess" ? "Lichess" : "Chess.com";

  return {
    title: `Phân tích kỳ thủ @${clean} trên ${platformLabel}`,
    description: `Xem báo cáo lối chơi 5 chiều, tỷ lệ thắng khai cuộc, kiểm soát thời gian, hội chứng Tilt và lộ trình nâng cao Elo theo chuẩn bậc Elo của kỳ thủ @${clean} (${platformLabel}).`,
    alternates: {
      canonical: `/player/${encodeURIComponent(clean.toLowerCase())}`,
    },
    openGraph: {
      title: `Báo cáo phân tích cờ vua: @${clean} (${platformLabel}) | ChessCoach VN`,
      description: `Đánh giá lối chơi phân hóa theo bậc Elo, khai cuộc mạnh/yếu và tiến bộ Elo của @${clean} trên ${platformLabel}.`,
    },
  };
}

export default async function PlayerPage({ params, searchParams }: PageProps) {
  const [{ username }, sp, user] = await Promise.all([
    params,
    searchParams,
    getCurrentUser(),
  ]);
  const clean = decodeURIComponent(username).trim();
  const initialPlatform: ChessPlatform =
    sp.platform === "lichess" ? "lichess" : "chesscom";
  const validTcs: TimeClassFilter[] = ["all", "rapid", "blitz", "bullet", "daily"];
  const initialTimeClass: TimeClassFilter = validTcs.includes(
    sp.tc as TimeClassFilter
  )
    ? (sp.tc as TimeClassFilter)
    : "all";
  const monthsParsed = parseInt(sp.months || "3", 10);
  const initialMonths =
    monthsParsed === 1 ||
    monthsParsed === 3 ||
    monthsParsed === 6 ||
    monthsParsed === 12
      ? monthsParsed
      : 3;

  return (
    <AnalyzerClient
      initialUsername={clean}
      initialPlatform={initialPlatform}
      initialTimeClass={initialTimeClass}
      initialMonths={initialMonths}
      defaultChessUser={user?.chessComUsername ?? null}
      defaultLichessUser={user?.lichessUsername ?? null}
      isAuthenticated={Boolean(user)}
    />
  );
}
