import { Component, type ErrorInfo, type ReactNode } from "react";

import { Button } from "@/shared/ui";

interface IErrorBoundaryProps {
  children: ReactNode;
}

interface IErrorBoundaryState {
  error: Error | null;
}

/**
 * Last line of defence against rendering errors. Reloading is safe: publication work
 * is recovered from the service after a refresh, and nothing new is sent automatically.
 */
export class ErrorBoundary extends Component<IErrorBoundaryProps, IErrorBoundaryState> {
  override state: IErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): IErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // In production this would go to an error-reporting service.
    console.error(error, info.componentStack);
  }

  override render() {
    if (!this.state.error) return this.props.children;

    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 px-6">
        <div role="alert" className="flex flex-col gap-3">
          <h1 className="text-xl font-semibold text-slate-900">Something went wrong</h1>
          <p className="text-sm text-slate-700">
            The workspace hit an unexpected error. Reloading is safe: publications already sent are
            restored from the publishing service, and nothing is sent again automatically.
          </p>
        </div>
        <div>
          <Button
            onClick={() => {
              window.location.reload();
            }}
          >
            Reload workspace
          </Button>
        </div>
      </main>
    );
  }
}
