"use client";

import { motion } from "framer-motion";
import {
  TrendingUp,
  TrendingDown,
  ChevronRight,
  BarChart3,
  Shield,
  Lightbulb,
} from "lucide-react";
import type { Prediction, PredictionValueFormat } from "@/lib/utils/predictions";
import { formatUSD, formatNumber, formatPercent } from "@/lib/utils/formatters";

export const CATEGORY_CONFIG = {
  income: {
    icon: TrendingUp,
    color: "var(--color-accent)",
    label: "Income",
  },
  productivity: {
    icon: BarChart3,
    color: "#0DCAF0",
    label: "Productivity",
  },
  risk: {
    icon: Shield,
    color: "var(--color-negative)",
    label: "Income bands",
  },
  opportunity: {
    icon: Lightbulb,
    color: "var(--color-brand-gold)",
    label: "Group comparison",
  },
};

function formatValue(value: number, format: PredictionValueFormat | undefined): string {
  if (format === "number") return formatNumber(value, 1);
  if (format === "percent") return formatPercent(value);
  return formatUSD(value);
}

export default function PredictionCard({
  prediction,
  index,
}: {
  prediction: Prediction;
  index: number;
}) {
  const config = CATEGORY_CONFIG[prediction.category];
  const Icon = config.icon;
  const [leftLabel, rightLabel] = prediction.valueLabels ?? ["Current", "Comparison"];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08, duration: 0.4 }}
    >
      <div className="brand-card brand-card-hover h-full p-5 flex flex-col">
        <div className="flex items-center gap-2 mb-3">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: `${config.color}20` }}
          >
            <Icon size={16} style={{ color: config.color }} />
          </div>
          <div>
            <h4 className="text-sm font-semibold">{prediction.title}</h4>
            <span className="text-[10px] text-[var(--text-tertiary)]">
              {config.label}
            </span>
          </div>
        </div>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed mb-4 flex-1">
          {prediction.description}
        </p>

        {prediction.change != null && isFinite(prediction.change) && (
          <div className="flex items-center gap-1 justify-end">
            {prediction.change > 0 ? (
              <TrendingUp size={12} style={{ color: "var(--color-accent)" }} />
            ) : (
              <TrendingDown size={12} style={{ color: "var(--color-negative)" }} />
            )}
            <span
              className="text-xs font-mono font-semibold"
              style={{
                color:
                  prediction.change > 0
                    ? "var(--color-accent)"
                    : "var(--color-negative)",
              }}
            >
              {prediction.change > 0 ? "+" : ""}
              {prediction.change.toFixed(1)}%
            </span>
          </div>
        )}

        {prediction.currentValue != null &&
          prediction.predictedValue != null && (
            <div className="mt-3 pt-3 border-t border-[var(--card-border)] flex items-center justify-between text-xs">
              <div>
                <span className="text-[var(--text-tertiary)]">{leftLabel}</span>
                <span className="font-mono font-semibold ml-2">
                  {formatValue(prediction.currentValue, prediction.valueFormat)}
                </span>
              </div>
              <ChevronRight
                size={14}
                className="text-[var(--text-tertiary)]"
              />
              <div>
                <span className="text-[var(--text-tertiary)]">{rightLabel}</span>
                <span
                  className="font-mono font-semibold ml-2"
                  style={{ color: config.color }}
                >
                  {formatValue(prediction.predictedValue, prediction.valueFormat)}
                </span>
              </div>
            </div>
          )}
      </div>
    </motion.div>
  );
}
