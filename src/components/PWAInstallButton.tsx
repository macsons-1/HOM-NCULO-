import { useState } from 'react';
import { Check, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PWAInstallButton({ compact = false, className = '' }: PWAInstallButtonProps) {
  const { canNativePrompt, isInstalled, isIOS, promptNativeInstall } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  const handleClick = async () => {
    if (canNativePrompt) {
      const res = await promptNativeInstall();
      if (res === 'unavailable') {
        setGuideOpen(true);
      }
    } else {
      setGuideOpen(true);
    }
  };

  if (isInstalled) {
    return (
      <span
        className={`min-h-[38px] px-3 py-1.5 rounded-xl bg-[#11131B] border border-[#38BDF8]/30 text-xs font-medium text-[#BAE6FD] inline-flex items-center gap-1.5 whitespace-nowrap ${className}`}
      >
        <Check className="w-3.5 h-3.5 text-[#38BDF8]" />
        <span>App instalada</span>
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`min-h-[38px] px-3 py-1.5 rounded-xl bg-[#11131B] border border-[#38BDF8]/35 text-xs font-medium text-[#BAE6FD] hover:border-[#38BDF8]/70 hover:bg-[#161B29] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${className}`}
        title="Descargar e instalar HOMÚNCULO en tu dispositivo"
      >
        <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
        <span className={compact ? 'hidden sm:inline' : ''}>Descargar App</span>
      </button>

      {guideOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#11131B] border border-white/12 rounded-2xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-5 h-5 text-[#38BDF8] shrink-0" />
                <h3 className="font-serif text-2xl text-[#F6F4EF]">Descargar HOMÚNCULO</h3>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white"
                aria-label="Cerrar instrucciones de descarga"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-3 text-sm text-zinc-300">
                <p>Para instalar la aplicación en iPhone o iPad:</p>
                <ol className="space-y-2 text-xs bg-[#07080C] border border-white/8 rounded-xl p-4 list-decimal list-inside">
                  <li className="leading-relaxed">
                    Toca el icono{' '}
                    <span className="inline-flex items-center gap-1 text-[#38BDF8] font-medium">
                      Compartir <Share className="w-3.5 h-3.5" />
                    </span>{' '}
                    en la barra inferior de Safari.
                  </li>
                  <li className="leading-relaxed">
                    Desliza y selecciona <strong className="text-white">«Añadir a pantalla de inicio»</strong>.
                  </li>
                  <li className="leading-relaxed">
                    Pulsa <strong className="text-[#D4AF37]">Añadir</strong> para abrir HOMÚNCULO como app nativa.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-zinc-300">
                <p>
                  Instala HOMÚNCULO directamente en tu móvil o computadora como aplicación independiente:
                </p>
                <ol className="space-y-2 text-xs bg-[#07080C] border border-white/8 rounded-xl p-4 list-decimal list-inside">
                  <li className="leading-relaxed">
                    Si estás viendo una vista previa incrustada, abre la URL principal de la app en una pestaña directa del navegador.
                  </li>
                  <li className="leading-relaxed">
                    En Chrome, Edge o Android, toca el icono de instalación en la barra de direcciones o en el menú{' '}
                    <strong className="text-white">⋮ → «Instalar aplicación / Añadir a pantalla principal»</strong>.
                  </li>
                </ol>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#D4AF37] text-[#07080C] text-xs font-semibold hover:bg-[#E5C158]"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
