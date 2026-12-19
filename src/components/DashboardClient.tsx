"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Save,
  History,
  Target,
  Trash2,
  Eye,
  X,
  GitCompare,
  ExternalLink,
  CheckCircle2,
  Swords,
} from "lucide-react";

interface TrainingTaskItem {
  id: string;
  title: string;
  description: string;
  drillText: string;
  category: string;
  eloTierKey: string;
  isCompleted: boolean;
  createdAt: string;
}

interface RadarAxisSnapshot {
  key: string;
  label: string;
  score: number;
  hint?: string;
}

interface SavedReportItem {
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
  summaryJson: {
    radarAxes?: RadarAxisSnapshot[];
    whiteWinRate?: number;
    blackWinRate?: number;
    earlyLossRatio?: number;
    timeoutLossShare?: number;
    tiltDrop?: number;
  };
  createdAt: string;
}

interface DashboardUser {
  id: string;
  email: string;
  name: string;
  role: string;
  chessComUsername: string | null;
  lichessUsername: string | null;
  targetElo: number | null;
}

function formatDelta(val: number, suffix = "") {
  if (val > 0) return <span className="text-chess-win">+{val}{suffix}</span>;
  if (val < 0) return <span className="text-chess-loss">{val}{suffix}</span>;
  return <span className="text-slate-400">0{suffix}</span>;
}

export function DashboardClient({
  user,
  initialReports,
  initialTasks = [],
  puzzleStats = { total: 0, solved: 0 },
}: {
  user: DashboardUser;
  initialReports: SavedReportItem[];
  initialTasks?: TrainingTaskItem[];
  puzzleStats?: { total: number; solved: number };
}) {
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [chessComUsername, setChessComUsername] = useState(
    user.chessComUsername || ""
  );
  const [lichessUsername, setLichessUsername] = useState(
    user.lichessUsername || ""
  );
  const [targetElo, setTargetElo] = useState(
    user.targetElo ? String(user.targetElo) : ""
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [reports, setReports] = useState<SavedReportItem[]>(initialReports);
  const [tasks, setTasks] = useState<TrainingTaskItem[]>(initialTasks);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [activeSnapshot, setActiveSnapshot] = useState<SavedReportItem | null>(
    null
  );
  const [compareIds, setCompareIds] = useState<string[]>([]);

  async function handleUpdateProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          chessComUsername: chessComUsername.trim(),
          lichessUsername: lichessUsername.trim(),
          targetElo: targetElo ? Number(targetElo) : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Không thể cập nhật hồ sơ.");
        return;
      }
      setMessage("Đã cập nhật hồ sơ thành công!");
      router.refresh();
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleTask(task: TrainingTaskItem) {
    const nextVal = !task.isCompleted;
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, isCompleted: nextVal } : t))
    );
    try {
      const res = await fetch(`/api/tasks/${encodeURIComponent(task.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isCompleted: nextVal }),
      });
      if (!res.ok) {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === task.id ? { ...t, isCompleted: task.isCompleted } : t
          )
        );
      }
    } catch {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === task.id ? { ...t, isCompleted: task.isCompleted } : t
        )
      );
    }
  }

  async function handleDeleteTask(id: string) {
    const res = await fetch(`/api/tasks/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setTasks((prev) => prev.filter((t) => t.id !== id));
    }
  }

  async function handleDeleteReport(id: string) {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/analyses/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setReports((prev) => prev.filter((r) => r.id !== id));
        setCompareIds((prev) => prev.filter((cid) => cid !== id));
        if (activeSnapshot?.id === id) setActiveSnapshot(null);
      }
    } finally {
      setDeletingId(null);
    }
  }

  function toggleCompare(id: string) {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  }

  const comparePair =
    compareIds.length === 2
      ? compareIds
          .map((id) => reports.find((r) => r.id === id))
          .filter((x): x is SavedReportItem => Boolean(x))
          .sort(
            (a, b) =>
              new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          )
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Xin chào, {user.name} 👋</h1>
          <p className="text-sm text-slate-400">
            Quản lý tài khoản Chess.com / Lichess, mục tiêu Elo và so sánh tiến
            bộ qua các báo cáo đã lưu.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {user.chessComUsername && (
            <Link
              href={`/player/${encodeURIComponent(user.chessComUsername)}?platform=chesscom`}
              className="btn-chess"
            >
              Chess.com: @{user.chessComUsername}
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
          {user.lichessUsername && (
            <Link
              href={`/player/${encodeURIComponent(user.lichessUsername)}?platform=lichess`}
              className="btn-ghost"
            >
              Lichess: @{user.lichessUsername}
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
          {!user.chessComUsername && !user.lichessUsername && (
            <Link href="/" className="btn-chess">
              Phân tích ngay
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      </div>

      {/* Training Progress & Blunder Trainer Row */}
      <section className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.6fr)]">
        <div className="card-surface p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-chess-bright" />
              <h2 className="text-lg font-extrabold">
                Nhiệm vụ luyện tập cá nhân
              </h2>
            </div>
            {tasks.length > 0 && (
              <span className="rounded-full bg-chess-green/15 px-2.5 py-0.5 text-xs font-bold text-chess-bright">
                {tasks.filter((t) => t.isCompleted).length}/{tasks.length} hoàn thành
              </span>
            )}
          </div>

          {tasks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-400/20 bg-base/50 p-5 text-xs text-slate-400">
              Chưa có nhiệm vụ nào. Hãy phân tích một tài khoản ở trang{" "}
              <Link href="/" className="text-chess-bright underline">
                Phân tích
              </Link>{" "}
              rồi bấm{" "}
              <strong className="text-slate-200">
                &ldquo;Đưa vào Bảng học tập&rdquo;
              </strong>{" "}
              ở phần Lộ trình bứt phá Elo!
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="h-2 w-full overflow-hidden rounded-full bg-base">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-chess-green to-chess-bright transition-all"
                  style={{
                    width: `${Math.round(
                      (tasks.filter((t) => t.isCompleted).length /
                        tasks.length) *
                        100
                    )}%`,
                  }}
                />
              </div>

              {tasks.map((task) => (
                <div
                  key={task.id}
                  className={`flex items-start gap-3 rounded-xl border p-3 transition ${
                    task.isCompleted
                      ? "border-chess-win/20 bg-chess-win/5 opacity-80"
                      : "border-slate-400/15 bg-elevated"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={task.isCompleted}
                    onChange={() => handleToggleTask(task)}
                    className="mt-1 h-4 w-4 cursor-pointer accent-chess-green"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-bold ${
                          task.isCompleted
                            ? "text-slate-400 line-through"
                            : "text-white"
                        }`}
                      >
                        {task.title}
                      </span>
                      <span className="rounded bg-base px-1.5 py-0.5 text-[10px] font-semibold text-chess-gold">
                        {task.category}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {task.drillText}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteTask(task.id)}
                    className="rounded p-1 text-slate-400 hover:bg-chess-loss/15 hover:text-chess-loss"
                    title="Xóa nhiệm vụ"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card-surface flex flex-col justify-between border-chess-green/30 bg-gradient-to-br from-elevated to-[#152119] p-5">
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-chess-green/15 text-chess-bright">
              <Swords className="h-5 w-5" />
            </div>
            <h2 className="mt-3 text-lg font-extrabold text-white">
              Blunder Trainer
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Luyện kéo quân sửa sai trực tiếp trên chính các nước đi Blunder từ
              ván thua của bạn.
            </p>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-chess-bright">
                {puzzleStats.solved}
              </span>
              <span className="text-sm text-slate-400">
                / {puzzleStats.total} bài đã giải
              </span>
            </div>
          </div>

          <Link href="/trainer" className="btn-chess mt-5 w-full">
            Mở Blunder Trainer
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* Profile Settings */}
      <section className="card-surface p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <Target className="h-5 w-5 text-chess-bright" />
          <h2 className="text-lg font-extrabold">
            Hồ sơ &amp; Liên kết tài khoản cờ vua
          </h2>
        </div>

        <form
          onSubmit={handleUpdateProfile}
          className="grid gap-4 md:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Tên hiển thị
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input-dark"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Username Chess.com
            </label>
            <input
              type="text"
              value={chessComUsername}
              onChange={(e) => setChessComUsername(e.target.value)}
              placeholder="Ví dụ: gmlequangliem"
              spellCheck={false}
              className="input-dark"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Username Lichess
            </label>
            <input
              type="text"
              value={lichessUsername}
              onChange={(e) => setLichessUsername(e.target.value)}
              placeholder="Ví dụ: DrNykterstein"
              spellCheck={false}
              className="input-dark"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Mục tiêu Elo
            </label>
            <input
              type="number"
              min={300}
              max={3200}
              value={targetElo}
              onChange={(e) => setTargetElo(e.target.value)}
              placeholder="Ví dụ: 1800"
              className="input-dark"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 md:col-span-2 lg:col-span-4">
            <button type="submit" disabled={saving} className="btn-chess">
              <Save className="h-4 w-4" />
              {saving ? "Đang lưu..." : "Lưu thay đổi"}
            </button>
            {message && (
              <span className="text-xs font-semibold text-chess-bright">
                {message}
              </span>
            )}
            {error && (
              <span className="text-xs font-semibold text-chess-loss">
                {error}
              </span>
            )}
          </div>
        </form>
      </section>

      {/* Side-by-side comparison */}
      {comparePair && comparePair.length === 2 && (
        <section className="card-surface border-chess-green/40 bg-gradient-to-br from-elevated to-[#152119] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-chess-bright">
              <GitCompare className="h-4 w-4" />
              So sánh tiến bộ giữa 2 báo cáo đã lưu
            </div>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs text-slate-400 hover:text-white"
            >
              Bỏ chọn
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-400/15 text-[11px] uppercase text-slate-400">
                  <th className="py-2 pr-3">Chỉ số</th>
                  <th className="py-2 pr-3">
                    Cũ ({new Date(comparePair[0].createdAt).toLocaleDateString("vi-VN")})
                  </th>
                  <th className="py-2 pr-3">
                    Mới ({new Date(comparePair[1].createdAt).toLocaleDateString("vi-VN")})
                  </th>
                  <th className="py-2">Chênh lệch</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-400/10">
                  <td className="py-2 pr-3 font-semibold">Elo đại diện</td>
                  <td className="py-2 pr-3">{comparePair[0].representativeElo}</td>
                  <td className="py-2 pr-3">{comparePair[1].representativeElo}</td>
                  <td className="py-2 font-bold">
                    {formatDelta(
                      comparePair[1].representativeElo -
                        comparePair[0].representativeElo
                    )}
                  </td>
                </tr>
                <tr className="border-b border-slate-400/10">
                  <td className="py-2 pr-3 font-semibold">Tỷ lệ thắng</td>
                  <td className="py-2 pr-3">
                    {comparePair[0].winRate.toFixed(1)}%
                  </td>
                  <td className="py-2 pr-3">
                    {comparePair[1].winRate.toFixed(1)}%
                  </td>
                  <td className="py-2 font-bold">
                    {formatDelta(
                      Number(
                        (
                          comparePair[1].winRate - comparePair[0].winRate
                        ).toFixed(1)
                      ),
                      "%"
                    )}
                  </td>
                </tr>
                <tr className="border-b border-slate-400/10">
                  <td className="py-2 pr-3 font-semibold">Thua sớm (&lt;20n)</td>
                  <td className="py-2 pr-3">
                    {comparePair[0].summaryJson.earlyLossRatio ?? "—"}%
                  </td>
                  <td className="py-2 pr-3">
                    {comparePair[1].summaryJson.earlyLossRatio ?? "—"}%
                  </td>
                  <td className="py-2 font-bold">
                    {typeof comparePair[0].summaryJson.earlyLossRatio === "number" &&
                    typeof comparePair[1].summaryJson.earlyLossRatio === "number"
                      ? formatDelta(
                          Number(
                            (
                              comparePair[1].summaryJson.earlyLossRatio -
                              comparePair[0].summaryJson.earlyLossRatio
                            ).toFixed(1)
                          ),
                          "%"
                        )
                      : "—"}
                  </td>
                </tr>
                <tr className="border-b border-slate-400/10">
                  <td className="py-2 pr-3 font-semibold">Timeout share</td>
                  <td className="py-2 pr-3">
                    {comparePair[0].summaryJson.timeoutLossShare ?? "—"}%
                  </td>
                  <td className="py-2 pr-3">
                    {comparePair[1].summaryJson.timeoutLossShare ?? "—"}%
                  </td>
                  <td className="py-2 font-bold">
                    {typeof comparePair[0].summaryJson.timeoutLossShare === "number" &&
                    typeof comparePair[1].summaryJson.timeoutLossShare === "number"
                      ? formatDelta(
                          Number(
                            (
                              comparePair[1].summaryJson.timeoutLossShare -
                              comparePair[0].summaryJson.timeoutLossShare
                            ).toFixed(1)
                          ),
                          "%"
                        )
                      : "—"}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Saved Reports History */}
      <section className="card-surface p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-chess-bright" />
            <h2 className="text-lg font-extrabold">
              Lịch sử báo cáo phân tích đã lưu ({reports.length})
            </h2>
          </div>
          {reports.length >= 2 && (
            <span className="text-xs text-slate-400">
              Chọn 2 ô checkbox để so sánh tiến bộ
            </span>
          )}
        </div>

        {reports.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-400/20 bg-base/50 p-8 text-center text-sm text-slate-400">
            Bạn chưa lưu báo cáo nào. Hãy mở trang{" "}
            <Link href="/" className="text-chess-bright underline">
              Phân tích
            </Link>
            , chạy kiểm tra tài khoản Chess.com hoặc Lichess và bấm{" "}
            <strong className="text-slate-200">&ldquo;Lưu báo cáo&rdquo;</strong>.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-400/15 text-[11px] uppercase text-slate-400">
                  <th className="py-2.5 pr-2 w-8">SS</th>
                  <th className="py-2.5 pr-3">Ngày lưu</th>
                  <th className="py-2.5 pr-3">Tài khoản</th>
                  <th className="py-2.5 pr-3">Elo &amp; Bậc đánh giá</th>
                  <th className="py-2.5 pr-3">Số ván</th>
                  <th className="py-2.5 pr-3">Tỷ lệ thắng</th>
                  <th className="py-2.5 pr-3">Phong cách</th>
                  <th className="py-2.5">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => {
                  const isChecked = compareIds.includes(r.id);
                  const qs = new URLSearchParams({
                    platform: r.platform || "chesscom",
                    tc: r.timeClass || "all",
                    months: String(r.monthsCount || 3),
                  });
                  return (
                    <tr
                      key={r.id}
                      className={`border-b border-slate-400/10 hover:bg-hover/60 ${
                        isChecked ? "bg-chess-green/10" : ""
                      }`}
                    >
                      <td className="py-2.5 pr-2">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleCompare(r.id)}
                          className="h-4 w-4 accent-chess-green"
                          title="Chọn để so sánh"
                        />
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">
                        {new Date(r.createdAt).toLocaleDateString("vi-VN")}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-white">
                            @{r.chessComUsername}
                          </span>
                          <span className="rounded bg-elevated px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-300">
                            {r.platform === "lichess" ? "Lichess" : "Chess.com"}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="font-bold">{r.representativeElo}</span>{" "}
                        <span className="rounded-full bg-chess-green/15 px-2 py-0.5 text-[10px] font-semibold text-chess-bright">
                          {r.eloTierLabel}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">{r.totalGames}</td>
                      <td className="py-2.5 pr-3 font-bold text-chess-win">
                        {r.winRate.toFixed(1)}%
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">
                        {r.archetypeTitle}
                      </td>
                      <td className="py-2.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setActiveSnapshot(r)}
                            className="inline-flex items-center gap-1 rounded border border-chess-green/40 bg-chess-green/10 px-2 py-1 text-[11px] font-semibold text-chess-bright hover:bg-chess-green/20"
                          >
                            <Eye className="h-3 w-3" />
                            Snapshot
                          </button>
                          <Link
                            href={`/player/${encodeURIComponent(
                              r.chessComUsername
                            )}?${qs.toString()}`}
                            className="inline-flex items-center rounded border border-slate-400/20 bg-elevated p-1 text-slate-300 hover:border-chess-green hover:text-white"
                            title="Mở dữ liệu mới nhất"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDeleteReport(r.id)}
                            disabled={deletingId === r.id}
                            className="inline-flex items-center rounded border border-chess-loss/30 bg-chess-loss/10 p-1 text-chess-loss hover:bg-chess-loss/20 disabled:opacity-50"
                            title="Xóa báo cáo"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Snapshot Modal */}
      {activeSnapshot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setActiveSnapshot(null)}
        >
          <div
            className="card-surface w-full max-w-lg p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-400/15 pb-3">
              <div>
                <div className="text-sm font-extrabold text-white">
                  Snapshot: @{activeSnapshot.chessComUsername} (
                  {activeSnapshot.platform === "lichess"
                    ? "Lichess"
                    : "Chess.com"}
                  )
                </div>
                <div className="text-xs text-slate-400">
                  Lưu ngày{" "}
                  {new Date(activeSnapshot.createdAt).toLocaleString("vi-VN")} •{" "}
                  {activeSnapshot.eloTierLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveSnapshot(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-elevated hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg bg-elevated p-2.5">
                <div className="text-slate-400">Elo thật</div>
                <div className="text-lg font-extrabold">
                  {activeSnapshot.representativeElo}
                </div>
              </div>
              <div className="rounded-lg bg-elevated p-2.5">
                <div className="text-slate-400">Tỷ lệ thắng</div>
                <div className="text-lg font-extrabold text-chess-win">
                  {activeSnapshot.winRate.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-lg bg-elevated p-2.5">
                <div className="text-slate-400">Số ván</div>
                <div className="text-lg font-extrabold">
                  {activeSnapshot.totalGames}
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-300">
              <div className="rounded-lg bg-base p-2.5">
                Trắng:{" "}
                <strong className="text-white">
                  {activeSnapshot.summaryJson.whiteWinRate ?? "—"}%
                </strong>{" "}
                • Đen:{" "}
                <strong className="text-white">
                  {activeSnapshot.summaryJson.blackWinRate ?? "—"}%
                </strong>
              </div>
              <div className="rounded-lg bg-base p-2.5">
                Thua sớm:{" "}
                <strong className="text-white">
                  {activeSnapshot.summaryJson.earlyLossRatio ?? "—"}%
                </strong>{" "}
                • Timeout:{" "}
                <strong className="text-white">
                  {activeSnapshot.summaryJson.timeoutLossShare ?? "—"}%
                </strong>
              </div>
            </div>

            {Array.isArray(activeSnapshot.summaryJson.radarAxes) && (
              <div className="mt-4 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Điểm số 5 trục tại thời điểm lưu
                </div>
                {activeSnapshot.summaryJson.radarAxes.map((ax) => (
                  <div key={ax.key} className="text-xs">
                    <div className="flex justify-between font-semibold">
                      <span>{ax.label}</span>
                      <span className="text-chess-bright">{ax.score}/100</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-base">
                      <div
                        className="h-full bg-chess-bright"
                        style={{ width: `${ax.score}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
