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

  let tasks: Array<{
    id: string;
    title: string;
    description: string;
    drillText: string;
    category: string;
    eloTierKey: string;
    isCompleted: boolean;
    createdAt: string;
  }> = [];

  let puzzleStats = { total: 0, solved: 0 };

  try {
    const [dbReports, dbTasks, totalPuzzles, solvedPuzzles] = await Promise.all([
      prisma.analysisReport.findMany({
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
      }),
      prisma.trainingTask.findMany({
        where: { userId: user.id },
        orderBy: [{ isCompleted: "asc" }, { createdAt: "desc" }],
        take: 30,
      }),
      prisma.blunderPuzzle.count({ where: { userId: user.id } }),
      prisma.blunderPuzzle.count({ where: { userId: user.id, solved: true } }),
    ]);

    reports = dbReports.map((r) => ({
      ...r,
      summaryJson:
        r.summaryJson && typeof r.summaryJson === "object"
          ? (r.summaryJson as Record<string, unknown>)
          : {},
      createdAt: r.createdAt.toISOString(),
    }));

    tasks = dbTasks.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      drillText: t.drillText,
      category: t.category,
      eloTierKey: t.eloTierKey,
      isCompleted: t.isCompleted,
      createdAt: t.createdAt.toISOString(),
    }));

    puzzleStats = { total: totalPuzzles, solved: solvedPuzzles };
  } catch {
    reports = [];
    tasks = [];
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
      initialTasks={tasks}
      puzzleStats={puzzleStats}
    />
  );
}
