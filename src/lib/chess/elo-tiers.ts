import { EloTierProfile } from "./types";

/**
 * Hệ thống phân hóa đánh giá theo từng bậc Elo (Elo-tier differentiated evaluation).
 * Cùng 1 chỉ số (VD: thua sớm 12%, Accuracy 78%, timeout 18%, Tilt tụt 8%)
 * sẽ có ngưỡng cảnh báo, trọng số chấm điểm và lời khuyên hoàn toàn khác nhau
 * giữa người chơi 800-1500 so với 1800-2000 và 2000+.
 */
export const ELO_TIER_PROFILES: EloTierProfile[] = [
  {
    key: "foundation",
    label: "Nền tảng (< 800 Elo)",
    shortLabel: "< 800",
    minElo: 0,
    maxElo: 799,
    focusSummary:
      "Ưu tiên tối đa việc không treo quân, nhập thành an toàn, phát triển quân đều và tránh bị chiếu hết sớm.",
    thresholds: {
      earlyLossWarnPct: 24,
      timeoutLossWarnPct: 28,
      timeTroubleWarnPct: 40,
      colorGapWarnPct: 16,
      tiltDropWarnPct: 14,
      weakOpeningWinPct: 38,
      strongOpeningWinPct: 55,
      targetAccuracy: 65,
      endgameDropWarnPct: 12,
      minGamesForOpeningTag: 3,
    },
    weights: {
      openingPenaltyPerEarlyLoss: 0.6,
      timePenaltyPerTimeout: 0.65,
      timePenaltyPerTrouble: 0.35,
      mentalPenaltyPerTiltDrop: 0.75,
      attackCheckmateBonus: 0.38,
      endgameConversionBase: 0.65,
      accuracyWeight: 0.25,
    },
    roadmapCore: {
      step: "Trọng tâm < 800",
      title: "Xóa bỏ lỗi treo quân 1–2 nước & Bẫy chiếu hết sớm",
      desc: "Ở bậc nền tảng, hơn 80% ván cờ được định đoạt bởi việc mất quân không bảo vệ hoặc dính chiếu hết nhanh. Chưa cần học lý thuyết khai cuộc sâu.",
      drill:
        "Bài tập: Giải 10–15 Puzzle cơ bản mỗi ngày (chủ đề Hanging Pieces, Back Rank Mate & Fork) và luôn kiểm tra an toàn Vua trước nước 10.",
    },
  },
  {
    key: "developing",
    label: "Phát triển (800 – 1499 Elo)",
    shortLabel: "800–1500",
    minElo: 800,
    maxElo: 1499,
    focusSummary:
      "Tập trung giảm Blunder trung cuộc, cố định 1 khai cuộc Trắng + 1–2 hệ thống Đen và rèn kỷ luật thời gian.",
    thresholds: {
      earlyLossWarnPct: 16,
      timeoutLossWarnPct: 22,
      timeTroubleWarnPct: 32,
      colorGapWarnPct: 12,
      tiltDropWarnPct: 10,
      weakOpeningWinPct: 42,
      strongOpeningWinPct: 56,
      targetAccuracy: 74,
      endgameDropWarnPct: 9,
      minGamesForOpeningTag: 3,
    },
    weights: {
      openingPenaltyPerEarlyLoss: 0.85,
      timePenaltyPerTimeout: 0.85,
      timePenaltyPerTrouble: 0.45,
      mentalPenaltyPerTiltDrop: 0.95,
      attackCheckmateBonus: 0.3,
      endgameConversionBase: 0.78,
      accuracyWeight: 0.45,
    },
    roadmapCore: {
      step: "Trọng tâm 800–1500",
      title: "Nhận diện đòn chiến thuật & Lập kế hoạch trung cuộc",
      desc: "Khi hai bên đã biết phát triển quân cơ bản, điểm số đến từ việc không bỏ sót đòn phối hợp 2–3 nước và biết chuyển hóa ưu thế hơn quân.",
      drill:
        "Bài tập: Sau mỗi ván thua, chỉ tìm 1 bước ngoặt đầu tiên (Blunder/Mistake). Dành 20% thời gian học tàn cuộc Vua-Tốt cơ bản.",
    },
  },
  {
    key: "advanced",
    label: "Nâng cao (1500 – 1799 Elo)",
    shortLabel: "1500–1800",
    minElo: 1500,
    maxElo: 1799,
    focusSummary:
      "Đòi hỏi kỷ luật khai cuộc rõ ràng, cấu trúc tốt ổn định, chuyển hóa cờ tàn Xe chắc chắn và hạn chế sai sót nhỏ.",
    thresholds: {
      earlyLossWarnPct: 11,
      timeoutLossWarnPct: 17,
      timeTroubleWarnPct: 26,
      colorGapWarnPct: 9,
      tiltDropWarnPct: 8,
      weakOpeningWinPct: 45,
      strongOpeningWinPct: 57,
      targetAccuracy: 80,
      endgameDropWarnPct: 7,
      minGamesForOpeningTag: 4,
    },
    weights: {
      openingPenaltyPerEarlyLoss: 1.15,
      timePenaltyPerTimeout: 1.0,
      timePenaltyPerTrouble: 0.55,
      mentalPenaltyPerTiltDrop: 1.1,
      attackCheckmateBonus: 0.22,
      endgameConversionBase: 0.9,
      accuracyWeight: 0.7,
    },
    roadmapCore: {
      step: "Trọng tâm 1500–1800",
      title: "Tối ưu cấu trúc Tốt & Nâng độ chính xác Trung – Tàn cuộc",
      desc: "Ở ngưỡng này, đối thủ ít treo quân thô sơ. Bạn cần hiểu kế hoạch theo cấu trúc tốt, ô yếu (outpost) và nguyên tắc cờ tàn Xe.",
      drill:
        "Bài tập: Tự phân tích 3 ván thua/tuần không bật Engine trước khi kiểm chứng. Luyện Lucena, Philidor và tàn cuộc Tượng/Mã cơ bản.",
    },
  },
  {
    key: "expert",
    label: "Chuyên sâu (1800 – 1999 Elo)",
    shortLabel: "1800–2000",
    minElo: 1800,
    maxElo: 1999,
    focusSummary:
      "Tiêu chuẩn đánh giá khắt khe hơn về Prophylaxis, cân bằng Trắng/Đen, độ chính xác (Accuracy ≥ 83%) và tâm lý dưới áp lực giờ.",
    thresholds: {
      earlyLossWarnPct: 8,
      timeoutLossWarnPct: 13,
      timeTroubleWarnPct: 22,
      colorGapWarnPct: 7,
      tiltDropWarnPct: 6,
      weakOpeningWinPct: 47,
      strongOpeningWinPct: 58,
      targetAccuracy: 83,
      endgameDropWarnPct: 5,
      minGamesForOpeningTag: 4,
    },
    weights: {
      openingPenaltyPerEarlyLoss: 1.35,
      timePenaltyPerTimeout: 1.15,
      timePenaltyPerTrouble: 0.65,
      mentalPenaltyPerTiltDrop: 1.25,
      attackCheckmateBonus: 0.16,
      endgameConversionBase: 1.0,
      accuracyWeight: 0.9,
    },
    roadmapCore: {
      step: "Trọng tâm 1800–2000",
      title: "Tư duy phòng ngừa (Prophylaxis) & Độ sâu khai cuộc",
      desc: "Chênh lệch giữa 1800 và 2000+ nằm ở việc chặn trước ý đồ đối thủ, tính toán biến bắt buộc chuẩn xác và chuyển hóa ưu thế vị trí nhỏ (+0.8 đến +1.5).",
      drill:
        "Bài tập: Rà soát các biến nhánh bạn hay thua ở nước 10–18, bổ sung 1–2 vũ khí phản công bất ngờ bằng Quân Đen và giảm thời gian nghĩ ở nước dễ.",
    },
  },
  {
    key: "master",
    label: "Cao thủ (2000+ Elo)",
    shortLabel: "2000+",
    minElo: 2000,
    maxElo: null,
    focusSummary:
      "Đánh giá theo chuẩn thi đấu nghiêm ngặt: mọi lỗ hổng khai cuộc nhỏ, tỷ lệ rớt phong độ sau thua hoặc mất điểm cờ tàn đều được soi kỹ.",
    thresholds: {
      earlyLossWarnPct: 6,
      timeoutLossWarnPct: 10,
      timeTroubleWarnPct: 18,
      colorGapWarnPct: 6,
      tiltDropWarnPct: 5,
      weakOpeningWinPct: 48,
      strongOpeningWinPct: 59,
      targetAccuracy: 87,
      endgameDropWarnPct: 4,
      minGamesForOpeningTag: 5,
    },
    weights: {
      openingPenaltyPerEarlyLoss: 1.55,
      timePenaltyPerTimeout: 1.25,
      timePenaltyPerTrouble: 0.72,
      mentalPenaltyPerTiltDrop: 1.4,
      attackCheckmateBonus: 0.12,
      endgameConversionBase: 1.08,
      accuracyWeight: 1.1,
    },
    roadmapCore: {
      step: "Trọng tâm 2000+",
      title: "Tối ưu vi mô (Micro-edges) & Chuẩn bị đối thủ",
      desc: "Ở nhóm 2000+, chỉ 1–2 nước thiếu chính xác (Inaccuracy) liên tiếp cũng đánh mất ưu thế. Cần duy trì độ chính xác cao, kiểm soát cảm xúc tuyệt đối và khai thác sai số nhỏ ở cờ tàn.",
      drill:
        "Bài tập: Xây file PGN chuyên biệt theo từng biến phụ trong Repertoire, luyện tính toán biến sâu (Calculation) không di chuyển quân và ôn cờ tàn thực chiến phức tạp.",
    },
  },
];

export function resolveEloTier(elo: number): EloTierProfile {
  const safeElo = Number.isFinite(elo) ? elo : 1000;
  for (const tier of ELO_TIER_PROFILES) {
    if (safeElo >= tier.minElo && (tier.maxElo === null || safeElo <= tier.maxElo)) {
      return tier;
    }
  }
  return ELO_TIER_PROFILES[1];
}
