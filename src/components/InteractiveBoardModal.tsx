"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Cpu,
  ExternalLink,
  FlipVertical2,
  Pause,
  Play,
  X,
  Loader2,
  BookmarkPlus,
} from "lucide-react";
import type { NormalizedGame } from "@/lib/chess/types";
import {
  StockfishClient,
  classifyCpLoss,
  evalToWhiteBarPct,
  formatEvalLabel,
  type EngineEval,
  type MoveQuality,
} from "@/lib/chess/stockfish-client";

interface ParsedStep {
  fen: string;
  san: string;
  from: string;
  to: string;
  color: "w" | "b";
  ply: number;
}

const QUALITY_BADGE: Record<
  MoveQuality,
  { symbol: string; cls: string; label: string } | null
> = {
  best: null,
  good: null,
  inaccuracy: {
    symbol: "?!",
    cls: "bg-amber-400/20 text-amber-300",
    label: "Chưa chuẩn",
  },
  mistake: {
    symbol: "?",
    cls: "bg-orange-500/20 text-orange-300",
    label: "Sai lầm",
  },
  blunder: {
    symbol: "??",
    cls: "bg-red-500/25 text-red-300",
    label: "Blunder",
  },
};

export function InteractiveBoardModal({
  game,
  isAuthenticated = false,
  eloTierKey = "developing",
  onClose,
}: {
  game: NormalizedGame;
  isAuthenticated?: boolean;
  eloTierKey?: string;
  onClose: () => void;
}) {
  const [orientation, setOrientation] = useState<"white" | "black">(game.color);
  const [ply, setPly] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);

  const [engineEnabled, setEngineEnabled] = useState(true);
  const [engineBusy, setEngineBusy] = useState(false);
  const [liveEval, setLiveEval] = useState<EngineEval | null>(null);
  const [evalCache, setEvalCache] = useState<Record<number, EngineEval>>({});

  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const scanCancelRef = useRef(false);
  const [savingPuzzles, setSavingPuzzles] = useState(false);
  const [puzzleSaveMsg, setPuzzleSaveMsg] = useState<string | null>(null);

  const engineRef = useRef<StockfishClient | null>(null);

  // Parse PGN into step-by-step FEN snapshots
  const parsed = useMemo(() => {
    const startFen = new Chess().fen();
    const steps: ParsedStep[] = [];
    if (!game.pgn) {
      return { startFen, steps, error: "Ván đấu này không có dữ liệu PGN." };
    }
    try {
      const chess = new Chess();
      // Strip clock/comment tags if chess.js struggles with any unusual header
      chess.loadPgn(game.pgn);
      const verbose = chess.history({ verbose: true });
      const replay = new Chess();
      verbose.forEach((mv, idx) => {
        replay.move(mv);
        steps.push({
          fen: replay.fen(),
          san: mv.san,
          from: mv.from,
          to: mv.to,
          color: mv.color,
          ply: idx + 1,
        });
      });
      return { startFen, steps, error: null };
    } catch {
      return {
        startFen,
        steps: [],
        error: "Không thể giải mã PGN của ván đấu này.",
      };
    }
  }, [game.pgn]);

  const totalPlies = parsed.steps.length;
  const currentStep = ply > 0 ? parsed.steps[ply - 1] : null;
  const currentFen = currentStep ? currentStep.fen : parsed.startFen;

  // Initialize Stockfish client on mount, terminate on unmount
  useEffect(() => {
    const client = new StockfishClient();
    engineRef.current = client;
    return () => {
      scanCancelRef.current = true;
      client.terminate();
      engineRef.current = null;
    };
  }, []);

  // Evaluate current position live when user navigates
  useEffect(() => {
    if (!engineEnabled || scanning || !engineRef.current) return;
    if (evalCache[ply]) {
      setLiveEval(evalCache[ply]);
      setEngineBusy(false);
      return;
    }

    let cancelled = false;
    setEngineBusy(true);
    engineRef.current
      .evaluateFen(currentFen, 11, (partial) => {
        if (!cancelled) setLiveEval(partial);
      })
      .then((finalEval) => {
        if (!cancelled) {
          setLiveEval(finalEval);
          setEvalCache((prev) => ({ ...prev, [ply]: finalEval }));
          setEngineBusy(false);
        }
      })
      .catch(() => {
        if (!cancelled) setEngineBusy(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentFen, engineEnabled, ply, scanning, evalCache]);

  // Auto-play timer
  useEffect(() => {
    if (!autoPlay) return;
    if (ply >= totalPlies) {
      setAutoPlay(false);
      return;
    }
    const timer = setTimeout(() => {
      setPly((p) => Math.min(totalPlies, p + 1));
    }, 950);
    return () => clearTimeout(timer);
  }, [autoPlay, ply, totalPlies]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") setPly((p) => Math.max(0, p - 1));
      else if (e.key === "ArrowRight") setPly((p) => Math.min(totalPlies, p + 1));
      else if (e.key === "ArrowUp") setPly(0);
      else if (e.key === "ArrowDown") setPly(totalPlies);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, totalPlies]);

  // Full-game Stockfish scan (detects Blunder / Mistake / Inaccuracy & ACPL)
  const handleScanFullGame = useCallback(async () => {
    if (!engineRef.current || totalPlies === 0) return;
    if (scanning) {
      scanCancelRef.current = true;
      engineRef.current.stop();
      setScanning(false);
      return;
    }

    setScanning(true);
    setScanProgress(0);
    scanCancelRef.current = false;
    setAutoPlay(false);

    const newCache: Record<number, EngineEval> = { ...evalCache };

    // Evaluate starting position (ply 0) and up to 200 half-moves (100 full moves) at depth 9
    const limit = Math.min(totalPlies, 200);
    for (let i = 0; i <= limit; i++) {
      if (scanCancelRef.current) break;
      const fen = i === 0 ? parsed.startFen : parsed.steps[i - 1].fen;
      if (!newCache[i] || newCache[i].depth < 8) {
        const res = await engineRef.current.evaluateFen(fen, 9);
        newCache[i] = res;
        setEvalCache({ ...newCache });
      }
      setScanProgress(Math.round(((i + 1) / (limit + 1)) * 100));
    }

    setScanning(false);
  }, [evalCache, parsed.startFen, parsed.steps, scanning, totalPlies]);

  // Compute move quality annotations from cached evals
  const moveQualities = useMemo(() => {
    const map: Record<number, { cpLoss: number; quality: MoveQuality }> = {};
    const playerColorChar = game.color === "white" ? "w" : "b";
    let playerLossSum = 0;
    let playerCount = 0;
    let blunders = 0;
    let mistakes = 0;
    let inaccuracies = 0;

    for (const step of parsed.steps) {
      const before = evalCache[step.ply - 1];
      const after = evalCache[step.ply];
      if (!before || !after) continue;

      const beforeClamped = Math.max(-1000, Math.min(1000, before.scoreCp));
      const afterClamped = Math.max(-1000, Math.min(1000, after.scoreCp));

      const rawLoss =
        step.color === "w"
          ? Math.max(0, beforeClamped - afterClamped)
          : Math.max(0, afterClamped - beforeClamped);

      const quality = classifyCpLoss(rawLoss);
      map[step.ply] = { cpLoss: Math.round(rawLoss), quality };

      if (step.color === playerColorChar) {
        playerLossSum += rawLoss;
        playerCount++;
        if (quality === "blunder") blunders++;
        else if (quality === "mistake") mistakes++;
        else if (quality === "inaccuracy") inaccuracies++;
      }
    }

    return {
      map,
      acpl: playerCount ? Math.round(playerLossSum / playerCount) : null,
      blunders,
      mistakes,
      inaccuracies,
      reviewedMoves: playerCount,
    };
  }, [evalCache, game.color, parsed.steps]);

  const handleSaveBlunders = useCallback(async () => {
    if (!isAuthenticated) return;
    const playerColorChar = game.color === "white" ? "w" : "b";
    const candidates = parsed.steps
      .filter((step) => {
        if (step.color !== playerColorChar) return false;
        const q = moveQualities.map[step.ply];
        const before = evalCache[step.ply - 1];
        return q && q.cpLoss >= 150 && before?.bestMove && before.bestMove.length >= 4;
      })
      .sort((a, b) => (moveQualities.map[b.ply]?.cpLoss ?? 0) - (moveQualities.map[a.ply]?.cpLoss ?? 0))
      .slice(0, 5);

    if (candidates.length === 0) {
      setPuzzleSaveMsg("Chưa phát hiện Blunder rõ rệt (≥150 cp) để tạo bài tập.");
      return;
    }

    const puzzles = [];
    for (const step of candidates) {
      const fenBefore = step.ply === 1 ? parsed.startFen : parsed.steps[step.ply - 2].fen;
      const beforeEval = evalCache[step.ply - 1];
      const bestUci = beforeEval?.bestMove || "";
      if (!bestUci || bestUci === `${step.from}${step.to}`) continue;

      let bestSan = bestUci;
      try {
        const tmp = new Chess(fenBefore);
        const mv = tmp.move({
          from: bestUci.slice(0, 2),
          to: bestUci.slice(2, 4),
          promotion: bestUci.length > 4 ? bestUci[4] : undefined,
        });
        if (mv) bestSan = mv.san;
      } catch {
        continue;
      }

      puzzles.push({
        platform: game.platform,
        sourceGameUrl: game.url,
        openingName: game.opening,
        fen: fenBefore,
        playedMoveUci: `${step.from}${step.to}`,
        playedMoveSan: step.san,
        bestMoveUci: bestUci,
        bestMoveSan: bestSan,
        cpLoss: moveQualities.map[step.ply].cpLoss,
        moveNumber: Math.ceil(step.ply / 2),
        side: step.color,
        eloTierKey,
      });
    }

    if (puzzles.length === 0) {
      setPuzzleSaveMsg("Không tạo được bài tập hợp lệ từ kết quả quét này.");
      return;
    }

    setSavingPuzzles(true);
    setPuzzleSaveMsg(null);
    try {
      const res = await fetch("/api/puzzles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ puzzles }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPuzzleSaveMsg(json.error || "Không thể lưu bài tập.");
      } else {
        setPuzzleSaveMsg(
          `Đã lưu ${json.savedCount} bài tập vào mục Luyện tập!`
        );
      }
    } catch {
      setPuzzleSaveMsg("Lỗi kết nối khi lưu bài tập.");
    } finally {
      setSavingPuzzles(false);
    }
  }, [
    eloTierKey,
    evalCache,
    game.color,
    game.opening,
    game.platform,
    game.url,
    isAuthenticated,
    moveQualities.map,
    parsed.startFen,
    parsed.steps,
  ]);

  // Group moves into pairs for readable move list
  const movePairs = useMemo(() => {
    const pairs: Array<{
      moveNum: number;
      white: ParsedStep;
      black: ParsedStep | null;
    }> = [];
    for (let i = 0; i < parsed.steps.length; i += 2) {
      pairs.push({
        moveNum: Math.floor(i / 2) + 1,
        white: parsed.steps[i],
        black: parsed.steps[i + 1] ?? null,
      });
    }
    return pairs;
  }, [parsed.steps]);

  // Highlight last move & Stockfish best move arrow
  const customSquareStyles = useMemo(() => {
    if (!currentStep) return {};
    return {
      [currentStep.from]: { backgroundColor: "rgba(245, 158, 11, 0.35)" },
      [currentStep.to]: { backgroundColor: "rgba(245, 158, 11, 0.45)" },
    };
  }, [currentStep]);

  const customArrows = useMemo((): Array<[string, string, string]> => {
    if (!engineEnabled || !liveEval?.bestMove || liveEval.bestMove.length < 4) {
      return [];
    }
    const from = liveEval.bestMove.slice(0, 2);
    const to = liveEval.bestMove.slice(2, 4);
    return [[from, to, "rgba(129, 182, 76, 0.85)"]];
  }, [engineEnabled, liveEval?.bestMove]);

  const whiteBarPct = evalToWhiteBarPct(liveEval);
  const evalText = formatEvalLabel(liveEval);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="card-surface flex max-h-[94vh] w-full max-w-[1060px] flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-400/15 bg-elevated px-4 py-3">
          <div>
            <div className="flex items-center gap-2 text-sm font-extrabold text-white">
              <span>
                {game.color === "white" ? "⬜ Bạn (Trắng)" : "⬛ Bạn (Đen)"} vs{" "}
                {game.oppUsername} ({game.oppRating})
              </span>
              <span className="rounded-full bg-chess-green/15 px-2 py-0.5 text-[10px] font-bold uppercase text-chess-bright">
                {game.platform === "lichess" ? "Lichess" : "Chess.com"}
              </span>
            </div>
            <div className="text-xs text-slate-400">
              {game.opening} • {game.moveCount} nước •{" "}
              {new Date(game.endTimeMs).toLocaleDateString("vi-VN")}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={game.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost py-1.5 text-xs"
            >
              Mở gốc <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-hover hover:text-white"
              aria-label="Đóng bàn cờ"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
          {/* Left: Eval bar + Board + Controls */}
          <div className="flex flex-col items-center gap-3">
            {parsed.error ? (
              <div className="rounded-xl border border-chess-loss/40 bg-chess-loss/10 p-6 text-center text-sm text-chess-loss">
                {parsed.error}
              </div>
            ) : (
              <div className="flex w-full max-w-[500px] items-stretch gap-2">
                {/* Eval Bar */}
                <div className="relative flex w-7 shrink-0 flex-col overflow-hidden rounded-lg border border-slate-400/20 bg-[#1c1f24]">
                  <div
                    className="mt-auto w-full bg-slate-100 transition-all duration-300"
                    style={{
                      height: `${orientation === "white" ? whiteBarPct : 100 - whiteBarPct}%`,
                    }}
                  />
                  <span
                    className={`absolute inset-x-0 text-center text-[9px] font-extrabold ${
                      whiteBarPct >= 50
                        ? "bottom-1 text-slate-900"
                        : "top-1 text-slate-100"
                    }`}
                  >
                    {evalText}
                  </span>
                </div>

                {/* Chessboard */}
                <div className="flex-1 overflow-hidden rounded-xl border border-slate-400/20 shadow-xl">
                  <Chessboard
                    position={currentFen}
                    boardOrientation={orientation}
                    arePiecesDraggable={false}
                    customDarkSquareStyle={{ backgroundColor: "#4b6b3a" }}
                    customLightSquareStyle={{ backgroundColor: "#d8dec8" }}
                    customSquareStyles={customSquareStyles}
                    customArrows={
                      customArrows as Array<
                        [
                          import("react-chessboard/dist/chessboard/types").Square,
                          import("react-chessboard/dist/chessboard/types").Square,
                          string,
                        ]
                      >
                    }
                    animationDuration={180}
                  />
                </div>
              </div>
            )}

            {/* Playback Controls */}
            <div className="flex w-full max-w-[500px] flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setAutoPlay(false);
                    setPly(0);
                  }}
                  className="btn-ghost p-2"
                  title="Về đầu (ArrowUp)"
                >
                  <ChevronFirst className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAutoPlay(false);
                    setPly((p) => Math.max(0, p - 1));
                  }}
                  className="btn-ghost p-2"
                  title="Lùi 1 nước (ArrowLeft)"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setAutoPlay((a) => !a)}
                  className="btn-chess px-3 py-2 text-xs"
                  title="Tự động chạy"
                >
                  {autoPlay ? (
                    <Pause className="h-4 w-4" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAutoPlay(false);
                    setPly((p) => Math.min(totalPlies, p + 1));
                  }}
                  className="btn-ghost p-2"
                  title="Tiến 1 nước (ArrowRight)"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAutoPlay(false);
                    setPly(totalPlies);
                  }}
                  className="btn-ghost p-2"
                  title="Về cuối (ArrowDown)"
                >
                  <ChevronLast className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setOrientation((o) => (o === "white" ? "black" : "white"))
                  }
                  className="btn-ghost py-1.5 text-xs"
                >
                  <FlipVertical2 className="h-3.5 w-3.5" />
                  Xoay bàn
                </button>
                <button
                  type="button"
                  onClick={() => setEngineEnabled((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                    engineEnabled
                      ? "border-chess-green bg-chess-green/15 text-chess-bright"
                      : "border-slate-400/20 bg-elevated text-slate-400"
                  }`}
                >
                  <Cpu className="mr-1 inline h-3.5 w-3.5" />
                  Stockfish {engineEnabled ? "BẬT" : "TẮT"}
                </button>
              </div>
            </div>
          </div>

          {/* Right: Engine Panel + Full-Game Review + Move List */}
          <div className="flex flex-col gap-3">
            {/* Engine Status */}
            <div className="rounded-xl border border-slate-400/15 bg-elevated p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Cpu className="h-4 w-4 text-chess-bright" />
                  <span>Stockfish 19 WASM</span>
                  {engineBusy && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-chess-bright" />
                  )}
                </div>
                <span className="rounded bg-base px-2 py-0.5 text-xs font-extrabold text-chess-bright">
                  {evalText} {liveEval?.depth ? `• d${liveEval.depth}` : ""}
                </span>
              </div>

              <div className="mt-2 text-[11px] text-slate-300">
                Nước tốt nhất:{" "}
                <strong className="text-white">
                  {liveEval?.bestMove || "—"}
                </strong>
              </div>

              <button
                type="button"
                onClick={handleScanFullGame}
                disabled={totalPlies === 0}
                className="btn-chess mt-3 w-full py-2 text-xs"
              >
                {scanning
                  ? `Dừng phân tích (${scanProgress}%)`
                  : "Phân tích toàn ván (Blunder / ACPL)"}
              </button>

              {scanning && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-base">
                  <div
                    className="h-full bg-chess-bright transition-all"
                    style={{ width: `${scanProgress}%` }}
                  />
                </div>
              )}

              {totalPlies > 200 && (
                <p className="mt-2 text-[10px] text-amber-300">
                  * Ván cờ dài hơn 100 nước: phân tích tự động giới hạn 100 nước đầu để giữ tốc độ trình duyệt ổn định.
                </p>
              )}

              {moveQualities.reviewedMoves > 0 && (
                <>
                  <div className="mt-3 grid grid-cols-4 gap-1.5 text-center text-[10px]">
                    <div className="rounded-lg bg-base p-1.5">
                      <div className="text-slate-400">ACPL</div>
                      <div className="text-sm font-extrabold text-white">
                        {moveQualities.acpl ?? "—"}
                      </div>
                    </div>
                    <div className="rounded-lg bg-red-500/10 p-1.5">
                      <div className="text-red-300">Blunder</div>
                      <div className="text-sm font-extrabold text-red-300">
                        {moveQualities.blunders}
                      </div>
                    </div>
                    <div className="rounded-lg bg-orange-500/10 p-1.5">
                      <div className="text-orange-300">Mistake</div>
                      <div className="text-sm font-extrabold text-orange-300">
                        {moveQualities.mistakes}
                      </div>
                    </div>
                    <div className="rounded-lg bg-amber-400/10 p-1.5">
                      <div className="text-amber-300">Inacc.</div>
                      <div className="text-sm font-extrabold text-amber-300">
                        {moveQualities.inaccuracies}
                      </div>
                    </div>
                  </div>

                  {isAuthenticated && (moveQualities.blunders > 0 || moveQualities.mistakes > 0) && (
                    <div className="mt-2.5">
                      <button
                        type="button"
                        onClick={handleSaveBlunders}
                        disabled={savingPuzzles || scanning}
                        className="btn-ghost w-full border-chess-green/40 py-1.5 text-[11px] text-chess-bright hover:bg-chess-green/15"
                      >
                        <BookmarkPlus className="h-3.5 w-3.5" />
                        {savingPuzzles
                          ? "Đang lưu bài tập..."
                          : "Lưu nước sai thành bài tập (Blunder Trainer)"}
                      </button>
                      {puzzleSaveMsg && (
                        <p className="mt-1 text-center text-[10px] font-semibold text-chess-bright">
                          {puzzleSaveMsg}
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Move List */}
            <div className="flex-1 overflow-y-auto rounded-xl border border-slate-400/15 bg-base/70 p-2.5 max-h-[340px]">
              <div className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Biên bản ván đấu ({totalPlies} nửa nước)
              </div>
              <div className="space-y-0.5 text-xs">
                {movePairs.map((pair) => {
                  const wQual = moveQualities.map[pair.white.ply]?.quality;
                  const bQual = pair.black
                    ? moveQualities.map[pair.black.ply]?.quality
                    : undefined;
                  const wBadge = wQual ? QUALITY_BADGE[wQual] : null;
                  const bBadge = bQual ? QUALITY_BADGE[bQual] : null;

                  return (
                    <div
                      key={pair.moveNum}
                      className="grid grid-cols-[32px_1fr_1fr] items-center gap-1"
                    >
                      <span className="text-right pr-1 text-[11px] text-slate-500">
                        {pair.moveNum}.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAutoPlay(false);
                          setPly(pair.white.ply);
                        }}
                        className={`flex items-center justify-between rounded px-2 py-1 text-left font-semibold transition ${
                          ply === pair.white.ply
                            ? "bg-chess-green text-[#0b1106]"
                            : "text-slate-200 hover:bg-elevated"
                        }`}
                      >
                        <span>{pair.white.san}</span>
                        {wBadge && (
                          <span
                            className={`rounded px-1 text-[10px] font-extrabold ${wBadge.cls}`}
                          >
                            {wBadge.symbol}
                          </span>
                        )}
                      </button>

                      {pair.black ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAutoPlay(false);
                            setPly(pair.black!.ply);
                          }}
                          className={`flex items-center justify-between rounded px-2 py-1 text-left font-semibold transition ${
                            ply === pair.black.ply
                              ? "bg-chess-green text-[#0b1106]"
                              : "text-slate-200 hover:bg-elevated"
                          }`}
                        >
                          <span>{pair.black.san}</span>
                          {bBadge && (
                            <span
                              className={`rounded px-1 text-[10px] font-extrabold ${bBadge.cls}`}
                            >
                              {bBadge.symbol}
                            </span>
                          )}
                        </button>
                      ) : (
                        <span />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
