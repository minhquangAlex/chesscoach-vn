import { normalizeGame } from "./parser";
import {
  ChessComProfile,
  ChessComStats,
  NormalizedGame,
  PlayerAnalysisPayload,
} from "./types";

const API_BASE = "https://api.chess.com/pub/player";
const USER_AGENT = "ChessCoachVN/1.0 (+https://chesscoach.vn)";

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

// Server-side in-memory TTL cache (can be swapped with Upstash Redis in production)
const responseCache = new Map<string, CacheEntry<unknown>>();
const ANALYSIS_TTL_MS = 5 * 60 * 1000; // 5 minutes
const ARCHIVE_TTL_MS = 30 * 60 * 1000; // 30 minutes for past months

function getCached<T>(key: string): T | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    responseCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T, ttlMs: number) {
  // Prevent unbounded memory growth
  if (responseCache.size > 300) {
    const firstKey = responseCache.keys().next().value;
    if (firstKey) responseCache.delete(firstKey);
  }
  responseCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

export class ChessComApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function fetchJsonWithRetry<T>(url: string, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/json",
        },
        next: { revalidate: 300 },
      });

      if (res.status === 404) {
        throw new ChessComApiError("Không tìm thấy tài khoản Chess.com.", 404);
      }

      if (res.status === 429 || res.status >= 500) {
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
          continue;
        }
        throw new ChessComApiError(
          "Chess.com API đang quá tải, vui lòng thử lại sau ít giây.",
          res.status
        );
      }

      if (!res.ok) {
        throw new ChessComApiError(`Lỗi Chess.com API (HTTP ${res.status})`, res.status);
      }

      return (await res.json()) as T;
    } catch (err) {
      if (err instanceof ChessComApiError && err.status === 404) {
        throw err;
      }
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new ChessComApiError("Không thể kết nối tới Chess.com API.", 502);
}

export async function fetchPlayerAnalysis(
  rawUsername: string,
  monthsCount: number
): Promise<PlayerAnalysisPayload> {
  const cleanUser = rawUsername.trim().toLowerCase();
  const safeMonths = Math.max(1, Math.min(12, Math.floor(monthsCount || 3)));
  const cacheKey = `analysis:${cleanUser}:${safeMonths}`;

  const cached = getCached<PlayerAnalysisPayload>(cacheKey);
  if (cached) {
    return { ...cached, cacheHit: true };
  }

  const [profile, stats, archivesData] = await Promise.all([
    fetchJsonWithRetry<ChessComProfile>(`${API_BASE}/${encodeURIComponent(cleanUser)}`),
    fetchJsonWithRetry<ChessComStats>(
      `${API_BASE}/${encodeURIComponent(cleanUser)}/stats`
    ),
    fetchJsonWithRetry<{ archives?: string[] }>(
      `${API_BASE}/${encodeURIComponent(cleanUser)}/games/archives`
    ),
  ]);

  const archiveUrls = Array.isArray(archivesData.archives)
    ? archivesData.archives
    : [];
  const selectedArchives = archiveUrls.slice(-safeMonths);

  const collectedGames: NormalizedGame[] = [];

  for (let i = 0; i < selectedArchives.length; i++) {
    const archiveUrl = selectedArchives[i];
    const isLatestMonth = i === selectedArchives.length - 1;
    let monthData = getCached<{ games?: Array<Record<string, unknown>> }>(
      `archive:${archiveUrl}`
    );

    if (!monthData) {
      monthData = await fetchJsonWithRetry<{
        games?: Array<Record<string, unknown>>;
      }>(archiveUrl);
      setCached(
        `archive:${archiveUrl}`,
        monthData,
        isLatestMonth ? ANALYSIS_TTL_MS : ARCHIVE_TTL_MS
      );
    }

    if (Array.isArray(monthData.games)) {
      for (const raw of monthData.games) {
        const parsed = normalizeGame(raw, cleanUser);
        if (parsed) collectedGames.push(parsed);
      }
    }
  }

  collectedGames.sort((a, b) => a.endTimeMs - b.endTimeMs);

  let monthsLabel = "";
  if (selectedArchives.length > 0) {
    const firstParts = selectedArchives[0].split("/");
    const lastParts = selectedArchives[selectedArchives.length - 1].split("/");
    const startStr = `${firstParts[firstParts.length - 1]}/${firstParts[firstParts.length - 2]}`;
    const endStr = `${lastParts[lastParts.length - 1]}/${lastParts[lastParts.length - 2]}`;
    monthsLabel =
      startStr === endStr ? `Tháng ${startStr}` : `${startStr} – ${endStr}`;
  }

  const payload: PlayerAnalysisPayload = {
    platform: "chesscom",
    username: profile.username || cleanUser,
    profile,
    stats,
    games: collectedGames,
    analyzedMonthsLabel: monthsLabel,
    monthsCount: safeMonths,
    fetchedAt: new Date().toISOString(),
    cacheHit: false,
  };

  setCached(cacheKey, payload, ANALYSIS_TTL_MS);
  return payload;
}
