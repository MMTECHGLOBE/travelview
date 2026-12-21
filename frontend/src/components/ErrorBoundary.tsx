'use client';

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Please reload the page and try again.' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
    console.error(dsn ? '[Sentry:Frontend:Captured]' : '[FrontendErrorBoundary]', {
      error: { name: error.name, message: error.message, stack: error.stack },
      componentStack: info.componentStack,
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-surface-canvas text-ink-primary flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-surface-card border border-surface-border p-6 text-center space-y-4 shadow-lg">
            <AlertTriangle className="w-10 h-10 text-brand-action mx-auto" />
            <h1 className="font-serif text-xl font-bold text-ink-primary">Something went wrong</h1>
            <p className="text-xs text-ink-muted">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover transition"
            >
              <RotateCcw className="w-4 h-4" /> Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
