import { z } from "zod";

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Tên hiển thị cần ít nhất 2 ký tự.")
    .max(60, "Tên hiển thị tối đa 60 ký tự."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Địa chỉ email không hợp lệ."),
  password: z
    .string()
    .min(6, "Mật khẩu cần ít nhất 6 ký tự.")
    .max(100, "Mật khẩu tối đa 100 ký tự."),
  chessComUsername: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_-]{0,30}$/, "Username Chess.com chỉ gồm chữ, số, gạch nối.")
    .optional()
    .or(z.literal("")),
  lichessUsername: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_-]{0,30}$/, "Username Lichess chỉ gồm chữ, số, gạch nối.")
    .optional()
    .or(z.literal("")),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Địa chỉ email không hợp lệ."),
  password: z.string().min(1, "Vui lòng nhập mật khẩu."),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  chessComUsername: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_-]{0,30}$/, "Username Chess.com không hợp lệ.")
    .optional()
    .or(z.literal("")),
  lichessUsername: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_-]{0,30}$/, "Username Lichess không hợp lệ.")
    .optional()
    .or(z.literal("")),
  targetElo: z.number().int().min(300).max(3200).nullable().optional(),
});

export const chessUsernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Username quá ngắn.")
  .max(30, "Username quá dài.")
  .regex(/^[a-z0-9_-]+$/, "Username chỉ chứa chữ, số, _ hoặc -.");

export const saveAnalysisSchema = z.object({
  platform: z.enum(["chesscom", "lichess"]).default("chesscom"),
  chessComUsername: chessUsernameSchema,
  timeClass: z.enum(["all", "rapid", "blitz", "bullet", "daily"]).default("all"),
  monthsCount: z.number().int().min(1).max(12).default(3),
  ratedOnly: z.boolean().default(true),
  representativeElo: z.number().int().min(100).max(3600),
  eloTierKey: z.string().min(1).max(40),
  eloTierLabel: z.string().min(1).max(120),
  totalGames: z.number().int().min(0),
  winRate: z.number().min(0).max(100),
  avgAccuracy: z.number().min(0).max(100).nullable().optional(),
  archetypeTitle: z.string().min(1).max(120),
  summaryJson: z.record(z.unknown()),
});
