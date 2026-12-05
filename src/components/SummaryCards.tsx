import type { FinancialSummary } from '../types';
import { formatLempiras } from '../types';

interface SummaryCardsProps {
  summary: FinancialSummary;
}

export function SummaryCards({ summary }: SummaryCardsProps) {
  const isPositive = summary.gananciaReal >= 0;

  return (
    <section
      aria-label="Resumen de dinero"
      className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5"
    >
      <div className="bg-[#DCEAFB] border-[1.5px] border-[#1E3A5F] rounded-xl px-4 lg:px-5 py-5 text-center shadow-xs">
        <h2 className="font-display text-xs md:text-sm lg:text-base font-bold uppercase tracking-wide text-[#0F294A]">
          INGRESOS
        </h2>
        <p className="mt-2.5 text-2xl md:text-xl lg:text-[30px] font-extrabold tracking-tight text-[#0F294A] font-mono tabular-nums whitespace-nowrap">
          {formatLempiras(summary.ingresos)}
        </p>
      </div>

      <div className="bg-[#DCEAFB] border-[1.5px] border-[#1E3A5F] rounded-xl px-4 lg:px-5 py-5 text-center shadow-xs">
        <h2 className="font-display text-xs md:text-sm lg:text-base font-bold uppercase tracking-wide text-[#0F294A]">
          GASTOS / FUGAS
        </h2>
        <p className="mt-2.5 text-2xl md:text-xl lg:text-[30px] font-extrabold tracking-tight text-[#0F294A] font-mono tabular-nums whitespace-nowrap">
          {formatLempiras(summary.gastosTotal)}
        </p>
      </div>

      <div className="bg-[#DCEAFB] border-[1.5px] border-[#1E3A5F] rounded-xl px-4 lg:px-5 py-5 text-center shadow-xs">
        <h2 className="font-display text-xs md:text-sm lg:text-base font-bold uppercase tracking-wide text-[#0F294A]">
          GANANCIA REAL
        </h2>
        <p
          className={`mt-2.5 text-2xl md:text-xl lg:text-[30px] font-extrabold tracking-tight font-mono tabular-nums whitespace-nowrap ${
            isPositive ? 'text-[#0F766E]' : 'text-[#DC2626]'
          }`}
        >
          {formatLempiras(summary.gananciaReal)}
        </p>
      </div>
    </section>
  );
}
