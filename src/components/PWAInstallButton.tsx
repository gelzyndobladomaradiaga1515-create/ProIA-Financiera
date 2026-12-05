import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'login';
}

export function PWAInstallButton({ variant = 'sidebar' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setShowGuide(true);
  };

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={
          variant === 'login'
            ? 'w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#EAFBF2] hover:bg-[#D1F5E8] text-[#065F46] text-sm font-bold border border-[#16A34A]/40 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap'
            : 'w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0B2D59] hover:bg-[#123F7A] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Descargar App</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cómo instalar ProIA Financiera"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-sm bg-white border-[1.5px] border-[#1E3A5F] rounded-2xl p-6 shadow-xl space-y-4 text-left">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-5 h-5 text-[#2563EB] shrink-0" aria-hidden="true" />
                <h3 className="font-display text-base font-bold text-[#0F294A]">
                  Instalar ProIA Financiera
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Cerrar instrucciones"
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-slate-700 space-y-2 list-decimal list-inside">
                <li>
                  Abre esta página en <strong>Safari</strong> en tu iPhone o iPad.
                </li>
                <li>
                  Toca el botón <strong>Compartir</strong> en la barra inferior.
                </li>
                <li>
                  Desliza y selecciona <strong>Agregar a pantalla de inicio</strong>.
                </li>
              </ol>
            ) : isInIframe ? (
              <div className="text-sm text-slate-700 space-y-2.5">
                <p>
                  Estás viendo la aplicación dentro de una vista previa integrada. Para descargarla como aplicación en tu celular o computadora:
                </p>
                <ol className="space-y-1.5 list-decimal list-inside">
                  <li>
                    Abre la aplicación en una <strong>pestaña nueva</strong> del navegador.
                  </li>
                  <li>
                    Presiona el botón <strong>Descargar App</strong> o el ícono de instalar en la barra de direcciones.
                  </li>
                </ol>
              </div>
            ) : (
              <ol className="text-sm text-slate-700 space-y-2 list-decimal list-inside">
                <li>
                  En <strong>Chrome o Edge</strong> (PC): haz clic en el ícono de instalar en la esquina derecha de la barra de direcciones.
                </li>
                <li>
                  En <strong>Android</strong>: abre el menú (⋮) y toca <strong>Instalar aplicación</strong> o <strong>Agregar a pantalla de inicio</strong>.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[40px] rounded-xl bg-[#0B2D59] hover:bg-[#123F7A] text-white text-sm font-semibold"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
}
