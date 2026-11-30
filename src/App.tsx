import React, { useState, useEffect } from 'react';
import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { MinistryProvider, useMinistry } from './context/MinistryContext';
import { Header } from './components/layout/Header';
import { Sidebar, MainModuleId } from './components/layout/Sidebar';
import { DashboardModule } from './components/dashboard/DashboardModule';
import { MusiciansModule } from './components/musicians/MusiciansModule';
import { SongsModule } from './components/songs/SongsModule';
import { ScalesModule } from './components/scales/ScalesModule';
import { MyScalesModule } from './components/scales/MyScalesModule';
import { SettingsModule } from './components/settings/SettingsModule';
import { UsersModule } from './components/users/UsersModule';
import { ProfilePage } from './components/profile/ProfilePage';
import { LoginScreen } from './components/auth/LoginScreen';
import { FirstAccessPasswordScreen } from './components/auth/FirstAccessPasswordScreen';

const LEADER_ONLY_MODULES: MainModuleId[] = ['pessoas', 'funcoes', 'usuarios'];
const LINKED_MEMBER_MODULES: MainModuleId[] = ['disponibilidade', 'musicas'];

const MODULE_TO_PATH: Record<MainModuleId, string> = {
  dashboard: '/',
  pessoas: '/musicos',
  disponibilidade: '/indisponibilidade',
  funcoes: '/funcoes',
  escalas: '/escalas',
  minhas_escalas: '/minhas-escalas',
  musicas: '/musicas',
  usuarios: '/usuarios',
  perfil: '/perfil',
  configuracoes: '/configuracoes',
};

interface ParsedRoute {
  module: MainModuleId;
  scaleId: string | null;
}

function parseLocationPath(pathname: string): ParsedRoute {
  const trimmed = pathname.replace(/\/+$/, '') || '/';
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('/escalas/')) {
    const rawId = trimmed.slice('/escalas/'.length);
    const scaleId = rawId ? decodeURIComponent(rawId) : null;
    return { module: 'escalas', scaleId };
  }
  switch (lower) {
    case '/musicos':
    case '/pessoas':
      return { module: 'pessoas', scaleId: null };
    case '/indisponibilidade':
    case '/disponibilidade':
      return { module: 'disponibilidade', scaleId: null };
    case '/funcoes':
      return { module: 'funcoes', scaleId: null };
    case '/escalas':
      return { module: 'escalas', scaleId: null };
    case '/minhas-escalas':
      return { module: 'minhas_escalas', scaleId: null };
    case '/musicas':
      return { module: 'musicas', scaleId: null };
    case '/usuarios':
      return { module: 'usuarios', scaleId: null };
    case '/perfil':
      return { module: 'perfil', scaleId: null };
    case '/configuracoes':
      return { module: 'configuracoes', scaleId: null };
    default:
      return { module: 'dashboard', scaleId: null };
  }
}

function ToastBanner() {
  const { toast, dismissToast, showToast } = useMinistry();
  if (!toast) return null;

  const styles =
    toast.type === 'warning'
      ? 'bg-status-warning-soft text-ink border-status-warning'
      : toast.type === 'info'
      ? 'bg-ink text-surface border-brand-primary'
      : 'bg-ink text-surface border-status-success';

  const Icon =
    toast.type === 'warning'
      ? AlertTriangle
      : toast.type === 'info'
      ? Info
      : CheckCircle2;

  const iconColor =
    toast.type === 'warning'
      ? 'text-status-warning'
      : toast.type === 'info'
      ? 'text-brand-accent'
      : 'text-status-success-border';

  const handleUndo = async () => {
    if (!toast.onUndo) return;
    const undoFn = toast.onUndo;
    dismissToast();
    try {
      await undoFn();
      showToast('Ação desfeita! Registro restaurado.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível desfazer a ação.';
      showToast(msg, 'warning');
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-xl border shadow-lg max-w-md ${styles}`}
    >
      <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
      <p className="text-xs font-medium leading-snug flex-1">{toast.text}</p>
      {toast.onUndo && (
        <button
          type="button"
          onClick={handleUndo}
          className="px-2.5 py-1 rounded-md text-xs font-semibold bg-brand-primary hover:bg-brand-primary-hover text-white transition-colors shrink-0"
        >
          Desfazer
        </button>
      )}
      <button
        type="button"
        onClick={dismissToast}
        className={`p-1 rounded-md transition-colors shrink-0 ${
          toast.type === 'warning'
            ? 'text-ink-muted hover:text-ink hover:bg-status-warning/10'
            : 'text-line hover:text-white hover:bg-white/10'
        }`}
        aria-label="Fechar notificação"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function AppContent() {
  const { authLoading, currentUser, isLeader, isUnlinkedUser } = useMinistry();

  const initialRoute = parseLocationPath(window.location.pathname);
  const [currentModule, setCurrentModule] = useState<MainModuleId>(initialRoute.module);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Quick action triggers
  const [triggerNewPersonModal, setTriggerNewPersonModal] = useState(false);
  const [triggerNewSongModal, setTriggerNewSongModal] = useState(false);
  const [triggerNewScaleModal, setTriggerNewScaleModal] = useState(false);
  const [selectedScaleIdTrigger, setSelectedScaleIdTrigger] = useState<string | null>(
    initialRoute.scaleId
  );
  const [openEditScaleIdTrigger, setOpenEditScaleIdTrigger] = useState<string | null>(null);
  const [scaleListViewSignal, setScaleListViewSignal] = useState(0);
  const [scaleReturnModule, setScaleReturnModule] = useState<MainModuleId | null>(null);

  const isModuleAllowed = (mod: MainModuleId): boolean => {
    if (isLeader) return true;
    if (LEADER_ONLY_MODULES.includes(mod)) return false;
    if (isUnlinkedUser && LINKED_MEMBER_MODULES.includes(mod)) return false;
    return true;
  };

  useEffect(() => {
    const onPopState = () => {
      const route = parseLocationPath(window.location.pathname);
      setCurrentModule(route.module);
      setOpenEditScaleIdTrigger(null);
      if (route.module === 'escalas') {
        if (route.scaleId) {
          setSelectedScaleIdTrigger(route.scaleId);
        } else {
          setSelectedScaleIdTrigger(null);
          setScaleReturnModule(null);
          setScaleListViewSignal((n) => n + 1);
        }
      } else {
        setSelectedScaleIdTrigger(null);
        setScaleReturnModule(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!currentUser) {
      setCurrentModule('dashboard');
      if (window.location.pathname !== '/') {
        window.history.replaceState(null, '', '/');
      }
      return;
    }
    if (!isModuleAllowed(currentModule)) {
      setCurrentModule('dashboard');
      window.history.replaceState(null, '', '/');
    }
  }, [authLoading, currentUser, currentModule, isLeader, isUnlinkedUser]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-app-bg flex items-center justify-center p-4">
        <div className="text-center space-y-2">
          <div className="w-9 h-9 rounded-lg bg-brand-primary text-white flex items-center justify-center font-bold text-sm font-mono mx-auto animate-pulse">
            L+
          </div>
          <p className="text-xs font-medium text-ink-muted">Carregando sistema...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginScreen />;
  }

  if (currentUser.mustChangePassword) {
    return <FirstAccessPasswordScreen />;
  }

  const effectiveModule: MainModuleId = isModuleAllowed(currentModule) ? currentModule : 'dashboard';

  const handleOpenNewPerson = () => {
    if (!isLeader) return;
    setCurrentModule('pessoas');
    window.history.pushState(null, '', MODULE_TO_PATH.pessoas);
    setTriggerNewPersonModal(true);
    setSidebarOpen(false);
  };

  const handleOpenNewSong = () => {
    if (isUnlinkedUser) return;
    setCurrentModule('musicas');
    window.history.pushState(null, '', MODULE_TO_PATH.musicas);
    setTriggerNewSongModal(true);
    setSidebarOpen(false);
  };

  const handleOpenNewScale = () => {
    if (!isLeader) return;
    setSelectedScaleIdTrigger(null);
    setOpenEditScaleIdTrigger(null);
    setCurrentModule('escalas');
    window.history.pushState(null, '', MODULE_TO_PATH.escalas);
    setTriggerNewScaleModal(true);
    setSidebarOpen(false);
  };

  const handleOpenScaleDetail = (scaleId: string) => {
    if (currentModule !== 'escalas') {
      setScaleReturnModule(currentModule);
    }
    setOpenEditScaleIdTrigger(null);
    setSelectedScaleIdTrigger(scaleId);
    setCurrentModule('escalas');
    const targetPath = `/escalas/${encodeURIComponent(scaleId)}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    setSidebarOpen(false);
  };

  const handleOpenScaleEdit = (scaleId: string) => {
    if (!isLeader) {
      handleOpenScaleDetail(scaleId);
      return;
    }
    if (currentModule !== 'escalas') {
      setScaleReturnModule(currentModule);
    }
    setSelectedScaleIdTrigger(null);
    setOpenEditScaleIdTrigger(scaleId);
    setCurrentModule('escalas');
    const targetPath = `/escalas/${encodeURIComponent(scaleId)}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    setSidebarOpen(false);
  };

  const handleNavigateToScalesList = () => {
    setSelectedScaleIdTrigger(null);
    setOpenEditScaleIdTrigger(null);
    const returnMod =
      scaleReturnModule && scaleReturnModule !== 'escalas' && isModuleAllowed(scaleReturnModule)
        ? scaleReturnModule
        : null;
    setScaleReturnModule(null);
    if (returnMod) {
      setCurrentModule(returnMod);
      if (window.location.pathname !== MODULE_TO_PATH[returnMod]) {
        window.history.pushState(null, '', MODULE_TO_PATH[returnMod]);
      }
      return;
    }
    if (window.location.pathname !== MODULE_TO_PATH.escalas) {
      window.history.pushState(null, '', MODULE_TO_PATH.escalas);
    }
  };

  const handleSyncScaleDetailPath = (scaleId: string) => {
    const targetPath = `/escalas/${encodeURIComponent(scaleId)}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  };

  const handleSelectNav = (module: MainModuleId) => {
    if (!isModuleAllowed(module)) {
      setCurrentModule('dashboard');
      window.history.replaceState(null, '', MODULE_TO_PATH.dashboard);
      return;
    }
    setScaleReturnModule(null);
    setSelectedScaleIdTrigger(null);
    setOpenEditScaleIdTrigger(null);
    if (module === 'escalas') {
      setScaleListViewSignal((n) => n + 1);
    }
    setCurrentModule(module);
    if (window.location.pathname !== MODULE_TO_PATH[module]) {
      window.history.pushState(null, '', MODULE_TO_PATH[module]);
    }
    setSidebarOpen(false);
  };

  const getModuleLabel = (mod: MainModuleId): string => {
    switch (mod) {
      case 'dashboard':
        return 'Dashboard';
      case 'pessoas':
        return 'Músicos';
      case 'disponibilidade':
        return 'Indisponibilidade';
      case 'funcoes':
        return 'Funções';
      case 'escalas':
        return 'Escalas';
      case 'minhas_escalas':
        return 'Minhas Escalas';
      case 'musicas':
        return 'Músicas';
      case 'usuarios':
        return 'Usuários';
      case 'perfil':
        return 'Perfil';
      case 'configuracoes':
        return 'Configurações';
    }
  };

  return (
    <div className="min-h-screen bg-app-bg text-ink flex flex-col font-sans">
      <Sidebar
        currentModule={effectiveModule}
        onSelectNav={handleSelectNav}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div
        className={`flex flex-col flex-1 min-w-0 transition-[padding] duration-200 ease-in-out ${
          sidebarOpen ? 'lg:pl-64' : ''
        }`}
      >
        <Header
          currentModuleName={getModuleLabel(effectiveModule)}
          onOpenProfile={() => handleSelectNav('perfil')}
          onOpenSettings={() => handleSelectNav('configuracoes')}
          isMenuOpen={sidebarOpen}
          onToggleMenu={() => setSidebarOpen((prev) => !prev)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 w-full">
          {effectiveModule === 'dashboard' && (
            <DashboardModule
              onNavigate={(mod) => handleSelectNav(mod)}
              onOpenNewPerson={handleOpenNewPerson}
              onOpenNewSong={handleOpenNewSong}
              onOpenNewScale={handleOpenNewScale}
              onOpenScaleDetail={handleOpenScaleDetail}
              onOpenScaleEdit={handleOpenScaleEdit}
            />
          )}

          {(effectiveModule === 'pessoas' ||
            effectiveModule === 'disponibilidade' ||
            effectiveModule === 'funcoes') && (
            <MusiciansModule
              activeSection={effectiveModule}
              openCreatePersonTrigger={triggerNewPersonModal}
              onResetCreatePersonTrigger={() => setTriggerNewPersonModal(false)}
            />
          )}

          {effectiveModule === 'musicas' && (
            <SongsModule
              openCreateModalTrigger={triggerNewSongModal}
              onResetCreateModalTrigger={() => setTriggerNewSongModal(false)}
            />
          )}

          {effectiveModule === 'escalas' && (
            <ScalesModule
              openChoiceModalTrigger={triggerNewScaleModal}
              onResetChoiceModalTrigger={() => setTriggerNewScaleModal(false)}
              selectedScaleIdTrigger={selectedScaleIdTrigger}
              onResetSelectedScaleIdTrigger={() => setSelectedScaleIdTrigger(null)}
              openEditScaleIdTrigger={openEditScaleIdTrigger}
              onResetOpenEditScaleIdTrigger={() => setOpenEditScaleIdTrigger(null)}
              listViewSignal={scaleListViewSignal}
              onSelectScalePath={handleSyncScaleDetailPath}
              onNavigateToScalesList={handleNavigateToScalesList}
            />
          )}

          {effectiveModule === 'minhas_escalas' && (
            <MyScalesModule onOpenScaleDetail={handleOpenScaleDetail} />
          )}

          {effectiveModule === 'usuarios' && isLeader && <UsersModule />}

          {effectiveModule === 'perfil' && <ProfilePage />}

          {effectiveModule === 'configuracoes' && <SettingsModule />}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <MinistryProvider>
      <AppContent />
      <ToastBanner />
    </MinistryProvider>
  );
}
