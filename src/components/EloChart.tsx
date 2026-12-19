"use client";

import { useMemo, useState } from "react";
import type { NormalizedGame } from "@/lib/chess/types";

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

export function EloChart({ games }: { games: NormalizedGame[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ left: 0, top: 0 });

  const width = 560;
  const height = 195;
  const padL = 44;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const chartData = useMemo(() => {
    if (games.length < 2) return null;
    let points = games;
    if (games.length > 160) {
      const step = (games.length - 1) / 159;
      points = Array.from({ length: 160 }, (_, i) => games[Math.round(i * step)]);
    }

    const ratings = points.map((g) => g.playerRating);
    const minR = Math.min(...ratings);
    const maxR = Math.max(...ratings);
    const spread = Math.max(40, maxR - minR);
    const yMin = Math.floor((minR - spread * 0.12) / 10) * 10;
    const yMax = Math.ceil((maxR + spread * 0.12) / 10) * 10;

    const xFor = (i: number) => padL + (i / (points.length - 1)) * plotW;
    const yFor = (r: number) =>
      padT + plotH - ((r - yMin) / Math.max(1, yMax - yMin)) * plotH;

    const coords = points.map((g, i) => ({
      x: xFor(i),
      y: yFor(g.playerRating),
      game: g,
    }));

    const pathD = coords
      .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(" ");
    const areaD = `${pathD} L${coords[coords.length - 1].x.toFixed(1)},${(
      padT + plotH
    ).toFixed(1)} L${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

    const gridLines = [0, 0.33, 0.66, 1].map((t) => {
      const val = Math.round(yMin + t * (yMax - yMin));
      return { val, y: yFor(val) };
    });

    const firstDate = new Date(points[0].endTimeMs).toLocaleDateString("vi-VN");
    const lastDate = new Date(
      points[points.length - 1].endTimeMs
    ).toLocaleDateString("vi-VN");

    return { coords, pathD, areaD, gridLines, firstDate, lastDate };
  }, [games, plotH, plotW]);

  if (!chartData) {
    return (
      <div className="py-10 text-center text-sm text-slate-400">
        Cần ít nhất 2 ván để hiển thị biểu đồ tiến bộ Elo.
      </div>
    );
  }

  const activeItem =
    hoverIdx !== null ? chartData.coords[hoverIdx] ?? null : null;

  return (
    <div className="relative w-full min-h-[195px]">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label="Biểu đồ tiến bộ Elo"
        onMouseMove={(ev) => {
          const rect = ev.currentTarget.getBoundingClientRect();
          const relX = ((ev.clientX - rect.left) / rect.width) * width;
          const ratio = clamp((relX - padL) / plotW, 0, 1);
          const idx = Math.round(ratio * (chartData.coords.length - 1));
          const item = chartData.coords[idx];
          if (!item) return;
          setHoverIdx(idx);
          setTooltipPos({
            left: clamp(ev.clientX - rect.left - 80, 6, Math.max(8, rect.width - 210)),
            top: Math.max(4, (item.y / height) * rect.height - 70),
          });
        }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="eloAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#81b64c" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#81b64c" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {chartData.gridLines.map((gl) => (
          <g key={gl.val}>
            <line
              x1={padL}
              y1={gl.y.toFixed(1)}
              x2={width - padR}
              y2={gl.y.toFixed(1)}
              stroke="rgba(148,163,184,0.13)"
              strokeDasharray="3 3"
            />
            <text
              x={padL - 7}
              y={gl.y.toFixed(1)}
              fill="#94a3b8"
              fontSize="10.5"
              textAnchor="end"
              dominantBaseline="middle"
            >
              {gl.val}
            </text>
          </g>
        ))}

        <path d={chartData.areaD} fill="url(#eloAreaGrad)" />
        <path
          d={chartData.pathD}
          fill="none"
          stroke="#9ad061"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <text x={padL} y={height - 6} fill="#94a3b8" fontSize="10">
          {chartData.firstDate}
        </text>
        <text
          x={width - padR}
          y={height - 6}
          fill="#94a3b8"
          fontSize="10"
          textAnchor="end"
        >
          {chartData.lastDate}
        </text>

        {activeItem && (
          <>
            <line
              x1={activeItem.x.toFixed(1)}
              y1={padT}
              x2={activeItem.x.toFixed(1)}
              y2={padT + plotH}
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1"
            />
            <circle
              cx={activeItem.x.toFixed(1)}
              cy={activeItem.y.toFixed(1)}
              r="5"
              fill="#f59e0b"
              stroke="#0b0f17"
              strokeWidth="2"
            />
          </>
        )}
      </svg>

      {activeItem && (
        <div
          className="pointer-events-none absolute z-10 whitespace-nowrap rounded-lg border border-chess-green bg-base/95 px-3 py-2 text-xs text-slate-100 shadow-xl"
          style={{ left: tooltipPos.left, top: tooltipPos.top }}
        >
          <div>
            <strong>Elo {activeItem.game.playerRating}</strong> •{" "}
            {new Date(activeItem.game.endTimeMs).toLocaleDateString("vi-VN")}
          </div>
          <div>
            {activeItem.game.outcome === "win"
              ? "Thắng"
              : activeItem.game.outcome === "draw"
              ? "Hòa"
              : "Thua"}{" "}
            vs {activeItem.game.oppUsername} ({activeItem.game.oppRating})
          </div>
          <div className="text-slate-400">{activeItem.game.opening}</div>
        </div>
      )}
    </div>
  );
}
