"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [chessComUsername, setChessComUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          chessComUsername: chessComUsername.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Đăng ký thất bại.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Không thể kết nối máy chủ. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="card-surface p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-chess-green/15 text-2xl text-chess-bright">
            <UserPlus className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-extrabold">Tạo tài khoản mới</h1>
          <p className="mt-1 text-xs text-slate-400">
            Liên kết username Chess.com để theo dõi tiến bộ Elo qua từng tháng.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Tên hiển thị
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Nguyễn Minh Quân"
              className="input-dark"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ban@example.com"
              className="input-dark"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Mật khẩu (tối thiểu 6 ký tự)
            </label>
            <input
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="input-dark"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Username Chess.com{" "}
              <span className="font-normal text-slate-500">(tùy chọn)</span>
            </label>
            <input
              type="text"
              value={chessComUsername}
              onChange={(e) => setChessComUsername(e.target.value)}
              placeholder="Ví dụ: gmlequangliem"
              spellCheck={false}
              className="input-dark"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-chess-loss/40 bg-chess-loss/10 px-3 py-2 text-xs text-chess-loss">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="btn-chess w-full">
            {loading ? "Đang tạo tài khoản..." : "Đăng ký ngay"}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-400">
          Đã có tài khoản?{" "}
          <Link
            href="/login"
            className="font-semibold text-chess-bright hover:underline"
          >
            Đăng nhập
          </Link>
        </p>
      </div>
    </div>
  );
}
