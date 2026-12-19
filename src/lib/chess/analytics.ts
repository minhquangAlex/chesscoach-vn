import { resolveEloTier } from "./elo-tiers";
import { LOSS_REASON_LABELS, WIN_REASON_LABELS } from "./openings";
import {
  ArchetypeInfo,
  ComprehensiveMetrics,
  EloTierProfile,
  NormalizedGame,
  OpeningStat,
  RadarAxis,
  RoadmapCard,
} from "./types";

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function pct(part: number, total: number): number {
  if (!total) return 0;
  return (part / total) * 100;
}

function formatPct(num: number): string {
  return `${Math.round(num)}%`;
}

function determineArchetype(
  axes: RadarAxis[],
  tier: EloTierProfile
): ArchetypeInfo {
  const sorted = [...axes].sort((a, b) => b.score - a.score);
  const best = sorted[0];
  const spread = sorted[0].score - sorted[sorted.length - 1].score;
  const highBar = tier.key === "master" || tier.key === "expert" ? 72 : 62;

  if (spread <= 11 && sorted[0].score >= highBar) {
    return {
      badge: `Toàn diện • ${tier.shortLabel}`,
      title:
        tier.key === "master" || tier.key === "expert"
          ? "Kỳ thủ Thực dụng Chuẩn Thi đấu"
          : "Kỳ thủ Cân bằng & Ổn định",
      desc:
        tier.key === "master" || tier.key === "expert"
          ? "Ở mức Elo cao, việc không lộ điểm yếu rõ ràng trên cả 5 trục là nền tảng rất vững để tiếp tục bứt phá."
          : "Bạn duy trì sự đồng đều đáng nể từ khai cuộc, trung cuộc đến quản lý đồng hồ, rất khó để đối thủ khai thác một lỗ hổng cố định.",
    };
  }

  switch (best.key) {
    case "attack":
      return {
        badge: `Tấn công • ${tier.shortLabel}`,
        title: "Sát thủ Chiến thuật & Tấn công chủ động",
        desc: "Bạn ưa thích thế trận đôi công sắc bén, chủ động tạo áp lực chiến thuật và chuyển hóa ưu thế bằng đòn dứt điểm trực diện.",
      };
    case "endgame":
      return {
        badge: `Cờ tàn • ${tier.shortLabel}`,
        title: "Bậc thầy Bền bỉ & Cờ tàn",
        desc: "Càng kéo dài ván cờ sang giai đoạn 40+ nước, bạn càng phát huy thế mạnh phòng thủ lì lợm và chuyển hóa ưu thế nhỏ.",
      };
    case "opening":
      return {
        badge: `Khai cuộc • ${tier.shortLabel}`,
        title: "Chuyên gia Chuẩn bị Khai cuộc",
        desc: "Bạn nắm chắc cấu trúc khai cuộc quen thuộc, hạn chế tối đa sập bẫy sớm và thường tạo được thế cờ dễ chơi ngay từ đầu.",
      };
    case "time":
      return {
        badge: `Tốc độ • ${tier.shortLabel}`,
        title: "Bậc thầy Kiểm soát Thời gian",
        desc: "Bạn ra quyết định dứt khoát, hiếm khi rơi vào cảnh cạn giây cuối và thường gây áp lực ngược lên đồng hồ đối phương.",
      };
    default:
      return {
        badge: `Tâm lý • ${tier.shortLabel}`,
        title: "Chiến binh Điềm tĩnh",
        desc: "Bạn giữ cái đầu lạnh sau các ván thua đáng tiếc, kiểm soát tốt hội chứng Tilt và duy trì phong độ rất ổn định.",
      };
  }
}

export function computeComprehensiveMetrics(
  games: NormalizedGame[],
  overrideTierElo?: number
): ComprehensiveMetrics {
  const total = games.length;
  let wins = 0;
  let draws = 0;
  let losses = 0;

  const colorStats = {
    white: { total: 0, wins: 0, draws: 0, losses: 0 },
    black: { total: 0, wins: 0, draws: 0, losses: 0 },
  };

  const accList: number[] = [];
  const phases = {
    short: { label: "Khai cuộc (< 20 nước)", total: 0, wins: 0, draws: 0, losses: 0 },
    mid: { label: "Trung cuộc (20 – 39 nước)", total: 0, wins: 0, draws: 0, losses: 0 },
    end: { label: "Cờ tàn (≥ 40 nước)", total: 0, wins: 0, draws: 0, losses: 0 },
  };

  const openingsByColor = {
    white: new Map<string, { name: string; total: number; wins: number; draws: number; losses: number }>(),
    black: new Map<string, { name: string; total: number; wins: number; draws: number; losses: number }>(),
  };

  const lossReasons: Record<string, number> = {};
  const winReasons: Record<string, number> = {};

  let timeTroubleGames = 0;
  let liveTimedGames = 0;
  let upsetWins = 0;
  let higherOppGames = 0;

  let consecutiveLosses = 0;
  let maxLoseStreak = 0;
  let currentWinStreak = 0;
  let maxWinStreak = 0;
  let postTiltGames = 0;
  let postTiltWins = 0;

  const tod = {
    morning: { label: "Sáng (6h–12h)", total: 0, wins: 0 },
    afternoon: { label: "Chiều (12h–18h)", total: 0, wins: 0 },
    evening: { label: "Tối (18h–23h)", total: 0, wins: 0 },
    night: { label: "Khuya (23h–6h)", total: 0, wins: 0 },
  };

  for (const g of games) {
    if (consecutiveLosses >= 2) {
      postTiltGames++;
      if (g.outcome === "win") postTiltWins++;
    }

    if (g.outcome === "win") {
      wins++;
      currentWinStreak++;
      if (currentWinStreak > maxWinStreak) maxWinStreak = currentWinStreak;
      consecutiveLosses = 0;
      const r = g.howWon && WIN_REASON_LABELS[g.howWon] ? g.howWon : "resigned";
      winReasons[r] = (winReasons[r] || 0) + 1;
    } else if (g.outcome === "draw") {
      draws++;
      currentWinStreak = 0;
      consecutiveLosses = 0;
    } else {
      losses++;
      currentWinStreak = 0;
      consecutiveLosses++;
      if (consecutiveLosses > maxLoseStreak) maxLoseStreak = consecutiveLosses;
      const r = g.howLost && LOSS_REASON_LABELS[g.howLost] ? g.howLost : "lose";
      lossReasons[r] = (lossReasons[r] || 0) + 1;
    }

    const cs = colorStats[g.color];
    cs.total++;
    if (g.outcome === "win") cs.wins++;
    else if (g.outcome === "draw") cs.draws++;
    else cs.losses++;

    if (typeof g.accuracy === "number") accList.push(g.accuracy);

    if (g.moveCount > 0 && g.moveCount < 20) {
      phases.short.total++;
      if (g.outcome === "win") phases.short.wins++;
      else if (g.outcome === "draw") phases.short.draws++;
      else phases.short.losses++;
    } else if (g.moveCount >= 20 && g.moveCount < 40) {
      phases.mid.total++;
      if (g.outcome === "win") phases.mid.wins++;
      else if (g.outcome === "draw") phases.mid.draws++;
      else phases.mid.losses++;
    } else if (g.moveCount >= 40) {
      phases.end.total++;
      if (g.outcome === "win") phases.end.wins++;
      else if (g.outcome === "draw") phases.end.draws++;
      else phases.end.losses++;
    }

    const oMap = openingsByColor[g.color];
    if (!oMap.has(g.opening)) {
      oMap.set(g.opening, { name: g.opening, total: 0, wins: 0, draws: 0, losses: 0 });
    }
    const oEntry = oMap.get(g.opening)!;
    oEntry.total++;
    if (g.outcome === "win") oEntry.wins++;
    else if (g.outcome === "draw") oEntry.draws++;
    else oEntry.losses++;

    if (g.timeClass === "rapid" || g.timeClass === "blitz" || g.timeClass === "bullet") {
      liveTimedGames++;
      if (g.hadTimeTrouble || g.howLost === "timeout") {
        timeTroubleGames++;
      }
    }

    if (g.oppRating >= g.playerRating + 25) {
      higherOppGames++;
      if (g.outcome === "win") upsetWins++;
    }

    const h = g.localHour;
    const bucket =
      h >= 6 && h < 12
        ? tod.morning
        : h >= 12 && h < 18
        ? tod.afternoon
        : h >= 18 && h < 23
        ? tod.evening
        : tod.night;
    bucket.total++;
    if (g.outcome === "win") bucket.wins++;
  }

  const latestGame = games[games.length - 1];
  // Always keep representativeElo as the player's ACTUAL Elo from games
  const representativeElo = latestGame?.playerRating || 1000;
  // Use overrideTierElo ONLY to pick which Elo-tier benchmark to evaluate against
  const eloTier = resolveEloTier(
    typeof overrideTierElo === "number" ? overrideTierElo : representativeElo
  );
  const { thresholds, weights } = eloTier;

  const winRate = pct(wins, total);
  const drawRate = pct(draws, total);
  const lossRate = pct(losses, total);
  const whiteWinRate = pct(colorStats.white.wins, colorStats.white.total);
  const blackWinRate = pct(colorStats.black.wins, colorStats.black.total);
  const avgAccuracy = accList.length
    ? accList.reduce((a, b) => a + b, 0) / accList.length
    : null;

  const sortOpenings = (
    map: Map<string, { name: string; total: number; wins: number; draws: number; losses: number }>
  ): OpeningStat[] =>
    Array.from(map.values())
      .sort((a, b) => b.total - a.total)
      .map((item) => ({
        ...item,
        winRate: pct(item.wins, item.total),
        scoreRate: pct(item.wins + 0.5 * item.draws, item.total),
      }));

  const whiteOpenings = sortOpenings(openingsByColor.white);
  const blackOpenings = sortOpenings(openingsByColor.black);

  // Differentiated 5-axis scoring using Elo-tier weights
  const earlyLossRatio = pct(phases.short.losses, total);
  const topOpenings = [...whiteOpenings.slice(0, 2), ...blackOpenings.slice(0, 2)];
  const topOpeningScoreRate = topOpenings.length
    ? topOpenings.reduce((s, o) => s + o.scoreRate, 0) / topOpenings.length
    : 50;

  const accDelta =
    avgAccuracy !== null && thresholds.targetAccuracy !== null
      ? (avgAccuracy - thresholds.targetAccuracy) * weights.accuracyWeight
      : 0;

  const openingScore = Math.round(
    clamp(
      54 +
        (topOpeningScoreRate - 50) * 0.9 -
        earlyLossRatio * weights.openingPenaltyPerEarlyLoss +
        accDelta * 0.4,
      25,
      98
    )
  );

  const checkmateWinShare = pct(winReasons.checkmated || 0, Math.max(1, wins));
  const upsetRate =
    higherOppGames >= 4 ? pct(upsetWins, higherOppGames) : winRate * 0.75;
  const attackScore = Math.round(
    clamp(
      38 +
        winRate * 0.52 +
        checkmateWinShare * weights.attackCheckmateBonus +
        upsetRate * 0.28 +
        accDelta * 0.35,
      28,
      98
    )
  );

  const endgameScorePct =
    phases.end.total >= 3
      ? pct(phases.end.wins + 0.5 * phases.end.draws, phases.end.total)
      : pct(wins + 0.5 * draws, total);
  const resilienceScore = Math.round(
    clamp(
      34 +
        endgameScorePct * weights.endgameConversionBase +
        drawRate * 0.38 +
        accDelta * 0.45,
      25,
      98
    )
  );

  const timeoutLossShare = pct(lossReasons.timeout || 0, Math.max(1, losses));
  const timeTroubleRate = pct(timeTroubleGames, Math.max(1, liveTimedGames));
  const timeScore = Math.round(
    clamp(
      94 -
        timeoutLossShare * weights.timePenaltyPerTimeout -
        timeTroubleRate * weights.timePenaltyPerTrouble,
      20,
      98
    )
  );

  const postTiltWinRate =
    postTiltGames >= 3 ? pct(postTiltWins, postTiltGames) : winRate;
  const tiltDrop = Math.max(0, winRate - postTiltWinRate);
  const abandonShare = pct(lossReasons.abandoned || 0, Math.max(1, losses));
  const consistencyScore = Math.round(
    clamp(
      88 -
        tiltDrop * weights.mentalPenaltyPerTiltDrop -
        Math.max(0, maxLoseStreak - 3) * 3.5 -
        abandonShare * 0.65,
      22,
      98
    )
  );

  const radarAxes: RadarAxis[] = [
    {
      key: "opening",
      label: "Khai cuộc",
      score: openingScore,
      hint: `Thua sớm <20 nước: ${formatPct(earlyLossRatio)}`,
      benchmark: `Ngưỡng cảnh báo bậc ${eloTier.shortLabel}: ≤ ${thresholds.earlyLossWarnPct}%`,
    },
    {
      key: "attack",
      label: "Tấn công",
      score: attackScore,
      hint: `Chiếu hết: ${formatPct(checkmateWinShare)} số trận thắng`,
      benchmark:
        thresholds.targetAccuracy !== null
          ? `Mục tiêu Accuracy: ≥ ${thresholds.targetAccuracy}%`
          : "Ưu tiên dứt điểm chủ động",
    },
    {
      key: "endgame",
      label: "Cờ tàn & Thủ",
      score: resilienceScore,
      hint: `Điểm số ván ≥40 nước: ${formatPct(endgameScorePct)}`,
      benchmark: `Độ tụt cho phép: ≤ ${thresholds.endgameDropWarnPct}%`,
    },
    {
      key: "time",
      label: "Quản lý giờ",
      score: timeScore,
      hint: `Thua do hết giờ: ${formatPct(timeoutLossShare)} số trận thua`,
      benchmark: `Ngưỡng bậc ${eloTier.shortLabel}: ≤ ${thresholds.timeoutLossWarnPct}%`,
    },
    {
      key: "mental",
      label: "Tâm lý ổn định",
      score: consistencyScore,
      hint:
        postTiltGames >= 3
          ? `Thắng sau chuỗi thua: ${formatPct(postTiltWinRate)}`
          : `Chuỗi thắng dài nhất: ${maxWinStreak} ván`,
      benchmark: `Độ tụt Tilt cho phép: ≤ ${thresholds.tiltDropWarnPct}%`,
    },
  ];

  const archetype = determineArchetype(radarAxes, eloTier);

  // Differentiated Coaching Engine
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const roadmap: RoadmapCard[] = [];
  const evaluationNotes: string[] = [
    `Đang áp dụng bộ tiêu chuẩn đánh giá riêng cho bậc **${eloTier.label}**.`,
    eloTier.focusSummary,
  ];

  // Accuracy benchmark note
  if (avgAccuracy !== null && thresholds.targetAccuracy !== null) {
    if (avgAccuracy >= thresholds.targetAccuracy + 2) {
      strengths.push(
        `Độ chính xác trung bình đạt ${avgAccuracy.toFixed(1)}% — vượt chuẩn bậc ${eloTier.shortLabel} (${thresholds.targetAccuracy}%).`
      );
    } else if (avgAccuracy < thresholds.targetAccuracy) {
      weaknesses.push(
        `Độ chính xác trung bình (${avgAccuracy.toFixed(1)}%) đang thấp hơn chuẩn kỳ vọng của bậc ${eloTier.shortLabel} (≥ ${thresholds.targetAccuracy}%).`
      );
    }
  }

  // Opening strengths / weaknesses using tier thresholds
  const bestWhite = whiteOpenings.find(
    (o) =>
      o.total >= thresholds.minGamesForOpeningTag &&
      o.winRate >= thresholds.strongOpeningWinPct
  );
  if (bestWhite) {
    strengths.push(
      `Vũ khí Quân Trắng sắc bén với ${bestWhite.name}: đạt ${Math.round(
        bestWhite.winRate
      )}% thắng qua ${bestWhite.total} ván.`
    );
  }

  const bestBlack = blackOpenings.find(
    (o) =>
      o.total >= thresholds.minGamesForOpeningTag &&
      o.winRate >= thresholds.strongOpeningWinPct - 2
  );
  if (bestBlack) {
    strengths.push(
      `Phòng thủ Quân Đen tin cậy ở ${bestBlack.name} (${Math.round(
        bestBlack.winRate
      )}% thắng / ${bestBlack.total} ván).`
    );
  }

  const weakOpening = [...whiteOpenings, ...blackOpenings].find(
    (o) =>
      o.total >= thresholds.minGamesForOpeningTag &&
      o.winRate <= thresholds.weakOpeningWinPct
  );
  if (weakOpening) {
    weaknesses.push(
      `Rò rỉ điểm ở ${weakOpening.name}: tỷ lệ thắng chỉ ${Math.round(
        weakOpening.winRate
      )}% (${weakOpening.losses} thua/${weakOpening.total} ván) — dưới ngưỡng bậc ${eloTier.shortLabel} (${thresholds.weakOpeningWinPct}%).`
    );
    roadmap.push({
      step: `Ưu tiên Khai cuộc (${eloTier.shortLabel})`,
      title: `Vá lỗ hổng ở ${weakOpening.name}`,
      desc:
        eloTier.key === "expert" || eloTier.key === "master"
          ? `Ở bậc ${eloTier.shortLabel}, mất điểm đều ở một khai cuộc chủ lực ảnh hưởng trực tiếp tới trần Elo. Hãy kiểm tra nước lệch lý thuyết đầu tiên trong 3 ván thua gần nhất và cập nhật nhánh phụ.`
          : `Bạn đang rơi vào thế trận bất lợi lặp đi lặp lại với ${weakOpening.name}. Xem lại 3 ván thua gần nhất để tìm sai lầm trong 10 nước đầu.`,
      drill:
        eloTier.key === "expert" || eloTier.key === "master"
          ? "Bài tập: Cập nhật file PGN chuyên biệt tới nước 12–15 cho biến này và luyện các ý tưởng trung cuộc điển hình."
          : "Bài tập: Dành 15 phút xem Opening Explorer cho 8 nước đầu của khai cuộc này.",
    });
  }

  // Color balance
  const colorGap = mAbs(whiteWinRate - blackWinRate);
  if (
    colorStats.black.total >= 5 &&
    whiteWinRate - blackWinRate >= thresholds.colorGapWarnPct
  ) {
    weaknesses.push(
      `Chênh lệch màu quân vượt ngưỡng bậc ${eloTier.shortLabel}: Quân Đen thắng ${Math.round(
        blackWinRate
      )}% so với ${Math.round(whiteWinRate)}% khi cầm Trắng (lệch ${Math.round(
        colorGap
      )}%).`
    );
    roadmap.push({
      step: "Cân bằng Màu quân",
      title: "Gia cố bộ khung phòng thủ Quân Đen",
      desc:
        eloTier.key === "expert" || eloTier.key === "master"
          ? "Chênh lệch > 6–7% giữa Trắng và Đen ở bậc cao cho thấy hệ thống chống 1.e4 hoặc 1.d4 đang bị đối thủ đọc vị. Cần đa dạng hóa hoặc sửa lại nhánh chính."
          : "Cố định đúng 1 phòng thủ chống 1.e4 (Caro-Kann / e5) và 1 phòng thủ chống 1.d4 (QGD / Slav) thay vì đổi liên tục.",
      drill:
        "Bài tập: Đánh 10 ván tiếp theo trung thành với cùng 1 hệ thống phòng thủ và tổng kết các thế cờ hay gặp.",
    });
  } else if (colorStats.black.total >= 5 && blackWinRate >= 50) {
    strengths.push(
      `Khả năng cầm Quân Đen ấn tượng (${Math.round(blackWinRate)}% thắng), cân bằng điểm số tốt khi đi hậu.`
    );
  }

  // Time management
  if (
    timeoutLossShare >= thresholds.timeoutLossWarnPct ||
    timeTroubleRate >= thresholds.timeTroubleWarnPct
  ) {
    weaknesses.push(
      `Áp lực đồng hồ cao hơn ngưỡng bậc ${eloTier.shortLabel}: ${Math.round(
        timeoutLossShare
      )}% trận thua do hết giờ và ${Math.round(timeTroubleRate)}% ván bị cạn giờ.`
    );
    roadmap.push({
      step: "Kỷ luật Thời gian",
      title: "Tối ưu phân bổ thời gian theo quy tắc 20-60-20",
      desc: `Bậc ${eloTier.shortLabel} đặt ngưỡng cảnh báo timeout ≤ ${thresholds.timeoutLossWarnPct}%. Hạn chế tiêu quá nhiều thời gian ở khai cuộc khi đã quen cấu trúc tốt.`,
      drill:
        "Bài tập: Chuyển sang thể thức có cộng giây (10|5 hoặc 3|2) để rèn kỹ năng kết thúc ván cờ chính xác dưới áp lực.",
    });
  } else if (losses >= 3 && timeoutLossShare <= Math.max(6, thresholds.timeoutLossWarnPct / 2)) {
    strengths.push(
      `Quản lý đồng hồ rất kỷ luật: chỉ ${Math.round(timeoutLossShare)}% số ván thua đến từ việc hết giờ.`
    );
  }

  // Early losses
  if (earlyLossRatio >= thresholds.earlyLossWarnPct) {
    weaknesses.push(
      `Tỷ lệ thua sớm dưới 20 nước (${Math.round(earlyLossRatio)}%) vượt ngưỡng bậc ${eloTier.shortLabel} (≤ ${thresholds.earlyLossWarnPct}%).`
    );
    roadmap.push({
      step: "Chống sụp đổ sớm",
      title: "Checklist 3 câu hỏi trước mỗi nước đi đầu trận",
      desc:
        eloTier.key === "foundation" || eloTier.key === "developing"
          ? "Trước mỗi nước đi ở 20 nước đầu, luôn kiểm tra: đối thủ vừa đe dọa gì? có quân nào không được bảo vệ? Vua đã nhập thành an toàn chưa?"
          : "Thua dưới 20 nước ở bậc cao thường do nhầm thứ tự nước đi (move order) hoặc quá tự tin bỏ qua prophylactic move.",
      drill:
        "Bài tập: Khởi động 10 câu Puzzle chiến thuật trước phiên chơi xếp hạng đầu tiên trong ngày.",
    });
  }

  // Endgame
  const endWinRate = pct(phases.end.wins, phases.end.total);
  if (
    phases.end.total >= 5 &&
    endWinRate < winRate - thresholds.endgameDropWarnPct
  ) {
    weaknesses.push(
      `Hụt hơi khi vào Cờ tàn (≥40 nước): tỷ lệ thắng còn ${Math.round(
        endWinRate
      )}% (giảm hơn ${thresholds.endgameDropWarnPct}% so với mức trung bình ${Math.round(winRate)}%).`
    );
    roadmap.push({
      step: "Kỹ thuật Cờ tàn",
      title:
        eloTier.key === "expert" || eloTier.key === "master"
          ? "Chuyển hóa ưu thế nhỏ & cờ tàn Xe phức tạp"
          : "Nắm chắc nguyên tắc cờ tàn Xe & Tốt cơ bản",
      desc:
        eloTier.key === "expert" || eloTier.key === "master"
          ? "Ở nhóm 1800+, rất nhiều nửa điểm quyết định nằm ở việc biết kích hoạt Vua đúng lúc và giữ cấu trúc tốt linh hoạt trong cờ tàn."
          : "Hơn 65% ván dài dẫn về cờ tàn Xe. Đặt Xe sau tốt thông và kích hoạt Vua sớm sẽ giúp bạn lật ngược nhiều ván đấu.",
      drill:
        "Bài tập: Luyện Endgame Drills (Lucena, Philidor, Vua–Tốt) 2 buổi mỗi tuần.",
    });
  } else if (phases.end.total >= 5 && endWinRate >= 54) {
    strengths.push(
      `Bản lĩnh Cờ tàn xuất sắc: thắng ${Math.round(endWinRate)}% trong các ván kéo dài từ 40 nước trở lên.`
    );
  }

  // Tilt
  if (postTiltGames >= 3 && tiltDrop >= thresholds.tiltDropWarnPct) {
    weaknesses.push(
      `Dấu hiệu "Tilt" sau chuỗi thua: tỷ lệ thắng tụt từ ${Math.round(
        winRate
      )}% xuống ${Math.round(postTiltWinRate)}% (giảm ${Math.round(
        tiltDrop
      )}%, vượt ngưỡng bậc ${eloTier.shortLabel}: ${thresholds.tiltDropWarnPct}%).`
    );
  }

  if (!strengths.length) {
    strengths.push(
      `Duy trì tỷ lệ thắng tổng thể ${Math.round(winRate)}% với lối chơi tương đối cân bằng trong bậc ${eloTier.label}.`
    );
  }
  if (maxWinStreak >= 4) {
    strengths.push(
      `Khả năng bùng nổ phong độ cao với chuỗi thắng dài nhất ${maxWinStreak} ván.`
    );
  }
  if (!weaknesses.length) {
    weaknesses.push(
      `Chưa xuất hiện điểm nghẽn lớn theo chuẩn bậc ${eloTier.label}; để tiến xa hơn, hãy tập trung giảm các sai lầm nhỏ (Inaccuracies) ở trung cuộc.`
    );
  }

  // Always include the Elo-tier core pillar card if roadmap < 3
  if (roadmap.length < 3) {
    roadmap.push(eloTier.roadmapCore);
  }
  if (roadmap.length < 3) {
    roadmap.push({
      step: "Thói quen Vàng",
      title: "Quy tắc dừng lỗ & 80/20 Review",
      desc: "Chỉ đánh xếp hạng ở khung giờ tỉnh táo nhất và tạm dừng 15 phút ngay khi thua 2–3 ván liên tiếp.",
      drill:
        "Bài tập: Dành 80% thời gian thi đấu và 20% thời gian tự xem lại ván vừa đánh.",
    });
  }

  return {
    total,
    wins,
    draws,
    losses,
    winRate,
    drawRate,
    lossRate,
    colorStats,
    whiteWinRate,
    blackWinRate,
    avgAccuracy,
    accCount: accList.length,
    phases,
    whiteOpenings,
    blackOpenings,
    lossReasons,
    winReasons,
    timeoutLossShare,
    timeTroubleRate,
    timeTroubleGames,
    liveTimedGames,
    maxWinStreak,
    maxLoseStreak,
    postTiltGames,
    postTiltWinRate,
    tiltDrop,
    tod,
    radarAxes,
    archetype,
    representativeElo,
    eloTier,
    earlyLossRatio,
    upsetWins,
    higherOppGames,
    strengths: strengths.slice(0, 4),
    weaknesses: weaknesses.slice(0, 4),
    roadmap: roadmap.slice(0, 3),
    evaluationNotes,
  };
}

function mAbs(n: number): number {
  return Math.abs(n);
}
