import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '../ui/Button';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Interface error', error, info.componentStack);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="m-auto max-w-sm p-6 text-center">
        <p className="font-display text-lg font-semibold">The interface stopped working</p>
        <p className="mt-2 text-muted">Your saved data is not affected. Reload to continue.</p>
        <Button variant="primary" className="mt-4" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    );
  }
}
