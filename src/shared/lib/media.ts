/** Matches Tailwind's `md` breakpoint (48rem): below it the layout is a single column. */
export const isNarrowViewport = (): boolean =>
  typeof window.matchMedia === "function" && window.matchMedia("(max-width: 47.99rem)").matches;

export const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
