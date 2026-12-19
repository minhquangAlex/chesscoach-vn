"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookmarkCheck,
  BookmarkPlus,
  ExternalLink,
  Search,
  Sparkles,
  Share2,
  AlertTriangle,
  SlidersHorizontal,
  Cpu,
} from "lucide-react";
import { computeComprehensiveMetrics, pct } from "@/lib/chess/analytics";
import { ELO_TIER_PROFILES } from "@/lib/chess/elo-tiers";
import {
  LOSS_REASON_LABELS,
  TIME_CLASS_NAMES,
  WIN_REASON_LABELS,
} from "@/lib/chess/openings";
import type {
  ChessPlatform,
  NormalizedGame,
  PlayerAnalysisPayload,
  TimeClassFilter,
} from "@/lib/chess/types";
import { RadarChart } from "./RadarChart";
import { EloChart } from "./EloChart";
import { InteractiveBoardModal } from "./InteractiveBoardModal";

interface AnalyzerClientProps {
  initialUsername?: string;
  initialPlatform?: ChessPlatform;
  initialTimeClass?: TimeClassFilter;
  initialMonths?: number;
  defaultChessUser?: string | null;
  defaultLichessUser?: string | null;
  isAuthenticated: boolean;
}

const SAMPLE_USERS: Record<ChessPlatform, string[]> = {
  chesscom: ["gmlequangliem", "hikaru", "gothamchess"],
  lichess: ["DrNykterstein", "EricRosen", "penguingim1"],
};

export function AnalyzerClient({
  initialUsername = "",
  initialPlatform = "chesscom",
  initialTimeClass = "all",
  initialMonths = 3,
  defaultChessUser = null,
  defaultLichessUser = null,
  isAuthenticated,
}: AnalyzerClientProps) {
  const [platform, setPlatform] = useState<ChessPlatform>(initialPlatform);
  const [usernameInput, setUsernameInput] = useState(
    initialUsername ||
      (initialPlatform === "lichess" ? defaultLichessUser : defaultChessUser) ||
      ""
  );
  const [monthsCount, setMonthsCount] = useState(initialMonths);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PlayerAnalysisPayload | null>(null);
  const [selectedGame, setSelectedGame] = useState<NormalizedGame | null>(null);

  const [timeClass, setTimeClass] = useState<TimeClassFilter>(initialTimeClass);
  const [ratedOnly, setRatedOnly] = useState(true);
  const [tierOverrideElo, setTierOverrideElo] = useState<number | null>(null);
  const [recentFilter, setRecentFilter] = useState("all");

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [savingTasks, setSavingTasks] = useState(false);
  const [taskMsg, setTaskMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const runAnalysis = useCallback(
    async (user: string, months: number, targetPlatform: ChessPlatform = platform) => {
      const clean = user.trim().toLowerCase();
      if (!clean) return;
      setLoading(true);
      setError(null);
      setSavedMsg(null);
      try {
        const res = await fetch(
          `/api/chess/analyze?platform=${targetPlatform}&username=${encodeURIComponent(
            clean
          )}&months=${months}`
        );
        const json = await res.json();
        if (!res.ok) {
          setError(
            json.error ||
              `Không thể tải dữ liệu từ ${
                targetPlatform === "lichess" ? "Lichess" : "Chess.com"
              }.`
          );
          setData(null);
          return;
        }
        setData(json as PlayerAnalysisPayload);
        setTierOverrideElo(null);
      } catch {
        setError("Lỗi kết nối máy chủ. Vui lòng thử lại sau ít giây.");
        setData(null);
      } finally {
        setLoading(false);
      }
    },
    [platform]
  );

  useEffect(() => {
    if (initialUsername) {
      runAnalysis(initialUsername, initialMonths, initialPlatform);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUsername, initialPlatform]);

  // Reset save indicator when user changes analysis filters so they know they can save the new view
  useEffect(() => {
    setSavedMsg(null);
  }, [timeClass, ratedOnly, tierOverrideElo]);

  const filteredGames = useMemo(() => {
    if (!data) return [];
    return data.games.filter((g) => {
      if (ratedOnly && !g.rated) return false;
      if (timeClass !== "all" && g.timeClass !== timeClass) return false;
      return true;
    });
  }, [data, ratedOnly, timeClass]);

  const metrics = useMemo(() => {
    if (!filteredGames.length) return null;
    return computeComprehensiveMetrics(
      filteredGames,
      tierOverrideElo ?? undefined
    );
  }, [filteredGames, tierOverrideElo]);

  const chartModeGames = useMemo(() => {
    if (!filteredGames.length) return { mode: "rapid", games: [] };
    let mode: string = timeClass;
    if (mode === "all") {
      const counts: Record<string, number> = {};
      for (const g of filteredGames) {
        counts[g.timeClass] = (counts[g.timeClass] || 0) + 1;
      }
      mode =
        Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || "rapid";
    }
    return {
      mode,
      games: filteredGames.filter(
        (g) => g.timeClass === mode && g.playerRating > 0
      ),
    };
  }, [filteredGames, timeClass]);

  const recentGames = useMemo(() => {
    let list = [...filteredGames].reverse();
    if (recentFilter === "loss") list = list.filter((g) => g.outcome === "loss");
    else if (recentFilter === "win")
      list = list.filter((g) => g.outcome === "win");
    else if (recentFilter === "timeout")
      list = list.filter(
        (g) => g.howLost === "timeout" || g.howWon === "timeout"
      );
    else if (recentFilter === "short_loss")
      list = list.filter(
        (g) => g.outcome === "loss" && g.moveCount > 0 && g.moveCount < 22
      );
    return list.slice(0, 20);
  }, [filteredGames, recentFilter]);

  async function handleSaveReport() {
    if (!data || !metrics || !isAuthenticated) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      const res = await fetch("/api/analyses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform: data.platform,
          chessComUsername: data.username.toLowerCase(),
          timeClass,
          monthsCount: data.monthsCount,
          ratedOnly,
          representativeElo: metrics.representativeElo,
          eloTierKey: metrics.eloTier.key,
          eloTierLabel: metrics.eloTier.label,
          totalGames: metrics.total,
          winRate: Number(metrics.winRate.toFixed(1)),
          avgAccuracy:
            metrics.avgAccuracy !== null
              ? Number(metrics.avgAccuracy.toFixed(1))
              : null,
          archetypeTitle: metrics.archetype.title,
          summaryJson: {
            radarAxes: metrics.radarAxes,
            whiteWinRate: Number(metrics.whiteWinRate.toFixed(1)),
            blackWinRate: Number(metrics.blackWinRate.toFixed(1)),
            earlyLossRatio: Number(metrics.earlyLossRatio.toFixed(1)),
            timeoutLossShare: Number(metrics.timeoutLossShare.toFixed(1)),
            tiltDrop: Number(metrics.tiltDrop.toFixed(1)),
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSavedMsg(json.error || "Không thể lưu báo cáo.");
      } else {
        setSavedMsg("Đã lưu báo cáo vào Bảng điều khiển!");
      }
    } catch {
      setSavedMsg("Lỗi kết nối khi lưu báo cáo.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddRoadmapTasks() {
    if (!metrics || !isAuthenticated) return;
    setSavingTasks(true);
    setTaskMsg(null);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tasks: metrics.roadmap.map((card) => ({
            title: card.title,
            description: card.desc,
            drillText: card.drill,
            category: card.step,
            eloTierKey: metrics.eloTier.key,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setTaskMsg(json.error || "Không thể thêm nhiệm vụ.");
      } else if (json.createdCount === 0) {
        setTaskMsg("Lộ trình này đã có sẵn trong Bảng học tập.");
      } else {
        setTaskMsg(`Đã thêm ${json.createdCount} nhiệm vụ vào /dashboard!`);
      }
    } catch {
      setTaskMsg("Lỗi kết nối khi lưu nhiệm vụ.");
    } finally {
      setSavingTasks(false);
    }
  }

  function handleShareLink() {
    if (!data) return;
    const qs = new URLSearchParams({
      platform: data.platform,
      tc: timeClass,
      months: String(data.monthsCount),
    });
    const shareUrl = `${window.location.origin}/player/${encodeURIComponent(
      data.username.toLowerCase()
    )}?${qs.toString()}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  }

  return (
    <div className="space-y-6">
      {/* Search Header Card */}
      <section className="card-surface p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-400">Nền tảng:</span>
          <div className="inline-flex rounded-lg border border-slate-400/20 bg-base p-0.5">
            {(
              [
                { id: "chesscom", label: "Chess.com" },
                { id: "lichess", label: "Lichess" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPlatform(p.id);
                  setData(null);
                  setError(null);
                }}
                className={`rounded-md px-3 py-1 text-xs font-bold transition ${
                  platform === p.id
                    ? "bg-chess-green text-[#0b1106]"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAnalysis(usernameInput, monthsCount, platform);
          }}
          className="flex flex-col gap-3 md:flex-row md:items-center"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value)}
              placeholder={`Nhập username ${
                platform === "lichess" ? "Lichess" : "Chess.com"
              } của bạn...`}
              required
              spellCheck={false}
              className="input-dark pl-10"
            />
          </div>

          <select
            value={monthsCount}
            onChange={(e) => {
              const m = Number(e.target.value);
              setMonthsCount(m);
              if (data) runAnalysis(data.username, m, data.platform);
            }}
            className="input-dark md:w-48"
            title="Khoảng thời gian phân tích"
          >
            <option value={1}>1 tháng gần nhất</option>
            <option value={3}>3 tháng gần nhất</option>
            <option value={6}>6 tháng gần nhất</option>
            <option value={12}>12 tháng gần nhất</option>
          </select>

          <button type="submit" disabled={loading} className="btn-chess whitespace-nowrap">
            {loading ? "Đang đồng bộ..." : "Phân tích ngay"}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <span>Xem thử mẫu ({platform === "lichess" ? "Lichess" : "Chess.com"}):</span>
            {SAMPLE_USERS[platform].map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => {
                  setUsernameInput(u);
                  runAnalysis(u, monthsCount, platform);
                }}
                className="rounded-full border border-slate-400/20 bg-elevated px-2.5 py-1 text-slate-200 transition hover:border-chess-green hover:bg-chess-green/15 hover:text-white"
              >
                {u}
              </button>
            ))}
          </div>

          {defaultChessUser && platform === "chesscom" && (
            <button
              type="button"
              onClick={() => {
                setUsernameInput(defaultChessUser);
                runAnalysis(defaultChessUser, monthsCount, "chesscom");
              }}
              className="text-chess-bright hover:underline"
            >
              Phân tích tài khoản liên kết: @{defaultChessUser}
            </button>
          )}
          {defaultLichessUser && platform === "lichess" && (
            <button
              type="button"
              onClick={() => {
                setUsernameInput(defaultLichessUser);
                runAnalysis(defaultLichessUser, monthsCount, "lichess");
              }}
              className="text-chess-bright hover:underline"
            >
              Phân tích tài khoản Lichess: @{defaultLichessUser}
            </button>
          )}
        </div>
      </section>

      {/* Welcome State */}
      {!data && !loading && !error && (
        <section className="card-surface bg-gradient-to-br from-elevated/90 to-base/95 p-8 sm:p-10">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-chess-green/40 bg-chess-green/15 px-3.5 py-1 text-xs font-bold text-chess-bright">
              <Sparkles className="h-3.5 w-3.5" />
              Đánh giá thông minh phân hóa theo từng bậc Elo
            </div>
            <h1 className="text-2xl font-extrabold leading-tight sm:text-3xl">
              Khám phá điểm mạnh, điểm yếu &amp; lộ trình bứt phá Elo từ Chess.com
            </h1>
            <p className="mt-3 text-sm text-slate-200 sm:text-base">
              Hệ thống tự động điều chỉnh{" "}
              <strong className="text-white">
                trọng số chấm điểm, ngưỡng cảnh báo và giáo án luyện tập
              </strong>{" "}
              khác nhau cho từng nhóm trình độ:{" "}
              <span className="text-chess-bright">
                &lt;800 • 800–1500 • 1500–1800 • 1800–2000 • 2000+
              </span>
              .
            </p>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: "🎯",
                title: "Phân hóa theo bậc Elo",
                desc: "Cùng 1 tỷ lệ thua sớm hay timeout sẽ được đánh giá khắt khe hơn rõ rệt ở mức 1800–2000+ so với 800–1500.",
              },
              {
                icon: "🧭",
                title: "Radar Phong cách 5 chiều",
                desc: "Đo lường Khai cuộc, Tấn công, Cờ tàn, Quản lý thời gian và Tâm lý ổn định (Tilt).",
              },
              {
                icon: "📖",
                title: "Kho Khai cuộc Trắng & Đen",
                desc: "Xác định vũ khí chủ lực mang lại nhiều điểm nhất và các biến đang làm bạn mất Elo.",
              },
              {
                icon: "🔐",
                title: "Tài khoản & Lưu lịch sử",
                desc: "Đăng nhập để lưu snapshot phân tích vào PostgreSQL và theo dõi tiến bộ qua từng tháng.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-slate-400/15 bg-base/60 p-4"
              >
                <div className="text-2xl">{item.icon}</div>
                <h2 className="mt-2 text-sm font-bold text-white">
                  {item.title}
                </h2>
                <p className="mt-1 text-xs text-slate-400">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Loading */}
      {loading && (
        <section className="card-surface mx-auto max-w-lg p-10 text-center">
          <div className="inline-block animate-bounce text-4xl text-chess-bright">
            ♚
          </div>
          <h3 className="mt-2 text-lg font-bold">
            Đang đồng bộ dữ liệu từ Chess.com...
          </h3>
          <p className="mt-1 text-sm text-slate-400">
            Hệ thống backend đang tải, chuẩn hóa PGN và cache kết quả cho bạn.
          </p>
        </section>
      )}

      {/* Error */}
      {error && !loading && (
        <section className="card-surface mx-auto max-w-lg border-chess-loss/40 p-8 text-center">
          <AlertTriangle className="mx-auto h-9 w-9 text-chess-loss" />
          <h3 className="mt-2 text-lg font-bold">Không thể tải dữ liệu</h3>
          <p className="mt-1 text-sm text-slate-300">{error}</p>
        </section>
      )}

      {/* Dashboard */}
      {data && !loading && (
        <div className="space-y-5">
          {/* Profile Banner */}
          <section className="card-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-400/15 pb-4">
              <div className="flex items-center gap-3.5">
                {data.profile.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={data.profile.avatar}
                    alt={data.username}
                    className="h-16 w-16 rounded-xl border-2 border-chess-green object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-xl border-2 border-chess-green bg-elevated text-3xl text-chess-bright">
                    ♞
                  </div>
                )}

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {data.profile.title && (
                      <span className="rounded bg-red-700 px-1.5 py-0.5 text-[11px] font-extrabold text-white">
                        {data.profile.title}
                      </span>
                    )}
                    <h2 className="text-xl font-extrabold">
                      {data.profile.name || data.username}
                    </h2>
                    <a
                      href={
                        data.profile.url ||
                        (data.platform === "lichess"
                          ? `https://lichess.org/@/${data.username}`
                          : `https://www.chess.com/member/${data.username}`)
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-chess-bright hover:underline"
                    >
                      @{data.username}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Dữ liệu: {data.analyzedMonthsLabel} •{" "}
                    {data.cacheHit ? "Tải nhanh từ Server Cache" : "Đồng bộ mới nhất"}
                    {data.truncated && data.maxLimit && (
                      <span className="ml-1.5 text-amber-300">
                        (Giới hạn {data.maxLimit} ván gần nhất từ Lichess)
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[
                  {
                    label: "⏱ Rapid",
                    elo: data.stats.chess_rapid?.last?.rating,
                    peak: data.stats.chess_rapid?.best?.rating,
                  },
                  {
                    label: "⚡ Blitz",
                    elo: data.stats.chess_blitz?.last?.rating,
                    peak: data.stats.chess_blitz?.best?.rating,
                  },
                  {
                    label: "🚀 Bullet",
                    elo: data.stats.chess_bullet?.last?.rating,
                    peak: data.stats.chess_bullet?.best?.rating,
                  },
                ]
                  .filter((m) => m.elo)
                  .map((m) => (
                    <div
                      key={m.label}
                      className="min-w-[100px] rounded-xl border border-slate-400/15 bg-elevated px-3 py-2"
                    >
                      <div className="text-[11px] text-slate-400">{m.label}</div>
                      <div className="text-lg font-extrabold">{m.elo}</div>
                      {m.peak && (
                        <div className="text-[10px] text-chess-gold">
                          Đỉnh: {m.peak}
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            </div>

            {/* Filters + Actions */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(["all", "rapid", "blitz", "bullet", "daily"] as TimeClassFilter[]).map(
                  (tc) => (
                    <button
                      key={tc}
                      type="button"
                      onClick={() => setTimeClass(tc)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        timeClass === tc
                          ? "border-chess-green bg-chess-green text-[#0b1106]"
                          : "border-slate-400/15 bg-base text-slate-300 hover:border-chess-green/60"
                      }`}
                    >
                      {TIME_CLASS_NAMES[tc]}
                    </button>
                  )
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={ratedOnly}
                    onChange={(e) => setRatedOnly(e.target.checked)}
                    className="h-4 w-4 accent-chess-green"
                  />
                  Chỉ tính ván Rated
                </label>

                <button
                  type="button"
                  onClick={handleShareLink}
                  className="btn-ghost py-1.5 text-xs"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  {copiedLink ? "Đã copy link SEO!" : "Chia sẻ"}
                </button>

                {isAuthenticated ? (
                  <button
                    type="button"
                    onClick={handleSaveReport}
                    disabled={saving || !metrics}
                    className="btn-chess py-1.5 text-xs"
                  >
                    {saving ? (
                      "Đang lưu..."
                    ) : savedMsg?.includes("Đã lưu") ? (
                      <>
                        <BookmarkCheck className="h-3.5 w-3.5" />
                        Đã lưu
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="h-3.5 w-3.5" />
                        Lưu báo cáo
                      </>
                    )}
                  </button>
                ) : (
                  <Link href="/login" className="btn-ghost py-1.5 text-xs">
                    Đăng nhập để lưu
                  </Link>
                )}
              </div>
            </div>
            {savedMsg && (
              <p className="mt-2 text-right text-xs text-chess-bright">
                {savedMsg}
              </p>
            )}
          </section>

          {!metrics ? (
            <section className="card-surface p-8 text-center text-sm text-slate-400">
              Không có ván cờ nào phù hợp bộ lọc hiện tại. Hãy chọn thể thức
              &ldquo;Tất cả&rdquo; hoặc tăng khoảng thời gian.
            </section>
          ) : (
            <>
              {/* Elo-Tier Differentiated Evaluation Banner */}
              <section className="card-surface border-chess-green/35 bg-gradient-to-r from-elevated to-[#17241a] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-chess-gold">
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Chế độ phân hóa tiêu chuẩn theo bậc Elo
                    </div>
                    <h3 className="mt-1 text-base font-extrabold text-white">
                      Đang chấm điểm theo chuẩn: {metrics.eloTier.label}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-300">
                      {metrics.eloTier.focusSummary}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">
                      So sánh chuẩn Elo:
                    </span>
                    <select
                      value={tierOverrideElo ?? "auto"}
                      onChange={(e) => {
                        const v = e.target.value;
                        setTierOverrideElo(v === "auto" ? null : Number(v));
                      }}
                      className="input-dark w-auto py-1.5 text-xs"
                    >
                      <option value="auto">
                        Tự động ({metrics.representativeElo})
                      </option>
                      {ELO_TIER_PROFILES.map((t) => (
                        <option key={t.key} value={t.minElo + 50}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-slate-300">
                  <span className="rounded-full bg-base/70 px-2.5 py-1">
                    Thua sớm &lt;20n: ≤ {metrics.eloTier.thresholds.earlyLossWarnPct}%
                  </span>
                  <span className="rounded-full bg-base/70 px-2.5 py-1">
                    Timeout: ≤ {metrics.eloTier.thresholds.timeoutLossWarnPct}%
                  </span>
                  <span className="rounded-full bg-base/70 px-2.5 py-1">
                    Lệch Trắng/Đen: ≤ {metrics.eloTier.thresholds.colorGapWarnPct}%
                  </span>
                  <span className="rounded-full bg-base/70 px-2.5 py-1">
                    Tilt tụt: ≤ {metrics.eloTier.thresholds.tiltDropWarnPct}%
                  </span>
                  {metrics.eloTier.thresholds.targetAccuracy && (
                    <span className="rounded-full bg-chess-green/15 px-2.5 py-1 text-chess-bright">
                      Mục tiêu Accuracy: ≥ {metrics.eloTier.thresholds.targetAccuracy}%
                    </span>
                  )}
                </div>
              </section>

              {/* KPI Row */}
              <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="card-surface p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Số ván phân tích
                  </div>
                  <div className="mt-1 text-3xl font-extrabold">
                    {metrics.total.toLocaleString("vi-VN")}
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    Chuỗi thắng dài nhất: {metrics.maxWinStreak} ván
                  </div>
                </div>

                <div className="card-surface p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Tỷ lệ Thắng / Hòa / Thua
                  </div>
                  <div className="mt-1 text-3xl font-extrabold text-chess-win">
                    {metrics.winRate.toFixed(1)}%
                  </div>
                  <div className="my-2 flex h-2 w-full overflow-hidden rounded-full bg-base">
                    <div
                      className="bg-chess-win"
                      style={{ width: `${metrics.winRate}%` }}
                    />
                    <div
                      className="bg-slate-400"
                      style={{ width: `${metrics.drawRate}%` }}
                    />
                    <div
                      className="bg-chess-loss"
                      style={{ width: `${metrics.lossRate}%` }}
                    />
                  </div>
                  <div className="text-xs text-slate-400">
                    {metrics.wins}T • {metrics.draws}H • {metrics.losses}B
                  </div>
                </div>

                <div className="card-surface p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Hiệu suất màu quân
                  </div>
                  <div className="mt-1 text-2xl font-extrabold">
                    ⬜ {Math.round(metrics.whiteWinRate)}% | ⬛{" "}
                    {Math.round(metrics.blackWinRate)}%
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    {Math.abs(metrics.whiteWinRate - metrics.blackWinRate) < 4
                      ? "Hai màu quân rất cân bằng"
                      : metrics.whiteWinRate > metrics.blackWinRate
                      ? `Trắng nhỉnh hơn +${Math.round(
                          metrics.whiteWinRate - metrics.blackWinRate
                        )}%`
                      : `Đen nhỉnh hơn +${Math.round(
                          metrics.blackWinRate - metrics.whiteWinRate
                        )}%`}
                  </div>
                </div>

                <div className="card-surface p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Độ chính xác TB
                  </div>
                  <div className="mt-1 text-3xl font-extrabold">
                    {metrics.avgAccuracy !== null
                      ? `${metrics.avgAccuracy.toFixed(1)}%`
                      : "—"}
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    {metrics.avgAccuracy !== null
                      ? `Từ ${metrics.accCount} ván Game Review`
                      : "Chạy Game Review trên Chess.com"}
                  </div>
                </div>
              </section>

              {/* Radar & Elo Chart */}
              <section className="grid gap-5 lg:grid-cols-2">
                <div className="card-surface p-5">
                  <span className="inline-block rounded-full border border-chess-green/40 bg-chess-green/15 px-3 py-0.5 text-[11px] font-bold text-chess-bright">
                    {metrics.archetype.badge}
                  </span>
                  <h3 className="mt-2 text-lg font-extrabold">
                    {metrics.archetype.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    {metrics.archetype.desc}
                  </p>

                  <div className="mt-4 grid items-center gap-4 sm:grid-cols-[240px_1fr]">
                    <RadarChart axes={metrics.radarAxes} />
                    <div className="space-y-3">
                      {metrics.radarAxes.map((ax) => (
                        <div key={ax.key}>
                          <div className="flex justify-between text-xs font-semibold">
                            <span>{ax.label}</span>
                            <span className="text-chess-bright">
                              {ax.score}/100
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-base">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-chess-green to-chess-bright"
                              style={{ width: `${ax.score}%` }}
                            />
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {ax.hint} •{" "}
                            <span className="text-slate-500">
                              {ax.benchmark}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="card-surface p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Xu hướng phong độ
                      </span>
                      <h3 className="text-lg font-extrabold">
                        Biểu đồ Tiến bộ Elo
                      </h3>
                    </div>
                    <span className="rounded-full bg-elevated px-2.5 py-1 text-xs font-bold text-slate-200">
                      {TIME_CLASS_NAMES[chartModeGames.mode] ||
                        chartModeGames.mode}{" "}
                      • {chartModeGames.games.length} ván
                    </span>
                  </div>

                  <div className="mt-3">
                    <EloChart games={chartModeGames.games} />
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-400/15 pt-4">
                    {[metrics.phases.short, metrics.phases.mid, metrics.phases.end].map(
                      (ph) => {
                        const wr = ph.total ? Math.round(pct(ph.wins, ph.total)) : 0;
                        return (
                          <div
                            key={ph.label}
                            className="rounded-lg border border-slate-400/15 bg-elevated p-2.5"
                          >
                            <div className="text-[10px] font-semibold text-slate-400">
                              {ph.label}
                            </div>
                            <div
                              className={`mt-0.5 text-sm font-extrabold ${
                                wr >= 52
                                  ? "text-chess-win"
                                  : wr <= 44 && ph.total >= 5
                                  ? "text-chess-loss"
                                  : ""
                              }`}
                            >
                              {ph.total ? `${wr}%` : "—"}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {ph.total} ván
                            </div>
                          </div>
                        );
                      }
                    )}
                  </div>
                </div>
              </section>

              {/* Openings */}
              <section className="card-surface p-5">
                <h3 className="text-lg font-extrabold">
                  Phân tích Khai cuộc Trắng &amp; Đen
                </h3>
                <div className="mt-4 grid gap-5 md:grid-cols-2">
                  {[
                    {
                      title: "Khi cầm Quân Trắng",
                      dot: "bg-slate-100 border-slate-400",
                      list: metrics.whiteOpenings.slice(0, 5),
                    },
                    {
                      title: "Khi cầm Quân Đen",
                      dot: "bg-slate-900 border-slate-300",
                      list: metrics.blackOpenings.slice(0, 5),
                    },
                  ].map((col) => (
                    <div key={col.title} className="space-y-2.5">
                      <div className="flex items-center gap-2 text-sm font-bold">
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded border ${col.dot}`}
                        />
                        {col.title}
                      </div>
                      {col.list.map((op) => {
                        const wr = Math.round(op.winRate);
                        const dr = Math.round(pct(op.draws, op.total));
                        const lr = Math.max(0, 100 - wr - dr);
                        const isStrong =
                          op.total >=
                            metrics.eloTier.thresholds.minGamesForOpeningTag &&
                          op.winRate >=
                            metrics.eloTier.thresholds.strongOpeningWinPct;
                        const isWeak =
                          op.total >=
                            metrics.eloTier.thresholds.minGamesForOpeningTag &&
                          op.winRate <=
                            metrics.eloTier.thresholds.weakOpeningWinPct;

                        return (
                          <div
                            key={op.name}
                            className="rounded-xl border border-slate-400/15 bg-elevated p-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-bold text-white">
                                {op.name}
                              </span>
                              <span
                                className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  isStrong
                                    ? "bg-chess-win/15 text-chess-win"
                                    : isWeak
                                    ? "bg-chess-loss/15 text-chess-loss"
                                    : "bg-slate-400/15 text-slate-300"
                                }`}
                              >
                                {isStrong
                                  ? "Chủ lực"
                                  : isWeak
                                  ? "Cần ôn"
                                  : "Ổn định"}
                              </span>
                            </div>
                            <div className="my-2 flex h-1.5 w-full overflow-hidden rounded-full bg-base">
                              <div
                                className="bg-chess-win"
                                style={{ width: `${wr}%` }}
                              />
                              <div
                                className="bg-slate-400"
                                style={{ width: `${dr}%` }}
                              />
                              <div
                                className="bg-chess-loss"
                                style={{ width: `${lr}%` }}
                              />
                            </div>
                            <div className="flex justify-between text-[11px] text-slate-400">
                              <span>
                                {op.total} ván ({op.wins}T - {op.draws}H -{" "}
                                {op.losses}B)
                              </span>
                              <strong className="text-slate-200">{wr}%</strong>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </section>

              {/* Terminations & Psychology */}
              <section className="grid gap-5 lg:grid-cols-2">
                <div className="card-surface p-5">
                  <h3 className="text-lg font-extrabold">
                    Nguyên nhân Thua &amp; Cách Chiến thắng
                  </h3>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <div className="mb-2 text-xs font-bold text-chess-loss">
                        Lý do thua
                      </div>
                      <div className="space-y-2">
                        {Object.entries(metrics.lossReasons)
                          .sort((a, b) => b[1] - a[1])
                          .map(([code, count]) => {
                            const share = Math.round(pct(count, metrics.losses));
                            return (
                              <div
                                key={code}
                                className="rounded-lg bg-elevated p-2.5 text-xs"
                              >
                                <div className="flex justify-between">
                                  <span>{LOSS_REASON_LABELS[code] || code}</span>
                                  <strong>
                                    {count} ({share}%)
                                  </strong>
                                </div>
                                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-base">
                                  <div
                                    className="h-full bg-chess-loss"
                                    style={{ width: `${share}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 text-xs font-bold text-chess-win">
                        Cách thắng
                      </div>
                      <div className="space-y-2">
                        {Object.entries(metrics.winReasons)
                          .sort((a, b) => b[1] - a[1])
                          .map(([code, count]) => {
                            const share = Math.round(pct(count, metrics.wins));
                            return (
                              <div
                                key={code}
                                className="rounded-lg bg-elevated p-2.5 text-xs"
                              >
                                <div className="flex justify-between">
                                  <span>{WIN_REASON_LABELS[code] || code}</span>
                                  <strong>
                                    {count} ({share}%)
                                  </strong>
                                </div>
                                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-base">
                                  <div
                                    className="h-full bg-chess-win"
                                    style={{ width: `${share}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="card-surface p-5">
                  <h3 className="text-lg font-extrabold">
                    Tâm lý &ldquo;Tilt&rdquo; &amp; Khung giờ vàng
                  </h3>
                  <div className="mt-3 space-y-2.5 text-xs text-slate-300">
                    <div className="rounded-lg border border-slate-400/15 bg-elevated p-3">
                      {metrics.postTiltGames >= 3 ? (
                        metrics.tiltDrop >=
                        metrics.eloTier.thresholds.tiltDropWarnPct ? (
                          <span>
                            🔥 <strong className="text-white">Cảnh báo Tilt:</strong>{" "}
                            Sau chuỗi thua 2+ ván, tỷ lệ thắng tụt còn{" "}
                            <strong className="text-chess-loss">
                              {Math.round(metrics.postTiltWinRate)}%
                            </strong>{" "}
                            (giảm {Math.round(metrics.tiltDrop)}%).
                          </span>
                        ) : (
                          <span>
                            🧘{" "}
                            <strong className="text-white">Tâm lý vững:</strong>{" "}
                            Sau 2+ ván thua liên tiếp, bạn vẫn thắng{" "}
                            <strong className="text-chess-win">
                              {Math.round(metrics.postTiltWinRate)}%
                            </strong>
                            .
                          </span>
                        )
                      ) : (
                        <span>
                          🧘{" "}
                          <strong className="text-white">Kiểm soát tốt:</strong>{" "}
                          Chuỗi thua dài nhất chỉ là {metrics.maxLoseStreak} ván.
                        </span>
                      )}
                    </div>
                    {metrics.liveTimedGames >= 5 && (
                      <div className="rounded-lg border border-slate-400/15 bg-elevated p-3">
                        ⏱ <strong className="text-white">Time Trouble:</strong>{" "}
                        {metrics.timeTroubleGames}/{metrics.liveTimedGames} ván (
                        {Math.round(metrics.timeTroubleRate)}%) rơi vào cảnh cạn
                        giờ cuối trận.
                      </div>
                    )}
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      metrics.tod.morning,
                      metrics.tod.afternoon,
                      metrics.tod.evening,
                      metrics.tod.night,
                    ].map((b) => {
                      const wr = b.total ? Math.round(pct(b.wins, b.total)) : null;
                      return (
                        <div
                          key={b.label}
                          className="rounded-lg border border-slate-400/15 bg-elevated p-2.5 text-center"
                        >
                          <div className="text-[10px] text-slate-400">
                            {b.label}
                          </div>
                          <div className="mt-1 text-base font-extrabold">
                            {wr !== null ? `${wr}%` : "—"}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {b.total} ván
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* Coaching Plan */}
              <section className="card-surface border-chess-green/35 bg-gradient-to-br from-surface to-[#162018] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-chess-bright">
                      Huấn luyện viên Cá nhân • {metrics.eloTier.label}
                    </span>
                    <h3 className="text-lg font-extrabold">
                      Đánh giá Năng lực &amp; Lộ trình Bứt phá Elo
                    </h3>
                  </div>
                  {isAuthenticated ? (
                    <div className="flex flex-col items-end gap-1">
                      <button
                        type="button"
                        onClick={handleAddRoadmapTasks}
                        disabled={savingTasks}
                        className="btn-chess py-1.5 text-xs"
                      >
                        <BookmarkPlus className="h-3.5 w-3.5" />
                        {savingTasks ? "Đang thêm..." : "Đưa vào Bảng học tập"}
                      </button>
                      {taskMsg && (
                        <span className="text-[11px] font-semibold text-chess-bright">
                          {taskMsg}
                        </span>
                      )}
                    </div>
                  ) : (
                    <Link href="/login" className="btn-ghost py-1.5 text-xs">
                      Đăng nhập để lưu lộ trình
                    </Link>
                  )}
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-chess-win/25 bg-chess-win/5 p-4">
                    <h4 className="text-sm font-bold text-chess-win">
                      ✅ Điểm mạnh nổi bật
                    </h4>
                    <ul className="mt-2.5 space-y-2 text-xs text-slate-200">
                      {metrics.strengths.map((s) => (
                        <li key={s}>• {s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-chess-loss/25 bg-chess-loss/5 p-4">
                    <h4 className="text-sm font-bold text-chess-loss">
                      ⚠️ Điểm nghẽn cần khắc phục
                    </h4>
                    <ul className="mt-2.5 space-y-2 text-xs text-slate-200">
                      {metrics.weaknesses.map((w) => (
                        <li key={w}>• {w}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-3">
                  {metrics.roadmap.map((card) => (
                    <div
                      key={card.title}
                      className="flex flex-col rounded-xl border border-slate-400/15 bg-base/70 p-4"
                    >
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-chess-gold">
                        {card.step}
                      </span>
                      <h5 className="mt-1 text-sm font-bold text-white">
                        {card.title}
                      </h5>
                      <p className="mt-1.5 text-xs text-slate-300">
                        {card.desc}
                      </p>
                      <div className="mt-auto border-t border-dashed border-slate-400/20 pt-2.5 text-[11px] font-semibold text-chess-bright">
                        👉 {card.drill}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Recent Games Table */}
              <section className="card-surface p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-extrabold">
                    Các ván đấu gần đây
                  </h3>
                  <select
                    value={recentFilter}
                    onChange={(e) => setRecentFilter(e.target.value)}
                    className="input-dark w-auto py-1.5 text-xs"
                  >
                    <option value="all">Tất cả kết quả</option>
                    <option value="loss">Các ván Thua</option>
                    <option value="win">Các ván Thắng</option>
                    <option value="timeout">Hết giờ</option>
                    <option value="short_loss">Thua nhanh (&lt; 22 nước)</option>
                  </select>
                </div>

                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-400/15 text-[11px] uppercase text-slate-400">
                        <th className="py-2.5 pr-3">Ngày</th>
                        <th className="py-2.5 pr-3">Thể thức</th>
                        <th className="py-2.5 pr-3">Quân</th>
                        <th className="py-2.5 pr-3">Đối thủ</th>
                        <th className="py-2.5 pr-3">Khai cuộc</th>
                        <th className="py-2.5 pr-3">Nước</th>
                        <th className="py-2.5 pr-3">Kết quả</th>
                        <th className="py-2.5">Xem lại</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentGames.map((g, i) => (
                        <tr
                          key={`${g.url}-${i}`}
                          className="border-b border-slate-400/10 hover:bg-hover/60"
                        >
                          <td className="py-2.5 pr-3 text-slate-300">
                            {new Date(g.endTimeMs).toLocaleDateString("vi-VN")}
                          </td>
                          <td className="py-2.5 pr-3">
                            {TIME_CLASS_NAMES[g.timeClass]} ({g.playerRating})
                          </td>
                          <td className="py-2.5 pr-3">
                            {g.color === "white" ? "⬜ Trắng" : "⬛ Đen"}
                          </td>
                          <td className="py-2.5 pr-3">
                            <strong>{g.oppUsername}</strong>{" "}
                            <span className="text-slate-400">
                              ({g.oppRating})
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-slate-300">
                            {g.opening}
                          </td>
                          <td className="py-2.5 pr-3">{g.moveCount || "—"}</td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                                g.outcome === "win"
                                  ? "bg-chess-win/15 text-chess-win"
                                  : g.outcome === "draw"
                                  ? "bg-slate-400/15 text-slate-300"
                                  : "bg-chess-loss/15 text-chess-loss"
                              }`}
                            >
                              {g.outcome === "win"
                                ? "Thắng"
                                : g.outcome === "draw"
                                ? "Hòa"
                                : "Thua"}
                              {typeof g.accuracy === "number"
                                ? ` • ${g.accuracy.toFixed(1)}%`
                                : ""}
                            </span>
                          </td>
                          <td className="py-2.5">
                            <div className="flex items-center gap-1.5">
                              {g.pgn && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedGame(g)}
                                  className="inline-flex items-center gap-1 rounded-md border border-chess-green/50 bg-chess-green/15 px-2.5 py-1 text-[11px] font-bold text-chess-bright hover:bg-chess-green hover:text-[#0b1106]"
                                >
                                  <Cpu className="h-3 w-3" />
                                  Bàn cờ
                                </button>
                              )}
                              <a
                                href={g.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border border-slate-400/20 bg-elevated px-2 py-1 text-[11px] font-semibold text-slate-300 hover:border-chess-green hover:text-white"
                                title={`Mở trên ${
                                  g.platform === "lichess"
                                    ? "Lichess"
                                    : "Chess.com"
                                }`}
                              >
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {selectedGame && (
        <InteractiveBoardModal
          game={selectedGame}
          isAuthenticated={isAuthenticated}
          eloTierKey={metrics?.eloTier.key || "developing"}
          onClose={() => setSelectedGame(null)}
        />
      )}
    </div>
  );
}
