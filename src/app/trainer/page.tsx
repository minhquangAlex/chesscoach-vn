import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  BlunderTrainerClient,
  type BlunderPuzzleItem,
} from "@/components/BlunderTrainerClient";

export const metadata = {
  title: "Blunder Trainer — Luyện sửa sai cá nhân",
  robots: { index: false, follow: false },
};

export default async function TrainerPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  let puzzles: BlunderPuzzleItem[] = [];
  try {
    const dbPuzzles = await prisma.blunderPuzzle.findMany({
      where: { userId: user.id },
      orderBy: [{ solved: "asc" }, { createdAt: "desc" }],
      take: 100,
    });
    puzzles = dbPuzzles.map((p) => ({
      ...p,
      createdAt: p.createdAt.toISOString(),
    }));
  } catch {
    puzzles = [];
  }

  return <BlunderTrainerClient initialPuzzles={puzzles} />;
}
