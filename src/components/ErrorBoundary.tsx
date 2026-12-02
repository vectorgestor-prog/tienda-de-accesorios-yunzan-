import React from 'react';
import { RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary caught:', error.message);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF7F2] text-[#18181B] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#18181B]/10 rounded-xl p-8 text-center space-y-4 shadow-xs">
            <h1 className="font-serif text-2xl font-semibold">
              Ocurrió un inconveniente inesperado
            </h1>
            <p className="text-sm text-[#18181B]/70">
              Tus datos guardados permanecen intactos. Recarga la página para continuar navegando.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#18181B] text-[#FAF7F2] text-xs font-semibold hover:bg-[#9A7B36] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-[#C9A962]" />
              Recargar Tienda
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
