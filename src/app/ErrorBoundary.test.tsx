import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ErrorBoundary } from "./ErrorBoundary";

const Broken = (): never => {
  throw new Error("boom");
};

describe("ErrorBoundary", () => {
  it("renders its children when nothing fails", () => {
    render(
      <ErrorBoundary>
        <p>Workspace</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText("Workspace")).toBeInTheDocument();
  });

  it("replaces a crashed tree with a safe reload option", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("button", { name: "Reload workspace" })).toBeInTheDocument();
  });
});
