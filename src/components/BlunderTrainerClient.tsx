"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import {
  CheckCircle2,
  ExternalLink,
  Lightbulb,
  Eye,
  Trash2,
  RotateCcw,
  ArrowRight,
  Swords,
} from "lucide-react";
import type { Square } from "react-chessboard/dist/chessboard/types";

export interface BlunderPuzzleItem {
  id: string;
  platform: string;
  sourceGameUrl: string | null;
  openingName: string;
  fen: string;
  playedMoveUci: string;
  playedMoveSan: string;
  bestMoveUci: string;
  bestMoveSan: string;
  cpLoss: number;
  moveNumber: number;
  side: string;
  eloTierKey: string;
  attempts: number;
  solved: boolean;
  createdAt: string;
}

type FeedbackState = {
  type: "idle" | "wrong" | "blunder" | "success" | "revealed";
  text: string;
};

export function BlunderTrainerClient({
  initialPuzzles,
}: {
  initialPuzzles: BlunderPuzzleItem[];
}) {
  const [puzzles, setPuzzles] = useState<BlunderPuzzleItem[]>(initialPuzzles);
  const [filter, setFilter] = useState<"unsolved" | "solved" | "all">(
    "unsolved"
  );
  const [activeId, setActiveId] = useState<string | null>(
    initialPuzzles.find((p) => !p.solved)?.id ?? initialPuzzles[0]?.id ?? null
  );

  const [displayFen, setDisplayFen] = useState<string | null>(null);
  const [hintShown, setHintShown] = useState(false);
  const [answerShown, setAnswerShown] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>({
    type: "idle",
    text: "Hãy kéo quân trên bàn cờ để tìm nước đi tốt hơn nước bạn đã đi trong ván gốc.",
  });

  const filteredList = useMemo(() => {
    if (filter === "unsolved") return puzzles.filter((p) => !p.solved);
    if (filter === "solved") return puzzles.filter((p) => p.solved);
    return puzzles;
  }, [puzzles, filter]);

  const activePuzzle = useMemo(() => {
    return (
      puzzles.find((p) => p.id === activeId) ?? filteredList[0] ?? null
    );
  }, [activeId, filteredList, puzzles]);

  const boardFen = displayFen || activePuzzle?.fen || new Chess().fen();

  function selectPuzzle(p: BlunderPuzzleItem) {
    setActiveId(p.id);
    setDisplayFen(null);
    setHintShown(false);
    setAnswerShown(false);
    setFeedback({
      type: "idle",
      text: "Hãy kéo quân trên bàn cờ để tìm nước đi tốt hơn nước bạn đã đi trong ván gốc.",
    });
  }

  async function recordResult(id: string, solved: boolean) {
    try {
      const res = await fetch(`/api/puzzles/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          incrementAttempt: true,
          ...(solved ? { solved: true } : {}),
        }),
      });
      if (res.ok) {
        setPuzzles((prev) =>
          prev.map((p) =>
            p.id === id
              ? {
                  ...p,
                  attempts: p.attempts + 1,
                  solved: solved ? true : p.solved,
                }
              : p
          )
        );
      }
    } catch {
      // Keep UI responsive even if network blips
    }
  }

  function handlePieceDrop(sourceSquare: Square, targetSquare: Square): boolean {
    if (!activePuzzle) return false;
    const chess = new Chess(activePuzzle.fen);

    let move;
    try {
      move = chess.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: "q",
      });
    } catch {
      return false;
    }
    if (!move) return false;

    const uci = `${move.from}${move.to}`;
    const bestPrefix = activePuzzle.bestMoveUci.slice(0, 4);
    const playedPrefix = activePuzzle.playedMoveUci.slice(0, 4);

    if (uci === bestPrefix) {
      setDisplayFen(chess.fen());
      setFeedback({
        type: "success",
        text: `Chính xác! ${move.san} là nước đi tốt nhất theo Stockfish (tránh mất ${activePuzzle.cpLoss} cp).`,
      });
      if (!activePuzzle.solved) {
        recordResult(activePuzzle.id, true);
      }
      return true;
    }

    if (uci === playedPrefix) {
      setFeedback({
        type: "blunder",
        text: `Đây chính là nước sai (${activePuzzle.playedMoveSan}, mất ${activePuzzle.cpLoss} cp) trong ván gốc! Hãy thử tìm nước khác nhé.`,
      });
      recordResult(activePuzzle.id, false);
      return false;
    }

    setFeedback({
      type: "wrong",
      text: `Nước ${move.san} hợp lệ nhưng chưa phải phương án tối ưu. Hãy thử lại hoặc bấm "Gợi ý"!`,
    });
    recordResult(activePuzzle.id, false);
    return false;
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/puzzles/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      const next = puzzles.filter((p) => p.id !== id);
      setPuzzles(next);
      if (activeId === id) {
        const nextPick = next.find((p) => !p.solved) ?? next[0] ?? null;
        if (nextPick) selectPuzzle(nextPick);
        else setActiveId(null);
      }
    }
  }

  function handleNextUnsolved() {
    const next = puzzles.find((p) => !p.solved && p.id !== activePuzzle?.id);
    if (next) selectPuzzle(next);
  }

  const solvedCount = puzzles.filter((p) => p.solved).length;

  const customSquareStyles = useMemo(() => {
    if (!activePuzzle || !hintShown) return {};
    const fromSq = activePuzzle.bestMoveUci.slice(0, 2);
    return {
      [fromSq]: { backgroundColor: "rgba(245, 158, 11, 0.55)" },
    };
  }, [activePuzzle, hintShown]);

  const customArrows = useMemo((): Array<[Square, Square, string]> => {
    if (!activePuzzle || !answerShown || activePuzzle.bestMoveUci.length < 4) {
      return [];
    }
    return [
      [
        activePuzzle.bestMoveUci.slice(0, 2) as Square,
        activePuzzle.bestMoveUci.slice(2, 4) as Square,
        "rgba(74, 222, 128, 0.9)",
      ],
    ];
  }, [activePuzzle, answerShown]);

  if (puzzles.length === 0) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <div className="card-surface p-8 text-center">
          <Swords className="mx-auto h-10 w-10 text-chess-bright" />
          <h1 className="mt-3 text-2xl font-extrabold">
            Blunder Trainer — Tự sửa sai từ chính ván thua
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            Bạn chưa có bài tập nào. Hãy vào trang{" "}
            <strong className="text-white">Phân tích</strong>, mở{" "}
            <strong className="text-white">Bàn cờ</strong> của một ván thua →
            bấm{" "}
            <strong className="text-chess-bright">
              Phân tích toàn ván (Blunder / ACPL)
            </strong>{" "}
            → bấm{" "}
            <strong className="text-chess-bright">
              Lưu nước sai thành bài tập
            </strong>
            .
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/" className="btn-chess">
              Đi tới trang Phân tích
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/dashboard" className="btn-ghost">
              Về Bảng điều khiển
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">
            Blunder Trainer — Luyện sửa sai cá nhân
          </h1>
          <p className="text-sm text-slate-400">
            Đã giải đúng{" "}
            <strong className="text-chess-win">
              {solvedCount}/{puzzles.length}
            </strong>{" "}
            thế cờ sai lầm trích xuất từ chính ván đấu của bạn.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              { id: "unsolved", label: "Chưa giải" },
              { id: "solved", label: "Đã giải" },
              { id: "all", label: "Tất cả" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                filter === f.id
                  ? "border-chess-green bg-chess-green text-[#0b1106]"
                  : "border-slate-400/20 bg-elevated text-slate-300 hover:border-chess-green/60"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
        {/* Interactive Board */}
        <section className="card-surface flex flex-col items-center p-4 sm:p-5">
          {activePuzzle && (
            <>
              <div className="mb-3 flex w-full max-w-[480px] flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-white">
                    {activePuzzle.openingName}
                  </span>{" "}
                  <span className="text-slate-400">
                    • Nước {activePuzzle.moveNumber} (
                    {activePuzzle.side === "w" ? "Trắng đi" : "Đen đi"})
                  </span>
                </div>
                <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-[11px] font-bold text-red-300">
                  Mất -{activePuzzle.cpLoss} cp
                </span>
              </div>

              <div className="w-full max-w-[480px] overflow-hidden rounded-xl border border-slate-400/20 shadow-xl">
                <Chessboard
                  position={boardFen}
                  boardOrientation={
                    activePuzzle.side === "w" ? "white" : "black"
                  }
                  onPieceDrop={handlePieceDrop}
                  customDarkSquareStyle={{ backgroundColor: "#4b6b3a" }}
                  customLightSquareStyle={{ backgroundColor: "#d8dec8" }}
                  customSquareStyles={customSquareStyles}
                  customArrows={customArrows}
                  animationDuration={180}
                />
              </div>

              {/* Feedback Banner */}
              <div
                className={`mt-3 w-full max-w-[480px] rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                  feedback.type === "success"
                    ? "border-chess-win/40 bg-chess-win/10 text-chess-win"
                    : feedback.type === "blunder"
                    ? "border-red-500/40 bg-red-500/15 text-red-200"
                    : feedback.type === "wrong"
                    ? "border-amber-400/40 bg-amber-400/10 text-amber-200"
                    : "border-slate-400/20 bg-elevated text-slate-200"
                }`}
              >
                {feedback.text}
              </div>

              {/* Trainer Actions */}
              <div className="mt-3 flex w-full max-w-[480px] flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHintShown(true)}
                    className="btn-ghost py-1.5 text-xs"
                  >
                    <Lightbulb className="h-3.5 w-3.5 text-chess-gold" />
                    Gợi ý
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAnswerShown(true);
                      setFeedback({
                        type: "revealed",
                        text: `Đáp án Stockfish: ${activePuzzle.bestMoveSan} (thay vì nước sai ${activePuzzle.playedMoveSan}).`,
                      });
                    }}
                    className="btn-ghost py-1.5 text-xs"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Xem đáp án
                  </button>
                  <button
                    type="button"
                    onClick={() => selectPuzzle(activePuzzle)}
                    className="btn-ghost py-1.5 text-xs"
                    title="Làm lại"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {activePuzzle.sourceGameUrl && (
                    <a
                      href={activePuzzle.sourceGameUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-ghost py-1.5 text-xs"
                      title="Mở ván gốc"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={handleNextUnsolved}
                    className="btn-chess py-1.5 text-xs"
                  >
                    Bài tiếp
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Puzzle Queue */}
        <section className="card-surface flex max-h-[600px] flex-col p-4">
          <h2 className="mb-3 text-sm font-extrabold uppercase tracking-wider text-slate-300">
            Danh sách bài tập ({filteredList.length})
          </h2>

          {filteredList.length === 0 ? (
            <div className="rounded-lg bg-elevated p-5 text-center text-xs text-slate-400">
              Không có bài tập nào trong bộ lọc này.
            </div>
          ) : (
            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {filteredList.map((p) => {
                const isActive = activePuzzle?.id === p.id;
                return (
                  <div
                    key={p.id}
                    className={`flex items-start justify-between gap-2 rounded-xl border p-3 transition cursor-pointer ${
                      isActive
                        ? "border-chess-green bg-chess-green/15"
                        : "border-slate-400/15 bg-elevated hover:border-chess-green/50"
                    }`}
                    onClick={() => selectPuzzle(p)}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                        {p.solved && (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-chess-win" />
                        )}
                        <span className="truncate">{p.openingName}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        Nước {p.moveNumber} • {p.side === "w" ? "Trắng" : "Đen"}{" "}
                        • -{p.cpLoss} cp • {p.attempts} lần thử
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(p.id);
                      }}
                      className="rounded p-1 text-slate-400 hover:bg-chess-loss/15 hover:text-chess-loss"
                      title="Xóa bài tập"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
