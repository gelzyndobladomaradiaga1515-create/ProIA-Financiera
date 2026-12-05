import { LogOut, UserCircle2, X } from 'lucide-react';
import type { NavSection } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  userName: string;
  userEmail?: string | null;
  onSignOut: () => void;
}

const MENU_ITEMS: Array<{
  id: NavSection;
  label: string;
}> = [
  { id: 'resumen', label: 'RESUMEN' },
  { id: 'ventas-compras', label: 'VENTAS Y COMPRAS' },
  { id: 'gastos-fugas', label: 'GASTOS Y FUGAS' },
  { id: 'hoja-calculo', label: 'HOJA DE CÁLCULO' },
  { id: 'ideas-ia', label: 'IDEAS IA' },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  mobileOpen,
  onCloseMobile,
  userName,
  userEmail,
  onSignOut,
}: SidebarProps) {
  const handleSelect = (id: NavSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 sm:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-56 md:w-60 flex flex-col justify-between transition-transform duration-200 sm:sticky sm:top-0 sm:h-screen sm:translate-x-0 overflow-y-auto shrink-0 border-r border-slate-300/70 bg-gradient-to-br from-[#EAFBF2] via-[#C7F2E3] to-[#8EBDF7] ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Menú principal"
      >
        <div>
          <div className="relative px-5 pt-6 pb-5 border-b-2 border-[#16A34A] flex flex-col items-center text-center">
            <button
              type="button"
              onClick={onCloseMobile}
              className="sm:hidden absolute right-3 top-3 p-1.5 rounded-lg text-[#065F46] hover:bg-white/40 focus-visible:outline-2 focus-visible:outline-[#16A34A]"
              aria-label="Cerrar menú"
            >
              <X className="w-5 h-5" />
            </button>

            <span className="font-display text-2xl font-extrabold tracking-tight leading-tight text-slate-950">
              Pro<span className="text-[#2563EB]">IA</span>
            </span>
            <span className="font-display text-2xl font-extrabold tracking-tight leading-tight text-slate-950">
              Financiera
            </span>
          </div>

          <nav className="px-4 py-6 space-y-2">
            {MENU_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-start gap-2.5 px-3 py-2.5 rounded-lg text-left text-sm font-bold tracking-wide transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#065F46] ${
                    isActive
                      ? 'bg-white/75 text-[#065F46] shadow-xs ring-1 ring-[#16A34A]/30'
                      : 'text-[#047857] hover:bg-white/45 hover:text-[#065F46]'
                  }`}
                >
                  <span aria-hidden="true" className="leading-snug">
                    •
                  </span>
                  <span className="leading-snug">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="px-4 py-4 border-t border-[#16A34A]/25 space-y-3">
          <div className="flex items-center gap-2.5 px-1">
            <UserCircle2
              className="w-8 h-8 text-slate-900 shrink-0 stroke-[1.75]"
              aria-hidden="true"
            />
            <div className="min-w-0 leading-tight">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {userName}
              </p>
              {userEmail && (
                <p className="text-[11px] text-[#065F46] truncate">
                  {userEmail}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <PWAInstallButton variant="sidebar" />
            <button
              type="button"
              onClick={onSignOut}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-white/60 hover:bg-white/85 text-[#0F294A] text-xs font-semibold inline-flex items-center justify-center gap-2 border border-slate-400/40 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
