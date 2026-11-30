import React, { useState, useRef, useEffect } from 'react';
import { Menu, ChevronDown, User, Settings, LogOut } from 'lucide-react';
import { useMinistry } from '../../context/MinistryContext';

interface HeaderProps {
  currentModuleName: string;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  isMenuOpen?: boolean;
  onToggleMenu?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentModuleName,
  onOpenProfile,
  onOpenSettings,
  isMenuOpen = false,
  onToggleMenu,
}) => {
  const { currentUser, isUnlinkedUser, logout } = useMinistry();
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const displayName = currentUser?.name || 'Usuário';
  const roleLabel =
    currentUser?.role === 'lider'
      ? 'Líder'
      : isUnlinkedUser
      ? 'Usuário (sem vínculo)'
      : 'Membro';

  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase())
    .join('');

  return (
    <header className="sticky top-0 z-30 bg-surface border-b border-line h-16 flex items-center justify-between px-4 sm:px-6 lg:px-8">
      {/* Left Zone: Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        {onToggleMenu && (
          <button
            type="button"
            data-sidebar-toggle="true"
            onClick={onToggleMenu}
            aria-expanded={isMenuOpen}
            aria-label={isMenuOpen ? 'Fechar menu lateral' : 'Abrir menu lateral'}
            className="p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-app-bg transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        <div className="flex items-center gap-2 text-xs sm:text-sm truncate">
          <span className="font-semibold text-ink">
            Louvor<span className="text-brand-primary font-extrabold">+</span>
          </span>
          <span className="text-line" aria-hidden="true">/</span>
          <span className="font-medium text-ink-muted truncate">{currentModuleName}</span>
        </div>
      </div>

      {/* Right Zone: User Profile Dropdown Menu */}
      <div className="relative shrink-0" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl hover:bg-app-bg transition-colors text-left"
        >
          <div className="w-8 h-8 rounded-full bg-ink text-white flex items-center justify-center font-bold text-xs font-mono shrink-0">
            {initials || 'L+'}
          </div>
          <div className="hidden sm:block leading-tight">
            <p className="text-xs font-semibold text-ink max-w-[160px] truncate">
              {displayName}
            </p>
            <p className="text-[11px] text-ink-muted">{roleLabel}</p>
          </div>
          <ChevronDown
            className={`w-3.5 h-3.5 text-ink-muted transition-transform ${
              menuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {menuOpen && (
          <div
            role="menu"
            className="absolute right-0 mt-2 w-56 bg-surface border border-line rounded-xl shadow-lg py-1.5 z-50 text-xs"
          >
            <div className="px-3.5 py-2 border-b border-line/70">
              <p className="font-semibold text-ink truncate">{displayName}</p>
              <p className="text-[11px] text-ink-muted truncate">
                @{currentUser?.username} · {roleLabel}
              </p>
            </div>

            <div className="py-1">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenProfile();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-ink hover:bg-app-bg hover:text-brand-primary transition-colors"
              >
                <User className="w-3.5 h-3.5 text-ink-muted" />
                <span>Perfil</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenSettings();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-ink hover:bg-app-bg hover:text-brand-primary transition-colors"
              >
                <Settings className="w-3.5 h-3.5 text-ink-muted" />
                <span>Configurações</span>
              </button>
            </div>

            <div className="pt-1 border-t border-line/70">
              <button
                type="button"
                role="menuitem"
                onClick={async () => {
                  setMenuOpen(false);
                  await logout();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-status-error hover:bg-status-error-soft font-medium transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
