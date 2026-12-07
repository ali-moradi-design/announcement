import { cn } from "@/shared/lib";

/** A neutral placeholder block shown while content loads. */
export const Skeleton = ({ className }: { className?: string }) => (
  <span
    aria-hidden="true"
    className={cn("block animate-pulse rounded bg-slate-200 motion-reduce:animate-none", className)}
  />
);
