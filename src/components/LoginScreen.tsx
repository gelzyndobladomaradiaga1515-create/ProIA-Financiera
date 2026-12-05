import { useState } from 'react';
import { Loader2, ShieldCheck, TrendingUp, Upload } from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { PWAInstallButton } from './PWAInstallButton';

export function LoginScreen() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setError('Cerraste la ventana antes de terminar. Intenta de nuevo cuando estés listo.');
      } else if (msg.includes('popup-blocked')) {
        setError('Tu navegador bloqueó la ventana de Google. Permite ventanas emergentes e intenta otra vez.');
      } else {
        setError('No se pudo iniciar sesión con Google. Revisa tu conexión e intenta de nuevo.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F9FD] flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-[440px] bg-white border-[1.5px] border-[#1E3A5F] rounded-2xl shadow-sm overflow-hidden">
        <div className="bg-gradient-to-br from-[#EAFBF2] via-[#C7F2E3] to-[#8EBDF7] px-6 py-7 border-b-2 border-[#16A34A] text-center">
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-950">
            Pro<span className="text-[#2563EB]">IA</span> Financiera
          </h1>
          <p className="mt-2 text-sm font-medium text-[#065F46]">
            Cuentas sencillas en Lempiras para tu pulpería o microempresa
          </p>
        </div>

        <div className="p-6 sm:p-7 space-y-6">
          <div className="text-center space-y-1.5">
            <h2 className="font-display text-xl font-bold text-[#0F294A]">
              Inicia sesión para entrar a tu caja
            </h2>
            <p className="text-sm text-slate-600">
              Guarda tus movimientos diarios, sube tus archivos CSV/Excel y revisa tu ganancia real sin términos difíciles.
            </p>
          </div>

          <ul className="space-y-3 text-sm text-slate-700">
            <li className="flex items-start gap-3">
              <TrendingUp className="w-4 h-4 text-[#16A34A] mt-0.5 shrink-0" aria-hidden="true" />
              <span>Control diario de Ingresos, Compras y Gastos Hormiga en Lempiras (L).</span>
            </li>
            <li className="flex items-start gap-3">
              <Upload className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" aria-hidden="true" />
              <span>Sube archivos CSV / Excel o escribe lo que vendiste con tus propias palabras.</span>
            </li>
            <li className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-[#0B2D59] mt-0.5 shrink-0" aria-hidden="true" />
              <span>Tus registros quedan respaldados en tu cuenta privada.</span>
            </li>
          </ul>

          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={loading}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0B2D59] hover:bg-[#123F7A] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-3 shadow-xs transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B2D59]"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  <span>Conectando con Google...</span>
                </>
              ) : (
                <>
                  <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
                    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                  </span>
                  <span>Entrar con Google</span>
                </>
              )}
            </button>

            <PWAInstallButton variant="login" />

            {error && (
              <p role="alert" className="text-xs font-medium text-[#DC2626] text-center">
                {error}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
