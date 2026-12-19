export interface EngineEval {
  fen: string;
  depth: number;
  scoreCp: number; // Always from White's perspective (+ = White better)
  mate: number | null; // Positive = White mates in N, Negative = Black mates in N
  bestMove: string | null; // UCI e.g. "e2e4"
  pv: string;
}

export type MoveQuality = "best" | "good" | "inaccuracy" | "mistake" | "blunder";

export interface MoveReviewResult {
  ply: number; // 1-based half-move index
  san: string;
  color: "w" | "b";
  evalAfter: EngineEval;
  cpLoss: number;
  quality: MoveQuality;
}

export function classifyCpLoss(cpLoss: number): MoveQuality {
  if (cpLoss >= 200) return "blunder";
  if (cpLoss >= 100) return "mistake";
  if (cpLoss >= 50) return "inaccuracy";
  if (cpLoss <= 10) return "best";
  return "good";
}

export function formatEvalLabel(ev: EngineEval | null): string {
  if (!ev) return "0.0";
  if (ev.mate !== null) {
    return ev.mate > 0 ? `+M${ev.mate}` : `-M${Math.abs(ev.mate)}`;
  }
  const pawns = ev.scoreCp / 100;
  return `${pawns >= 0 ? "+" : ""}${pawns.toFixed(1)}`;
}

/**
 * Compute eval bar fill percentage for White (0% = Black winning, 100% = White winning)
 */
export function evalToWhiteBarPct(ev: EngineEval | null): number {
  if (!ev) return 50;
  if (ev.mate !== null) return ev.mate > 0 ? 96 : 4;
  // Smooth sigmoid-like clamp around +-600 cp
  const clamped = Math.max(-800, Math.min(800, ev.scoreCp));
  return Math.round(50 + (50 * (2 / (1 + Math.exp(-clamped / 240)) - 1)));
}

export class StockfishClient {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private currentAbort: (() => void) | null = null;

  init(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;
    if (typeof window === "undefined") {
      return Promise.reject(new Error("Stockfish chỉ chạy trên trình duyệt."));
    }

    this.readyPromise = new Promise((resolve, reject) => {
      try {
        const worker = new Worker("/stockfish/stockfish.js");
        this.worker = worker;

        const onMessage = (e: MessageEvent<string>) => {
          const line = typeof e.data === "string" ? e.data : "";
          if (line === "uciok") {
            worker.removeEventListener("message", onMessage);
            resolve();
          }
        };

        worker.addEventListener("message", onMessage);
        worker.addEventListener("error", (err) => {
          reject(err);
        });

        worker.postMessage("uci");
      } catch (err) {
        reject(err);
      }
    });

    return this.readyPromise;
  }

  stop() {
    if (this.currentAbort) {
      this.currentAbort();
      this.currentAbort = null;
    }
    this.worker?.postMessage("stop");
  }

  async evaluateFen(
    fen: string,
    depth = 12,
    onProgress?: (ev: EngineEval) => void
  ): Promise<EngineEval> {
    await this.init();
    const worker = this.worker;
    if (!worker) throw new Error("Stockfish worker chưa sẵn sàng.");

    this.stop();

    const isWhiteToMove = fen.split(" ")[1] === "w";

    return new Promise<EngineEval>((resolve) => {
      let latestEval: EngineEval = {
        fen,
        depth: 0,
        scoreCp: 0,
        mate: null,
        bestMove: null,
        pv: "",
      };
      let finished = false;

      const cleanup = () => {
        if (finished) return;
        finished = true;
        worker.removeEventListener("message", onMessage);
        if (this.currentAbort === abort) {
          this.currentAbort = null;
        }
      };

      const abort = () => {
        cleanup();
        resolve(latestEval);
      };
      this.currentAbort = abort;

      const onMessage = (e: MessageEvent<string>) => {
        const line = typeof e.data === "string" ? e.data : "";

        if (line.startsWith("info ") && line.includes("score ")) {
          const depthMatch = line.match(/\bdepth\s+(\d+)/);
          const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/);
          const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/);
          const pvMatch = line.match(/\bpv\s+(.+)$/);

          const parsedDepth = depthMatch ? parseInt(depthMatch[1], 10) : latestEval.depth;
          let scoreCp = latestEval.scoreCp;
          let mate: number | null = null;

          if (mateMatch) {
            const rawMate = parseInt(mateMatch[1], 10);
            mate = isWhiteToMove ? rawMate : -rawMate;
            scoreCp = mate > 0 ? 10000 - Math.abs(mate) * 10 : -10000 + Math.abs(mate) * 10;
          } else if (cpMatch) {
            const rawCp = parseInt(cpMatch[1], 10);
            scoreCp = isWhiteToMove ? rawCp : -rawCp;
          }

          const pv = pvMatch ? pvMatch[1].trim() : latestEval.pv;
          const bestFromPv = pv ? pv.split(" ")[0] : null;

          latestEval = {
            fen,
            depth: parsedDepth,
            scoreCp,
            mate,
            bestMove: bestFromPv || latestEval.bestMove,
            pv,
          };

          if (onProgress) onProgress(latestEval);
        } else if (line.startsWith("bestmove ")) {
          const bm = line.split(" ")[1];
          if (bm && bm !== "(none)") {
            latestEval = { ...latestEval, bestMove: bm };
          }
          cleanup();
          resolve(latestEval);
        }
      };

      worker.addEventListener("message", onMessage);
      worker.postMessage(`position fen ${fen}`);
      worker.postMessage(`go depth ${depth}`);
    });
  }

  terminate() {
    this.stop();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.readyPromise = null;
    }
  }
}
