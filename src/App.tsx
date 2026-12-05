import { useEffect, useMemo, useState } from 'react';
import { Loader2, Menu } from 'lucide-react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ChatbotWidget } from './components/ChatbotWidget';
import { ErrorBoundary } from './components/ErrorBoundary';
import { IdeasPanel } from './components/IdeasPanel';
import { LoginScreen } from './components/LoginScreen';
import { NaturalInputBar } from './components/NaturalInputBar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { Sidebar } from './components/Sidebar';
import { SpreadsheetTable, type TableFilter } from './components/SpreadsheetTable';
import { SummaryCards } from './components/SummaryCards';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import {
  createInitialMovements,
  formatLempiras,
  getTodayISO,
  type FinancialSummary,
  type Movement,
  type MovementType,
  type NavSection,
} from './types';

function ProIAWorkspace({ user }: { user: User }) {
  const [activeSection, setActiveSection] = useState<NavSection>('resumen');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [profileReady, setProfileReady] = useState(false);
  const [tableFilter, setTableFilter] = useState<TableFilter>('Todos');

  const ensureUserProfile = async () => {
    const userPath = `users/${user.uid}`;
    try {
      const userRef = doc(db, 'users', user.uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          displayName: (user.displayName || user.email?.split('@')[0] || 'Mi Negocio').slice(0, 120),
          email: (user.email || 'usuario@proia.app').slice(0, 200),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setProfileReady(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('offline') || msg.includes('unavailable')) {
        console.warn('Perfil se sincronizará al recuperar conexión.');
        return;
      }
      handleFirestoreError(err, OperationType.WRITE, userPath);
    }
  };

  useEffect(() => {
    void ensureUserProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.uid]);

  useEffect(() => {
    const movementsPath = `users/${user.uid}/movements`;
    const q = query(
      collection(db, 'users', user.uid, 'movements'),
      where('ownerId', '==', user.uid),
      limit(5000),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const next: Movement[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              date: typeof data.date === 'string' ? data.date : getTodayISO(),
              description: typeof data.description === 'string' ? data.description : '',
              type:
                data.type === 'Ingreso' || data.type === 'Compra' || data.type === 'Gasto Hormiga'
                  ? data.type
                  : 'Compra',
              amount: typeof data.amount === 'number' ? data.amount : 0,
            };
          })
          .sort((a, b) => b.date.localeCompare(a.date));
        setMovements(next);
        setLoadingData(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, movementsPath);
      },
    );

    return unsubscribe;
  }, [user.uid]);

  const handleSelectSection = (section: NavSection) => {
    setActiveSection(section);
    if (section === 'gastos-fugas') {
      setTableFilter('Gasto Hormiga');
    } else if (section === 'ventas-compras') {
      setTableFilter('Ingreso');
    } else {
      setTableFilter('Todos');
    }
  };

  const summary = useMemo<FinancialSummary>(() => {
    let ingresos = 0;
    let compras = 0;
    let gastosHormiga = 0;

    for (const m of movements) {
      const amount = Number(m.amount) || 0;
      if (m.type === 'Ingreso') ingresos += amount;
      else if (m.type === 'Compra') compras += amount;
      else gastosHormiga += amount;
    }

    const gastosTotal = compras + gastosHormiga;
    const gananciaReal = ingresos - gastosTotal;

    return {
      ingresos,
      compras,
      gastosHormiga,
      gastosTotal,
      gananciaReal,
    };
  }, [movements]);

  const handleAddMovements = async (items: Array<Omit<Movement, 'id'>>) => {
    if (items.length === 0) return;
    if (!profileReady) {
      await ensureUserProfile();
    }
    const basePath = `users/${user.uid}/movements`;
    try {
      const CHUNK_SIZE = 400;
      for (let i = 0; i < items.length; i += CHUNK_SIZE) {
        const slice = items.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        for (const item of slice) {
          const ref = doc(collection(db, 'users', user.uid, 'movements'));
          batch.set(ref, {
            ownerId: user.uid,
            date: /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : getTodayISO(),
            description: item.description.slice(0, 500),
            type: item.type,
            amount: Math.max(0, Math.min(10000000000, Number(item.amount) || 0)),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, basePath);
    }
  };

  const handleUpdateMovement = async (
    id: string,
    patch: Partial<Omit<Movement, 'id'>>,
  ) => {
    const docPath = `users/${user.uid}/movements/${id}`;
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.date !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(patch.date)) {
      payload.date = patch.date;
    }
    if (patch.description !== undefined) {
      payload.description = patch.description.slice(0, 500);
    }
    if (patch.type !== undefined) {
      payload.type = patch.type;
    }
    if (patch.amount !== undefined) {
      payload.amount = Math.max(0, Math.min(10000000000, Number(patch.amount) || 0));
    }

    try {
      await updateDoc(doc(db, 'users', user.uid, 'movements', id), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, docPath);
    }
  };

  const handleDeleteMovement = async (id: string) => {
    const docPath = `users/${user.uid}/movements/${id}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'movements', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, docPath);
    }
  };

  const handleAddBlankRow = (defaultType: MovementType = 'Ingreso') => {
    void handleAddMovements([
      {
        date: getTodayISO(),
        description: '',
        type: defaultType,
        amount: 0,
      },
    ]);
  };

  const handleSeedSample = () => {
    const samples = createInitialMovements().map(({ date, description, type, amount }) => ({
      date,
      description,
      type,
      amount,
    }));
    void handleAddMovements(samples);
  };

  const handleSignOut = () => {
    void signOut(auth);
  };

  const displayName = user.displayName || user.email?.split('@')[0] || 'Gelzyn Doblado';

  const fugasPercentageOfIncome =
    summary.ingresos > 0
      ? ((summary.gastosHormiga / summary.ingresos) * 100).toFixed(1)
      : '0.0';

  const mercaderiaPorCada100 =
    summary.ingresos > 0
      ? ((summary.compras / summary.ingresos) * 100).toFixed(0)
      : '0';

  return (
    <div className="min-h-screen flex bg-[#F5F9FD] text-slate-900">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        userName={displayName}
        userEmail={user.email}
        onSignOut={handleSignOut}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sm:hidden sticky top-0 z-20 bg-gradient-to-r from-[#EAFBF2] via-[#C7F2E3] to-[#93C5FD] px-4 py-3 flex items-center justify-between border-b border-[#16A34A]/60">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Abrir menú"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[#065F46] hover:bg-white/40"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-display text-lg font-extrabold tracking-tight text-slate-950 whitespace-nowrap">
            Pro<span className="text-[#2563EB]">IA</span> Financiera
          </span>
          <div className="w-10" aria-hidden="true" />
        </header>

        <main className="flex-1 w-full max-w-[1120px] mx-auto px-4 sm:px-7 lg:px-10 py-6 sm:py-8 pb-28 space-y-5 sm:space-y-6">
          <SummaryCards summary={summary} />

          {activeSection === 'ventas-compras' && (
            <section
              aria-label="Relación entre ventas y compras"
              className="bg-white border border-[#1E3A5F]/40 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <h2 className="text-sm font-bold text-[#0F294A]">
                  Ritmo de ventas contra mercadería
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Por cada <span className="font-mono font-semibold text-slate-900">L 100</span> que vendes,{' '}
                  <span className="font-mono font-semibold text-[#EA7C1B]">
                    L {mercaderiaPorCada100}
                  </span>{' '}
                  se usan para surtir tu negocio.
                </p>
              </div>
              <div className="text-left sm:text-right shrink-0">
                <p className="text-xs text-slate-500">Diferencia directa (Ventas - Compras)</p>
                <p className="text-lg font-bold font-mono tabular-nums text-[#0F294A]">
                  {formatLempiras(summary.ingresos - summary.compras)}
                </p>
              </div>
            </section>
          )}

          {activeSection === 'gastos-fugas' && (
            <section
              aria-label="Resumen de fugas y gastos hormiga"
              className="bg-white border border-[#1E3A5F]/40 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <h2 className="text-sm font-bold text-[#0F294A]">
                  Detector de fugas diarias
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Los gastos hormiga representan el{' '}
                  <span className="font-mono font-semibold text-[#DC3545]">
                    {fugasPercentageOfIncome}%
                  </span>{' '}
                  de tus ventas registradas.
                </p>
              </div>
              <div className="text-left sm:text-right shrink-0">
                <p className="text-xs text-slate-500">Total acumulado en fugas</p>
                <p className="text-lg font-bold font-mono tabular-nums text-[#DC3545]">
                  {formatLempiras(summary.gastosHormiga)}
                </p>
              </div>
            </section>
          )}

          {activeSection === 'ideas-ia' ? (
            <IdeasPanel summary={summary} movements={movements} />
          ) : (
            <>
              <NaturalInputBar
                onAddMovements={(items) => {
                  void handleAddMovements(items);
                }}
              />
              <SpreadsheetTable
                movements={movements}
                filter={tableFilter}
                onFilterChange={setTableFilter}
                onUpdateMovement={(id, patch) => {
                  void handleUpdateMovement(id, patch);
                }}
                onDeleteMovement={(id) => {
                  void handleDeleteMovement(id);
                }}
                onAddBlankRow={handleAddBlankRow}
                onImportMovements={(items) => {
                  void handleAddMovements(items);
                }}
                onSeedSample={handleSeedSample}
                showFilterToolbar={activeSection !== 'resumen'}
                loadingData={loadingData}
              />
            </>
          )}
        </main>
      </div>

      <ChatbotWidget summary={summary} movements={movements} />
    </div>
  );
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  return (
    <ErrorBoundary>
      {!authReady ? (
        <div className="min-h-screen bg-[#F5F9FD] flex items-center justify-center p-6">
          <div className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#0F294A]">
            <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" aria-hidden="true" />
            <span>Cargando ProIA Financiera...</span>
          </div>
        </div>
      ) : !user ? (
        <LoginScreen />
      ) : (
        <ProIAWorkspace user={user} />
      )}
      <OfflineIndicator />
    </ErrorBoundary>
  );
}
