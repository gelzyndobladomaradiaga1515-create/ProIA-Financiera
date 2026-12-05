import { useRef, useState, type ChangeEvent } from 'react';
import { Download, Loader2, Search, Trash2, Upload } from 'lucide-react';
import * as XLSX from 'xlsx';
import type { Movement, MovementType } from '../types';
import { formatAmountNumber, formatLempiras, getTodayISO } from '../types';

export type TableFilter = 'Todos' | MovementType;

interface SpreadsheetTableProps {
  movements: Movement[];
  filter: TableFilter;
  onFilterChange: (filter: TableFilter) => void;
  onUpdateMovement: (id: string, patch: Partial<Omit<Movement, 'id'>>) => void;
  onDeleteMovement: (id: string) => void;
  onAddBlankRow: (defaultType?: MovementType) => void;
  onImportMovements: (items: Array<Omit<Movement, 'id'>>) => void;
  onSeedSample?: () => void;
  showFilterToolbar?: boolean;
  loadingData?: boolean;
}

const FILTER_OPTIONS: Array<{ value: TableFilter; label: string }> = [
  { value: 'Todos', label: 'Todos' },
  { value: 'Ingreso', label: 'Ingreso' },
  { value: 'Compra', label: 'Compra' },
  { value: 'Gasto Hormiga', label: 'Gasto Hormiga' },
];

function getTypeSelectClasses(type: MovementType): string {
  switch (type) {
    case 'Ingreso':
      return 'bg-[#2EA44F] text-white';
    case 'Compra':
      return 'bg-[#EA7C1B] text-white';
    case 'Gasto Hormiga':
      return 'bg-[#DC3545] text-white';
  }
}

function formatDateDisplay(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function normalizeImportedDate(val: unknown): string {
  const fallback = getTodayISO();
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  if (typeof val === 'string') {
    const s = val.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
    if (dmy) {
      const day = dmy[1].padStart(2, '0');
      const month = dmy[2].padStart(2, '0');
      const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
      return `${year}-${month}-${day}`;
    }
  }
  return fallback;
}

function normalizeImportedType(val: unknown): MovementType {
  const s = String(val ?? '')
    .trim()
    .toLowerCase();
  if (
    s.includes('ingreso') ||
    s.includes('venta') ||
    s.includes('cobro') ||
    s.includes('entrada')
  ) {
    return 'Ingreso';
  }
  if (
    s.includes('hormiga') ||
    s.includes('fuga') ||
    s.includes('caf') ||
    s.includes('snack') ||
    s.includes('gasto')
  ) {
    return 'Gasto Hormiga';
  }
  return 'Compra';
}

function parseImportedAmount(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.abs(Math.round(val * 100) / 100);
  }
  const cleaned = String(val ?? '')
    .replace(/[lL$\s]/g, '')
    .replace(/,/g, '');
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? Math.abs(Math.round(n * 100) / 100) : 0;
}

export function SpreadsheetTable({
  movements,
  filter,
  onFilterChange,
  onUpdateMovement,
  onDeleteMovement,
  onAddBlankRow,
  onImportMovements,
  onSeedSample,
  showFilterToolbar = false,
  loadingData = false,
}: SpreadsheetTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingAmountId, setEditingAmountId] = useState<string | null>(null);
  const [draftAmount, setDraftAmount] = useState('');
  const [editingDateId, setEditingDateId] = useState<string | null>(null);
  const [draftDescriptions, setDraftDescriptions] = useState<Record<string, string>>({});
  const [actionLoading, setActionLoading] = useState<'csv' | 'receipt' | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const receiptInputRef = useRef<HTMLInputElement | null>(null);

  const q = searchQuery.trim().toLowerCase();
  const filteredMovements = movements.filter((m) => {
    const matchesType = filter === 'Todos' || m.type === filter;
    const matchesSearch =
      q.length === 0 ||
      m.description.toLowerCase().includes(q) ||
      m.date.includes(q) ||
      m.type.toLowerCase().includes(q);
    return matchesType && matchesSearch;
  });

  const defaultRowType: MovementType = filter === 'Todos' ? 'Ingreso' : filter;

  const handleCsvExcelUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setActionLoading('csv');
    setActionFeedback(null);

    try {
      const lowerName = file.name.toLowerCase();
      let workbook: XLSX.WorkBook;

      if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv') || lowerName.endsWith('.txt')) {
        const rawText = await file.text();
        const firstLine = rawText.split(/\r?\n/)[0] ?? '';
        const delimiter =
          firstLine.includes(';') && !firstLine.includes(',')
            ? ';'
            : firstLine.includes('\t')
              ? '\t'
              : ',';
        workbook = XLSX.read(rawText, { type: 'string', FS: delimiter, cellDates: true });
      } else {
        const buffer = await file.arrayBuffer();
        workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
      }

      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setActionFeedback({
          type: 'error',
          text: 'El archivo no contiene hojas válidas.',
        });
        return;
      }

      const sheet = workbook.Sheets[firstSheetName];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
      });

      const parsedEntries: Array<Omit<Movement, 'id'>> = [];

      for (const row of rows) {
        const entries = Object.entries(row);
        const findCol = (keywords: string[]): unknown => {
          const found = entries.find(([k]) => {
            const norm = k
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '');
            return keywords.some((kw) => norm.includes(kw));
          });
          return found?.[1];
        };

        const rawDesc = findCol(['descrip', 'detalle', 'concepto', 'nota', 'producto']);
        const rawAmount = findCol(['monto', 'valor', 'total', 'precio', 'importe', 'cantidad']);
        const rawDate = findCol(['fecha', 'date', 'dia']);
        const rawType = findCol(['tipo', 'categoria', 'clase']);

        let amount = parseImportedAmount(rawAmount);
        let description = String(rawDesc ?? '').trim();
        let dateVal = rawDate;
        let typeVal = rawType;

        if (amount === 0 && description.length === 0 && entries.length >= 3) {
          dateVal = entries[0]?.[1];
          description = String(entries[1]?.[1] ?? '').trim();
          if (entries.length >= 4) {
            typeVal = entries[2]?.[1];
            amount = parseImportedAmount(entries[3]?.[1]);
          } else {
            amount = parseImportedAmount(entries[2]?.[1]);
          }
        }

        if (amount > 0 || description.length > 0) {
          parsedEntries.push({
            date: normalizeImportedDate(dateVal),
            description: description.slice(0, 500) || 'Movimiento importado',
            type: normalizeImportedType(typeVal),
            amount,
          });
        }
      }

      if (parsedEntries.length === 0) {
        setActionFeedback({
          type: 'error',
          text: 'No se encontraron filas válidas. Usa columnas: Fecha, Descripción, Tipo y Monto.',
        });
        return;
      }

      onImportMovements(parsedEntries);
      setActionFeedback({
        type: 'ok',
        text: `Se subieron ${parsedEntries.length} filas desde "${file.name}".`,
      });
    } catch {
      setActionFeedback({
        type: 'error',
        text: 'No se pudo leer ese archivo. Prueba con un archivo .csv o .xlsx sencillo.',
      });
    } finally {
      setActionLoading(null);
    }
  };

  const handleReceiptUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setActionLoading('receipt');
    setActionFeedback(null);

    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result ?? '');
          const commaIdx = result.indexOf(',');
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/parse-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: file.type || 'image/jpeg',
          today: getTodayISO(),
        }),
      });

      const data = (await res.json()) as {
        entries?: Array<Omit<Movement, 'id'>>;
        error?: string;
      };

      if (!res.ok) {
        setActionFeedback({
          type: 'error',
          text: data.error ?? 'No se pudo leer esa factura o recibo.',
        });
        return;
      }

      if (data.entries && data.entries.length > 0) {
        onImportMovements(data.entries);
        setActionFeedback({
          type: 'ok',
          text: `Factura leída: se agregó "${data.entries[0].description}" (${formatLempiras(data.entries[0].amount)}).`,
        });
      }
    } catch {
      setActionFeedback({
        type: 'error',
        text: 'Error al enviar la foto del recibo. Intenta de nuevo.',
      });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDownloadTemplate = () => {
    const todayDisplay = formatDateDisplay(getTodayISO());
    const rows = [
      ['Fecha', 'Descripción', 'Tipo', 'Monto'],
      [todayDisplay, 'Venta del día', 'Ingreso', '1500.00'],
      [todayDisplay, 'Compra de mercadería', 'Compra', '600.00'],
      [todayDisplay, 'Café y snacks', 'Gasto Hormiga', '80.00'],
    ];
    const csvContent = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'plantilla-proia-financiera.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const header = ['Fecha', 'Descripción', 'Tipo', 'Monto (L)'];
    const rows = filteredMovements.map((m) => [
      formatDateDisplay(m.date),
      `"${m.description.replace(/"/g, '""')}"`,
      m.type,
      m.amount.toFixed(2),
    ]);
    const csvContent = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `proia-financiera-${getTodayISO()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-label="Hoja de cálculo de movimientos diarios" className="space-y-4">
      {showFilterToolbar && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filtrar por tipo de movimiento"
            className="inline-flex items-center gap-1 p-1 bg-white border border-slate-300 rounded-lg overflow-x-auto"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onFilterChange(opt.value)}
                  className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#0B2D59] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar movimiento..."
                aria-label="Buscar movimiento"
                className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg placeholder:text-slate-400 focus:border-[#0B2D59] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredMovements.length === 0}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Descargar</span>
            </button>
          </div>
        </div>
      )}

      <div className="bg-white border-[1.5px] border-[#1E3A5F] overflow-x-auto shadow-xs">
        {loadingData ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500 inline-flex w-full items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Cargando tus movimientos...</span>
          </div>
        ) : filteredMovements.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-3">
            <div>
              <p className="text-sm font-semibold text-slate-800">
                Tu hoja está lista para empezar
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Escribe arriba lo que vendiste o gastaste, sube un CSV/Excel o carga un ejemplo para probar.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => onAddBlankRow(defaultRowType)}
                className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#0B2D59] hover:bg-[#123F7A] text-white text-xs font-semibold"
              >
                + Agregar primera fila
              </button>
              {onSeedSample && movements.length === 0 && (
                <button
                  type="button"
                  onClick={onSeedSample}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold"
                >
                  Cargar ejemplo inicial
                </button>
              )}
            </div>
          </div>
        ) : (
          <table className="w-full border-collapse text-left min-w-[640px]">
            <thead>
              <tr className="bg-[#357ABD] text-white text-xs sm:text-sm font-bold uppercase tracking-wide">
                <th
                  scope="col"
                  className="py-3 px-4 border-b border-r border-[#1E3A5F]/60 w-36"
                >
                  FECHA
                </th>
                <th
                  scope="col"
                  className="py-3 px-4 border-b border-r border-[#1E3A5F]/60"
                >
                  DESCRIPCIÓN
                </th>
                <th
                  scope="col"
                  className="py-3 px-4 border-b border-r border-[#1E3A5F]/60 w-44"
                >
                  TIPO
                </th>
                <th
                  scope="col"
                  className="py-3 px-4 border-b border-r border-[#1E3A5F]/60 w-40 text-right"
                >
                  MONTO (L)
                </th>
                <th
                  scope="col"
                  className="py-3 px-2 border-b border-[#1E3A5F]/60 w-12 text-center"
                >
                  <span className="sr-only">Eliminar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredMovements.map((row) => {
                const isEditingDate = editingDateId === row.id;
                const isEditingAmount = editingAmountId === row.id;
                const descValue =
                  row.id in draftDescriptions ? draftDescriptions[row.id] : row.description;

                return (
                  <tr
                    key={row.id}
                    className="bg-white hover:bg-[#F3F8FE] transition-colors"
                  >
                    <td className="border-b border-r border-[#1E3A5F]/45 p-0 h-12">
                      {isEditingDate ? (
                        <input
                          type="date"
                          autoFocus
                          value={row.date}
                          onBlur={() => setEditingDateId(null)}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                              onUpdateMovement(row.id, { date: val });
                            }
                          }}
                          aria-label={`Fecha de ${row.description || 'movimiento'}`}
                          className="w-full h-12 px-3 bg-blue-50/50 text-sm font-mono tabular-nums text-slate-900 focus:outline-none"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setEditingDateId(row.id)}
                          aria-label={`Editar fecha ${formatDateDisplay(row.date)}`}
                          className="w-full h-12 px-4 text-left text-sm font-mono tabular-nums text-slate-900 hover:bg-blue-50/40 focus:outline-none focus:bg-blue-50/60"
                        >
                          {formatDateDisplay(row.date)}
                        </button>
                      )}
                    </td>

                    <td className="border-b border-r border-[#1E3A5F]/45 p-0 h-12">
                      <input
                        type="text"
                        maxLength={500}
                        value={descValue}
                        placeholder="Escribe el detalle..."
                        onChange={(e) =>
                          setDraftDescriptions((prev) => ({
                            ...prev,
                            [row.id]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            setDraftDescriptions((prev) => {
                              const copy = { ...prev };
                              delete copy[row.id];
                              return copy;
                            });
                            e.currentTarget.blur();
                          }
                        }}
                        onBlur={() => {
                          if (row.id in draftDescriptions) {
                            const nextDesc = draftDescriptions[row.id].trim();
                            setDraftDescriptions((prev) => {
                              const copy = { ...prev };
                              delete copy[row.id];
                              return copy;
                            });
                            if (nextDesc !== row.description) {
                              onUpdateMovement(row.id, { description: nextDesc });
                            }
                          }
                        }}
                        aria-label="Descripción del movimiento"
                        className="w-full h-12 px-4 bg-transparent text-[15px] text-slate-900 placeholder:text-slate-400 focus:bg-blue-50/50 focus:outline-none"
                      />
                    </td>

                    <td className="border-b border-r border-[#1E3A5F]/45 px-3 py-1.5 h-12">
                      <select
                        value={row.type}
                        onChange={(e) =>
                          onUpdateMovement(row.id, {
                            type: e.target.value as MovementType,
                          })
                        }
                        aria-label={`Tipo de ${row.description || 'movimiento'}`}
                        className={`px-3 py-1.5 rounded-md text-xs sm:text-[13px] font-bold cursor-pointer focus:outline-2 focus:outline-offset-2 focus:outline-[#0B2D59] ${getTypeSelectClasses(row.type)}`}
                      >
                        <option value="Ingreso" className="bg-white text-[#15803D]">
                          Ingreso
                        </option>
                        <option value="Compra" className="bg-white text-[#C2410C]">
                          Compra
                        </option>
                        <option value="Gasto Hormiga" className="bg-white text-[#DC2626]">
                          Gasto Hormiga
                        </option>
                      </select>
                    </td>

                    <td className="border-b border-r border-[#1E3A5F]/45 p-0 h-12">
                      {isEditingAmount ? (
                        <input
                          type="number"
                          autoFocus
                          min="0"
                          step="0.01"
                          value={draftAmount}
                          placeholder="0.00"
                          onChange={(e) => setDraftAmount(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.currentTarget.blur();
                            } else if (e.key === 'Escape') {
                              setDraftAmount(row.amount === 0 ? '' : String(row.amount));
                              setEditingAmountId(null);
                            }
                          }}
                          onBlur={() => {
                            const val = parseFloat(draftAmount);
                            const cleanAmount =
                              Number.isFinite(val) && val >= 0
                                ? Math.round(val * 100) / 100
                                : 0;
                            setEditingAmountId(null);
                            if (cleanAmount !== row.amount) {
                              onUpdateMovement(row.id, { amount: cleanAmount });
                            }
                          }}
                          aria-label={`Monto en Lempiras de ${row.description || 'movimiento'}`}
                          className="w-full h-12 px-4 bg-blue-50/50 text-right text-[15px] font-mono tabular-nums font-medium text-slate-900 focus:outline-none"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAmountId(row.id);
                            setDraftAmount(row.amount === 0 ? '' : String(row.amount));
                          }}
                          aria-label={`Editar monto ${formatAmountNumber(row.amount)}`}
                          className="w-full h-12 px-4 text-right text-[15px] font-mono tabular-nums font-medium text-slate-900 hover:bg-blue-50/40 focus:outline-none focus:bg-blue-50/60"
                        >
                          {formatAmountNumber(row.amount)}
                        </button>
                      )}
                    </td>

                    <td className="border-b border-[#1E3A5F]/45 p-1 text-center h-12">
                      <button
                        type="button"
                        onClick={() => onDeleteMovement(row.id)}
                        aria-label={`Eliminar ${row.description || 'fila'}`}
                        className="w-9 h-9 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-[#DC2626] hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onAddBlankRow(defaultRowType)}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white border-[1.5px] border-slate-700/80 hover:bg-slate-50 text-slate-900 text-sm font-bold shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            + Fila nueva
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.tsv"
            onChange={handleCsvExcelUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={actionLoading !== null}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white border-[1.5px] border-slate-700/80 hover:bg-slate-50 text-slate-900 text-sm font-bold shadow-xs transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {actionLoading === 'csv' ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="w-4 h-4 text-[#0B2D59]" aria-hidden="true" />
            )}
            <span>Subir CSV / Excel</span>
          </button>

          <input
            ref={receiptInputRef}
            type="file"
            accept="image/*"
            onChange={handleReceiptUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={actionLoading !== null}
            onClick={() => receiptInputRef.current?.click()}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white border-[1.5px] border-slate-700/80 hover:bg-slate-50 text-slate-900 text-sm font-bold shadow-xs transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {actionLoading === 'receipt' && (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            )}
            <span>
              {actionLoading === 'receipt'
                ? 'Leyendo factura...'
                : 'Foto de factura o recibo'}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-[13px] text-slate-700">
          <span>
            Tu archivo puede tener las columnas: Fecha, Descripción, Tipo (Ingreso, Compra o Gasto) y Monto.
          </span>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="text-[#0B2D59] font-semibold underline underline-offset-2 hover:text-[#2563EB] cursor-pointer"
          >
            Descargar ejemplo CSV
          </button>
        </div>

        {actionFeedback && (
          <p
            role={actionFeedback.type === 'error' ? 'alert' : 'status'}
            className={`text-xs font-semibold ${
              actionFeedback.type === 'error' ? 'text-[#DC2626]' : 'text-[#15803D]'
            }`}
          >
            {actionFeedback.text}
          </p>
        )}
      </div>
    </section>
  );
}
