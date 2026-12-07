import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/shared/lib";

import { Spinner } from "./Spinner";

type ButtonVariant = "primary" | "secondary" | "ghost";

interface IButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md";
  busy?: boolean;
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-slate-900 text-white hover:bg-slate-700 disabled:bg-slate-300 disabled:text-slate-500",
  secondary:
    "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:text-slate-400",
  ghost: "text-slate-700 hover:bg-slate-100 disabled:text-slate-400",
};

export const Button = ({
  variant = "primary",
  size = "md",
  busy = false,
  disabled,
  className,
  children,
  type = "button",
  ...rest
}: IButtonProps) => (
  <button
    type={type}
    disabled={Boolean(disabled) || busy}
    aria-busy={busy || undefined}
    className={cn(
      "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors",
      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600",
      "disabled:cursor-not-allowed",
      size === "sm" ? "h-8 px-3 text-sm" : "h-10 px-4 text-sm",
      VARIANTS[variant],
      className,
    )}
    {...rest}
  >
    {busy && <Spinner className="size-3.5" />}
    {children}
  </button>
);
