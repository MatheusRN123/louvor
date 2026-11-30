import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  Users,
  Music,
  Calendar,
  CalendarCheck,
  CalendarOff,
  Layers,
  UserCog,
  ChevronDown,
} from 'lucide-react';
import { useMinistry } from '../../context/MinistryContext';

export type MainModuleId =
  | 'dashboard'
  | 'pessoas'
  | 'disponibilidade'
  | 'funcoes'
  | 'escalas'
  | 'minhas_escalas'
  | 'musicas'
  | 'usuarios'
  | 'perfil'
  | 'configuracoes';

interface SidebarProps {
  currentModule: MainModuleId;
  onSelectNav: (module: MainModuleId) => void;
  isOpen?: boolean;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentModule,
  onSelectNav,
  isOpen = false,
  onClose,
}) => {
  const { settings, isLeader, isMember, linkedPerson } = useMinistry();
  const asideRef = useRef<HTMLElement | null>(null);

  const hasLinkedMusician = Boolean(linkedPerson);

  const isPeopleGroupActive =
    currentModule === 'pessoas' ||
    currentModule === 'disponibilidade' ||
    currentModule === 'funcoes';

  const isScalesGroupActive =
    currentModule === 'escalas' || currentModule === 'minhas_escalas';

  const [musicosMenuOpen, setMusicosMenuOpen] = useState(true);
  const [escalasMenuOpen, setEscalasMenuOpen] = useState(true);

  useEffect(() => {
    if (isLeader && isPeopleGroupActive) {
      setMusicosMenuOpen(true);
    }
  }, [isLeader, isPeopleGroupActive]);

  useEffect(() => {
    if (hasLinkedMusician && isScalesGroupActive) {
      setEscalasMenuOpen(true);
    }
  }, [hasLinkedMusician, isScalesGroupActive]);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (asideRef.current?.contains(target)) return;
      if (target.closest('[data-sidebar-toggle="true"]')) return;
      onClose?.();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };

    document.addEventListener('mousedown', handleOutsideMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const handleSelect = (moduleId: MainModuleId) => {
    onSelectNav(moduleId);
    onClose?.();
  };

  return (
    <>
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-ink/40 backdrop-blur-xs z-40 lg:hidden"
        />
      )}

      <aside
        ref={asideRef}
        aria-label="Menu de navegação principal"
        className={`
          fixed top-0 bottom-0 left-0 z-40 w-64 bg-ink text-line flex flex-col justify-between transition-transform duration-200 ease-in-out border-r border-white/10
          ${isOpen ? 'translate-x-0' : '-translate-x-full'}
        `}
      >
        <div>
          {/* Brand */}
          <div className="h-16 flex items-center px-5 border-b border-white/10 gap-3">
            <div className="w-8 h-8 rounded-lg bg-brand-primary text-white flex items-center justify-center font-bold text-sm shadow-xs font-mono">
              L+
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-0.5 leading-none">
                <span className="text-base font-bold text-white tracking-tight">Louvor</span>
                <span className="text-base font-extrabold text-brand-accent">+</span>
              </div>
              <p className="text-[11px] text-line/80 mt-0.5 truncate">
                {settings.ministryName}
              </p>
            </div>
          </div>

          {/* Role-Aware Navigation Menu */}
          <nav className="p-3 space-y-1 overflow-y-auto max-h-[calc(100vh-140px)]">
            <div className="px-3 pt-2 pb-1.5 text-[11px] font-semibold text-line/70">
              Navegação
            </div>

            {/* Dashboard (All authenticated users) */}
            <button
              type="button"
              onClick={() => handleSelect('dashboard')}
              aria-current={currentModule === 'dashboard' ? 'page' : undefined}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                currentModule === 'dashboard'
                  ? 'bg-brand-primary text-white shadow-xs'
                  : 'text-line hover:text-white hover:bg-white/10'
              }`}
            >
              <LayoutDashboard
                className={`w-4 h-4 shrink-0 ${
                  currentModule === 'dashboard' ? 'text-white' : 'text-line/80'
                }`}
              />
              <span>Dashboard</span>
            </button>

            {isLeader && (
              /* Líder: Grouped "Músicos" menu with Músicos, Indisponibilidade, Funções */
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setMusicosMenuOpen((prev) => !prev)}
                  aria-expanded={musicosMenuOpen}
                  className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    isPeopleGroupActive
                      ? 'bg-brand-secondary/25 text-white border border-brand-secondary-border/30'
                      : 'text-line hover:text-white hover:bg-white/10'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Users
                      className={`w-4 h-4 shrink-0 ${
                        isPeopleGroupActive ? 'text-brand-secondary-border' : 'text-line/80'
                      }`}
                    />
                    <span>Músicos</span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-line/80 transition-transform ${
                      musicosMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {musicosMenuOpen && (
                  <div className="pl-4 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => handleSelect('pessoas')}
                      aria-current={currentModule === 'pessoas' ? 'page' : undefined}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        currentModule === 'pessoas'
                          ? 'bg-brand-primary text-white font-semibold shadow-xs'
                          : 'text-line/85 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span>Músicos</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelect('disponibilidade')}
                      aria-current={currentModule === 'disponibilidade' ? 'page' : undefined}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        currentModule === 'disponibilidade'
                          ? 'bg-brand-primary text-white font-semibold shadow-xs'
                          : 'text-line/85 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <CalendarOff className="w-3.5 h-3.5 shrink-0" />
                      <span>Indisponibilidade</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelect('funcoes')}
                      aria-current={currentModule === 'funcoes' ? 'page' : undefined}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        currentModule === 'funcoes'
                          ? 'bg-brand-primary text-white font-semibold shadow-xs'
                          : 'text-line/85 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5 shrink-0" />
                      <span>Funções</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Membro (linked to musician): Direct Indisponibilidade link */}
            {!isLeader && isMember && (
              <button
                type="button"
                onClick={() => handleSelect('disponibilidade')}
                aria-current={currentModule === 'disponibilidade' ? 'page' : undefined}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  currentModule === 'disponibilidade'
                    ? 'bg-brand-primary text-white shadow-xs'
                    : 'text-line hover:text-white hover:bg-white/10'
                }`}
              >
                <CalendarOff
                  className={`w-4 h-4 shrink-0 ${
                    currentModule === 'disponibilidade' ? 'text-white' : 'text-line/80'
                  }`}
                />
                <span>Indisponibilidade</span>
              </button>
            )}

            {/* Escalas: Dropdown para usuários com vínculo de músico; link direto para usuários sem vínculo */}
            {hasLinkedMusician ? (
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setEscalasMenuOpen((prev) => !prev)}
                  aria-expanded={escalasMenuOpen}
                  className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    isScalesGroupActive
                      ? 'bg-brand-secondary/25 text-white border border-brand-secondary-border/30'
                      : 'text-line hover:text-white hover:bg-white/10'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <CalendarCheck
                      className={`w-4 h-4 shrink-0 ${
                        isScalesGroupActive ? 'text-brand-secondary-border' : 'text-line/80'
                      }`}
                    />
                    <span>Escalas</span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-line/80 transition-transform ${
                      escalasMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {escalasMenuOpen && (
                  <div className="pl-4 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => handleSelect('escalas')}
                      aria-current={currentModule === 'escalas' ? 'page' : undefined}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        currentModule === 'escalas'
                          ? 'bg-brand-primary text-white font-semibold shadow-xs'
                          : 'text-line/85 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Todas as Escalas</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelect('minhas_escalas')}
                      aria-current={currentModule === 'minhas_escalas' ? 'page' : undefined}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        currentModule === 'minhas_escalas'
                          ? 'bg-brand-primary text-white font-semibold shadow-xs'
                          : 'text-line/85 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span>Minhas Escalas</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => handleSelect('escalas')}
                aria-current={currentModule === 'escalas' ? 'page' : undefined}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  currentModule === 'escalas'
                    ? 'bg-brand-primary text-white shadow-xs'
                    : 'text-line hover:text-white hover:bg-white/10'
                }`}
              >
                <CalendarCheck
                  className={`w-4 h-4 shrink-0 ${
                    currentModule === 'escalas' ? 'text-white' : 'text-line/80'
                  }`}
                />
                <span>Todas as Escalas</span>
              </button>
            )}

            {/* Músicas (Líder & linked Membro only) */}
            {(isLeader || isMember) && (
              <button
                type="button"
                onClick={() => handleSelect('musicas')}
                aria-current={currentModule === 'musicas' ? 'page' : undefined}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  currentModule === 'musicas'
                    ? 'bg-brand-primary text-white shadow-xs'
                    : 'text-line hover:text-white hover:bg-white/10'
                }`}
              >
                <Music
                  className={`w-4 h-4 shrink-0 ${
                    currentModule === 'musicas' ? 'text-white' : 'text-line/80'
                  }`}
                />
                <span>Músicas</span>
              </button>
            )}

            {/* Usuários (Líder only) */}
            {isLeader && (
              <button
                type="button"
                onClick={() => handleSelect('usuarios')}
                aria-current={currentModule === 'usuarios' ? 'page' : undefined}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  currentModule === 'usuarios'
                    ? 'bg-brand-primary text-white shadow-xs'
                    : 'text-line hover:text-white hover:bg-white/10'
                }`}
              >
                <UserCog
                  className={`w-4 h-4 shrink-0 ${
                    currentModule === 'usuarios' ? 'text-white' : 'text-line/80'
                  }`}
                />
                <span>Usuários</span>
              </button>
            )}
          </nav>
        </div>

        {/* Footer Info */}
        <div className="p-3 border-t border-white/10 bg-black/15">
          <div className="px-3 py-2 rounded-lg bg-white/5 text-xs">
            <p className="font-semibold text-white truncate">{settings.churchName}</p>
            <p className="text-[11px] text-line/80 mt-0.5 truncate">
              Líder: {settings.leaderName}
            </p>
          </div>
        </div>
      </aside>
    </>
  );
};
