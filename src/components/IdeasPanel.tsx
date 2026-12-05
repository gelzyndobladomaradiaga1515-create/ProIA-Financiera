import { useEffect, useState } from 'react';
import { Lightbulb, RefreshCw } from 'lucide-react';
import type { AiInsightsData, FinancialSummary, Movement } from '../types';

interface IdeasPanelProps {
  summary: FinancialSummary;
  movements: Movement[];
}

export function IdeasPanel({ summary, movements }: IdeasPanelProps) {
  const [data, setData] = useState<AiInsightsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchInsights = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          summary: {
            ingresos: summary.ingresos,
            compras: summary.compras,
            gastosHormiga: summary.gastosHormiga,
            gananciaReal: summary.gananciaReal,
          },
          entries: movements.map((m) => ({
            date: m.date,
            description: m.description,
            type: m.type,
            amount: m.amount,
          })),
        }),
      });
      const json = (await res.json()) as AiInsightsData & { error?: string };
      if (!res.ok) {
        setError(json.error ?? 'No se pudieron generar las ideas en este momento.');
        return;
      }
      setData(json);
    } catch {
      setError('No hay conexión con el servidor para generar tus ideas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!data && !loading) {
      void fetchInsights();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section aria-label="Ideas prácticas con inteligencia artificial" className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#0E3A6E]">
            <Lightbulb className="w-5 h-5 shrink-0" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">
              Ideas IA para tu negocio
            </h2>
          </div>
          <p className="text-sm text-slate-600">
            Consejos directos y sin palabras enredadas, hechos con tus números reales de la hoja.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchInsights()}
          disabled={loading}
          className="min-h-[42px] px-4 py-2 rounded-lg bg-[#0E3A6E] hover:bg-[#144B8C] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <RefreshCw
            className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{loading ? 'Analizando caja...' : 'Actualizar ideas'}</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="bg-white border border-red-200 rounded-xl p-4 text-sm text-[#DC2626]"
        >
          {error}
        </div>
      )}

      {loading && !data && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-busy="true">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 animate-pulse"
            >
              <div className="h-3 w-20 bg-slate-200 rounded" />
              <div className="h-5 w-3/4 bg-slate-200 rounded" />
              <div className="h-12 w-full bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      )}

      {data && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-base font-bold text-slate-900">{data.headline}</h3>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              {data.summaryText}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.ideas.map((idea, idx) => (
              <article
                key={`${idea.title}-${idx}`}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-semibold text-[#0E3A6E]">
                    0{idx + 1}. {idea.category}
                  </p>
                  <h4 className="mt-1.5 text-[15px] font-bold text-slate-900">
                    {idea.title}
                  </h4>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    {idea.detail}
                  </p>
                </div>
                <p className="pt-3 border-t border-slate-100 text-xs font-semibold text-[#15803D]">
                  Beneficio esperado: {idea.impact}
                </p>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
