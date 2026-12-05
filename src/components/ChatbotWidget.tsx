import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2, RotateCcw, Send, X } from 'lucide-react';
import type { ChatMessage, FinancialSummary, Movement } from '../types';

interface ChatbotWidgetProps {
  summary: FinancialSummary;
  movements: Movement[];
}

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'model',
  text: '¡Hola! Soy tu ayudante de ProIA Financiera. Pregúntame sobre tus ventas, fugas o cómo usar la hoja.',
};

const QUICK_QUESTIONS = [
  '¿Cuánto llevo ganado hasta hoy?',
  '¿Qué son los gastos hormiga?',
  '¿Cómo anoto una venta rápida?',
];

export function ChatbotWidget({ summary, movements }: ChatbotWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleResetChat = () => {
    abortRef.current?.abort();
    setLoading(false);
    setError(null);
    setMessages([WELCOME_MESSAGE]);
    inputRef.current?.focus();
  };

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || loading) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const now = Date.now();
    const userMsg: ChatMessage = {
      id: `user-${now}`,
      role: 'user',
      text: clean,
    };
    const modelMsgId = `model-${now + 1}`;
    const placeholderModelMsg: ChatMessage = {
      id: modelMsgId,
      role: 'model',
      text: '',
    };

    const historyToSend = messages
      .filter((m) => m.id !== 'welcome' && m.text.trim().length > 0)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg, placeholderModelMsg]);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/chat-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: clean,
          history: historyToSend,
          context: {
            summary: {
              ingresos: summary.ingresos,
              compras: summary.compras,
              gastosHormiga: summary.gastosHormiga,
              gananciaReal: summary.gananciaReal,
            },
            recentEntries: movements.slice(0, 60).map((m) => ({
              date: m.date,
              description: m.description,
              type: m.type,
              amount: m.amount,
            })),
          },
        }),
      });

      if (!res.ok) {
        let errText = 'No se pudo responder en este momento.';
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson.error) errText = errJson.error;
        } catch {
          // Non-JSON error response
        }
        setMessages((prev) => prev.filter((m) => m.id !== modelMsgId));
        setError(errText);
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) {
        throw new Error('No se pudo leer la respuesta en vivo.');
      }

      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const event of events) {
          const line = event
            .split('\n')
            .find((l) => l.startsWith('data: '));
          if (!line) continue;

          try {
            const payload = JSON.parse(line.slice(6)) as {
              chunk?: string;
              error?: string;
              done?: boolean;
            };

            if (payload.error) {
              setMessages((prev) => prev.filter((m) => m.id !== modelMsgId));
              setError(payload.error);
              return;
            }

            if (payload.chunk) {
              accumulated += payload.chunk;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === modelMsgId ? { ...m, text: accumulated } : m,
                ),
              );
            }
          } catch {
            // Ignore malformed SSE chunk
          }
        }
      }

      if (!accumulated.trim()) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === modelMsgId
              ? { ...m, text: 'No pude generar una respuesta. Intenta preguntar de otra forma.' }
              : m,
          ),
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setMessages((prev) => prev.filter((m) => m.id !== modelMsgId));
      setError('No hay conexión con el ayudante. Intenta de nuevo.');
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <div className="fixed bottom-4 right-5 z-50 flex flex-col items-end gap-2.5">
      {isOpen && (
        <div
          role="dialog"
          aria-label="Ventana de ayuda Chatbot"
          className="w-[calc(100vw-2.5rem)] max-w-[380px] h-[440px] max-h-[75vh] bg-white border-[1.5px] border-[#1E3A5F] rounded-xl shadow-xl flex flex-col overflow-hidden"
        >
          <div className="bg-[#0B2D59] px-4 py-3 flex items-center justify-between text-white shrink-0">
            <div>
              <h3 className="text-sm font-bold leading-tight">Ayuda ProIA</h3>
              <p className="text-[11px] text-[#86EFAC]">
                Respuestas rápidas sobre tu caja
              </p>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 1 && (
                <button
                  type="button"
                  onClick={handleResetChat}
                  aria-label="Nueva conversación"
                  title="Nueva conversación"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-[#9AE6B4] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#86EFAC]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Cerrar ayuda"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#9AE6B4] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#86EFAC]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#F4F8FC]"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-lg px-3 py-2 text-[13px] leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#0B2D59] text-white'
                      : 'bg-white border border-slate-200 text-slate-800'
                  }`}
                >
                  {msg.text ? (
                    msg.text
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Escribiendo...</span>
                    </span>
                  )}
                </div>
              </div>
            ))}

            {messages.length <= 1 && (
              <div className="pt-1 flex flex-col gap-1.5">
                <span className="text-[11px] font-medium text-slate-500">
                  Preguntas rápidas:
                </span>
                {QUICK_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendMessage(q)}
                    className="text-left text-xs text-[#0B2D59] bg-white hover:bg-blue-50 border border-slate-200 rounded-lg px-3 py-2 transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {error && (
              <p role="alert" className="text-xs text-[#DC2626] px-1">
                {error}
              </p>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Escribe tu duda..."
              disabled={loading}
              aria-label="Escribe tu pregunta al chatbot"
              className="flex-1 min-h-[38px] px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0B2D59] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || input.trim().length === 0}
              aria-label="Enviar pregunta"
              className="w-10 h-10 rounded-lg bg-[#0B2D59] hover:bg-[#123F7A] text-white inline-flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      )}

      <div className="flex flex-col items-center gap-1">
        <span className="text-[11px] font-extrabold tracking-wider uppercase text-slate-900 bg-white/90 px-2 py-0.5 rounded shadow-2xs border border-slate-200">
          CHATBOT
        </span>
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-label={isOpen ? 'Cerrar Chatbot' : 'Abrir Chatbot de ayuda'}
          className="w-[70px] h-[70px] rounded-full bg-gradient-to-b from-[#7DD3FC] via-[#3B82F6] to-[#1D4ED8] shadow-lg border-2 border-[#0F294A] flex items-center justify-center transition-transform duration-150 hover:scale-105 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B2D59]"
        >
          <svg
            viewBox="0 0 64 64"
            className="w-12 h-12"
            aria-hidden="true"
          >
            <line x1="32" y1="6" x2="32" y2="13" stroke="#0F294A" strokeWidth="3" strokeLinecap="round" />
            <circle cx="32" cy="5" r="3" fill="#22C55E" stroke="#0F294A" strokeWidth="1.5" />
            <rect x="14" y="13" width="36" height="24" rx="10" fill="#FFFFFF" stroke="#0F294A" strokeWidth="2.5" />
            <rect x="19" y="18" width="26" height="14" rx="6" fill="#0F294A" />
            <circle cx="27" cy="25" r="2.8" fill="#38BDF8" />
            <circle cx="37" cy="25" r="2.8" fill="#38BDF8" />
            <path d="M27 29.5 Q32 32 37 29.5" stroke="#38BDF8" strokeWidth="1.8" fill="none" strokeLinecap="round" />
            <rect x="20" y="39" width="24" height="17" rx="7" fill="#FFFFFF" stroke="#0F294A" strokeWidth="2.5" />
            <circle cx="32" cy="47" r="3" fill="#22C55E" />
            <path d="M13 43 Q10 47 14 51" stroke="#0F294A" strokeWidth="3" fill="none" strokeLinecap="round" />
            <path d="M51 43 Q54 47 50 51" stroke="#0F294A" strokeWidth="3" fill="none" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
