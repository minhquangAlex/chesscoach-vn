import {
  ChessComProfile,
  ChessComStats,
  NormalizedGame,
  PlayerAnalysisPayload,
  TimeClass,
} from "./types";

const LICHESS_BASE = "https://lichess.org/api";
const USER_AGENT = "ChessCoachVN/1.0 (+https://chesscoach.vn)";

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const lichessCache = new Map<string, CacheEntry<PlayerAnalysisPayload>>();
const CACHE_TTL_MS = 5 * 60 * 1000;

interface LichessUserResponse {
  id: string;
  username: string;
  title?: string;
  createdAt?: number;
  seenAt?: number;
  url?: string;
  profile?: { realName?: string };
  perfs?: {
    rapid?: { rating?: number; games?: number };
    blitz?: { rating?: number; games?: number };
    bullet?: { rating?: number; games?: number };
    correspondence?: { rating?: number; games?: number };
    puzzle?: { rating?: number };
  };
}

interface LichessGameJson {
  id: string;
  rated?: boolean;
  variant?: string;
  speed?: string;
  status?: string;
  createdAt?: number;
  lastMoveAt?: number;
  winner?: "white" | "black";
  moves?: string;
  pgn?: string;
  clock?: { initial?: number; increment?: number };
  clocks?: number[]; // centiseconds per half-move
  opening?: { eco?: string; name?: string };
  players?: {
    white?: {
      user?: { name?: string; id?: string };
      rating?: number;
      analysis?: { accuracy?: number };
    };
    black?: {
      user?: { name?: string; id?: string };
      rating?: number;
      analysis?: { accuracy?: number };
    };
  };
}

export class LichessApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function mapSpeedToTimeClass(speed?: string): TimeClass {
  if (speed === "ultraBullet" || speed === "bullet") return "bullet";
  if (speed === "blitz") return "blitz";
  if (speed === "rapid" || speed === "classical") return "rapid";
  if (speed === "correspondence") return "daily";
  return "rapid";
}

function mapLichessResult(
  status: string | undefined,
  outcome: "win" | "draw" | "loss"
): { howLost: string | null; howWon: string | null } {
  let code = "resigned";
  if (status === "mate") code = "checkmated";
  else if (status === "outoftime" || status === "timeout") code = "timeout";
  else if (status === "resign") code = "resigned";
  else if (status === "draw" || status === "stalemate") code = "agreed";

  return {
    howLost: outcome === "loss" ? code : null,
    howWon: outcome === "win" ? code : null,
  };
}

function normalizeLichessGame(
  raw: LichessGameJson,
  lowerUser: string
): NormalizedGame | null {
  if (!raw || raw.variant !== "standard") return null;

  const whiteId = (raw.players?.white?.user?.id || raw.players?.white?.user?.name || "").toLowerCase();
  const blackId = (raw.players?.black?.user?.id || raw.players?.black?.user?.name || "").toLowerCase();
  if (whiteId !== lowerUser && blackId !== lowerUser) return null;

  const isWhite = whiteId === lowerUser;
  const playerSide = isWhite ? "white" : "black";
  const playerObj = isWhite ? raw.players?.white : raw.players?.black;
  const oppObj = isWhite ? raw.players?.black : raw.players?.white;

  let outcome: NormalizedGame["outcome"] = "draw";
  if (raw.winner) {
    outcome = raw.winner === playerSide ? "win" : "loss";
  }

  const { howLost, howWon } = mapLichessResult(raw.status, outcome);
  const timeClass = mapSpeedToTimeClass(raw.speed);

  const initialSec = raw.clock?.initial ?? 0;
  const incSec = raw.clock?.increment ?? 0;
  const timeControl = initialSec ? `${initialSec}+${incSec}` : "";

  // Detect time trouble from Lichess clocks array (centiseconds)
  let hadTimeTrouble = false;
  if (Array.isArray(raw.clocks) && initialSec >= 60) {
    const thresholdCs = Math.min(30, Math.max(8, initialSec * 0.1)) * 100;
    let minCs = Infinity;
    let samples = 0;
    for (let i = 0; i < raw.clocks.length; i++) {
      if ((i % 2 === 0) === isWhite) {
        if (raw.clocks[i] < minCs) minCs = raw.clocks[i];
        samples++;
      }
    }
    if (samples >= 10 && minCs <= thresholdCs) hadTimeTrouble = true;
  }

  const moveTokens = (raw.moves || "").trim().split(/\s+/).filter(Boolean);
  const moveCount = Math.ceil(moveTokens.length / 2);

  const endTimeMs = raw.lastMoveAt || raw.createdAt || Date.now();
  const localHour = new Date(endTimeMs + 7 * 60 * 60 * 1000).getUTCHours();

  const openingName = raw.opening?.name
    ? raw.opening.name.split(":")[0].trim()
    : raw.opening?.eco
    ? `Khai cuộc ${raw.opening.eco}`
    : "Khai cuộc tự do";

  const accuracy =
    typeof playerObj?.analysis?.accuracy === "number"
      ? playerObj.analysis.accuracy
      : null;

  return {
    url: `https://lichess.org/${raw.id}`,
    platform: "lichess",
    endTimeMs,
    localHour,
    timeClass,
    timeControl,
    rated: Boolean(raw.rated),
    color: playerSide,
    playerRating: Number(playerObj?.rating) || 0,
    oppUsername: oppObj?.user?.name || "Ẩn danh",
    oppRating: Number(oppObj?.rating) || 0,
    outcome,
    rawResult: raw.status || "",
    howLost,
    howWon,
    opening: openingName,
    ecoCode: raw.opening?.eco || "",
    moveCount,
    hadTimeTrouble,
    accuracy,
    pgn: raw.pgn || undefined,
  };
}

export async function fetchLichessPlayerAnalysis(
  rawUsername: string,
  monthsCount: number
): Promise<PlayerAnalysisPayload> {
  const cleanUser = rawUsername.trim().toLowerCase();
  const safeMonths = Math.max(1, Math.min(12, Math.floor(monthsCount || 3)));
  const cacheKey = `lichess:${cleanUser}:${safeMonths}`;

  const cached = lichessCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.data, cacheHit: true };
  }

  const sinceMs = Date.now() - safeMonths * 30 * 24 * 60 * 60 * 1000;
  const maxLimit =
    safeMonths <= 1 ? 300 : safeMonths <= 3 ? 500 : safeMonths <= 6 ? 800 : 1000;

  const [userRes, gamesRes] = await Promise.all([
    fetch(`${LICHESS_BASE}/user/${encodeURIComponent(cleanUser)}`, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    }),
    fetch(
      `${LICHESS_BASE}/games/user/${encodeURIComponent(
        cleanUser
      )}?since=${sinceMs}&max=${maxLimit}&opening=true&pgnInJson=true&clocks=true&perfType=bullet,blitz,rapid,classical,correspondence`,
      {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/x-ndjson",
        },
      }
    ),
  ]);

  if (userRes.status === 404) {
    throw new LichessApiError("Không tìm thấy tài khoản Lichess này.", 404);
  }
  if (!userRes.ok) {
    throw new LichessApiError(
      `Không thể tải hồ sơ Lichess (HTTP ${userRes.status}).`,
      userRes.status
    );
  }
  if (!gamesRes.ok) {
    throw new LichessApiError(
      `Không thể tải ván đấu Lichess (HTTP ${gamesRes.status}).`,
      gamesRes.status
    );
  }

  const userData = (await userRes.json()) as LichessUserResponse;
  const ndjsonText = await gamesRes.text();
  const lines = ndjsonText.split("\n").filter((l) => l.trim().length > 0);

  const games: NormalizedGame[] = [];
  for (const line of lines) {
    try {
      const parsed = JSON.parse(line) as LichessGameJson;
      const normalized = normalizeLichessGame(parsed, cleanUser);
      if (normalized) games.push(normalized);
    } catch {
      // Skip malformed line
    }
  }

  games.sort((a, b) => a.endTimeMs - b.endTimeMs);

  const profile: ChessComProfile = {
    username: userData.username || cleanUser,
    name: userData.profile?.realName || userData.username || cleanUser,
    title: userData.title,
    url: userData.url || `https://lichess.org/@/${userData.username}`,
    joined: userData.createdAt ? Math.floor(userData.createdAt / 1000) : undefined,
  };

  const stats: ChessComStats = {
    chess_rapid: userData.perfs?.rapid?.rating
      ? { last: { rating: userData.perfs.rapid.rating } }
      : undefined,
    chess_blitz: userData.perfs?.blitz?.rating
      ? { last: { rating: userData.perfs.blitz.rating } }
      : undefined,
    chess_bullet: userData.perfs?.bullet?.rating
      ? { last: { rating: userData.perfs.bullet.rating } }
      : undefined,
    tactics: userData.perfs?.puzzle?.rating
      ? { highest: { rating: userData.perfs.puzzle.rating } }
      : undefined,
  };

  const startStr = new Date(sinceMs).toLocaleDateString("vi-VN", {
    month: "2-digit",
    year: "numeric",
  });
  const endStr = new Date().toLocaleDateString("vi-VN", {
    month: "2-digit",
    year: "numeric",
  });

  const payload: PlayerAnalysisPayload = {
    platform: "lichess",
    username: userData.username || cleanUser,
    profile,
    stats,
    games,
    analyzedMonthsLabel: startStr === endStr ? `Tháng ${endStr}` : `${startStr} – ${endStr}`,
    monthsCount: safeMonths,
    fetchedAt: new Date().toISOString(),
    cacheHit: false,
    truncated: lines.length >= maxLimit,
    maxLimit,
  };

  if (lichessCache.size > 200) {
    const firstKey = lichessCache.keys().next().value;
    if (firstKey) lichessCache.delete(firstKey);
  }
  lichessCache.set(cacheKey, { data: payload, expiresAt: Date.now() + CACHE_TTL_MS });

  return payload;
}
