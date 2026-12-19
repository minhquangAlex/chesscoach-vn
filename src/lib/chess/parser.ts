import { DRAW_CODES, OPENING_FAMILIES } from "./openings";
import { NormalizedGame, TimeClass } from "./types";

interface RawChessComGame {
  url?: string;
  pgn?: string;
  eco?: string;
  time_control?: string;
  time_class?: string;
  rules?: string;
  rated?: boolean;
  end_time?: number;
  white?: { username?: string; rating?: number; result?: string };
  black?: { username?: string; rating?: number; result?: string };
  accuracies?: { white?: number; black?: number };
}

export function extractOpeningInfo(
  rawGame: RawChessComGame,
  pgn: string
): { family: string; ecoCode: string } {
  let ecoUrl = rawGame.eco || "";
  if (!ecoUrl && pgn) {
    const matchUrl = pgn.match(/\[ECOUrl\s+"([^"]+)"\]/);
    if (matchUrl) ecoUrl = matchUrl[1];
  }

  let ecoCode = "";
  if (pgn) {
    const matchEco = pgn.match(/\[ECO\s+"([^"]+)"\]/);
    if (matchEco) ecoCode = matchEco[1];
  }

  if (ecoUrl && ecoUrl.includes("/openings/")) {
    const slug = decodeURIComponent(
      ecoUrl.split("/openings/")[1] || ""
    ).replace(/\/$/, "");
    for (const fam of OPENING_FAMILIES) {
      if (slug.startsWith(fam.match)) {
        return { family: fam.name, ecoCode };
      }
    }

    const cleanedSlug = slug.split(/-\d+\./)[0].split(/-\d+\.+/)[0];
    const words = cleanedSlug.split("-").filter(Boolean).slice(0, 4);
    if (words.length) {
      return { family: words.join(" "), ecoCode };
    }
  }

  if (pgn) {
    const matchOpening = pgn.match(/\[Opening\s+"([^"]+)"\]/);
    if (matchOpening && matchOpening[1] !== "?") {
      return { family: matchOpening[1].split(":")[0].trim(), ecoCode };
    }
  }

  return {
    family: ecoCode ? `Khai cuộc ${ecoCode}` : "Khai cuộc tự do",
    ecoCode,
  };
}

export function parsePgnMetrics(
  pgn: string,
  isWhite: boolean,
  timeControl: string,
  timeClass: string
): { moveCount: number; hadTimeTrouble: boolean } {
  if (!pgn) {
    return { moveCount: 0, hadTimeTrouble: false };
  }

  const body = pgn.replace(/^\[[^\]]*\]\s*$/gm, "").trim();

  let hadTimeTrouble = false;
  if (timeClass === "rapid" || timeClass === "blitz" || timeClass === "bullet") {
    const baseSec = parseInt(String(timeControl || "0").split("+")[0], 10) || 0;
    if (baseSec >= 60) {
      const thresholdSec = Math.min(30, Math.max(8, baseSec * 0.1));
      const clkRegex = /\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/g;
      let idx = 0;
      let minClock = Infinity;
      let playerSamples = 0;
      let m: RegExpExecArray | null;
      while ((m = clkRegex.exec(body)) !== null) {
        const belongsToWhite = idx % 2 === 0;
        if (belongsToWhite === isWhite) {
          const secs =
            parseInt(m[1], 10) * 3600 +
            parseInt(m[2], 10) * 60 +
            parseFloat(m[3]);
          if (secs < minClock) minClock = secs;
          playerSamples++;
        }
        idx++;
      }
      if (playerSamples >= 10 && minClock <= thresholdSec) {
        hadTimeTrouble = true;
      }
    }
  }

  const stripped = body
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(1-0|0-1|1\/2-1\/2|\*)\s*$/, " ");

  let maxMoveNum = 0;
  const moveNumRegex = /(\d+)\.\s*(?!\.\.)/g;
  let nm: RegExpExecArray | null;
  while ((nm = moveNumRegex.exec(stripped)) !== null) {
    const n = parseInt(nm[1], 10);
    if (n > maxMoveNum) maxMoveNum = n;
  }

  return { moveCount: maxMoveNum, hadTimeTrouble };
}

export function normalizeGame(
  rawGame: RawChessComGame,
  lowerUser: string
): NormalizedGame | null {
  if (!rawGame || rawGame.rules !== "chess") return null;

  const whiteUser = (rawGame.white?.username || "").toLowerCase();
  const blackUser = (rawGame.black?.username || "").toLowerCase();
  if (whiteUser !== lowerUser && blackUser !== lowerUser) return null;

  const isWhite = whiteUser === lowerUser;
  const playerSide = isWhite ? "white" : "black";
  const playerObj = isWhite ? rawGame.white : rawGame.black;
  const oppObj = isWhite ? rawGame.black : rawGame.white;

  const rawResult = playerObj?.result || "";
  let outcome: NormalizedGame["outcome"] = "loss";
  if (rawResult === "win") {
    outcome = "win";
  } else if (DRAW_CODES.has(rawResult)) {
    outcome = "draw";
  }

  const howLost = outcome === "loss" ? rawResult || "lose" : null;
  const howWon = outcome === "win" ? oppObj?.result || "resigned" : null;

  const pgn = rawGame.pgn || "";
  const timeClassRaw = rawGame.time_class || "rapid";
  const timeClass: TimeClass =
    timeClassRaw === "rapid" ||
    timeClassRaw === "blitz" ||
    timeClassRaw === "bullet" ||
    timeClassRaw === "daily"
      ? timeClassRaw
      : "rapid";

  const { family: opening, ecoCode } = extractOpeningInfo(rawGame, pgn);
  const { moveCount, hadTimeTrouble } = parsePgnMetrics(
    pgn,
    isWhite,
    rawGame.time_control || "",
    timeClass
  );

  const accuracy =
    rawGame.accuracies && typeof rawGame.accuracies[playerSide] === "number"
      ? rawGame.accuracies[playerSide]!
      : null;

  const endTimeMs = (rawGame.end_time || 0) * 1000;
  // Use Vietnam timezone (UTC+7) approximation on server so time-of-day stays consistent
  const localHour = endTimeMs
    ? new Date(endTimeMs + 7 * 60 * 60 * 1000).getUTCHours()
    : 12;

  return {
    url: rawGame.url || "#",
    platform: "chesscom",
    endTimeMs,
    localHour,
    timeClass,
    timeControl: rawGame.time_control || "",
    rated: Boolean(rawGame.rated),
    color: playerSide,
    playerRating: Number(playerObj?.rating) || 0,
    oppUsername: oppObj?.username || "Ẩn danh",
    oppRating: Number(oppObj?.rating) || 0,
    outcome,
    rawResult,
    howLost,
    howWon,
    opening,
    ecoCode,
    moveCount,
    hadTimeTrouble,
    accuracy,
    pgn: pgn || undefined,
  };
}
