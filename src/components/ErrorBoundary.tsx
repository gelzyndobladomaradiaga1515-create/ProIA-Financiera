import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Ocurrió un problema inesperado.',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F9FD] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border-[1.5px] border-[#1E3A5F] rounded-xl p-6 text-center space-y-4 shadow-sm">
            <h1 className="font-display text-xl font-bold text-[#0F294A]">
              Algo salió mal en ProIA Financiera
            </h1>
            <p className="text-sm text-slate-600">
              No pudimos completar esta acción. Recarga la página para volver a tu hoja de caja.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[42px] px-5 py-2 rounded-lg bg-[#0B2D59] hover:bg-[#123F7A] text-white text-sm font-semibold"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
