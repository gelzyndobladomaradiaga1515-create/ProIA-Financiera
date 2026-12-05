import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import type { Movement } from '../types';
import { getTodayISO } from '../types';

interface NaturalInputBarProps {
  onAddMovements: (items: Array<Omit<Movement, 'id'>>) => void;
}

export function NaturalInputBar({ onAddMovements }: NaturalInputBarProps) {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const submitText = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || loading) return;

    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch('/api/parse-entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean, today: getTodayISO() }),
      });

      const data = (await res.json()) as {
        entries?: Array<Omit<Movement, 'id'>>;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error ?? 'No se pudo procesar ese registro.');
        return;
      }

      if (data.entries && data.entries.length > 0) {
        onAddMovements(data.entries);
        setText('');
        setNotice(
          data.entries.length === 1
            ? `Se anotó "${data.entries[0].description}" en la hoja.`
            : `Se anotaron ${data.entries.length} movimientos nuevos en la hoja.`,
        );
      }
    } catch {
      setError('No hay conexión con el servidor. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitText(text);
  };

  return (
    <section aria-label="Registro rápido en lenguaje natural" className="space-y-1.5">
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
        <input
          id="natural-entry-input"
          type="text"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError(null);
          }}
          placeholder='Escribe aquí: "Vendí L1,200 y gasté L80 en café"'
          aria-label="Escribe movimientos en lenguaje natural"
          disabled={loading}
          className="flex-1 min-h-[46px] px-4 py-2.5 text-[15px] text-slate-900 bg-white border border-slate-300 rounded-xl shadow-2xs placeholder:text-slate-500 focus:border-[#0B2D59] focus:outline-none focus:ring-2 focus:ring-[#0B2D59]/15 disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={loading || text.trim().length === 0}
          className="min-h-[46px] px-7 py-2.5 rounded-xl bg-[#0B2D59] hover:bg-[#123F7A] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B2D59]"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Registrando...</span>
            </>
          ) : (
            <span>Registrar</span>
          )}
        </button>
      </form>

      {error && (
        <p role="alert" className="text-xs font-medium text-[#DC2626] px-1">
          {error}
        </p>
      )}
      {notice && !error && (
        <p role="status" className="text-xs font-medium text-[#15803D] px-1">
          {notice}
        </p>
      )}
    </section>
  );
}
