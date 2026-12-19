"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut, User as UserIcon, LayoutDashboard, LogIn, UserPlus, Swords } from "lucide-react";

export interface NavbarUser {
  id: string;
  email: string;
  name: string;
  role: string;
  chessComUsername: string | null;
  lichessUsername?: string | null;
  targetElo: number | null;
}

export function Navbar({ initialUser }: { initialUser: NavbarUser | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-400/15 bg-[#0d121c]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1260px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-3 group">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-chess-green to-[#59832e] text-2xl text-white shadow-lg shadow-chess-green/25 transition group-hover:scale-105"
            aria-hidden="true"
          >
            ♞
          </div>
          <div>
            <div className="text-lg font-extrabold tracking-tight leading-none">
              ChessCoach <span className="text-chess-bright">VN</span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Phân tích lối chơi phân hóa theo bậc Elo
            </p>
          </div>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/"
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
              pathname === "/"
                ? "bg-chess-green/15 text-chess-bright"
                : "text-slate-300 hover:bg-elevated hover:text-white"
            }`}
          >
            Phân tích
          </Link>

          {initialUser ? (
            <>
              <Link
                href="/trainer"
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                  pathname === "/trainer"
                    ? "bg-chess-green/15 text-chess-bright"
                    : "text-slate-300 hover:bg-elevated hover:text-white"
                }`}
              >
                <Swords className="h-4 w-4" />
                <span className="hidden sm:inline">Luyện tập</span>
              </Link>

              <Link
                href="/dashboard"
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                  pathname === "/dashboard"
                    ? "bg-chess-green/15 text-chess-bright"
                    : "text-slate-300 hover:bg-elevated hover:text-white"
                }`}
              >
                <LayoutDashboard className="h-4 w-4" />
                <span className="hidden sm:inline">Bảng điều khiển</span>
              </Link>

              <div className="hidden items-center gap-1.5 rounded-full border border-slate-400/20 bg-elevated px-3 py-1 text-xs font-semibold text-slate-200 md:flex">
                <UserIcon className="h-3.5 w-3.5 text-chess-bright" />
                <span>{initialUser.name}</span>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="btn-ghost py-1.5 text-xs sm:text-sm"
                title="Đăng xuất"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Đăng xuất</span>
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="btn-ghost py-1.5 text-xs sm:text-sm">
                <LogIn className="h-4 w-4" />
                <span>Đăng nhập</span>
              </Link>
              <Link href="/register" className="btn-chess py-1.5 text-xs sm:text-sm">
                <UserPlus className="h-4 w-4" />
                <span>Đăng ký</span>
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
