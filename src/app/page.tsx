import { getCurrentUser } from "@/lib/auth";
import { AnalyzerClient } from "@/components/AnalyzerClient";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ user?: string }>;
}) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  const initialUsername = params.user?.trim() || "";

  return (
    <AnalyzerClient
      initialUsername={initialUsername}
      defaultChessUser={user?.chessComUsername ?? null}
      defaultLichessUser={user?.lichessUsername ?? null}
      isAuthenticated={Boolean(user)}
    />
  );
}
