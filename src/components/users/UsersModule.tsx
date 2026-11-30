import React, { useState, useEffect, useRef } from 'react';
import {
  UserCog,
  UserPlus,
  Search,
  Eye,
  Edit2,
  ArrowLeft,
  Shield,
  Mail,
  Phone,
  User as UserIcon,
  Info,
  AlertTriangle,
  MoreVertical,
  UserCheck,
  UserX,
  Crown,
  ArrowDown,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { useMinistry } from '../../context/MinistryContext';
import { UserAccount, UserStatus } from '../../types';
import { ConfirmDeleteModal } from '../common/ConfirmDeleteModal';
import { PaginationBar, usePagination } from '../common/PaginationBar';
import { ExpandableCard } from '../common/ExpandableCard';
import { formatDatePt } from '../../utils/musicUtils';
import {
  formatPhoneBr,
  handlePhoneMaskChange,
  isValidBrPhone,
  normalizePhoneDigits,
} from '../../utils/phoneUtils';

type UserViewMode = 'list' | 'create' | 'edit' | 'detail';

type ConfirmUserAction =
  | { kind: 'inactivate'; user: UserAccount }
  | { kind: 'activate'; user: UserAccount }
  | { kind: 'promote'; user: UserAccount }
  | { kind: 'demote'; user: UserAccount };

interface OpenRowMenuState {
  user: UserAccount;
  top: number;
  left: number;
  openUp: boolean;
}

const PersonCrownIcon: React.FC = () => (
  <span className="relative inline-flex items-center justify-center w-4 h-4 shrink-0">
    <UserIcon className="w-3.5 h-3.5" />
    <Crown className="w-2.5 h-2.5 absolute -top-1 -right-1 text-brand-secondary fill-brand-secondary/20" />
  </span>
);

const PersonDemoteIcon: React.FC = () => (
  <span className="relative inline-flex items-center justify-center w-4 h-4 shrink-0">
    <UserIcon className="w-3.5 h-3.5" />
    <ArrowDown className="w-2.5 h-2.5 absolute -bottom-0.5 -right-1 text-status-warning stroke-[2.5]" />
  </span>
);

export const UsersModule: React.FC = () => {
  const {
    users,
    currentUser,
    addUser,
    updateUser,
    toggleUserStatus,
    changeUserRole,
    people,
    functions,
  } = useMinistry();

  const [viewMode, setViewMode] = useState<UserViewMode>('list');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | UserStatus>('todos');

  // Form states (4 fields: Nome completo, Username, E-mail, Telefone)
  const [formName, setFormName] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Confirm status/role modal & row action dropdown menu
  const [confirmAction, setConfirmAction] = useState<ConfirmUserAction | null>(null);
  const [openMenu, setOpenMenu] = useState<OpenRowMenuState | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenu) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (menuRef.current && target && !menuRef.current.contains(target)) {
        if (!target.closest('[data-user-menu-trigger="true"]')) {
          setOpenMenu(null);
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
      }
    };

    const handleViewportChange = () => {
      setOpenMenu(null);
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [openMenu]);

  const handleToggleRowMenu = (e: React.MouseEvent<HTMLButtonElement>, user: UserAccount) => {
    e.stopPropagation();
    if (openMenu?.user.id === user.id) {
      setOpenMenu(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 216;
    const isSelf = currentUser?.id === user.id;
    const estimatedHeight = isSelf ? 96 : 196;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estimatedHeight + 12 && rect.top > estimatedHeight + 12;

    const left = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth));
    const top = openUp ? rect.top - 6 : rect.bottom + 6;

    setOpenMenu({ user, top, left, openUp });
  };

  const openCreateUser = () => {
    setOpenMenu(null);
    setSelectedUserId(null);
    setFormName('');
    setFormUsername('');
    setFormEmail('');
    setFormPhone('');
    setFormError(null);
    setViewMode('create');
  };

  const openEditUser = (user: UserAccount) => {
    setOpenMenu(null);
    setSelectedUserId(user.id);
    setFormName(user.name);
    setFormUsername(user.username);
    setFormEmail(user.email);
    setFormPhone(formatPhoneBr(user.phone || ''));
    setFormError(null);
    setViewMode('edit');
  };

  const openDetailUser = (user: UserAccount) => {
    setOpenMenu(null);
    setSelectedUserId(user.id);
    setViewMode('detail');
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!formName.trim() || !formUsername.trim() || !formEmail.trim()) {
      setFormError('Preencha nome completo, username e e-mail.');
      return;
    }
    if (!isValidBrPhone(formPhone)) {
      setFormError(
        'Informe um telefone brasileiro válido com DDD no formato (XX) XXXXX-XXXX ou (XX) XXXX-XXXX.'
      );
      return;
    }

    setSubmitting(true);
    const payload = {
      name: formName.trim(),
      username: formUsername.trim().toLowerCase(),
      email: formEmail.trim().toLowerCase(),
      phone: normalizePhoneDigits(formPhone),
    };

    const res =
      viewMode === 'edit' && selectedUserId
        ? await updateUser(selectedUserId, payload)
        : await addUser(payload);

    setSubmitting(false);

    if (!res.ok) {
      setFormError(res.error || 'Erro ao salvar usuário.');
      return;
    }

    if (res.id) {
      setSelectedUserId(res.id);
    }
    setViewMode('list');
  };

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    const { kind, user } = confirmAction;
    if (kind === 'inactivate' || kind === 'activate') {
      await toggleUserStatus(user.id);
    } else if (kind === 'promote') {
      await changeUserRole(user.id, 'lider');
    } else if (kind === 'demote') {
      await changeUserRole(user.id, 'membro');
    }
    setConfirmAction(null);
  };

  const getConfirmModalProps = () => {
    if (!confirmAction) {
      return {
        isOpen: false,
        title: '',
        message: '',
        confirmLabel: 'Confirmar',
        confirmVariant: 'warning' as const,
      };
    }

    switch (confirmAction.kind) {
      case 'inactivate':
        return {
          isOpen: true,
          title: 'Confirmar inativação de usuário',
          itemLabel: confirmAction.user.name,
          message:
            'Tem certeza de que deseja inativar este usuário? Ele não poderá mais acessar o sistema e não aparecerá nas escalas e listagens ativas de músicos, mas todo o histórico será preservado.',
          confirmLabel: 'Confirmar inativação',
          confirmVariant: 'warning' as const,
        };
      case 'activate':
        return {
          isOpen: true,
          title: 'Confirmar ativação de usuário',
          itemLabel: confirmAction.user.name,
          message:
            'Deseja reativar este usuário? Ele voltará a ter acesso ao sistema e, caso possua cadastro de músico vinculado, reaparecerá normalmente nas listagens ativas e escalas.',
          confirmLabel: 'Confirmar ativação',
          confirmVariant: 'success' as const,
        };
      case 'promote':
        return {
          isOpen: true,
          title: 'Promover usuário a líder',
          itemLabel: confirmAction.user.name,
          message:
            'Tem certeza de que deseja promover este usuário para o perfil Líder? Ele passará a ter acesso administrativo completo ao sistema.',
          confirmLabel: 'Confirmar promoção',
          confirmVariant: 'success' as const,
        };
      case 'demote':
        return {
          isOpen: true,
          title: 'Rebaixar usuário para membro',
          itemLabel: confirmAction.user.name,
          message:
            'Tem certeza de que deseja rebaixar este usuário para o perfil Membro? Ele perderá as permissões administrativas de líder.',
          confirmLabel: 'Confirmar rebaixamento',
          confirmVariant: 'warning' as const,
        };
    }
  };

  const confirmModalProps = getConfirmModalProps();

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.toLowerCase();
    const qDigits = normalizePhoneDigits(searchQuery);
    const formattedPhone = formatPhoneBr(u.phone || '').toLowerCase();
    const rawDigits = normalizePhoneDigits(u.phone || '');
    const matchesSearch =
      u.name.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      formattedPhone.includes(q) ||
      (qDigits.length > 0 && rawDigits.includes(qDigits));
    const matchesStatus = statusFilter === 'todos' || u.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const usersPagination = usePagination(filteredUsers, 5);

  const detailUser = users.find((u) => u.id === selectedUserId);

  if (viewMode === 'list') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <h1 className="text-base font-bold text-ink">Usuários</h1>
            <p className="text-xs text-ink-muted mt-0.5">
              Gerencie os acessos e níveis de permissão de membros e líderes do ministério de louvor.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateUser}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg shadow-xs transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Novo usuário</span>
          </button>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Pesquisar por nome, username, e-mail ou telefone..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                usersPagination.resetPage();
              }}
              className="w-full pl-9 pr-4 py-2 text-xs bg-surface border border-line rounded-lg text-ink"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'todos' | UserStatus);
              usersPagination.resetPage();
            }}
            className="text-xs bg-surface border border-line rounded-lg px-3 py-2 text-ink"
          >
            <option value="todos">Todas as situações</option>
            <option value="ativo">Ativos</option>
            <option value="inativo">Inativos</option>
          </select>
        </div>

        {/* Users List (Desktop Table + Mobile Expandable Cards) */}
        <div className="bg-surface border border-line rounded-xl overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-line bg-app-bg">
                  <th className="py-3 px-4 font-semibold text-ink min-w-[180px] whitespace-nowrap">Nome completo</th>
                  <th className="py-3 px-3 font-semibold text-ink whitespace-nowrap">Username</th>
                  <th className="py-3 px-3 font-semibold text-ink min-w-[200px] whitespace-nowrap">E-mail</th>
                  <th className="py-3 px-3 font-semibold text-ink whitespace-nowrap">Telefone</th>
                  <th className="py-3 px-3 font-semibold text-ink whitespace-nowrap">Perfil</th>
                  <th className="py-3 px-3 font-semibold text-ink whitespace-nowrap">Situação</th>
                  <th className="py-3 px-4 font-semibold text-ink text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {usersPagination.paginatedItems.map((user) => {
                  const isMenuOpen = openMenu?.user.id === user.id;
                  return (
                    <tr
                      key={user.id}
                      onClick={() => openDetailUser(user)}
                      className="hover:bg-app-bg transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-semibold text-ink min-w-[180px]">
                        <span>{user.name}</span>
                      </td>
                      <td className="py-3 px-3 font-mono text-ink whitespace-nowrap">{user.username}</td>
                      <td className="py-3 px-3 text-ink-muted min-w-[200px]">{user.email}</td>
                      <td className="py-3 px-3 font-mono text-ink-muted tabular-nums whitespace-nowrap">
                        {formatPhoneBr(user.phone) || '—'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${
                            user.role === 'lider'
                              ? 'bg-brand-secondary-soft text-brand-secondary border-brand-secondary-border'
                              : 'bg-app-bg text-ink border-line'
                          }`}
                        >
                          {user.role === 'lider' && <Crown className="w-3 h-3 shrink-0" />}
                          <span>{user.role === 'lider' ? 'Líder' : 'Membro'}</span>
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${
                              user.status === 'ativo'
                                ? 'bg-status-success-soft text-status-success border-status-success-border'
                                : 'bg-app-bg text-ink-muted border-line'
                            }`}
                          >
                            {user.status === 'ativo' ? (
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                            ) : (
                              <XCircle className="w-3 h-3 shrink-0" />
                            )}
                            <span>{user.status === 'ativo' ? 'Ativo' : 'Inativo'}</span>
                          </span>
                          {user.mustChangePassword && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-status-warning bg-status-warning-soft border border-status-warning-border px-1.5 py-0.5 rounded">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>1º acesso pendente</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div
                          className="inline-flex items-center justify-end"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            data-user-menu-trigger="true"
                            aria-haspopup="menu"
                            aria-expanded={isMenuOpen}
                            aria-label={`Ações para ${user.name}`}
                            onClick={(e) => handleToggleRowMenu(e, user)}
                            className={`p-1.5 rounded transition-colors ${
                              isMenuOpen
                                ? 'bg-app-bg text-ink'
                                : 'text-ink-muted hover:text-ink hover:bg-app-bg'
                            }`}
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {usersPagination.paginatedItems.length > 0 && (
            <div className="md:hidden p-3 space-y-3 bg-app-bg/50">
              {usersPagination.paginatedItems.map((user) => {
                const linkedPerson = people.find(
                  (p) => p.userId === user.id || (user.personId && p.id === user.personId)
                );
                const linkedFnNames = (linkedPerson?.functionIds || [])
                  .map((fid) => functions.find((f) => f.id === fid)?.name)
                  .filter((name): name is string => Boolean(name));
                const createdLabel = user.createdAt
                  ? formatDatePt(user.createdAt.slice(0, 10))
                  : '—';

                return (
                  <ExpandableCard
                    key={user.id}
                    ariaLabel={`Expandir usuário ${user.name}`}
                    header={
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ink leading-snug">
                              {user.name}
                            </p>
                            <p className="font-mono text-xs text-ink-muted mt-0.5 truncate">
                              @{user.username}
                            </p>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border shrink-0 ${
                              user.role === 'lider'
                                ? 'bg-brand-secondary-soft text-brand-secondary border-brand-secondary-border'
                                : 'bg-app-bg text-ink border-line'
                            }`}
                          >
                            {user.role === 'lider' && <Crown className="w-3 h-3 shrink-0" />}
                            <span>{user.role === 'lider' ? 'Líder' : 'Membro'}</span>
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold border ${
                              user.status === 'ativo'
                                ? 'bg-status-success-soft text-status-success border-status-success-border'
                                : 'bg-app-bg text-ink-muted border-line'
                            }`}
                          >
                            {user.status === 'ativo' ? (
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                            ) : (
                              <XCircle className="w-3 h-3 shrink-0" />
                            )}
                            <span>{user.status === 'ativo' ? 'Ativo' : 'Inativo'}</span>
                          </span>
                          {user.mustChangePassword && (
                            <span className="inline-flex items-center gap-1 font-semibold text-status-warning bg-status-warning-soft border border-status-warning-border px-1.5 py-0.5 rounded">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>1º acesso pendente</span>
                            </span>
                          )}
                        </div>
                      </div>
                    }
                  >
                    {/* Dados cadastrais */}
                    <div className="space-y-2 bg-app-bg border border-line rounded-lg p-2.5 text-ink">
                      <div className="flex items-center gap-2 min-w-0">
                        <Mail className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                        <span className="truncate">{user.email}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                        <span className="font-mono">{formatPhoneBr(user.phone) || '—'}</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-line/70 text-[11px] text-ink-muted">
                        <span>Cadastro: {createdLabel}</span>
                        <span>
                          {user.mustChangePassword
                            ? 'Troca de senha pendente'
                            : 'Senha pessoal ativa'}
                        </span>
                      </div>
                    </div>

                    {/* Vínculo de músico */}
                    <div className="p-2.5 bg-app-bg border border-line rounded-lg space-y-0.5">
                      <span className="text-[11px] text-ink-muted block">
                        Vínculo no ministério
                      </span>
                      <p className="font-medium text-ink">
                        {linkedPerson
                          ? linkedFnNames.length > 0
                            ? `${linkedPerson.name} · ${linkedFnNames.join(' · ')}`
                            : `${linkedPerson.name} (músico vinculado)`
                          : 'Sem cadastro de músico vinculado'}
                      </p>
                    </div>

                    {/* Ações */}
                    <div className="pt-2.5 border-t border-line/70 grid grid-cols-1 min-[320px]:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openDetailUser(user)}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-2 text-xs font-semibold text-brand-primary bg-brand-primary-soft hover:bg-brand-primary-border/40 border border-brand-primary-border rounded-lg transition-colors text-center leading-tight"
                      >
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        <span>Ver detalhes</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditUser(user)}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-2 text-xs font-medium text-ink bg-surface hover:bg-app-bg border border-line rounded-lg transition-colors text-center leading-tight"
                      >
                        <Edit2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Editar</span>
                      </button>

                      {currentUser?.id !== user.id && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                kind: user.status === 'ativo' ? 'inactivate' : 'activate',
                                user,
                              })
                            }
                            className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-2 text-xs font-medium border rounded-lg transition-colors text-center leading-tight ${
                              user.status === 'ativo'
                                ? 'text-status-warning bg-status-warning-soft hover:bg-status-warning-border/40 border-status-warning-border'
                                : 'text-status-success bg-status-success-soft hover:bg-status-success-border/40 border-status-success-border'
                            }`}
                          >
                            {user.status === 'ativo' ? (
                              <>
                                <UserX className="w-3.5 h-3.5 shrink-0" />
                                <span>Inativar</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>Ativar</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                kind: user.role === 'membro' ? 'promote' : 'demote',
                                user,
                              })
                            }
                            className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-2 text-xs font-medium border rounded-lg transition-colors text-center leading-tight ${
                              user.role === 'membro'
                                ? 'text-brand-secondary bg-brand-secondary-soft hover:bg-brand-secondary-border/40 border-brand-secondary-border'
                                : 'text-status-warning bg-status-warning-soft hover:bg-status-warning-border/40 border-status-warning-border'
                            }`}
                          >
                            {user.role === 'membro' ? (
                              <>
                                <PersonCrownIcon />
                                <span>Promover líder</span>
                              </>
                            ) : (
                              <>
                                <PersonDemoteIcon />
                                <span>Rebaixar membro</span>
                              </>
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </ExpandableCard>
                );
              })}
            </div>
          )}

          {filteredUsers.length === 0 && (
            <div className="p-10 text-center text-ink-muted">
              <UserCog className="w-8 h-8 mx-auto text-line mb-2" />
              <p className="text-sm font-semibold text-ink">Nenhum usuário encontrado</p>
              <p className="text-xs text-ink-muted mt-1">
                Ajuste os filtros ou cadastre um novo usuário para liberar acesso ao sistema.
              </p>
            </div>
          )}

          <PaginationBar
            totalItems={usersPagination.totalItems}
            startIndex={usersPagination.startIndex}
            endIndex={usersPagination.endIndex}
            currentPage={usersPagination.currentPage}
            totalPages={usersPagination.totalPages}
            pageSize={usersPagination.pageSize}
            singularLabel="usuário"
            pluralLabel="usuários"
            onPageChange={usersPagination.setPage}
            onPageSizeChange={usersPagination.changePageSize}
          />
        </div>

        {/* Fixed-position contextual row menu */}
        {openMenu && (
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: 'fixed',
              left: `${openMenu.left}px`,
              ...(openMenu.openUp
                ? { bottom: `${window.innerHeight - openMenu.top}px` }
                : { top: `${openMenu.top}px` }),
              width: '216px',
            }}
            className="z-50 bg-surface border border-line rounded-xl shadow-xl py-1.5 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => openDetailUser(openMenu.user)}
              className="w-full px-3.5 py-2 text-left text-ink hover:bg-app-bg hover:text-brand-primary flex items-center gap-2.5 transition-colors"
            >
              <Eye className="w-4 h-4 text-ink-muted" />
              <span>Ver detalhes</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => openEditUser(openMenu.user)}
              className="w-full px-3.5 py-2 text-left text-ink hover:bg-app-bg flex items-center gap-2.5 transition-colors"
            >
              <Edit2 className="w-4 h-4 text-ink-muted" />
              <span>Editar usuário</span>
            </button>

            {currentUser?.id !== openMenu.user.id && (
              <>
                <div className="my-1 border-t border-line/70" />

                {openMenu.user.status === 'ativo' ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const target = openMenu.user;
                      setOpenMenu(null);
                      setConfirmAction({ kind: 'inactivate', user: target });
                    }}
                    className="w-full px-3.5 py-2 text-left text-status-warning hover:bg-status-warning-soft flex items-center gap-2.5 transition-colors"
                  >
                    <UserX className="w-4 h-4 text-status-warning" />
                    <span>Inativar usuário</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const target = openMenu.user;
                      setOpenMenu(null);
                      setConfirmAction({ kind: 'activate', user: target });
                    }}
                    className="w-full px-3.5 py-2 text-left text-status-success hover:bg-status-success-soft flex items-center gap-2.5 transition-colors"
                  >
                    <UserCheck className="w-4 h-4 text-status-success" />
                    <span>Ativar usuário</span>
                  </button>
                )}

                {openMenu.user.role === 'membro' ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const target = openMenu.user;
                      setOpenMenu(null);
                      setConfirmAction({ kind: 'promote', user: target });
                    }}
                    className="w-full px-3.5 py-2 text-left text-brand-secondary hover:bg-brand-secondary-soft flex items-center gap-2.5 transition-colors"
                  >
                    <PersonCrownIcon />
                    <span>Promover a líder</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const target = openMenu.user;
                      setOpenMenu(null);
                      setConfirmAction({ kind: 'demote', user: target });
                    }}
                    className="w-full px-3.5 py-2 text-left text-status-warning hover:bg-status-warning-soft flex items-center gap-2.5 transition-colors"
                  >
                    <PersonDemoteIcon />
                    <span>Rebaixar para membro</span>
                  </button>
                )}
              </>
            )}
          </div>
        )}

        <ConfirmDeleteModal
          isOpen={confirmModalProps.isOpen}
          title={confirmModalProps.title}
          itemLabel={confirmAction?.user.name}
          message={confirmModalProps.message}
          confirmLabel={confirmModalProps.confirmLabel}
          confirmVariant={confirmModalProps.confirmVariant}
          onCancel={() => setConfirmAction(null)}
          onConfirm={handleConfirmAction}
        />
      </div>
    );
  }

  if (viewMode === 'create' || viewMode === 'edit') {
    return (
      <div className="max-w-2xl mx-auto w-full space-y-5">
        <button
          type="button"
          onClick={() => setViewMode('list')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-brand-primary transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Voltar</span>
        </button>

        <div className="bg-surface border border-line rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-ink">
              {viewMode === 'edit' ? `Editar usuário · ${formName}` : 'Cadastrar novo usuário'}
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              {viewMode === 'edit'
                ? 'Atualize os dados cadastrais de acesso do integrante.'
                : 'Informe os dados básicos para criar o acesso de membro no sistema.'}
            </p>
          </div>

          {viewMode === 'create' && (
            <div className="p-3.5 bg-brand-primary-soft border border-brand-primary-border rounded-lg text-xs text-ink flex items-start gap-2.5">
              <Info className="w-4 h-4 text-brand-primary shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                A senha inicial padrão será gerada automaticamente como{' '}
                <strong className="font-mono">123456</strong>. No primeiro acesso ao sistema, o
                usuário será direcionado obrigatoriamente para definir uma nova senha pessoal.
              </p>
            </div>
          )}

          <form onSubmit={handleSaveUser} className="space-y-4 text-xs">
            <div>
              <label className="block font-medium text-ink mb-1">Nome completo *</label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => {
                  setFormName(e.target.value);
                  setFormError(null);
                }}
                placeholder="Ex: Ana Paula Costa"
                className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
              />
            </div>

            <div>
              <label className="block font-medium text-ink mb-1">Username *</label>
              <input
                type="text"
                required
                value={formUsername}
                onChange={(e) => {
                  setFormUsername(e.target.value);
                  setFormError(null);
                }}
                placeholder="ana.costa"
                className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink font-mono"
              />
            </div>

            <div>
              <label className="block font-medium text-ink mb-1">E-mail *</label>
              <input
                type="email"
                required
                value={formEmail}
                onChange={(e) => {
                  setFormEmail(e.target.value);
                  setFormError(null);
                }}
                placeholder="ana@igreja.org.br"
                className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
              />
            </div>

            <div>
              <label className="block font-medium text-ink mb-1">Telefone *</label>
              <input
                type="tel"
                inputMode="tel"
                required
                maxLength={15}
                value={formPhone}
                onChange={(e) => {
                  setFormPhone((prev) => handlePhoneMaskChange(e.target.value, prev));
                  setFormError(null);
                }}
                placeholder="(11) 98765-4321"
                className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink font-mono"
              />
            </div>

            {formError && (
              <div className="p-3 bg-status-error-soft border border-status-error-border rounded-lg text-status-error flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-status-error shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-line/70">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="px-4 py-2 text-xs font-medium text-ink-muted hover:text-ink hover:bg-app-bg rounded-lg transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 rounded-lg shadow-xs transition-colors"
              >
                {submitting
                  ? 'Salvando...'
                  : viewMode === 'edit'
                  ? 'Salvar alterações'
                  : 'Cadastrar usuário'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (viewMode === 'detail' && detailUser) {
    const linkedPerson = people.find(
      (p) => p.userId === detailUser.id || (detailUser.personId && p.id === detailUser.personId)
    );
    const linkedFnNames = (linkedPerson?.functionIds || [])
      .map((fid) => functions.find((f) => f.id === fid)?.name)
      .filter(Boolean);

    return (
      <div className="max-w-3xl mx-auto w-full space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-brand-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar para listagem de usuários</span>
          </button>

          <button
            type="button"
            onClick={() => openEditUser(detailUser)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg transition-colors"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Editar usuário</span>
          </button>
        </div>

        <div className="bg-surface border border-line rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-line/70">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-brand-primary text-white flex items-center justify-center font-bold text-base font-mono shrink-0">
                {detailUser.name
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((n) => n[0]?.toUpperCase())
                  .join('')}
              </div>
              <div>
                <h2 className="text-lg font-bold text-ink">{detailUser.name}</h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted mt-1">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold border ${
                      detailUser.role === 'lider'
                        ? 'bg-brand-secondary-soft text-brand-secondary border-brand-secondary-border'
                        : 'bg-app-bg text-ink border-line'
                    }`}
                  >
                    {detailUser.role === 'lider' && <Crown className="w-3 h-3 shrink-0" />}
                    <span>{detailUser.role === 'lider' ? 'Líder' : 'Membro'}</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold border ${
                      detailUser.status === 'ativo'
                        ? 'bg-status-success-soft text-status-success border-status-success-border'
                        : 'bg-app-bg text-ink-muted border-line'
                    }`}
                  >
                    {detailUser.status === 'ativo' ? (
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                    ) : (
                      <XCircle className="w-3 h-3 shrink-0" />
                    )}
                    <span>{detailUser.status === 'ativo' ? 'Ativo' : 'Inativo'}</span>
                  </span>
                </div>
              </div>
            </div>

            {currentUser?.id !== detailUser.id && (
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                {detailUser.role === 'membro' ? (
                  <button
                    type="button"
                    onClick={() => setConfirmAction({ kind: 'promote', user: detailUser })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-brand-secondary-border bg-brand-secondary-soft text-brand-secondary hover:bg-brand-secondary-border/40 transition-colors"
                  >
                    <PersonCrownIcon />
                    <span>Promover a líder</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmAction({ kind: 'demote', user: detailUser })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-status-warning-border bg-status-warning-soft text-status-warning hover:bg-status-warning-border/40 transition-colors"
                  >
                    <PersonDemoteIcon />
                    <span>Rebaixar para membro</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setConfirmAction({
                      kind: detailUser.status === 'ativo' ? 'inactivate' : 'activate',
                      user: detailUser,
                    })
                  }
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                    detailUser.status === 'ativo'
                      ? 'text-status-warning bg-status-warning-soft border-status-warning-border hover:bg-status-warning-border/40'
                      : 'text-status-success bg-status-success-soft border-status-success-border hover:bg-status-success-border/40'
                  }`}
                >
                  {detailUser.status === 'ativo' ? 'Inativar usuário' : 'Ativar usuário'}
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 bg-app-bg border border-line rounded-lg space-y-1">
              <span className="text-ink-muted flex items-center gap-1.5">
                <UserIcon className="w-3.5 h-3.5 text-brand-primary" />
                Username
              </span>
              <p className="font-mono font-semibold text-ink">{detailUser.username}</p>
            </div>

            <div className="p-3.5 bg-app-bg border border-line rounded-lg space-y-1">
              <span className="text-ink-muted flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-brand-primary" />
                E-mail
              </span>
              <p className="font-semibold text-ink">{detailUser.email}</p>
            </div>

            <div className="p-3.5 bg-app-bg border border-line rounded-lg space-y-1">
              <span className="text-ink-muted flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-brand-primary" />
                Telefone
              </span>
              <p className="font-mono font-semibold text-ink">
                {formatPhoneBr(detailUser.phone) || 'Não informado'}
              </p>
            </div>

            <div className="p-3.5 bg-app-bg border border-line rounded-lg space-y-1">
              <span className="text-ink-muted flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-brand-secondary" />
                Perfil de acesso
              </span>
              <p className="font-semibold text-ink">
                {detailUser.role === 'lider' ? 'Líder (acesso administrativo)' : 'Membro'}
              </p>
            </div>

            <div className="p-3.5 bg-app-bg border border-line rounded-lg space-y-1 sm:col-span-2">
              <span className="text-ink-muted">Vínculo de músico e funções no ministério</span>
              <p className="font-semibold text-ink">
                {linkedPerson
                  ? linkedFnNames.length > 0
                    ? `${linkedFnNames.join(' · ')} (${
                        detailUser.status === 'ativo' ? 'Usuário ativo' : 'Usuário inativo'
                      })`
                    : `Músico vinculado (${
                        detailUser.status === 'ativo' ? 'Usuário ativo' : 'Usuário inativo'
                      })`
                  : 'Sem cadastro de músico vinculado'}
              </p>
            </div>
          </div>
        </div>

        <ConfirmDeleteModal
          isOpen={confirmModalProps.isOpen}
          title={confirmModalProps.title}
          itemLabel={confirmAction?.user.name}
          message={confirmModalProps.message}
          confirmLabel={confirmModalProps.confirmLabel}
          confirmVariant={confirmModalProps.confirmVariant}
          onCancel={() => setConfirmAction(null)}
          onConfirm={handleConfirmAction}
        />
      </div>
    );
  }

  return null;
};
