import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { errors } from '@/lib/errors';
import { Button } from '@/components/ui/Button';

class Boundary extends Component<{ children: ReactNode; path: string }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page error:', error, info.componentStack);
    // Without internet a page cannot load. That is not a fault of the app.
    if (navigator.onLine) errors.report(error, 'crash', info.componentStack ?? undefined);
  }

  componentDidUpdate(previous: { path: string }) {
    if (this.state.failed && previous.path !== this.props.path) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-xl font-bold text-text-primary">Something went wrong</h1>
        <p className="text-sm text-text-secondary max-w-sm">This page could not be shown. Your balance and campaigns are not affected. We get a report of this automatically.</p>
        <Button
          onClick={() => window.location.reload()}
        >
          Try again
        </Button>
      </div>
    );
  }
}

/** Keeps one broken page from blanking the whole app. Moving to another page clears the error. */
export default function PageErrorBoundary({ children }: { children: ReactNode }) {
  return <Boundary path={useLocation().pathname}>{children}</Boundary>;
}
