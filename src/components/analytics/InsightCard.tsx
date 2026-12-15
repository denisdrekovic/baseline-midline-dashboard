"use client";

import { motion } from "framer-motion";
import {
  TrendingUp,
  TrendingDown,
  Minus,
  DollarSign,
  Target,
  FlaskConical,
  Wheat,
  Heart,
  Leaf,
  GraduationCap,
  Users,
} from "lucide-react";
import type { ComparativeInsight, InsightDirection } from "@/lib/utils/comparativeChatEngine";

/* ── Icon mapping ── */
const ICON_MAP: Record<string, React.ComponentType<{ size?: number; style?: React.CSSProperties }>> = {
  DollarSign,
  Target,
  FlaskConical,
  Wheat,
  Heart,
  Leaf,
  GraduationCap,
  TrendingUp,
  Users,
};

/* ── Category colors ── */
const CATEGORY_COLOR: Record<string, string> = {
  Income: "var(--color-accent)",
  "Living Income": "#007BFF",
  Crops: "#FB8500",
  Gender: "#E91E8F",
  Practices: "#0DCAF0",
  Training: "#6F42C1",
  Cooperatives: "var(--color-brand-gold)",
};

/* ── Direction icons ── */
function DirectionIcon({ direction }: { direction: InsightDirection }) {
  if (direction === "positive")
    return <TrendingUp size={14} style={{ color: "var(--color-accent)" }} />;
  if (direction === "negative")
    return <TrendingDown size={14} style={{ color: "var(--color-negative)" }} />;
  return <Minus size={14} style={{ color: "var(--text-tertiary)" }} />;
}

function changeColor(direction: InsightDirection): string {
  if (direction === "positive") return "var(--color-accent)";
  if (direction === "negative") return "var(--color-negative)";
  return "var(--text-secondary)";
}

export default function InsightCard({
  insight,
  index,
}: {
  insight: ComparativeInsight;
  index: number;
}) {
  const Icon = ICON_MAP[insight.categoryIcon] ?? Target;
  const color = CATEGORY_COLOR[insight.category] ?? "var(--color-accent)";
  const [leftLabel, rightLabel] = insight.valueLabels ?? ["Baseline 2024", "Midline 2026"];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06, duration: 0.4 }}
    >
      <div className="brand-card brand-card-hover h-full p-5 flex flex-col">
        <div className="flex items-center gap-2.5 mb-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: `${color}18` }}
          >
            <Icon size={17} style={{ color }} />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-[var(--text-primary)]">
              {insight.title}
            </h4>
            <span className="text-[10px] text-[var(--text-tertiary)]">
              {insight.category}
            </span>
          </div>
        </div>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed mb-4 flex-1">
          {insight.description}
        </p>

        <div
          className="rounded-xl px-4 py-3"
          style={{
            background:
              "linear-gradient(135deg, color-mix(in srgb, var(--color-baseline) 6%, transparent) 0%, color-mix(in srgb, var(--color-midline) 6%, transparent) 100%)",
            border: "1px solid var(--card-border)",
          }}
        >
          <div className="flex items-center justify-between">
            <div>
              <div
                className="text-[9px] font-semibold uppercase tracking-wider mb-0.5"
                style={{ color: "var(--color-baseline)" }}
              >
                {leftLabel}
              </div>
              <div
                className="text-sm font-bold font-mono"
                style={{ color: "var(--color-baseline)" }}
              >
                {insight.baselineValue}
              </div>
            </div>

            <div className="flex flex-col items-center gap-0.5 px-2">
              <DirectionIcon direction={insight.direction} />
              <span
                className="text-[11px] font-bold font-mono whitespace-nowrap"
                style={{ color: changeColor(insight.direction) }}
              >
                {insight.change}
              </span>
            </div>

            <div className="text-right">
              <div
                className="text-[9px] font-semibold uppercase tracking-wider mb-0.5"
                style={{ color: "var(--color-midline)" }}
              >
                {rightLabel}
              </div>
              <div
                className="text-sm font-bold font-mono"
                style={{ color: "var(--color-accent)" }}
              >
                {insight.midlineValue}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between mt-2.5">
          <span className="text-[10px] text-[var(--text-tertiary)]">
            n = {insight.sampleSize.toLocaleString()}
          </span>
          {insight.detail && (
            <span className="text-[10px] text-[var(--text-tertiary)]">
              {insight.detail}
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}
