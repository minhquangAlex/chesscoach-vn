"use client";

import type { RadarAxis } from "@/lib/chess/types";

export function RadarChart({ axes }: { axes: RadarAxis[] }) {
  const size = 250;
  const cx = size / 2;
  const cy = size / 2 + 6;
  const radius = 82;
  const count = axes.length;

  const angleFor = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / count;
  const pointAt = (i: number, rRatio: number): [number, number] => {
    const a = angleFor(i);
    return [
      cx + radius * rRatio * Math.cos(a),
      cy + radius * rRatio * Math.sin(a),
    ];
  };

  const dataPts = axes.map((ax, i) => pointAt(i, ax.score / 100));
  const polyPointsStr = dataPts
    .map((p) => p.map((v) => v.toFixed(1)).join(","))
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="mx-auto w-full max-w-[260px]"
      role="img"
      aria-label="Biểu đồ năng lực 5 chiều"
    >
      {[0.25, 0.5, 0.75, 1].map((level) => {
        const pts = axes
          .map((_, i) =>
            pointAt(i, level)
              .map((v) => v.toFixed(1))
              .join(",")
          )
          .join(" ");
        return (
          <polygon
            key={level}
            points={pts}
            fill="none"
            stroke="rgba(148,163,184,0.18)"
            strokeWidth="1"
          />
        );
      })}

      {axes.map((ax, i) => {
        const [x, y] = pointAt(i, 1);
        return (
          <line
            key={ax.key}
            x1={cx}
            y1={cy}
            x2={x.toFixed(1)}
            y2={y.toFixed(1)}
            stroke="rgba(148,163,184,0.2)"
            strokeWidth="1"
          />
        );
      })}

      <polygon
        points={polyPointsStr}
        fill="rgba(129, 182, 76, 0.28)"
        stroke="#9ad061"
        strokeWidth="2.2"
      />

      {dataPts.map(([x, y], i) => (
        <circle
          key={axes[i].key}
          cx={x.toFixed(1)}
          cy={y.toFixed(1)}
          r="4"
          fill="#9ad061"
          stroke="#0b0f17"
          strokeWidth="1.5"
        />
      ))}

      {axes.map((ax, i) => {
        const [lx, ly] = pointAt(i, 1.25);
        return (
          <text
            key={ax.key}
            x={lx.toFixed(1)}
            y={ly.toFixed(1)}
            fill="#cbd5e1"
            fontSize="10.5"
            fontWeight="600"
            textAnchor="middle"
            dominantBaseline="middle"
          >
            {ax.label}
          </text>
        );
      })}
    </svg>
  );
}
