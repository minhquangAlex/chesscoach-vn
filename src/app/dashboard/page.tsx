import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DashboardClient } from "@/components/DashboardClient";

export const metadata = {
  title: "Bảng điều khiển cá nhân",
  robots: { index: false, follow: false },
};

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  let reports: Array<{
    id: string;
    platform: string;
    chessComUsername: string;
    timeClass: string;
    monthsCount: number;
    ratedOnly: boolean;
    representativeElo: number;
    eloTierKey: string;
    eloTierLabel: string;
    totalGames: number;
    winRate: number;
    avgAccuracy: number | null;
    archetypeTitle: string;
    summaryJson: Record<string, unknown>;
    createdAt: string;
  }> = [];

  try {
    const dbReports = await prisma.analysisReport.findMany({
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
    reports = dbReports.map((r) => ({
      ...r,
      summaryJson:
        r.summaryJson && typeof r.summaryJson === "object"
          ? (r.summaryJson as Record<string, unknown>)
          : {},
      createdAt: r.createdAt.toISOString(),
    }));
  } catch {
    reports = [];
  }

  return (
    <DashboardClient
      user={{
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        chessComUsername: user.chessComUsername,
        lichessUsername: user.lichessUsername,
        targetElo: user.targetElo,
      }}
      initialReports={reports}
    />
  );
}
