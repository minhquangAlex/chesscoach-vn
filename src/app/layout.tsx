import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { getCurrentUser } from "@/lib/auth";

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-inter",
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default:
      "ChessCoach VN — Phân tích Lối chơi & Huấn luyện Cờ vua từ Chess.com",
    template: "%s | ChessCoach VN",
  },
  description:
    "Nền tảng phân tích lối chơi cờ vua Chess.com theo từng bậc Elo (800–1500, 1500–1800, 1800–2000, 2000+). Đánh giá khai cuộc, tâm lý Tilt, quản lý thời gian và lộ trình nâng cao Elo.",
  keywords: [
    "phân tích cờ vua",
    "chesscoach vn",
    "chess.com api",
    "nâng cao elo cờ vua",
    "phân tích khai cuộc",
    "huấn luyện viên cờ vua online",
    "lộ trình cờ vua theo elo",
  ],
  openGraph: {
    type: "website",
    locale: "vi_VN",
    url: SITE_URL,
    siteName: "ChessCoach VN",
    title: "ChessCoach VN — Phân tích Lối chơi & Lộ trình nâng cao Elo",
    description:
      "Định hình phong cách 5 chiều, phân hóa đánh giá theo bậc Elo (từ <800 đến 2000+), phát hiện Tilt & Time Trouble trực tiếp từ Chess.com.",
  },
  twitter: {
    card: "summary_large_image",
    title: "ChessCoach VN — Phân tích Lối chơi Cờ vua",
    description:
      "Phân tích lối chơi cờ vua Chess.com theo từng bậc Elo và lưu lịch sử luyện tập cá nhân.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
    },
  },
  alternates: {
    canonical: "/",
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  return (
    <html lang="vi" className={inter.variable}>
      <body className="font-sans antialiased">
        <div
          className="bg-chess-pattern fixed inset-0 pointer-events-none z-0 opacity-[0.03]"
          aria-hidden="true"
        />
        <div className="relative z-10 flex min-h-screen flex-col">
          <Navbar initialUser={user} />
          <main className="mx-auto w-full max-w-[1260px] flex-1 px-4 py-6 sm:px-6">
            {children}
          </main>
          <footer className="mx-auto w-full max-w-[1260px] border-t border-slate-400/15 px-4 py-6 text-center text-xs text-slate-400 sm:px-6">
            <p>
              <strong className="text-slate-200">ChessCoach VN</strong> — Hệ
              thống phân tích lối chơi phân hóa theo bậc Elo từ{" "}
              <strong className="text-slate-200">
                Chess.com Public Data API
              </strong>
              . Kiến trúc Next.js Full-Stack + PostgreSQL.
            </p>
          </footer>
        </div>
      </body>
    </html>
  );
}
