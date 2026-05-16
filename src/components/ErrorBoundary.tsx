import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

/**
 * Catches unexpected render-time errors in the subtree and shows a friendly
 * recovery screen with a reload button. Logs to console (no external sink —
 * Hercules has no backend).
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary] caught', error, info.componentStack);
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: null });
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    if (this.props.fallback) return this.props.fallback;

    return (
      <div className="min-h-[60vh] flex items-center justify-center px-6">
        <div
          className="surface p-8 max-w-md text-center"
          style={{ boxShadow: 'var(--shadow-lift)' }}
        >
          <div className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-accent2 mb-2">
            Error
          </div>
          <h1 className="text-[20px] font-medium tracking-tight text-text mb-2">
            Ups, ada yang tidak beres.
          </h1>
          <p className="text-[12.5px] text-muted leading-relaxed mb-5">
            Hercules mengalami error tak terduga di halaman ini. Datamu di localStorage tetap aman.
          </p>
          {this.state.errorMessage && (
            <pre
              className="text-[11px] text-left rounded-md p-3 mb-5 overflow-x-auto"
              style={{
                background: 'var(--surface2)',
                color: 'var(--muted)',
                border: '0.5px solid var(--border)',
              }}
            >
              {this.state.errorMessage}
            </pre>
          )}
          <button
            type="button"
            onClick={this.handleReload}
            className="text-white text-[13px] font-medium rounded-md px-4 py-2 transition-all duration-150 active:scale-[0.98]"
            style={{
              background:
                'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
              boxShadow: 'var(--shadow-glow-accent)',
            }}
          >
            Muat Ulang Halaman
          </button>
        </div>
      </div>
    );
  }
}
