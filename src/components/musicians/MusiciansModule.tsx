import React, { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  Search,
  Phone,
  Mail,
  Edit2,
  Trash2,
  ArrowLeft,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Layers,
  Plus,
  Eye,
  Check,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useMinistry } from '../../context/MinistryContext';
import {
  Person,
  MinistryFunction,
  FunctionCategory,
  FUNCTION_CATEGORIES,
  Unavailability,
} from '../../types';
import { formatDatePt, getMonthNamePt, getTodayDateStr } from '../../utils/musicUtils';
import { formatPhoneBr, normalizePhoneDigits } from '../../utils/phoneUtils';
import { ConfirmDeleteModal } from '../common/ConfirmDeleteModal';
import { PaginationBar, usePagination } from '../common/PaginationBar';
import { ExpandableCard } from '../common/ExpandableCard';

export type MusicosSubmenu = 'pessoas' | 'disponibilidade' | 'funcoes';

type PersonViewMode = 'list' | 'create' | 'edit' | 'detail';

type DeleteTarget =
  | { kind: 'person'; person: Person }
  | { kind: 'function'; fn: MinistryFunction }
  | { kind: 'unavailability'; item: Unavailability };

interface MusiciansModuleProps {
  activeSection: MusicosSubmenu;
  openCreatePersonTrigger?: boolean;
  onResetCreatePersonTrigger?: () => void;
}

export const MusiciansModule: React.FC<MusiciansModuleProps> = ({
  activeSection,
  openCreatePersonTrigger,
  onResetCreatePersonTrigger,
}) => {
  const {
    isLeader,
    linkedPerson: memberLinkedPerson,
    users,
    people,
    addPerson,
    updatePerson,
    deletePerson,
    functions,
    addFunction,
    updateFunction,
    deleteFunction,
    addUnavailability,
    updateUnavailability,
    deleteUnavailability,
    getPersonUnavailabilityOnDate,
    getPersonUnavailabilities,
  } = useMinistry();

  const currentSubmenu = activeSection;

  const todayStr = getTodayDateStr();

  const activeUserIds = new Set(users.filter((u) => u.status === 'ativo').map((u) => u.id));
  const activeLinkedPeople = isLeader
    ? people.filter((p) => Boolean(p.userId && activeUserIds.has(p.userId)))
    : memberLinkedPerson
    ? [memberLinkedPerson]
    : [];

  // Músicos view state
  const [personView, setPersonView] = useState<PersonViewMode>('list');
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [functionFilter, setFunctionFilter] = useState<string>('todos');

  // Musician Form state (linked to existing UserAccount + multi-select function rectangles)
  const [formUserId, setFormUserId] = useState('');
  const [formFunctionIds, setFormFunctionIds] = useState<string[]>([]);
  const [formNotes, setFormNotes] = useState('');
  const [personFormError, setPersonFormError] = useState<string | null>(null);
  const [personSubmitting, setPersonSubmitting] = useState(false);

  // Indisponibilidade state
  const now = new Date();
  const [calPersonId, setCalPersonId] = useState<string>(activeLinkedPeople[0]?.id || '');
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [unavailModalOpen, setUnavailModalOpen] = useState(false);
  const [editingUnavail, setEditingUnavail] = useState<Unavailability | null>(null);
  const [unavailType, setUnavailType] = useState<'dia_unico' | 'periodo'>('dia_unico');
  const [unavailStart, setUnavailStart] = useState(todayStr);
  const [unavailEnd, setUnavailEnd] = useState(todayStr);
  const [unavailReason, setUnavailReason] = useState('');
  const [unavailError, setUnavailError] = useState<string | null>(null);

  // Funções state
  const [funcModalOpen, setFuncModalOpen] = useState(false);
  const [editingFunc, setEditingFunc] = useState<MinistryFunction | null>(null);
  const [funcName, setFuncName] = useState('');
  const [funcCategory, setFuncCategory] = useState<FunctionCategory>('Voz');
  const [funcDesc, setFuncDesc] = useState('');

  // Unified Delete Confirmation state
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (openCreatePersonTrigger) {
      openPersonCreate();
      onResetCreatePersonTrigger?.();
    }
  }, [openCreatePersonTrigger]);

  useEffect(() => {
    if (activeSection !== 'pessoas') {
      setPersonView('list');
    }
  }, [activeSection]);

  useEffect(() => {
    if (!isLeader) {
      setCalPersonId(memberLinkedPerson?.id || '');
    } else if (
      (!calPersonId || !activeLinkedPeople.some((p) => p.id === calPersonId)) &&
      activeLinkedPeople.length > 0
    ) {
      setCalPersonId(activeLinkedPeople[0].id);
    } else if (activeLinkedPeople.length === 0) {
      setCalPersonId('');
    }
  }, [isLeader, memberLinkedPerson?.id, users, people, calPersonId]);

  useEffect(() => {
    if (functionFilter !== 'todos' && !functions.some((f) => f.id === functionFilter)) {
      setFunctionFilter('todos');
    }
  }, [functions, functionFilter]);

  const openPersonCreate = () => {
    setSelectedPersonId(null);
    setFormUserId('');
    setFormFunctionIds([]);
    setFormNotes('');
    setPersonFormError(null);
    setPersonView('create');
  };

  const openPersonEdit = (person: Person) => {
    setSelectedPersonId(person.id);
    setFormUserId(person.userId || '');
    setFormFunctionIds([...person.functionIds]);
    setFormNotes(person.notes || '');
    setPersonFormError(null);
    setPersonView('edit');
  };

  const openPersonDetail = (personId: string) => {
    setSelectedPersonId(personId);
    setPersonView('detail');
  };

  const toggleFormFunction = (fnId: string) => {
    setFormFunctionIds((prev) =>
      prev.includes(fnId) ? prev.filter((id) => id !== fnId) : [...prev, fnId]
    );
    setPersonFormError(null);
  };

  const handleSavePerson = async (e: React.FormEvent) => {
    e.preventDefault();
    setPersonFormError(null);

    const uniqueFnIds = Array.from(new Set(formFunctionIds.filter(Boolean)));
    if (personView === 'create' && !formUserId) {
      setPersonFormError('Selecione um usuário cadastrado para vincular ao músico.');
      return;
    }
    if (uniqueFnIds.length === 0) {
      setPersonFormError('Selecione ao menos uma função para o músico.');
      return;
    }

    setPersonSubmitting(true);
    const res =
      personView === 'edit' && selectedPersonId
        ? await updatePerson(selectedPersonId, {
            userId: formUserId || undefined,
            functionIds: uniqueFnIds,
            notes: formNotes.trim() || undefined,
          })
        : await addPerson({
            userId: formUserId,
            functionIds: uniqueFnIds,
            notes: formNotes.trim() || undefined,
          });
    setPersonSubmitting(false);

    if (!res.ok) {
      setPersonFormError(res.error || 'Não foi possível salvar o cadastro do músico.');
      return;
    }

    if (res.id) {
      setSelectedPersonId(res.id);
    }
    setPersonView('detail');
  };

  // Unavailability handlers
  const getDefaultFutureDateInCal = () => {
    const candidate = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-01`;
    return candidate >= todayStr ? candidate : todayStr;
  };

  const openUnavailModalForDate = (dateStr: string) => {
    const validDate = dateStr >= todayStr ? dateStr : todayStr;
    setEditingUnavail(null);
    setUnavailType('dia_unico');
    setUnavailStart(validDate);
    setUnavailEnd(validDate);
    setUnavailReason('');
    setUnavailError(null);
    setUnavailModalOpen(true);
  };

  const openUnavailEdit = (item: Unavailability) => {
    setEditingUnavail(item);
    setUnavailType(item.type);
    setUnavailStart(item.startDate);
    setUnavailEnd(item.endDate);
    setUnavailReason(item.reason || '');
    setUnavailError(null);
    setUnavailModalOpen(true);
  };

  const handleSaveUnavail = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPersonId = isLeader ? calPersonId : memberLinkedPerson?.id || calPersonId;
    if (!targetPersonId || !unavailStart) return;

    const finalEnd = unavailType === 'dia_unico' ? unavailStart : unavailEnd;

    if (unavailStart < todayStr || finalEnd < todayStr) {
      setUnavailError('Não é possível cadastrar ou alterar indisponibilidade para datas que já passaram.');
      return;
    }

    if (finalEnd < unavailStart) {
      setUnavailError('A data final não pode ser anterior à data inicial.');
      return;
    }

    const payload = {
      personId: targetPersonId,
      type: unavailType,
      startDate: unavailStart,
      endDate: finalEnd,
      reason: unavailReason.trim() || undefined,
    };

    const result = editingUnavail
      ? await updateUnavailability(editingUnavail.id, payload)
      : await addUnavailability(payload);

    if (!result.ok) {
      setUnavailError(result.error || 'Não foi possível salvar a indisponibilidade.');
      return;
    }

    setUnavailError(null);
    setUnavailModalOpen(false);
  };

  // Function modal handlers
  const openFuncModal = (fn?: MinistryFunction) => {
    if (fn) {
      setEditingFunc(fn);
      setFuncName(fn.name);
      setFuncCategory(fn.category);
      setFuncDesc(fn.description || '');
    } else {
      setEditingFunc(null);
      setFuncName('');
      setFuncCategory('Voz');
      setFuncDesc('');
    }
    setFuncModalOpen(true);
  };

  const handleSaveFunc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!funcName.trim()) return;
    const res = editingFunc
      ? await updateFunction(editingFunc.id, {
          name: funcName.trim(),
          category: funcCategory,
          description: funcDesc.trim() || undefined,
        })
      : await addFunction({
          name: funcName.trim(),
          category: funcCategory,
          description: funcDesc.trim() || undefined,
        });
    if (res.ok) {
      setFuncModalOpen(false);
    }
  };

  // Calendar navigation
  const handlePrevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      if (deleteTarget.kind === 'person') {
        await deletePerson(deleteTarget.person.id);
        if (selectedPersonId === deleteTarget.person.id) {
          setSelectedPersonId(null);
          setPersonView('list');
        }
      } else if (deleteTarget.kind === 'function') {
        await deleteFunction(deleteTarget.fn.id);
      } else if (deleteTarget.kind === 'unavailability') {
        await deleteUnavailability(deleteTarget.item.id);
        if (editingUnavail?.id === deleteTarget.item.id) {
          setUnavailModalOpen(false);
          setEditingUnavail(null);
        }
      }
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const getDeleteItemLabel = (): string | undefined => {
    if (!deleteTarget) return undefined;
    if (deleteTarget.kind === 'person') return deleteTarget.person.name;
    if (deleteTarget.kind === 'function') return `Função: ${deleteTarget.fn.name}`;
    const u = deleteTarget.item;
    return u.type === 'dia_unico'
      ? `Indisponibilidade em ${formatDatePt(u.startDate)}`
      : `Indisponibilidade de ${formatDatePt(u.startDate)} até ${formatDatePt(u.endDate)}`;
  };

  const filteredPeople = activeLinkedPeople.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = normalizePhoneDigits(searchQuery);
    const formattedPhone = formatPhoneBr(p.phone).toLowerCase();
    const rawDigits = normalizePhoneDigits(p.phone);
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      formattedPhone.includes(q) ||
      (qDigits.length > 0 && rawDigits.includes(qDigits));
    const matchesFunc = functionFilter === 'todos' || p.functionIds.includes(functionFilter);
    return matchesSearch && matchesFunc;
  });

  const peoplePagination = usePagination(filteredPeople, 5);
  const functionsPagination = usePagination(functions, 5);

  const detailPerson = activeLinkedPeople.find((p) => p.id === selectedPersonId);
  const selectedCalPerson = activeLinkedPeople.find((p) => p.id === calPersonId);
  const calPersonUnavailabilities = calPersonId ? getPersonUnavailabilities(calPersonId) : [];

  const daysInCalMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const firstCalDayOfWeek = new Date(calYear, calMonth, 1).getDay();

  return (
    <div className="space-y-6">
      {/* Direct Page Headers */}
      {!(currentSubmenu === 'pessoas' && personView !== 'list') && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <h1 className="text-base font-bold text-ink">
              {currentSubmenu === 'pessoas'
                ? 'Músicos'
                : currentSubmenu === 'disponibilidade'
                ? 'Indisponibilidade'
                : 'Funções'}
            </h1>
            <p className="text-xs text-ink-muted mt-0.5">
              {currentSubmenu === 'pessoas'
                ? 'Músicos cadastrados no ministério de louvor e suas respectivas funções.'
                : currentSubmenu === 'disponibilidade'
                ? isLeader
                  ? 'Registre os dias ou períodos em que cada músico não poderá participar das escalas.'
                  : 'Registre os dias ou períodos em que você não poderá participar das escalas.'
                : 'Atividades e papéis desempenhados pelos integrantes no ministério de louvor.'}
            </p>
          </div>

          {currentSubmenu === 'pessoas' && (
            <button
              type="button"
              onClick={openPersonCreate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg shadow-xs transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Novo músico</span>
            </button>
          )}

          {currentSubmenu === 'disponibilidade' && (
            <button
              type="button"
              onClick={() => openUnavailModalForDate(getDefaultFutureDateInCal())}
              disabled={!calPersonId}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-40 rounded-lg shadow-xs transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Registrar indisponibilidade</span>
            </button>
          )}

          {currentSubmenu === 'funcoes' && (
            <button
              type="button"
              onClick={() => openFuncModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg shadow-xs transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova função</span>
            </button>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUBMENU 1: MÚSICOS (Listagem, Cadastro, Detalhes, Edição)             */}
      {/* ===================================================================== */}
      {currentSubmenu === 'pessoas' && personView === 'list' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Pesquisar músico por nome ou telefone..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  peoplePagination.resetPage();
                }}
                className="w-full pl-9 pr-4 py-2 text-xs bg-surface border border-line rounded-lg text-ink"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={functionFilter}
                onChange={(e) => {
                  setFunctionFilter(e.target.value);
                  peoplePagination.resetPage();
                }}
                className="text-xs bg-surface border border-line rounded-lg px-3 py-2 text-ink"
              >
                <option value="todos">Todas as funções</option>
                {functions.map((fn) => (
                  <option key={fn.id} value={fn.id}>
                    {fn.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Musicians List (Desktop Table + Mobile Expandable Cards) */}
          <div className="bg-surface border border-line rounded-xl overflow-hidden">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line bg-app-bg">
                    <th className="py-3 px-4 font-semibold text-ink min-w-[180px] whitespace-nowrap">Nome</th>
                    <th className="py-3 px-3 font-semibold text-ink min-w-[220px] whitespace-nowrap">Funções</th>
                    <th className="py-3 px-3 font-semibold text-ink whitespace-nowrap">Contato</th>
                    <th className="py-3 px-4 font-semibold text-ink text-right whitespace-nowrap">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {peoplePagination.paginatedItems.map((person) => {
                    const personFuncNames = person.functionIds
                      .map((id) => functions.find((f) => f.id === id)?.name)
                      .filter(Boolean)
                      .join(', ');
                    const formattedPhone = formatPhoneBr(person.phone);

                    return (
                      <tr
                        key={person.id}
                        onClick={() => openPersonDetail(person.id)}
                        className="hover:bg-app-bg transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 font-semibold text-ink min-w-[180px]">
                          {person.name}
                        </td>
                        <td className="py-3 px-3 text-ink-muted min-w-[220px]">
                          {personFuncNames || <span className="text-ink-muted">—</span>}
                        </td>
                        <td className="py-3 px-3 text-ink-muted font-mono tabular-nums whitespace-nowrap">
                          {formattedPhone || '—'}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div
                            className="flex items-center justify-end gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => openPersonDetail(person.id)}
                              className="p-1.5 text-ink-muted hover:text-brand-primary hover:bg-brand-primary-soft rounded transition-colors"
                              title="Ver detalhes"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openPersonEdit(person)}
                              className="p-1.5 text-ink-muted hover:text-ink hover:bg-app-bg rounded transition-colors"
                              title="Editar músico"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ kind: 'person', person })}
                              className="p-1.5 text-ink-muted hover:text-status-error hover:bg-status-error-soft rounded transition-colors"
                              title="Excluir"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {peoplePagination.paginatedItems.length > 0 && (
              <div className="md:hidden p-3 space-y-3 bg-app-bg/50">
                {peoplePagination.paginatedItems.map((person) => {
                  const personFuncList = person.functionIds
                    .map((id) => functions.find((f) => f.id === id)?.name)
                    .filter((name): name is string => Boolean(name));
                  const formattedPhone = formatPhoneBr(person.phone);
                  const personUnavailabilities = getPersonUnavailabilities(person.id);

                  return (
                    <ExpandableCard
                      key={person.id}
                      ariaLabel={`Expandir músico ${person.name}`}
                      header={
                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-semibold text-ink leading-snug">
                              {person.name}
                            </p>
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-status-success bg-status-success-soft border border-status-success-border px-2 py-0.5 rounded shrink-0">
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                              <span>Ativo</span>
                            </span>
                          </div>
                          <p className="text-xs text-ink-muted truncate">
                            {personFuncList.length > 0
                              ? personFuncList.join(' · ')
                              : 'Sem função definida'}
                          </p>
                        </div>
                      }
                    >
                      {/* Contato & Funções */}
                      <div className="space-y-2 bg-app-bg border border-line rounded-lg p-2.5 text-ink">
                        <div className="flex items-center gap-2">
                          <Phone className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                          <span className="font-mono">{formattedPhone || 'Não informado'}</span>
                        </div>
                        <div className="flex items-center gap-2 min-w-0">
                          <Mail className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                          <span className="truncate">{person.email || 'Não informado'}</span>
                        </div>
                        <div className="pt-1 border-t border-line/70">
                          <span className="text-[11px] text-ink-muted block">Funções no ministério</span>
                          <span className="font-medium text-ink">
                            {personFuncList.length > 0
                              ? personFuncList.join(' · ')
                              : 'Nenhuma função associada'}
                          </span>
                        </div>
                      </div>

                      {person.notes && (
                        <div className="p-2.5 bg-app-bg border border-line rounded-lg text-ink leading-relaxed">
                          <strong className="text-ink">Observações:</strong> {person.notes}
                        </div>
                      )}

                      {/* Indisponibilidades */}
                      <div className="pt-2 border-t border-line/70 space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted flex items-center gap-1.5">
                          <CalendarOff className="w-3.5 h-3.5 text-brand-primary" />
                          <span>Indisponibilidades registradas ({personUnavailabilities.length})</span>
                        </p>
                        {personUnavailabilities.length > 0 ? (
                          <div className="space-y-1 bg-app-bg border border-line rounded-lg p-2.5">
                            {personUnavailabilities.map((u) => (
                              <div key={u.id} className="flex items-start justify-between gap-2">
                                <span className="font-mono font-semibold text-ink">
                                  {u.type === 'dia_unico'
                                    ? formatDatePt(u.startDate)
                                    : `${formatDatePt(u.startDate)} até ${formatDatePt(u.endDate)}`}
                                </span>
                                <span className="text-ink-muted text-right truncate">
                                  {u.reason || 'Sem motivo'}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-ink-muted">Nenhuma indisponibilidade registrada.</p>
                        )}
                      </div>

                      {/* Ações */}
                      <div className="pt-2.5 border-t border-line/70 grid grid-cols-1 min-[320px]:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => openPersonDetail(person.id)}
                          className="min-[320px]:col-span-2 inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-2 text-xs font-semibold text-brand-primary bg-brand-primary-soft hover:bg-brand-primary-border/40 border border-brand-primary-border rounded-lg transition-colors text-center leading-tight"
                        >
                          <Eye className="w-3.5 h-3.5 shrink-0" />
                          <span>Ver detalhes</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openPersonEdit(person)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-2 text-xs font-medium text-ink bg-surface hover:bg-app-bg border border-line rounded-lg transition-colors text-center leading-tight"
                        >
                          <Edit2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ kind: 'person', person })}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-2 text-xs font-medium text-status-error bg-status-error-soft hover:bg-status-error-border/40 border border-status-error-border rounded-lg transition-colors text-center leading-tight"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Excluir</span>
                        </button>
                      </div>
                    </ExpandableCard>
                  );
                })}
              </div>
            )}

            {filteredPeople.length === 0 && (
              <div className="p-10 text-center text-ink-muted">
                <Users className="w-8 h-8 mx-auto text-line mb-2" />
                <p className="text-sm font-semibold text-ink">Nenhum músico encontrado</p>
                <p className="text-xs text-ink-muted mt-1">
                  Ajuste os filtros ou vincule um usuário ativo como músico.
                </p>
              </div>
            )}

            <PaginationBar
              totalItems={peoplePagination.totalItems}
              startIndex={peoplePagination.startIndex}
              endIndex={peoplePagination.endIndex}
              currentPage={peoplePagination.currentPage}
              totalPages={peoplePagination.totalPages}
              pageSize={peoplePagination.pageSize}
              singularLabel="músico"
              pluralLabel="músicos"
              onPageChange={peoplePagination.setPage}
              onPageSizeChange={peoplePagination.changePageSize}
            />
          </div>
        </div>
      )}

      {/* CADASTRO / EDIÇÃO DE MÚSICO */}
      {currentSubmenu === 'pessoas' && (personView === 'create' || personView === 'edit') && (() => {
        const linkedUserIdsByOthers = new Set(
          people
            .filter((p) => p.userId && p.id !== selectedPersonId)
            .map((p) => p.userId!)
        );
        const availableUsersForSelect = users.filter(
          (u) => !linkedUserIdsByOthers.has(u.id) && (u.status === 'ativo' || u.id === formUserId)
        );
        const editingTarget = personView === 'edit' ? people.find((p) => p.id === selectedPersonId) : undefined;

        return (
          <div className="max-w-3xl mx-auto w-full space-y-5">
            <button
              type="button"
              onClick={() => setPersonView('list')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-brand-primary transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar</span>
            </button>

            <div className="bg-surface border border-line rounded-xl p-6">
              <h2 className="text-base font-bold text-ink">
                {personView === 'edit' && editingTarget
                  ? `Editar músico · ${editingTarget.name}`
                  : 'Cadastrar novo músico'}
              </h2>
              <p className="text-xs text-ink-muted mt-0.5 mb-5">
                Vincule um usuário ativo cadastrado no sistema e selecione as funções que ele desempenha no ministério.
              </p>

              <form onSubmit={handleSavePerson} className="space-y-5 text-xs">
                {/* Primeiro campo: Usuário */}
                <div>
                  <label className="block font-semibold text-ink mb-1.5">Usuário *</label>
                  <select
                    required={personView === 'create'}
                    value={formUserId}
                    onChange={(e) => {
                      setFormUserId(e.target.value);
                      setPersonFormError(null);
                    }}
                    className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                  >
                    <option value="">
                      {personView === 'edit' && editingTarget && !editingTarget.userId
                        ? `Sem usuário vinculado (${editingTarget.name}) — selecione para vincular`
                        : availableUsersForSelect.length > 0
                        ? 'Selecione um usuário cadastrado...'
                        : 'Nenhum usuário ativo disponível para vínculo'}
                    </option>
                    {availableUsersForSelect.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} (@{u.username} · {u.email})
                      </option>
                    ))}
                  </select>

                  {personView === 'create' && availableUsersForSelect.length === 0 && (
                    <p className="mt-2 p-2.5 bg-status-warning-soft border border-status-warning-border rounded-lg text-status-warning">
                      Todos os usuários ativos já possuem vínculo de músico ou ainda não há usuários ativos disponíveis. Cadastre ou ative um usuário no menu <strong>Usuários</strong> para associá-lo aqui.
                    </p>
                  )}
                </div>

                {/* Segundo campo: Funções (seleção múltipla em retângulos) */}
                <div className="pt-2 border-t border-line/70 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="block font-semibold text-ink">Funções *</label>
                    <span className="text-[11px] text-ink-muted font-mono">
                      {formFunctionIds.length} selecionada{formFunctionIds.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  {functions.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {functions.map((fn) => {
                        const selected = formFunctionIds.includes(fn.id);
                        return (
                          <button
                            key={fn.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => toggleFormFunction(fn.id)}
                            className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border text-left transition-colors ${
                              selected
                                ? 'bg-brand-secondary-soft border-brand-secondary text-ink font-semibold shadow-2xs'
                                : 'bg-surface border-line text-ink hover:bg-app-bg hover:border-brand-primary'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate leading-tight">{fn.name}</p>
                              <p className={`text-[10px] mt-0.5 ${selected ? 'text-brand-secondary' : 'text-ink-muted'}`}>
                                {fn.category}
                              </p>
                            </div>
                            {selected && <Check className="w-3.5 h-3.5 text-brand-secondary shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-ink-muted">
                      Nenhuma função cadastrada. Cadastre funções no menu Funções.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-medium text-ink mb-1">Observações</label>
                  <textarea
                    rows={3}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Informações adicionais sobre o músico no ministério..."
                    className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                  />
                </div>

                {personFormError && (
                  <div className="p-3 bg-status-error-soft border border-status-error-border rounded-lg text-status-error flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-status-error shrink-0" />
                    <span>{personFormError}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-line/70">
                  <button
                    type="button"
                    onClick={() => setPersonView('list')}
                    className="px-4 py-2 text-xs font-medium text-ink-muted hover:text-ink hover:bg-app-bg rounded-lg transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={
                      personSubmitting ||
                      (personView === 'create' && availableUsersForSelect.length === 0)
                    }
                    className="px-5 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 rounded-lg shadow-xs transition-colors"
                  >
                    {personSubmitting
                      ? 'Salvando...'
                      : personView === 'edit'
                      ? 'Salvar alterações'
                      : 'Cadastrar músico'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* DETALHES DO MÚSICO */}
      {currentSubmenu === 'pessoas' && personView === 'detail' && detailPerson && (
        <div className="max-w-4xl mx-auto w-full space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setPersonView('list')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-brand-primary transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar para listagem de músicos</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openPersonEdit(detailPerson)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Editar músico</span>
              </button>
            </div>
          </div>

          <div className="bg-surface border border-line rounded-xl p-6 space-y-6">
            {/* Top summary */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-line/70">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-brand-primary text-white flex items-center justify-center font-bold text-base font-mono shrink-0">
                  {detailPerson.name
                    .split(' ')
                    .slice(0, 2)
                    .map((n) => n[0])
                    .join('')}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-ink">{detailPerson.name}</h2>
                  <p className="text-xs text-ink-muted mt-0.5">
                    {detailPerson.functionIds
                      .map((id) => functions.find((f) => f.id === id)?.name)
                      .filter(Boolean)
                      .join(' · ') || 'Integrante'}
                  </p>
                </div>
              </div>
            </div>

            {/* Info Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div className="space-y-4">
                <h3 className="font-bold text-ink">Informações de contato</h3>
                <div className="space-y-2 text-ink-muted">
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                    <span className="font-mono text-ink">
                      {formatPhoneBr(detailPerson.phone) || 'Não informado'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                    <span className="text-ink">{detailPerson.email || 'Não informado'}</span>
                  </div>
                </div>

                <div className="pt-2">
                  <h3 className="font-bold text-ink mb-2">Funções</h3>
                  {detailPerson.functionIds.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {detailPerson.functionIds
                        .map((id) => functions.find((f) => f.id === id)?.name)
                        .filter((name): name is string => Boolean(name))
                        .map((fnName) => (
                          <span
                            key={fnName}
                            className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-brand-secondary-soft text-brand-secondary border border-brand-secondary-border font-medium"
                          >
                            {fnName}
                          </span>
                        ))}
                    </div>
                  ) : (
                    <p className="text-ink-muted">Nenhuma função associada.</p>
                  )}
                </div>

                {detailPerson.notes && (
                  <div className="pt-2">
                    <h3 className="font-bold text-ink mb-1">Observações</h3>
                    <p className="text-ink-muted leading-relaxed">{detailPerson.notes}</p>
                  </div>
                )}
              </div>

              {/* Indisponibilidades do músico */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-ink">Indisponibilidades registradas</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setCalPersonId(detailPerson.id);
                      openUnavailModalForDate(todayStr);
                    }}
                    className="text-xs font-semibold text-brand-primary hover:underline"
                  >
                    + Nova data
                  </button>
                </div>

                {(() => {
                  const list = getPersonUnavailabilities(detailPerson.id);
                  if (list.length === 0) {
                    return (
                      <div className="p-4 bg-app-bg border border-line rounded-lg text-ink-muted">
                        Nenhuma indisponibilidade registrada. Músico disponível em todas as datas.
                      </div>
                    );
                  }
                  return (
                    <div className="divide-y divide-line/60 border border-line rounded-lg">
                      {list.map((u) => (
                        <div key={u.id} className="p-3 flex items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold text-ink font-mono">
                              {u.type === 'dia_unico'
                                ? formatDatePt(u.startDate)
                                : `${formatDatePt(u.startDate)} até ${formatDatePt(u.endDate)}`}
                            </p>
                            <p className="text-ink-muted mt-0.5">
                              {u.reason || 'Motivo não informado'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ kind: 'unavailability', item: u })}
                            className="p-1 text-ink-muted hover:text-status-error rounded transition-colors"
                            title="Remover"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUBMENU 2: INDISPONIBILIDADE                                          */}
      {/* ===================================================================== */}
      {currentSubmenu === 'disponibilidade' && !isLeader && !memberLinkedPerson && (
        <div className="bg-surface border border-line rounded-xl p-8 text-center space-y-2 max-w-xl mx-auto w-full">
          <CalendarOff className="w-8 h-8 mx-auto text-line" />
          <h2 className="text-sm font-bold text-ink">Cadastro de músico pendente</h2>
          <p className="text-xs text-ink-muted leading-relaxed">
            Solicite ao líder do ministério a vinculação no módulo de Músicos para registrar suas indisponibilidades.
          </p>
        </div>
      )}

      {currentSubmenu === 'disponibilidade' && (isLeader || Boolean(memberLinkedPerson)) && (
        <div className="space-y-5">
          {/* Header & Person Selector */}
          <div className="bg-surface border border-line rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-ink">
                {isLeader ? 'Calendário de indisponibilidade' : 'Minhas indisponibilidades'}
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                {isLeader
                  ? 'Selecione o músico e clique em uma data atual ou futura do calendário para registrar os dias em que ele não poderá participar.'
                  : 'Clique em uma data atual ou futura do calendário para informar os dias em que você não poderá participar.'}
              </p>
            </div>

            {isLeader && (
              <div className="flex items-center gap-2 min-w-[240px]">
                <label className="text-xs font-medium text-ink-muted whitespace-nowrap">Músico:</label>
                <select
                  value={calPersonId}
                  onChange={(e) => setCalPersonId(e.target.value)}
                  className="w-full text-xs font-semibold bg-surface border border-line rounded-lg px-3 py-2 text-ink"
                >
                  {activeLinkedPeople.length === 0 && (
                    <option value="">Nenhum músico ativo cadastrado</option>
                  )}
                  {activeLinkedPeople.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left (8 cols): Monthly Calendar */}
            <div className="lg:col-span-8 bg-surface border border-line rounded-xl p-5">
              {/* Month Navigation */}
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-ink">
                  {getMonthNamePt(calMonth)} de {calYear}
                </h3>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    className="p-1.5 border border-line rounded-lg text-ink-muted hover:text-brand-primary hover:bg-app-bg transition-colors"
                    title="Mês anterior"
                    aria-label="Mês anterior"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    className="p-1.5 border border-line rounded-lg text-ink-muted hover:text-brand-primary hover:bg-app-bg transition-colors"
                    title="Próximo mês"
                    aria-label="Próximo mês"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2 text-center">
                {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
                  <div key={d} className="text-xs font-semibold text-ink-muted py-1.5">
                    {d}
                  </div>
                ))}

                {Array.from({ length: firstCalDayOfWeek }).map((_, idx) => (
                  <div key={`empty-${idx}`} className="h-14 sm:h-16" />
                ))}

                {Array.from({ length: daysInCalMonth }).map((_, idx) => {
                  const day = idx + 1;
                  const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                  const block = calPersonId ? getPersonUnavailabilityOnDate(calPersonId, dateStr) : undefined;
                  const isToday = dateStr === todayStr;
                  const isPast = dateStr < todayStr;

                  return (
                    <button
                      key={day}
                      type="button"
                      disabled={isPast && !block}
                      onClick={() => {
                        if (block) {
                          openUnavailEdit(block);
                        } else if (!isPast) {
                          openUnavailModalForDate(dateStr);
                        }
                      }}
                      aria-label={`${formatDatePt(dateStr)}${isToday ? ', Hoje' : ''}${
                        block
                          ? `, Indisponível${block.reason ? `: ${block.reason}` : ''}`
                          : isPast
                          ? ', Data passada'
                          : ', Disponível'
                      }`}
                      title={
                        isPast && !block
                          ? 'Datas passadas não permitem cadastro de indisponibilidade'
                          : undefined
                      }
                      className={`h-14 sm:h-16 rounded-xl p-1.5 flex flex-col items-center justify-between transition-colors text-xs ${
                        block
                          ? 'bg-status-error-soft border-2 border-dashed border-status-error text-status-error hover:bg-status-error-border/30'
                          : isPast
                          ? 'bg-app-bg border border-line/60 text-ink-muted/60 cursor-not-allowed'
                          : isToday
                          ? 'bg-ink border-2 border-ink text-white hover:bg-ink/90'
                          : 'bg-surface border border-line text-ink hover:border-brand-primary hover:bg-brand-primary-soft'
                      }`}
                    >
                      <div className="w-full flex items-center justify-between gap-0.5">
                        <span className="font-mono font-semibold tabular-nums">{day}</span>
                        {isToday && (
                          <span className="px-1 py-px rounded bg-brand-accent text-ink text-[9px] font-extrabold leading-none">
                            Hoje
                          </span>
                        )}
                      </div>
                      {block ? (
                        <span className="inline-flex items-center gap-0.5 text-[9px] sm:text-[10px] font-semibold text-status-error truncate max-w-full">
                          <CalendarOff className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">Indisp.</span>
                        </span>
                      ) : !isPast ? (
                        <span className="text-[9px] font-medium opacity-70">Disp.</span>
                      ) : (
                        <span className="text-[10px] opacity-0">—</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="mt-4 pt-3 border-t border-line/70 flex flex-wrap items-center gap-4 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-status-error-soft border-2 border-dashed border-status-error text-status-error text-[10px] font-semibold">
                    <CalendarOff className="w-2.5 h-2.5" />
                    <span>Indisp.</span>
                  </span>
                  <span>Dia indisponível (clique para editar)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded bg-surface border border-line text-ink text-[10px] font-medium">
                    Disp.
                  </span>
                  <span>Disponível (clique para marcar ausência)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded bg-brand-accent text-ink text-[10px] font-extrabold">
                    Hoje
                  </span>
                  <span>({formatDatePt(todayStr)})</span>
                </span>
              </div>
            </div>

            {/* Right (4 cols): Registered Unavailabilities for selected musician */}
            <div className="lg:col-span-4 bg-surface border border-line rounded-xl p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-ink">
                  Períodos cadastrados
                </h3>
                <p className="text-xs text-ink-muted mt-0.5 mb-4">
                  Ausências informadas para <strong className="text-ink">{selectedCalPerson?.name}</strong>
                </p>

                {calPersonUnavailabilities.length > 0 ? (
                  <>
                    <div className="hidden md:block space-y-2.5">
                      {calPersonUnavailabilities.map((item) => (
                        <div
                          key={item.id}
                          className="p-3 rounded-lg border border-line bg-app-bg text-xs flex items-start justify-between gap-2"
                        >
                          <div>
                            <p className="font-semibold text-ink font-mono">
                              {item.type === 'dia_unico'
                                ? `Dia ${formatDatePt(item.startDate)}`
                                : `${formatDatePt(item.startDate)} até ${formatDatePt(item.endDate)}`}
                            </p>
                            <p className="text-ink-muted mt-1">
                              {item.reason ? item.reason : <span>Sem motivo informado</span>}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openUnavailEdit(item)}
                              className="p-1 text-ink-muted hover:text-ink rounded transition-colors"
                              title="Editar"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ kind: 'unavailability', item })}
                              className="p-1 text-ink-muted hover:text-status-error rounded transition-colors"
                              title="Remover"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="md:hidden space-y-2.5">
                      {calPersonUnavailabilities.map((item) => {
                        const periodText =
                          item.type === 'dia_unico'
                            ? `Dia ${formatDatePt(item.startDate)}`
                            : `${formatDatePt(item.startDate)} até ${formatDatePt(item.endDate)}`;
                        return (
                          <ExpandableCard
                            key={item.id}
                            ariaLabel={`Expandir indisponibilidade ${periodText}`}
                            header={
                              <div className="space-y-0.5">
                                <p className="font-mono text-xs font-semibold text-ink">
                                  {periodText}
                                </p>
                                <p className="text-[11px] text-ink-muted">
                                  {item.type === 'dia_unico' ? 'Dia único' : 'Período'}
                                </p>
                              </div>
                            }
                          >
                            <div className="space-y-1.5 bg-app-bg border border-line rounded-lg p-2.5 text-ink">
                              <p>
                                <strong className="text-ink">Músico:</strong>{' '}
                                {selectedCalPerson?.name || 'Músico'}
                              </p>
                              <p>
                                <strong className="text-ink">Motivo:</strong>{' '}
                                {item.reason ? item.reason : <span className="text-ink-muted">Sem motivo informado</span>}
                              </p>
                            </div>

                            <div className="pt-2.5 border-t border-line/70 grid grid-cols-1 min-[320px]:grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => openUnavailEdit(item)}
                                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-2 text-xs font-medium text-ink bg-surface hover:bg-app-bg border border-line rounded-lg transition-colors text-center leading-tight"
                              >
                                <Edit2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Editar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget({ kind: 'unavailability', item })}
                                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-2 text-xs font-medium text-status-error bg-status-error-soft hover:bg-status-error-border/40 border border-status-error-border rounded-lg transition-colors text-center leading-tight"
                              >
                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Remover</span>
                              </button>
                            </div>
                          </ExpandableCard>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="p-6 text-center border border-dashed border-line rounded-lg text-xs text-ink-muted">
                    <CalendarOff className="w-6 h-6 mx-auto text-line mb-1.5" />
                    Nenhuma indisponibilidade cadastrada para este músico.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUBMENU 3: FUNÇÕES (Listagem e Cadastro)                              */}
      {/* ===================================================================== */}
      {currentSubmenu === 'funcoes' && (
        <div className="space-y-4">
          <div className="bg-surface border border-line rounded-xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-line flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-ink">Funções</h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Atividades e papéis desempenhados pelos integrantes no ministério de louvor.
                </p>
              </div>
              <span className="text-xs font-mono text-ink-muted">
                {functions.length} cadastrada{functions.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line bg-app-bg">
                    <th className="py-3 px-4 font-semibold text-ink whitespace-nowrap">Função</th>
                    <th className="py-3 px-3 font-semibold text-ink whitespace-nowrap">Categoria</th>
                    <th className="py-3 px-3 font-semibold text-ink min-w-[200px] whitespace-nowrap">Descrição</th>
                    <th className="py-3 px-3 font-semibold text-ink min-w-[200px] whitespace-nowrap">Músicos habilitados</th>
                    <th className="py-3 px-4 font-semibold text-ink text-right whitespace-nowrap">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {functionsPagination.paginatedItems.map((fn) => {
                    const members = activeLinkedPeople.filter((p) => p.functionIds.includes(fn.id));
                    return (
                      <tr key={fn.id} className="hover:bg-app-bg transition-colors">
                        <td className="py-3 px-4 font-semibold text-ink whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <Layers className="w-4 h-4 text-brand-secondary shrink-0" />
                            <span>{fn.name}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-ink-muted whitespace-nowrap">{fn.category}</td>
                        <td className="py-3 px-3 text-ink-muted min-w-[200px]">{fn.description || '—'}</td>
                        <td className="py-3 px-3 text-ink min-w-[200px]">
                          {members.length > 0 ? (
                            <span>
                              <strong className="font-mono tabular-nums">{members.length}</strong> ({members.map((p) => p.name.split(' ')[0]).join(', ')})
                            </span>
                          ) : (
                            <span className="text-ink-muted">Nenhum músico</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openFuncModal(fn)}
                              className="p-1.5 text-ink-muted hover:text-ink hover:bg-app-bg rounded transition-colors"
                              title="Editar"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ kind: 'function', fn })}
                              className="p-1.5 text-ink-muted hover:text-status-error hover:bg-status-error-soft rounded transition-colors"
                              title="Excluir"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {functionsPagination.paginatedItems.length > 0 && (
              <div className="md:hidden p-3 space-y-3 bg-app-bg/50">
                {functionsPagination.paginatedItems.map((fn) => {
                  const members = activeLinkedPeople.filter((p) => p.functionIds.includes(fn.id));
                  return (
                    <ExpandableCard
                      key={fn.id}
                      ariaLabel={`Expandir função ${fn.name}`}
                      header={
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Layers className="w-4 h-4 text-brand-secondary shrink-0" />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-ink truncate">
                                {fn.name}
                              </p>
                              <p className="text-xs text-ink-muted mt-0.5">{fn.category}</p>
                            </div>
                          </div>
                          <span className="font-mono text-[11px] font-semibold text-ink bg-app-bg border border-line px-2 py-0.5 rounded shrink-0 tabular-nums">
                            {members.length} {members.length === 1 ? 'músico' : 'músicos'}
                          </span>
                        </div>
                      }
                    >
                      <div className="space-y-2 bg-app-bg border border-line rounded-lg p-2.5 text-ink">
                        <div>
                          <span className="text-[11px] text-ink-muted block">Descrição</span>
                          <p className="text-ink leading-relaxed">
                            {fn.description || 'Nenhuma descrição informada.'}
                          </p>
                        </div>
                        <div className="pt-1.5 border-t border-line/70">
                          <span className="text-[11px] text-ink-muted block">Músicos habilitados</span>
                          <p className="font-medium text-ink">
                            {members.length > 0
                              ? members.map((p) => p.name).join(', ')
                              : 'Nenhum músico vinculado a esta função.'}
                          </p>
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-line/70 grid grid-cols-1 min-[320px]:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => openFuncModal(fn)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-2 text-xs font-medium text-ink bg-surface hover:bg-app-bg border border-line rounded-lg transition-colors text-center leading-tight"
                        >
                          <Edit2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ kind: 'function', fn })}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-2 text-xs font-medium text-status-error bg-status-error-soft hover:bg-status-error-border/40 border border-status-error-border rounded-lg transition-colors text-center leading-tight"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Excluir</span>
                        </button>
                      </div>
                    </ExpandableCard>
                  );
                })}
              </div>
            )}

            {functions.length === 0 && (
              <div className="p-10 text-center text-ink-muted">
                <Layers className="w-8 h-8 mx-auto text-line mb-2" />
                <p className="text-sm font-semibold text-ink">Nenhuma função cadastrada</p>
                <p className="text-xs text-ink-muted mt-1">
                  Clique em "Nova função" para adicionar funções como Vocal, Violão, Bateria ou Teclado.
                </p>
              </div>
            )}

            <PaginationBar
              totalItems={functionsPagination.totalItems}
              startIndex={functionsPagination.startIndex}
              endIndex={functionsPagination.endIndex}
              currentPage={functionsPagination.currentPage}
              totalPages={functionsPagination.totalPages}
              pageSize={functionsPagination.pageSize}
              singularLabel="função"
              pluralLabel="funções"
              onPageChange={functionsPagination.setPage}
              onPageSizeChange={functionsPagination.changePageSize}
            />
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL CADASTRO / EDIÇÃO DE INDISPONIBILIDADE                          */}
      {/* ===================================================================== */}
      {unavailModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 backdrop-blur-xs">
          <div className="bg-surface border border-line rounded-xl max-w-md w-full shadow-2xl p-4 sm:p-6 overflow-hidden">
            <h3 className="text-base font-bold text-ink">
              {editingUnavail ? 'Editar indisponibilidade' : 'Registrar indisponibilidade'}
            </h3>
            <p className="text-xs text-ink-muted mt-0.5 mb-4">
              Informe quando <strong className="text-ink">{selectedCalPerson?.name}</strong> não poderá participar das escalas.
            </p>

            <form onSubmit={handleSaveUnavail} className="space-y-4 text-xs min-w-0">
              {/* Tipo de registro */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-app-bg border border-line rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setUnavailType('dia_unico');
                    setUnavailError(null);
                  }}
                  className={`py-2 px-3 rounded-md font-semibold transition-colors ${
                    unavailType === 'dia_unico'
                      ? 'bg-surface text-brand-secondary border border-brand-secondary-border shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Um único dia
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUnavailType('periodo');
                    setUnavailError(null);
                  }}
                  className={`py-2 px-3 rounded-md font-semibold transition-colors ${
                    unavailType === 'periodo'
                      ? 'bg-surface text-brand-secondary border border-brand-secondary-border shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Período (de/até)
                </button>
              </div>

              {unavailType === 'dia_unico' ? (
                <div className="min-w-0">
                  <label className="block font-medium text-ink mb-1">Data indisponível *</label>
                  <input
                    type="date"
                    required
                    min={todayStr}
                    value={unavailStart}
                    onChange={(e) => {
                      setUnavailStart(e.target.value);
                      setUnavailError(null);
                    }}
                    className="block w-full min-w-0 max-w-full min-h-[38px] px-3 py-2 border border-line rounded-lg bg-surface text-ink text-left appearance-none"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                  <div className="min-w-0">
                    <label className="block font-medium text-ink mb-1">Data inicial *</label>
                    <input
                      type="date"
                      required
                      min={todayStr}
                      value={unavailStart}
                      onChange={(e) => {
                        setUnavailStart(e.target.value);
                        setUnavailError(null);
                      }}
                      className="block w-full min-w-0 max-w-full min-h-[38px] px-3 py-2 border border-line rounded-lg bg-surface text-ink text-left appearance-none"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block font-medium text-ink mb-1">Data final *</label>
                    <input
                      type="date"
                      required
                      value={unavailEnd}
                      min={unavailStart >= todayStr ? unavailStart : todayStr}
                      onChange={(e) => {
                        setUnavailEnd(e.target.value);
                        setUnavailError(null);
                      }}
                      className="block w-full min-w-0 max-w-full min-h-[38px] px-3 py-2 border border-line rounded-lg bg-surface text-ink text-left appearance-none"
                    />
                  </div>
                </div>
              )}

              {unavailError && (
                <div className="p-2.5 bg-status-error-soft border border-status-error-border rounded-lg text-status-error flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{unavailError}</span>
                </div>
              )}

              <div>
                <label className="block font-medium text-ink mb-1">Motivo (opcional)</label>
                <input
                  type="text"
                  value={unavailReason}
                  onChange={(e) => setUnavailReason(e.target.value)}
                  placeholder="Ex: Viagem, trabalho, compromisso familiar..."
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                />
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-line/70">
                {editingUnavail ? (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ kind: 'unavailability', item: editingUnavail })}
                    className="px-3 py-1.5 text-xs font-medium text-status-error hover:bg-status-error-soft rounded-lg transition-colors"
                  >
                    Remover registro
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setUnavailModalOpen(false)}
                    className="px-3 py-1.5 text-xs text-ink-muted hover:text-ink hover:bg-app-bg rounded-lg transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg transition-colors"
                  >
                    Confirmar
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL CADASTRO / EDIÇÃO DE FUNÇÃO                                     */}
      {/* ===================================================================== */}
      {funcModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 backdrop-blur-xs">
          <div className="bg-surface border border-line rounded-xl max-w-md w-full shadow-2xl p-6">
            <h3 className="text-base font-bold text-ink mb-4">
              {editingFunc ? 'Editar função' : 'Cadastrar função'}
            </h3>

            <form onSubmit={handleSaveFunc} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-ink mb-1">Nome da função *</label>
                <input
                  type="text"
                  required
                  value={funcName}
                  onChange={(e) => setFuncName(e.target.value)}
                  placeholder="Ex: Vocal, Violão, Guitarra, Teclado, Bateria..."
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                />
              </div>

              <div>
                <label className="block font-medium text-ink mb-1">Categoria</label>
                <select
                  value={funcCategory}
                  onChange={(e) => setFuncCategory(e.target.value as FunctionCategory)}
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                >
                  {FUNCTION_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-ink mb-1">Descrição (opcional)</label>
                <input
                  type="text"
                  value={funcDesc}
                  onChange={(e) => setFuncDesc(e.target.value)}
                  placeholder="Detalhes ou observações da função"
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-line/70">
                <button
                  type="button"
                  onClick={() => setFuncModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-ink-muted hover:text-ink hover:bg-app-bg rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg transition-colors"
                >
                  Salvar função
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO                                      */}
      {/* ===================================================================== */}
      <ConfirmDeleteModal
        isOpen={!!deleteTarget}
        itemLabel={getDeleteItemLabel()}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
