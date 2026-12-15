"use client";

import {
  LayoutDashboard,
  BrainCircuit,
  Users,
  PieChart,
  Map,
  Filter,
  SlidersHorizontal,
  MessageSquare,
  TrendingUp,
  ChevronRight,
  Calculator,
  GitCompare,
  IndianRupee,
} from "lucide-react";
import Link from "next/link";

const SECTIONS = [
  {
    title: "Dashboard Overview",
    icon: LayoutDashboard,
    description:
      "The main dashboard provides a map-based view of farmer data with an analytics panel. Use the side panel to explore demographics, income, living income status, and more. Click any district or block on the map to drill down into specific regions.",
    tips: [
      "Toggle the analytics panel using the chevron button between the panel and map",
      "Use project group toggles in the filter bar to focus on T-1, T-2, or Control groups",
      "Select a district on the map, then drill into blocks and villages",
    ],
  },
  {
    title: "Geographic Filtering",
    icon: Map,
    description:
      "Use the geo dropdowns (District, Block, Village) to filter the entire dashboard to a specific location. These filters are shared across all pages so your selection persists as you navigate.",
    tips: [
      "Start broad (district level) and progressively narrow down",
      "The breadcrumb at the top shows your current geographic selection",
      "Click the X button on any filter to clear it and zoom out",
    ],
  },
  {
    title: "Project Group Filters",
    icon: Filter,
    description:
      "Households belong to one of three study groups: T-1 (programme farmers enrolled in 2017-18), T-2 (new intake from 2024) and Control (comparable non-programme households). The 2026 midline splits Control into Control-T1 and Control-T2 on the Midline 2026 tab. Use the group toggle to filter views.",
    tips: [
      "T-1 = Treatment 1 (Legacy Farmers), T-2 = Treatment 2 (New Intake)",
      "Control households are the comparison group; the midline report's matched estimates, not the raw gaps shown here, attribute change to the programme",
      "Project group colors are consistent across all charts and the map",
    ],
  },
  {
    title: "AI Analytics & Predictions",
    icon: BrainCircuit,
    description:
      "The AI Insights page summarises patterns in the filtered data (income, productivity, risk factors) and, in Comparative mode, describes differences between the 2024 and 2026 rounds. The text is descriptive; it does not estimate programme impact.",
    tips: [
      "Predictions update automatically when you change geographic or project group filters",
      "Comparative mode uses the same panel setting as the dashboard",
      "Use the Scenario Simulator to test what-if scenarios with crop prices and yields",
    ],
  },
  {
    title: "Scenario Simulator",
    icon: SlidersHorizontal,
    description:
      "Adjust crop prices, yields and acreage to model what the active round's incomes would be under those changes, and how many households would then reach the living income benchmark. All changes are relative: +20% means a 20% increase from current levels.",
    tips: [
      "Reset all sliders to zero to return to the baseline",
      "The breakdown shows which lever contributes most to the modelled income change",
      "Expand charts for a larger, more detailed view",
    ],
  },
  {
    title: "AI Chat",
    icon: MessageSquare,
    description:
      "Ask natural language questions about the farmer data. The AI assistant can analyze trends, compare project groups, and provide context about specific metrics.",
    tips: [
      "Ask specific questions like \"What is the median income for female farmers?\"",
      "The chat uses the same filtered dataset as the rest of the page",
      "Try asking for comparisons between project groups or districts",
    ],
  },
  {
    title: "Farmer Profiles",
    icon: Users,
    description:
      "Browse individual farmer records with detailed income breakdowns, crop data, and empowerment scores. Use search and filters to find specific farmers.",
    tips: [
      "Click any farmer row to see their detailed profile",
      "Sort columns by clicking the column header",
      "Use the search bar to find farmers by name or village",
    ],
  },
  {
    title: "Rounds and the Midline 2026 tab",
    icon: GitCompare,
    description:
      "The sidebar switches between the 2024 Baseline (2,579 households), the 2026 Midline (2,158 households, from the analyst's final file of 2 December 2026) and the Comparative view. The Midline 2026 tab always shows the 2026 data with the analyst's own variables: sample and linkage, living income readings, mint economics, services, finance, women's economic empowerment and the Mars Common Core indicators.",
    tips: [
      "1,013 households were interviewed in both rounds (the panel) and keep the same id",
      "The Comparative view defaults to the panel, so every change is the same household over time; switch to all households to compare the full samples",
      "Only indicators asked the same way in both rounds are compared; practice adoption, training and work hours are shown per round instead",
    ],
  },
  {
    title: "Currency",
    icon: IndianRupee,
    description:
      "Money is shown in rupees by default; the header toggle switches to US dollars. Each round is converted at its own market rate (0.012 USD per INR in 2024, 0.01047 in 2026), so comparisons across rounds are in the display currency at each round's rate.",
    tips: [
      "The toggle applies to every page, including the calculator",
      "Benchmarks are quoted in the display currency for a six-person household",
    ],
  },
  {
    title: "LIB Calculator",
    icon: Calculator,
    description:
      "The calculator projects the share of programme farmers and of the wider supply shed above the benchmark over a chosen horizon, anchored on the active round's survey data. Levers change mint yield, price, acreage and off-farm income; Compare mode runs saved scenarios side by side.",
    tips: [
      "Reported years are survey points of different composition; the line is the projection from the anchor year",
      "Programme population figures (T-1 enrolled, T-2 ceiling, supply shed) are inputs provided in June 2026 and shown with their source",
      "The methodology panel lists every assumption",
    ],
  },
  {
    title: "Living Income Benchmark",
    icon: TrendingUp,
    description:
      "The Living Income Benchmark (LIB) is the annual net income a six-person household needs for a decent standard of living. Each round uses its own benchmark (2024: USD 5,439 for six, the baseline report's figure; 2026: INR 433,504 for six, the LIB study of October 2026), divided by six and multiplied by the household's size, and compared with the household's total net income.",
    tips: [
      "Gold marks households at or above the benchmark and teal those below it, throughout the dashboard",
      "Gender breakdowns show if men and women have equal chances of meeting LIB",
      "The Midline 2026 tab shows the 2026 share against four alternative benchmarks as a sensitivity check",
    ],
  },
];

export default function HelpPage() {
  return (
    <div className="py-2 max-w-3xl">
      {/* Quick navigation */}
      <div className="brand-card rounded-xl p-4 mb-6">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-tertiary)] mb-3">
          Quick Links
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {[
            { href: "/", label: "Dashboard", icon: LayoutDashboard },
            { href: "/analytics", label: "AI Analytics", icon: BrainCircuit },
            { href: "/farmers", label: "Farmers", icon: Users },
            { href: "/segments", label: "Project Groups", icon: PieChart },
            { href: "/lib-calculator", label: "LIB Calculator", icon: Calculator },
          ].map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors hover:bg-[var(--card-bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <link.icon size={14} />
              {link.label}
              <ChevronRight size={10} className="ml-auto text-[var(--text-tertiary)]" />
            </Link>
          ))}
        </div>
      </div>

      {/* Documentation sections */}
      <div className="space-y-4">
        {SECTIONS.map((section) => {
          const Icon = section.icon;
          return (
            <div key={section.title} className="brand-card rounded-xl p-5">
              <div className="flex items-center gap-2.5 mb-3">
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                  style={{ background: "rgba(0, 161, 125, 0.12)" }}
                >
                  <Icon size={14} className="text-[var(--color-accent)]" />
                </div>
                <h2 className="text-sm font-bold">{section.title}</h2>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed mb-3">
                {section.description}
              </p>
              <div className="space-y-1.5">
                {section.tips.map((tip, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <div
                      className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0"
                      style={{ background: "var(--color-accent)" }}
                    />
                    <span className="text-[11px] text-[var(--text-tertiary)] leading-relaxed">
                      {tip}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Version info */}
      <div className="mt-6 text-center text-[10px] text-[var(--text-tertiary)]">
        Shubh Samriddhi Living Income Dashboard &mdash; 2024 baseline and 2026 midline (final household file of 2 December 2026) &mdash; Built with Next.js
      </div>
    </div>
  );
}
