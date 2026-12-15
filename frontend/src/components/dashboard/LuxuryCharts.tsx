'use client';

import React, { useState } from 'react';
import { formatNaira } from '@/lib/utils';

function formatCompactNaira(val: number): string {
  if (val >= 1_000_000) return `₦${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `₦${Math.round(val / 1_000)}k`;
  return `₦${Math.round(val)}`;
}

// =============================================================================
// 1. REVENUE PERFORMANCE GRAPH (INTERACTIVE AREA + BAR CHART)
// =============================================================================

export interface RevenuePoint {
  date: string;
  label: string;
  revenue: number;
  transactions: number;
}

export function RevenueAreaChart({ data }: { data: RevenuePoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-xs text-ink-muted">
        No verified payment data in this period yet.
      </div>
    );
  }

  const width = 680;
  const height = 240;
  const padL = 56;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxVal = Math.max(10_000, ...data.map((d) => d.revenue));
  const niceMax = Math.ceil(maxVal / 10_000) * 10_000;

  const stepX = data.length > 1 ? plotW / (data.length - 1) : 0;
  const points = data.map((d, idx) => {
    const x = data.length === 1 ? padL + plotW / 2 : padL + idx * stepX;
    const y = padT + plotH - (d.revenue / niceMax) * plotH;
    return { x, y, ...d };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const labelStride = Math.max(1, Math.ceil(data.length / 6));
  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;
  const barW = Math.max(6, Math.min(28, plotW / Math.max(data.length, 4) - 4));

  return (
    <div className="relative w-full">
      {activePoint && (
        <div className="absolute top-1 right-2 z-10 pointer-events-none px-3.5 py-2 rounded-xl bg-[#0B2B22] text-white border border-[#C5A059]/40 shadow-lg text-[11px] space-y-0.5">
          <div className="text-[#C5A059] font-semibold uppercase tracking-wider text-[10px]">
            {activePoint.label} ({activePoint.date})
          </div>
          <div className="font-serif text-sm font-semibold tabular-nums">
            {formatNaira(activePoint.revenue)}
          </div>
          <div className="text-white/70 text-[10px]">
            {activePoint.transactions} verified payment{activePoint.transactions === 1 ? '' : 's'}
          </div>
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[230px] sm:h-[250px] overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="tvRevenueFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1B5A48" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#1B5A48" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id="tvBarFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#C5A059" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#1B5A48" stopOpacity="0.22" />
          </linearGradient>
        </defs>

        {/* Horizontal Gridlines */}
        {yTicks.map((t) => {
          const y = padT + plotH - t * plotH;
          return (
            <g key={t}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke="currentColor"
                className="text-[#E6E3DA] dark:text-[#1A3930]"
                strokeDasharray={t === 0 ? undefined : '3 4'}
                strokeWidth="1"
              />
              <text
                x={padL - 10}
                y={y + 3.5}
                textAnchor="end"
                className="fill-[#75847E] dark:fill-[#8AA99D] text-[10px] font-medium tabular-nums"
              >
                {formatCompactNaira(t * niceMax)}
              </text>
            </g>
          );
        })}

        {/* Single-day Bar or Multi-day Area + Line */}
        {points.length === 1 ? (
          <rect
            x={points[0].x - 24}
            y={points[0].y}
            width={48}
            height={Math.max(4, padT + plotH - points[0].y)}
            rx={8}
            fill="url(#tvBarFill)"
          />
        ) : (
          <>
            <path d={areaPath} fill="url(#tvRevenueFill)" />
            {points.map((p, idx) =>
              p.revenue > 0 ? (
                <rect
                  key={`bar-${p.date}`}
                  x={p.x - barW / 2}
                  y={p.y}
                  width={barW}
                  height={Math.max(2, padT + plotH - p.y)}
                  rx={3}
                  fill={hoverIdx === idx ? '#C5A059' : '#1B5A48'}
                  opacity={hoverIdx === idx ? 0.55 : 0.14}
                  className="transition-opacity duration-150"
                />
              ) : null
            )}
            <path
              d={linePath}
              fill="none"
              stroke="#144537"
              className="dark:stroke-[#38A386]"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {/* Active Hover Guide + Interactive Hit Targets */}
        {activePoint && (
          <line
            x1={activePoint.x}
            x2={activePoint.x}
            y1={padT}
            y2={padT + plotH}
            stroke="#C5A059"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
        )}

        {points.map((p, idx) => {
          const isHovered = hoverIdx === idx;
          const hitWidth = points.length > 1 ? Math.max(12, stepX) : plotW;
          return (
            <g key={p.date}>
              {(isHovered || points.length <= 10) && (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isHovered ? 5.5 : 3}
                  fill={isHovered ? '#C5A059' : '#FFFFFF'}
                  stroke="#144537"
                  strokeWidth={isHovered ? 2.5 : 2}
                  className="transition-all duration-150"
                />
              )}
              {(idx % labelStride === 0 || idx === points.length - 1) && (
                <text
                  x={p.x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-[#75847E] dark:fill-[#8AA99D] text-[10px] font-medium"
                >
                  {p.label}
                </text>
              )}
              <rect
                x={p.x - hitWidth / 2}
                y={padT}
                width={hitWidth}
                height={plotH}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoverIdx(idx)}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// =============================================================================
// 2. OCCUPANCY TRENDS CHART (SMOOTH LINE GRAPH)
// =============================================================================

export interface OccupancyPoint {
  date: string;
  label: string;
  occupancyRate: number;
  occupiedRooms: number;
  operationalRooms: number;
}

export function OccupancyTrendChart({ data }: { data: OccupancyPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-xs text-ink-muted">
        No occupancy records for this period.
      </div>
    );
  }

  const width = 560;
  const height = 240;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const stepX = data.length > 1 ? plotW / (data.length - 1) : 0;
  const points = data.map((d, idx) => {
    const x = data.length === 1 ? padL + plotW / 2 : padL + idx * stepX;
    const clamped = Math.max(0, Math.min(100, d.occupancyRate));
    const y = padT + plotH - (clamped / 100) * plotH;
    return { x, y, ...d };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 25, 50, 75, 100];
  const labelStride = Math.max(1, Math.ceil(data.length / 5));
  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="relative w-full">
      {activePoint && (
        <div className="absolute top-1 right-2 z-10 pointer-events-none px-3.5 py-2 rounded-xl bg-[#0B2B22] text-white border border-[#C5A059]/40 shadow-lg text-[11px] space-y-0.5">
          <div className="text-[#C5A059] font-semibold uppercase tracking-wider text-[10px]">
            {activePoint.label}
          </div>
          <div className="font-serif text-sm font-semibold tabular-nums">
            {activePoint.occupancyRate}% Occupied
          </div>
          <div className="text-white/70 text-[10px]">
            {activePoint.occupiedRooms} of {activePoint.operationalRooms} operational rooms
          </div>
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[230px] sm:h-[250px] overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="tvOccFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#C5A059" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#C5A059" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {yTicks.map((pct) => {
          const y = padT + plotH - (pct / 100) * plotH;
          return (
            <g key={pct}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke="currentColor"
                className="text-[#E6E3DA] dark:text-[#1A3930]"
                strokeDasharray={pct === 0 ? undefined : '3 4'}
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                className="fill-[#75847E] dark:fill-[#8AA99D] text-[10px] font-medium tabular-nums"
              >
                {pct}%
              </text>
            </g>
          );
        })}

        {points.length > 1 && <path d={areaPath} fill="url(#tvOccFill)" />}
        {points.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="#B8924A"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {activePoint && (
          <line
            x1={activePoint.x}
            x2={activePoint.x}
            y1={padT}
            y2={padT + plotH}
            stroke="#1B5A48"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
        )}

        {points.map((p, idx) => {
          const isHovered = hoverIdx === idx;
          const hitWidth = points.length > 1 ? Math.max(12, stepX) : plotW;
          return (
            <g key={p.date}>
              {(isHovered || points.length <= 10) && (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isHovered ? 5.5 : 3.2}
                  fill={isHovered ? '#144537' : '#FFFFFF'}
                  stroke="#B8924A"
                  strokeWidth={2}
                />
              )}
              {(idx % labelStride === 0 || idx === points.length - 1) && (
                <text
                  x={p.x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-[#75847E] dark:fill-[#8AA99D] text-[10px] font-medium"
                >
                  {p.label}
                </text>
              )}
              <rect
                x={p.x - hitWidth / 2}
                y={padT}
                width={hitWidth}
                height={plotH}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoverIdx(idx)}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// =============================================================================
// 3. BOOKING SOURCES BREAKDOWN (LUXURY DONUT RING)
// =============================================================================

export interface BookingSourceItem {
  key: string;
  label: string;
  count: number;
  revenue: number;
  percentage: number;
}

const SOURCE_COLORS = ['#134738', '#C5A059', '#3C8C73'];

export function BookingSourcesDonut({ sources }: { sources: BookingSourceItem[] }) {
  const totalCount = sources.reduce((sum, s) => sum + s.count, 0);
  const radius = 56;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-36 h-36 flex-shrink-0">
        <svg viewBox="0 0 144 144" className="w-full h-full -rotate-90">
          <circle
            cx="72"
            cy="72"
            r={radius}
            fill="none"
            stroke="currentColor"
            className="text-[#ECE9E1] dark:text-[#17332A]"
            strokeWidth="16"
          />
          {totalCount > 0 &&
            sources.map((src, idx) => {
              const frac = src.count / totalCount;
              const dash = frac * circumference;
              const offset = -cumulativeOffset;
              cumulativeOffset += dash;
              return (
                <circle
                  key={src.key}
                  cx="72"
                  cy="72"
                  r={radius}
                  fill="none"
                  stroke={SOURCE_COLORS[idx % SOURCE_COLORS.length]}
                  strokeWidth="16"
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={offset}
                  className="transition-all duration-500"
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <div className="font-serif text-2xl font-semibold text-ink-primary tabular-nums leading-none">
            {totalCount}
          </div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-ink-muted mt-1">
            Bookings
          </div>
        </div>
      </div>

      <div className="flex-1 w-full space-y-3">
        {sources.map((src, idx) => (
          <div key={src.key} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: SOURCE_COLORS[idx % SOURCE_COLORS.length] }}
                />
                <span className="font-medium text-ink-primary truncate">{src.label}</span>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0 tabular-nums">
                <span className="font-semibold text-ink-primary">{src.percentage}%</span>
                <span className="text-[11px] text-ink-muted">({src.count})</span>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex-1 h-1.5 rounded-full bg-[#EFECE5] dark:bg-[#17332A] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${src.percentage}%`,
                    backgroundColor: SOURCE_COLORS[idx % SOURCE_COLORS.length],
                  }}
                />
              </div>
              <span className="text-[11px] font-medium text-ink-muted tabular-nums">
                {formatNaira(src.revenue)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// =============================================================================
// 4. ROOM STATUS DISTRIBUTION
// =============================================================================

export interface RoomDistributionData {
  available: number;
  occupied: number;
  dirty: number;
  maintenance: number;
  total: number;
}

export function RoomStatusVisual({ data }: { data: RoomDistributionData }) {
  const total = Math.max(1, data.total);
  const items = [
    {
      label: 'Available (Ready)',
      count: data.available,
      pct: Math.round((data.available / total) * 100),
      bar: 'bg-[#1B5A48]',
      dot: 'bg-[#1B5A48]',
      badge: 'bg-[#E9F3EF] text-[#134738] dark:bg-[#103227] dark:text-[#8DD3BC]',
    },
    {
      label: 'Occupied',
      count: data.occupied,
      pct: Math.round((data.occupied / total) * 100),
      bar: 'bg-[#C5A059]',
      dot: 'bg-[#C5A059]',
      badge: 'bg-[#F8F2E4] text-[#8E6A26] dark:bg-[#2C2415] dark:text-[#E5C98B]',
    },
    {
      label: 'Housekeeping (Dirty)',
      count: data.dirty,
      pct: Math.round((data.dirty / total) * 100),
      bar: 'bg-amber-500',
      dot: 'bg-amber-500',
      badge: 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
    },
    {
      label: 'Maintenance',
      count: data.maintenance,
      pct: Math.round((data.maintenance / total) * 100),
      bar: 'bg-slate-400',
      dot: 'bg-slate-400',
      badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Segmented Distribution Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-ink-muted font-medium">Live Physical Inventory</span>
          <span className="font-semibold text-ink-primary tabular-nums">{data.total} Rooms</span>
        </div>
        <div className="h-3 w-full rounded-full overflow-hidden flex bg-[#EFECE5] dark:bg-[#17332A] gap-0.5">
          {items.map((item) =>
            item.count > 0 ? (
              <div
                key={item.label}
                style={{ width: `${(item.count / total) * 100}%` }}
                className={`${item.bar} h-full transition-all duration-500`}
                title={`${item.label}: ${item.count} (${item.pct}%)`}
              />
            ) : null
          )}
        </div>
      </div>

      {/* 4 Status Cards */}
      <div className="grid grid-cols-2 gap-3">
        {items.map((item) => (
          <div
            key={item.label}
            className="p-3.5 rounded-xl border border-[#EAE7DF] dark:border-[#1B3A30] bg-[#FAF9F6] dark:bg-[#0D211B] flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full flex-shrink-0 ${item.dot}`} />
                <span className="text-[11px] font-medium text-ink-muted truncate">
                  {item.label}
                </span>
              </div>
              <div className="font-serif text-xl font-semibold text-ink-primary mt-1 tabular-nums">
                {item.count}
              </div>
            </div>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold tabular-nums ${item.badge}`}>
              {item.pct}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
