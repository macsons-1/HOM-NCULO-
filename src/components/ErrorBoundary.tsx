import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
  isContextLost: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
    isContextLost: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    const raw = error instanceof Error ? error.message.trim() : '';
    const isLoss = /webgl|context|lost|graphics|canvas/i.test(raw);
    return {
      hasError: true,
      message: raw || 'Ha ocurrido un error inesperado en la sesión local del Homúnculo.',
      isContextLost: isLoss,
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Homunculus ErrorBoundary caught error:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#07080C] text-[#F1F0EE] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#11131B] border border-white/12 rounded-2xl p-6 space-y-4 shadow-2xl text-center">
            <h2 className="font-serif text-2xl text-[#D4AF37]">
              {this.state.isContextLost ? 'Contexto gráfico suspendido' : 'Interrupción en la sesión'}
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed break-words">
              {this.state.isContextLost
                ? 'El subsistema WebGL/GPU se ha recuperado o liberó recursos. Vuelve a conectar la vista para continuar.'
                : this.state.message}
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              {this.state.isContextLost && (
                <button
                  type="button"
                  onClick={() => this.setState({ hasError: false, message: '', isContextLost: false })}
                  className="w-full sm:w-auto min-h-[42px] px-5 py-2 rounded-xl bg-[#38BDF8] text-[#07080C] text-xs font-semibold hover:bg-[#7dd3fc] transition-colors"
                >
                  Restaurar visor 3D
                </button>
              )}
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full sm:w-auto min-h-[42px] px-5 py-2 rounded-xl bg-[#D4AF37] text-[#07080C] text-xs font-semibold hover:bg-[#E2C258] transition-colors"
              >
                Recargar aplicación
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
