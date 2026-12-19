export type TimeClass = "rapid" | "blitz" | "bullet" | "daily";
export type TimeClassFilter = "all" | TimeClass;
export type GameOutcome = "win" | "draw" | "loss";
export type PieceColor = "white" | "black";
export type ChessPlatform = "chesscom" | "lichess";

export type EloTierKey =
  | "foundation"
  | "developing"
  | "advanced"
  | "expert"
  | "master";

export interface EloTierProfile {
  key: EloTierKey;
  label: string;
  shortLabel: string;
  minElo: number;
  maxElo: number | null;
  focusSummary: string;
  // Benchmark expectations specific to this Elo bracket
  thresholds: {
    earlyLossWarnPct: number; // % total games lost < 20 moves
    timeoutLossWarnPct: number; // % losses caused by timeout
    timeTroubleWarnPct: number; // % timed games hitting low clock
    colorGapWarnPct: number; // White vs Black win rate gap
    tiltDropWarnPct: number; // Win rate drop after 2+ consecutive losses
    weakOpeningWinPct: number; // Threshold to flag opening as weak
    strongOpeningWinPct: number; // Threshold to flag opening as strong
    targetAccuracy: number | null; // Benchmark Chess.com accuracy
    endgameDropWarnPct: number; // Win rate drop in 40+ move games vs overall
    minGamesForOpeningTag: number;
  };
  // Custom axis labels & weights for differentiated 5-axis scoring
  weights: {
    openingPenaltyPerEarlyLoss: number;
    timePenaltyPerTimeout: number;
    timePenaltyPerTrouble: number;
    mentalPenaltyPerTiltDrop: number;
    attackCheckmateBonus: number;
    endgameConversionBase: number;
    accuracyWeight: number;
  };
  roadmapCore: {
    step: string;
    title: string;
    desc: string;
    drill: string;
  };
}

export interface ChessComProfile {
  username: string;
  name?: string;
  avatar?: string;
  title?: string;
  url?: string;
  country?: string;
  joined?: number;
  last_online?: number;
  followers?: number;
}

export interface ChessComModeStats {
  last?: { rating?: number; date?: number };
  best?: { rating?: number; date?: number; game?: string };
  record?: { win?: number; loss?: number; draw?: number };
}

export interface ChessComStats {
  chess_rapid?: ChessComModeStats;
  chess_blitz?: ChessComModeStats;
  chess_bullet?: ChessComModeStats;
  chess_daily?: ChessComModeStats;
  tactics?: { highest?: { rating?: number } };
}

export interface NormalizedGame {
  url: string;
  platform: ChessPlatform;
  endTimeMs: number;
  localHour: number;
  timeClass: TimeClass;
  timeControl: string;
  rated: boolean;
  color: PieceColor;
  playerRating: number;
  oppUsername: string;
  oppRating: number;
  outcome: GameOutcome;
  rawResult: string;
  howLost: string | null;
  howWon: string | null;
  opening: string;
  ecoCode: string;
  moveCount: number;
  hadTimeTrouble: boolean;
  accuracy: number | null;
  pgn?: string;
}

export interface BucketStats {
  total: number;
  wins: number;
  draws: number;
  losses: number;
}

export interface PhaseStats extends BucketStats {
  label: string;
}

export interface OpeningStat extends BucketStats {
  name: string;
  winRate: number;
  scoreRate: number;
}

export interface TimeOfDayBucket {
  label: string;
  total: number;
  wins: number;
}

export interface RadarAxis {
  key: "opening" | "attack" | "endgame" | "time" | "mental";
  label: string;
  score: number;
  hint: string;
  benchmark: string;
}

export interface ArchetypeInfo {
  badge: string;
  title: string;
  desc: string;
}

export interface RoadmapCard {
  step: string;
  title: string;
  desc: string;
  drill: string;
}

export interface ComprehensiveMetrics {
  total: number;
  wins: number;
  draws: number;
  losses: number;
  winRate: number;
  drawRate: number;
  lossRate: number;
  colorStats: {
    white: BucketStats;
    black: BucketStats;
  };
  whiteWinRate: number;
  blackWinRate: number;
  avgAccuracy: number | null;
  accCount: number;
  phases: {
    short: PhaseStats;
    mid: PhaseStats;
    end: PhaseStats;
  };
  whiteOpenings: OpeningStat[];
  blackOpenings: OpeningStat[];
  lossReasons: Record<string, number>;
  winReasons: Record<string, number>;
  timeoutLossShare: number;
  timeTroubleRate: number;
  timeTroubleGames: number;
  liveTimedGames: number;
  maxWinStreak: number;
  maxLoseStreak: number;
  postTiltGames: number;
  postTiltWinRate: number;
  tiltDrop: number;
  tod: {
    morning: TimeOfDayBucket;
    afternoon: TimeOfDayBucket;
    evening: TimeOfDayBucket;
    night: TimeOfDayBucket;
  };
  radarAxes: RadarAxis[];
  archetype: ArchetypeInfo;
  representativeElo: number;
  eloTier: EloTierProfile;
  earlyLossRatio: number;
  upsetWins: number;
  higherOppGames: number;
  strengths: string[];
  weaknesses: string[];
  roadmap: RoadmapCard[];
  evaluationNotes: string[];
}

export interface PlayerAnalysisPayload {
  platform: ChessPlatform;
  username: string;
  profile: ChessComProfile;
  stats: ChessComStats;
  games: NormalizedGame[];
  analyzedMonthsLabel: string;
  monthsCount: number;
  fetchedAt: string;
  cacheHit: boolean;
  truncated?: boolean;
  maxLimit?: number;
}
