export type MovementType = 'Ingreso' | 'Compra' | 'Gasto Hormiga';

export type NavSection =
  | 'resumen'
  | 'ventas-compras'
  | 'gastos-fugas'
  | 'hoja-calculo'
  | 'ideas-ia';

export interface Movement {
  id: string;
  date: string;
  description: string;
  type: MovementType;
  amount: number;
}

export interface FinancialSummary {
  ingresos: number;
  compras: number;
  gastosHormiga: number;
  gastosTotal: number;
  gananciaReal: number;
}

export interface AiIdeaItem {
  category: 'Ahorro' | 'Ventas' | 'Control';
  title: string;
  detail: string;
  impact: string;
}

export interface AiInsightsData {
  headline: string;
  summaryText: string;
  ideas: AiIdeaItem[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
}

export function formatLempiras(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return amount < 0 ? `-L ${formatted}` : `L ${formatted}`;
}

export function formatAmountNumber(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createInitialMovements(): Movement[] {
  const today = getTodayISO();
  return [
    {
      id: 'mov-1',
      date: today,
      description: 'Venta del día',
      type: 'Ingreso',
      amount: 1500,
    },
    {
      id: 'mov-2',
      date: today,
      description: 'Mercadería',
      type: 'Compra',
      amount: 600,
    },
    {
      id: 'mov-3',
      date: today,
      description: 'Café y snacks',
      type: 'Gasto Hormiga',
      amount: 80,
    },
  ];
}
