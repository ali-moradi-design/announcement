import type { ReactNode } from "react";

import { cn } from "@/shared/lib";

export type Tone = "neutral" | "info" | "success" | "danger" | "warning";

const TONES: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-700 ring-slate-300",
  info: "bg-sky-50 text-sky-800 ring-sky-300",
  success: "bg-emerald-50 text-emerald-800 ring-emerald-300",
  danger: "bg-rose-50 text-rose-800 ring-rose-300",
  warning: "bg-amber-50 text-amber-900 ring-amber-300",
};

interface IBadgeProps {
  tone: Tone;
  children: ReactNode;
  className?: string;
}

export const Badge = ({ tone, children, className }: IBadgeProps) => (
  <span
    className={cn(
      "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset",
      TONES[tone],
      className,
    )}
  >
    {children}
  </span>
);
