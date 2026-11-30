import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  CalendarCheck,
  Calendar,
  CalendarDays,
  Plus,
  Search,
  Edit2,
  Trash2,
  Users,
  Music,
  AlertTriangle,
  ArrowLeft,
  ChevronUp,
  ChevronDown,
  Share2,
  Check,
  Eye,
  X,
  Clock,
  CheckCircle2,
  Layers,
  Sparkles,
} from 'lucide-react';
import { useMinistry } from '../../context/MinistryContext';
import {
  Scale,
  ScaleParticipant,
  ScaleSongItem,
  OccasionType,
  OCCASION_OPTIONS,
  WEEKLY_OCCASION_OPTIONS,
  ScaleStatus,
} from '../../types';
import {
  formatDatePt,
  getDayOfWeekName,
  getScaleStatusMeta,
  getSongStatusMeta,
  getMonthNamePt,
  formatScaleForWhatsApp,
  getTodayDateStr,
  findDuplicateOccasionScale,
  getDuplicateOccasionMessage,
  getAllowedOccasionsForDate,
  isOccasionAllowedForDate,
  getIncompatibleOccasionMessage,
} from '../../utils/musicUtils';
import { ConfirmDeleteModal } from '../common/ConfirmDeleteModal';
import { PaginationBar, usePagination } from '../common/PaginationBar';
import { ExpandableCard } from '../common/ExpandableCard';

type ScaleViewMode = 'list' | 'single_form' | 'monthly_planner' | 'detail';

interface MonthlyPlanItem {
  key: string;
  date: string;
  occasion: OccasionType;
  isManual: boolean;
}

interface MonthlyPlanSlot {
  key: string;
  date: string;
  occasion: OccasionType;
  savedScaleId?: string;
}

const OCCASION_SORT_ORDER: Record<OccasionType, number> = {
  'Domingo de manhã': 1,
  'Domingo à noite': 2,
  'Quarta-feira à noite': 3,
  'Sábado à noite': 4,
  'Outra (evento especial)': 5,
};

type DeleteTarget =
  | { kind: 'scale'; scale: Scale }
  | { kind: 'scale_song'; scaleId: string; songId: string; songTitle: string };

interface ScalesModuleProps {
  openChoiceModalTrigger?: boolean;
  onResetChoiceModalTrigger?: () => void;
  selectedScaleIdTrigger?: string | null;
  onResetSelectedScaleIdTrigger?: () => void;
  openEditScaleIdTrigger?: string | null;
  onResetOpenEditScaleIdTrigger?: () => void;
  listViewSignal?: number;
  onSelectScalePath?: (scaleId: string) => void;
  onNavigateToScalesList?: () => void;
}

const ScaleStatusIcon: React.FC<{ status: ScaleStatus; className?: string }> = ({
  status,
  className = 'w-3 h-3 shrink-0',
}) => {
  if (status === 'completa') return <CheckCircle2 className={className} aria-hidden="true" />;
  if (status === 'em_montagem') return <Layers className={className} aria-hidden="true" />;
  return <Clock className={className} aria-hidden="true" />;
};

const SongStatusIcon: React.FC<{ status: 'conhecida' | 'nova' | 'precisa_ensaio'; className?: string }> = ({
  status,
  className = 'w-3 h-3 shrink-0',
}) => {
  if (status === 'conhecida') return <CheckCircle2 className={className} aria-hidden="true" />;
  if (status === 'nova') return <Sparkles className={className} aria-hidden="true" />;
  return <AlertTriangle className={className} aria-hidden="true" />;
};

export const ScalesModule: React.FC<ScalesModuleProps> = ({
  openChoiceModalTrigger,
  onResetChoiceModalTrigger,
  selectedScaleIdTrigger,
  onResetSelectedScaleIdTrigger,
  openEditScaleIdTrigger,
  onResetOpenEditScaleIdTrigger,
  listViewSignal,
  onSelectScalePath,
  onNavigateToScalesList,
}) => {
  const {
    stateLoading,
    currentUser,
    scales,
    addScale,
    updateScale,
    deleteScale,
    updateScaleSongs,
    removeSongFromScale,
    people,
    users,
    functions,
    songs,
    isLeader,
    isMember,
    isUnlinkedUser,
    getPersonUnavailabilityOnDate,
    showToast,
  } = useMinistry();

  const canManageRepertoire = isLeader || isMember;
  const activeUserIds = useMemo(
    () => new Set(users.filter((u) => u.status === 'ativo').map((u) => u.id)),
    [users]
  );
  const todayStr = getTodayDateStr();

  const initialEditTargetScale =
    openEditScaleIdTrigger && isLeader
      ? scales.find((s) => s.id === openEditScaleIdTrigger)
      : undefined;

  // View state (lazily initialized from direct navigation triggers to prevent any list flash)
  const [viewMode, setViewMode] = useState<ScaleViewMode>(() => {
    if (openEditScaleIdTrigger) return isLeader ? 'single_form' : 'detail';
    if (selectedScaleIdTrigger) return 'detail';
    return 'list';
  });
  const [activeScaleId, setActiveScaleId] = useState<string | null>(() => {
    if (openEditScaleIdTrigger && !isLeader) return openEditScaleIdTrigger;
    return selectedScaleIdTrigger || null;
  });

  // Filters on List Screen
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('todos');
  const [statusFilter, setStatusFilter] = useState<'todos' | ScaleStatus>('todos');

  // Choice Modal
  const [choiceModalOpen, setChoiceModalOpen] = useState(false);

  // Single Day Scale Form
  const [editingScaleId, setEditingScaleId] = useState<string | null>(
    () => initialEditTargetScale?.id ?? null
  );
  const [returnToDetailScaleId, setReturnToDetailScaleId] = useState<string | null>(null);
  const [formDate, setFormDate] = useState(
    () => initialEditTargetScale?.date || todayStr
  );
  const [formOccasion, setFormOccasion] = useState<OccasionType | ''>(() => {
    if (initialEditTargetScale && isOccasionAllowedForDate(initialEditTargetScale.date, initialEditTargetScale.occasion)) {
      return initialEditTargetScale.occasion;
    }
    return '';
  });
  const [formTitle, setFormTitle] = useState(() => initialEditTargetScale?.title || '');
  const [formParticipants, setFormParticipants] = useState<ScaleParticipant[]>(
    () => initialEditTargetScale?.participants || []
  );
  const [formNotes, setFormNotes] = useState(() => initialEditTargetScale?.notes || '');
  const [formError, setFormError] = useState<string | null>(null);
  const [selectedPersonToAdd, setSelectedPersonToAdd] = useState('');
  const [selectedFunctionsToAdd, setSelectedFunctionsToAdd] = useState<string[]>(['']);

  // Monthly Planner state (Step 1: selection, Step 2: filling cards)
  const now = new Date();
  const defaultNextMonth = now.getMonth() === 11 ? 1 : now.getMonth() + 2;
  const defaultNextYear = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
  const [monthlyStep, setMonthlyStep] = useState<1 | 2>(1);
  const [planMonth, setPlanMonth] = useState<number>(defaultNextMonth);
  const [planYear, setPlanYear] = useState<number>(defaultNextYear);
  const [planOccasions, setPlanOccasions] = useState<OccasionType[]>([
    'Domingo à noite',
    'Quarta-feira à noite',
  ]);
  const [uncheckedPlanKeys, setUncheckedPlanKeys] = useState<string[]>([]);
  const [manualPlanItems, setManualPlanItems] = useState<MonthlyPlanItem[]>([]);
  const [manualDateInput, setManualDateInput] = useState<string>('');
  const [manualOccasionInput, setManualOccasionInput] = useState<OccasionType | ''>('');
  const [manualAddError, setManualAddError] = useState<string | null>(null);
  const [monthlySlots, setMonthlySlots] = useState<MonthlyPlanSlot[]>([]);
  const [activeMonthlySlotKey, setActiveMonthlySlotKey] = useState<string | null>(null);
  const [confirmedManualConflictKeys, setConfirmedManualConflictKeys] = useState<string[]>([]);
  const [monthlyConflictModal, setMonthlyConflictModal] = useState<{
    conflictKeys: string[];
    conflictDates: { date: string; existingScales: Scale[] }[];
  } | null>(null);
  const [confirmPartialFinishOpen, setConfirmPartialFinishOpen] = useState(false);
  const [savingScale, setSavingScale] = useState(false);

  // Add Songs Modal inside Detail Screen or Expanded Card
  const [addSongsModalOpen, setAddSongsModalOpen] = useState(false);
  const [repertoireTargetScaleId, setRepertoireTargetScaleId] = useState<string | null>(null);
  const [songModalSearch, setSongModalSearch] = useState('');
  const [selectedSongIdsForModal, setSelectedSongIdsForModal] = useState<string[]>([]);
  const [savingRepertoire, setSavingRepertoire] = useState(false);
  const [reorderingScaleId, setReorderingScaleId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  useEffect(() => {
    if (openChoiceModalTrigger) {
      if (isLeader) {
        setChoiceModalOpen(true);
      }
      onResetChoiceModalTrigger?.();
    }
  }, [openChoiceModalTrigger, isLeader]);

  useEffect(() => {
    if (selectedScaleIdTrigger) {
      setActiveScaleId(selectedScaleIdTrigger);
      setViewMode('detail');
      onResetSelectedScaleIdTrigger?.();
    }
  }, [selectedScaleIdTrigger]);

  useEffect(() => {
    if (openEditScaleIdTrigger) {
      if (!isLeader) {
        setActiveScaleId(openEditScaleIdTrigger);
        setViewMode('detail');
        onResetOpenEditScaleIdTrigger?.();
        return;
      }
      const targetScale = scales.find((s) => s.id === openEditScaleIdTrigger);
      if (targetScale) {
        openSingleScaleEdit(targetScale);
        onResetOpenEditScaleIdTrigger?.();
      } else if (!stateLoading) {
        setActiveScaleId(openEditScaleIdTrigger);
        setViewMode('detail');
        onResetOpenEditScaleIdTrigger?.();
      }
    }
  }, [openEditScaleIdTrigger, isLeader, scales, stateLoading]);

  const lastListViewSignalRef = useRef(listViewSignal);
  useEffect(() => {
    if (listViewSignal !== undefined && listViewSignal !== lastListViewSignalRef.current) {
      lastListViewSignalRef.current = listViewSignal;
      if (!selectedScaleIdTrigger && !openEditScaleIdTrigger) {
        setActiveScaleId(null);
        setReturnToDetailScaleId(null);
        setViewMode('list');
      }
    }
  }, [listViewSignal, selectedScaleIdTrigger, openEditScaleIdTrigger]);

  // Keep manual date input synced to a valid date inside chosen planMonth/planYear (>= todayStr)
  useEffect(() => {
    const prefix = `${planYear}-${String(planMonth).padStart(2, '0')}`;
    const firstOfMonth = `${prefix}-01`;
    const candidate = firstOfMonth >= todayStr ? firstOfMonth : todayStr;
    setManualDateInput(candidate);
    setManualOccasionInput((prev) =>
      prev && isOccasionAllowedForDate(candidate, prev) ? prev : ''
    );
    setManualAddError(null);
  }, [planMonth, planYear, todayStr]);

  // Open Single Scale Create or Edit
  const openSingleScaleCreate = (prefill?: { date?: string; occasion?: OccasionType; slotKey?: string }) => {
    const nextDate = prefill?.date || todayStr;
    const nextOccasion =
      prefill?.occasion && isOccasionAllowedForDate(nextDate, prefill.occasion)
        ? prefill.occasion
        : '';
    setChoiceModalOpen(false);
    setEditingScaleId(null);
    setReturnToDetailScaleId(null);
    setActiveMonthlySlotKey(prefill?.slotKey || null);
    setFormDate(nextDate);
    setFormOccasion(nextOccasion);
    setFormTitle('');
    setFormParticipants([]);
    setFormNotes('');
    setFormError(null);
    setSelectedPersonToAdd('');
    setSelectedFunctionsToAdd(['']);
    setViewMode('single_form');
  };

  const openSingleScaleEdit = (scale: Scale, slotKey?: string, fromDetail = false) => {
    setEditingScaleId(scale.id);
    setReturnToDetailScaleId(fromDetail ? scale.id : null);
    setActiveMonthlySlotKey(slotKey || null);
    setFormDate(scale.date);
    setFormOccasion(
      isOccasionAllowedForDate(scale.date, scale.occasion) ? scale.occasion : ''
    );
    setFormTitle(scale.title || '');
    setFormParticipants(scale.participants || []);
    setFormNotes(scale.notes || '');
    setFormError(null);
    setSelectedPersonToAdd('');
    setSelectedFunctionsToAdd(['']);
    setViewMode('single_form');
  };

  const openMonthlyPlanner = () => {
    setChoiceModalOpen(false);
    setMonthlyStep(1);
    setUncheckedPlanKeys([]);
    setManualPlanItems([]);
    setManualOccasionInput('');
    setManualAddError(null);
    setMonthlySlots([]);
    setActiveMonthlySlotKey(null);
    setConfirmedManualConflictKeys([]);
    setMonthlyConflictModal(null);
    setConfirmPartialFinishOpen(false);
    setViewMode('monthly_planner');
  };

  const openScaleDetail = (scaleId: string) => {
    setReturnToDetailScaleId(null);
    setActiveScaleId(scaleId);
    setViewMode('detail');
    onSelectScalePath?.(scaleId);
  };

  const handleBackToScalesList = () => {
    setReturnToDetailScaleId(null);
    setActiveScaleId(null);
    setViewMode('list');
    onNavigateToScalesList?.();
  };

  const allowedSingleFormOccasions = useMemo(
    () => getAllowedOccasionsForDate(formDate),
    [formDate]
  );

  const allowedManualPlanOccasions = useMemo(
    () => getAllowedOccasionsForDate(manualDateInput),
    [manualDateInput]
  );

  // Shared predefined-occasion duplicity check for single-day registration/editing (isolated from monthly planner)
  const singleDayDuplicateScale = useMemo(
    () =>
      !activeMonthlySlotKey && formOccasion
        ? findDuplicateOccasionScale(scales, formDate, formOccasion, editingScaleId)
        : undefined,
    [activeMonthlySlotKey, scales, formDate, formOccasion, editingScaleId]
  );

  const isSingleDuplicateBlocked = Boolean(!activeMonthlySlotKey && singleDayDuplicateScale);

  const plannerSavedScaleIds = useMemo(
    () => new Set(monthlySlots.map((s) => s.savedScaleId).filter((id): id is string => Boolean(id))),
    [monthlySlots]
  );

  const preExistingScales = useMemo(
    () => scales.filter((s) => !plannerSavedScaleIds.has(s.id)),
    [scales, plannerSavedScaleIds]
  );

  const preExistingScalesByDate = useMemo(() => {
    const map = new Map<string, Scale[]>();
    for (const s of preExistingScales) {
      const list = map.get(s.date) || [];
      list.push(s);
      map.set(s.date, list);
    }
    return map;
  }, [preExistingScales]);

  // Already-scheduled person IDs in the current scale form (Req 5)
  const scheduledPersonIds = useMemo(
    () => new Set(formParticipants.map((fp) => fp.personId)),
    [formParticipants]
  );

  // Active linked musicians who are not yet added to the current scale
  const availablePeopleToAdd = useMemo(
    () =>
      people.filter(
        (p) => Boolean(p.userId && activeUserIds.has(p.userId)) && !scheduledPersonIds.has(p.id)
      ),
    [people, activeUserIds, scheduledPersonIds]
  );

  // Functions strictly linked to the currently selected musician
  const selectedPersonObj = useMemo(
    () => people.find((p) => p.id === selectedPersonToAdd),
    [people, selectedPersonToAdd]
  );
  const allowedFunctionsForSelectedPerson = useMemo(() => {
    if (!selectedPersonObj) return [];
    return functions.filter((f) => selectedPersonObj.functionIds.includes(f.id));
  }, [selectedPersonObj, functions]);

  const selectedPersonUnavailability = useMemo(
    () =>
      selectedPersonToAdd && formDate
        ? getPersonUnavailabilityOnDate(selectedPersonToAdd, formDate)
        : undefined,
    [selectedPersonToAdd, formDate, getPersonUnavailabilityOnDate]
  );

  // Multi-function selection helpers for adding participant
  const handleAddFunctionSelect = () => {
    if (!selectedPersonObj) return;
    if (allowedFunctionsForSelectedPerson.length === 0) {
      showToast('Este músico não possui funções vinculadas no cadastro de músicos.', 'warning');
      return;
    }
    if (selectedFunctionsToAdd.length >= allowedFunctionsForSelectedPerson.length) {
      showToast('Todas as funções vinculadas a este músico já possuem campo disponível.', 'info');
      return;
    }
    setSelectedFunctionsToAdd((prev) => [...prev, '']);
  };

  const handleChangeFunctionSelect = (idx: number, fnId: string) => {
    if (fnId && selectedPersonObj && !selectedPersonObj.functionIds.includes(fnId)) {
      showToast('A função selecionada não está vinculada ao cadastro deste integrante.', 'warning');
      return;
    }
    if (fnId && selectedFunctionsToAdd.some((id, i) => i !== idx && id === fnId)) {
      showToast('Essa função já foi selecionada para este músico.', 'warning');
      return;
    }
    setSelectedFunctionsToAdd((prev) => prev.map((val, i) => (i === idx ? fnId : val)));
  };

  const handleRemoveFunctionSelect = (idx: number) => {
    setSelectedFunctionsToAdd((prev) => {
      if (prev.length <= 1) return [''];
      return prev.filter((_, i) => i !== idx);
    });
  };

  // Add participant inside Single Form
  const handleAddParticipant = () => {
    if (!selectedPersonToAdd || !selectedPersonObj) return;
    if (formParticipants.some((p) => p.personId === selectedPersonToAdd)) {
      showToast('Este músico já foi adicionado a esta escala.', 'warning');
      return;
    }

    const unavailOnDate = getPersonUnavailabilityOnDate(selectedPersonToAdd, formDate);
    if (unavailOnDate) {
      showToast(
        `${selectedPersonObj.name} possui indisponibilidade registrada para ${formatDatePt(formDate)} e não pode ser incluído nesta escala.`,
        'warning'
      );
      return;
    }

    const allowedIds = new Set(allowedFunctionsForSelectedPerson.map((f) => f.id));
    const hasUnauthorized = selectedFunctionsToAdd.some((id) => id && !allowedIds.has(id));
    if (hasUnauthorized) {
      showToast('Não é permitido atribuir função que não esteja vinculada ao perfil do integrante.', 'warning');
      return;
    }

    const validFuncIds = Array.from(
      new Set(selectedFunctionsToAdd.filter((id) => id && allowedIds.has(id)))
    );

    if (validFuncIds.length === 0) {
      showToast(
        allowedFunctionsForSelectedPerson.length === 0
          ? 'Este músico não possui funções vinculadas no cadastro de músicos.'
          : 'Selecione ao menos uma função para o músico.',
        'warning'
      );
      return;
    }

    const newParticipant: ScaleParticipant = {
      id: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      personId: selectedPersonToAdd,
      functionIds: validFuncIds,
    };

    setFormParticipants((prev) => [...prev, newParticipant]);
    setSelectedPersonToAdd('');
    setSelectedFunctionsToAdd(['']);
  };

  const handleRemoveParticipant = (participantId: string) => {
    setFormParticipants((prev) => prev.filter((p) => p.id !== participantId));
  };

  // When choosing person in dropdown, auto-fill their primary linked function
  const handleSelectPersonChange = (personId: string) => {
    setSelectedPersonToAdd(personId);
    const person = people.find((p) => p.id === personId);
    if (person && person.functionIds.length > 0) {
      const validFirst = person.functionIds.find((fid) => functions.some((f) => f.id === fid));
      setSelectedFunctionsToAdd([validFirst || '']);
    } else {
      setSelectedFunctionsToAdd(['']);
    }
  };

  const handleCancelOrBackFromSingleForm = () => {
    if (activeMonthlySlotKey) {
      setActiveMonthlySlotKey(null);
      setMonthlyStep(2);
      setViewMode('monthly_planner');
    } else if (returnToDetailScaleId) {
      const targetId = returnToDetailScaleId;
      setReturnToDetailScaleId(null);
      setEditingScaleId(null);
      setActiveScaleId(targetId);
      setViewMode('detail');
      onSelectScalePath?.(targetId);
    } else {
      handleBackToScalesList();
    }
  };

  const validateSingleScaleForm = (): boolean => {
    setFormError(null);

    if (!formDate) {
      setFormError('Selecione a data da escala.');
      return false;
    }

    if (formDate < todayStr) {
      const msg = 'Não é possível salvar ou alterar uma escala para uma data que já passou.';
      setFormError(msg);
      showToast(msg, 'warning');
      return false;
    }

    if (!formOccasion) {
      setFormError('Selecione uma ocasião compatível com a data escolhida.');
      return false;
    }

    if (!isOccasionAllowedForDate(formDate, formOccasion)) {
      setFormError(getIncompatibleOccasionMessage(formDate, formOccasion));
      return false;
    }

    if (!activeMonthlySlotKey) {
      const duplicate = findDuplicateOccasionScale(
        scales,
        formDate,
        formOccasion,
        editingScaleId
      );
      if (duplicate) {
        setFormError(getDuplicateOccasionMessage(formDate, formOccasion));
        return false;
      }
    }

    if (formOccasion === 'Outra (evento especial)' && !formTitle.trim()) {
      setFormError('Informe um título para identificar a ocasião especial.');
      return false;
    }

    // Validate all participants only use functions present in their person profile and have no unavailability on formDate
    for (const part of formParticipants) {
      const person = people.find((p) => p.id === part.personId);
      if (!person) {
        const msg = 'Um dos integrantes da escala não existe mais no cadastro de músicos.';
        setFormError(msg);
        return false;
      }
      const unavail = getPersonUnavailabilityOnDate(part.personId, formDate);
      if (unavail) {
        const msg = `O músico ${person.name} possui indisponibilidade registrada para ${formatDatePt(formDate)} e não pode ser escalado nessa data.`;
        setFormError(msg);
        showToast(msg, 'warning');
        return false;
      }
      const allowedSet = new Set(person.functionIds);
      if (part.functionIds.length === 0 || part.functionIds.some((fid) => !allowedSet.has(fid))) {
        const msg = `Existem funções atribuídas a ${person.name} que não pertencem ao perfil cadastrado.`;
        setFormError(msg);
        showToast(msg, 'warning');
        return false;
      }
    }

    return true;
  };

  const handleSaveSingleScale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateSingleScaleForm() || savingScale || !formOccasion) return;

    const existingScale = editingScaleId ? scales.find((s) => s.id === editingScaleId) : null;
    const currentSongs = existingScale ? existingScale.songs : [];

    const nextStatus: ScaleStatus =
      formParticipants.length > 0 && currentSongs.length > 0
        ? 'completa'
        : formParticipants.length > 0 || currentSongs.length > 0
        ? 'em_montagem'
        : 'pendente';

    const cleanTitle = formTitle.trim() || undefined;

    setSavingScale(true);
    try {
      if (editingScaleId) {
        const res = await updateScale(editingScaleId, {
          date: formDate,
          occasion: formOccasion,
          title: cleanTitle,
          participants: formParticipants,
          notes: formNotes.trim() || undefined,
          status: nextStatus,
        });
        if (!res.ok) {
          setFormError(res.error || 'Erro ao atualizar escala.');
          return;
        }

        if (activeMonthlySlotKey) {
          setMonthlySlots((prev) =>
            prev.map((slot) =>
              slot.key === activeMonthlySlotKey
                ? { ...slot, date: formDate, occasion: formOccasion, savedScaleId: editingScaleId }
                : slot
            )
          );
          setActiveMonthlySlotKey(null);
          setMonthlyStep(2);
          setViewMode('monthly_planner');
        } else {
          setReturnToDetailScaleId(null);
          setActiveScaleId(editingScaleId);
          setViewMode('detail');
          onSelectScalePath?.(editingScaleId);
        }
      } else {
        const res = await addScale({
          date: formDate,
          occasion: formOccasion,
          title: cleanTitle,
          participants: formParticipants,
          songs: [],
          notes: formNotes.trim() || undefined,
          status: formParticipants.length > 0 ? 'em_montagem' : 'pendente',
        });
        if (!res.ok || !res.id) {
          setFormError(res.error || 'Erro ao salvar escala.');
          return;
        }

        if (activeMonthlySlotKey) {
          const newScaleId = res.id;
          setMonthlySlots((prev) =>
            prev.map((slot) =>
              slot.key === activeMonthlySlotKey
                ? { ...slot, date: formDate, occasion: formOccasion, savedScaleId: newScaleId }
                : slot
            )
          );
          setActiveMonthlySlotKey(null);
          setMonthlyStep(2);
          setViewMode('monthly_planner');
        } else {
          setActiveScaleId(res.id);
          setViewMode('detail');
          onSelectScalePath?.(res.id);
        }
      }
    } finally {
      setSavingScale(false);
    }
  };

  // Monthly Planner calculations (Step 1) - generate an independent item for each selected occasion,
  // skipping combinations (date + occasion) already registered or already added manually
  const generatedMonthDates = useMemo(() => {
    const list: MonthlyPlanItem[] = [];
    const daysInMonth = new Date(planYear, planMonth, 0).getDate();

    const shouldIncludeAuto = (dateStr: string, occ: OccasionType): boolean => {
      if (findDuplicateOccasionScale(preExistingScales, dateStr, occ)) {
        return false;
      }
      if (findDuplicateOccasionScale(manualPlanItems, dateStr, occ)) {
        return false;
      }
      return true;
    };

    for (let day = 1; day <= daysInMonth; day++) {
      const dateObj = new Date(planYear, planMonth - 1, day);
      const dow = dateObj.getDay();
      const dateStr = `${planYear}-${String(planMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

      if (dateStr < todayStr) continue;

      if (dow === 0) {
        if (
          planOccasions.includes('Domingo de manhã') &&
          shouldIncludeAuto(dateStr, 'Domingo de manhã')
        ) {
          list.push({
            key: `auto_${dateStr}_Domingo de manhã`,
            date: dateStr,
            occasion: 'Domingo de manhã',
            isManual: false,
          });
        }
        if (
          planOccasions.includes('Domingo à noite') &&
          shouldIncludeAuto(dateStr, 'Domingo à noite')
        ) {
          list.push({
            key: `auto_${dateStr}_Domingo à noite`,
            date: dateStr,
            occasion: 'Domingo à noite',
            isManual: false,
          });
        }
      } else if (
        dow === 3 &&
        planOccasions.includes('Quarta-feira à noite') &&
        shouldIncludeAuto(dateStr, 'Quarta-feira à noite')
      ) {
        list.push({
          key: `auto_${dateStr}_Quarta-feira à noite`,
          date: dateStr,
          occasion: 'Quarta-feira à noite',
          isManual: false,
        });
      } else if (
        dow === 6 &&
        planOccasions.includes('Sábado à noite') &&
        shouldIncludeAuto(dateStr, 'Sábado à noite')
      ) {
        list.push({
          key: `auto_${dateStr}_Sábado à noite`,
          date: dateStr,
          occasion: 'Sábado à noite',
          isManual: false,
        });
      }
    }

    return list;
  }, [planYear, planMonth, planOccasions, todayStr, preExistingScales, manualPlanItems]);

  const allPlanItems = useMemo(() => {
    const combined = [...generatedMonthDates, ...manualPlanItems];
    return combined.sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (OCCASION_SORT_ORDER[a.occasion] ?? 99) - (OCCASION_SORT_ORDER[b.occasion] ?? 99)
    );
  }, [generatedMonthDates, manualPlanItems]);

  const selectedPlanItems = useMemo(
    () => allPlanItems.filter((item) => !uncheckedPlanKeys.includes(item.key)),
    [allPlanItems, uncheckedPlanKeys]
  );

  const togglePlanOccasion = (occ: OccasionType) => {
    setPlanOccasions((prev) =>
      prev.includes(occ) ? prev.filter((o) => o !== occ) : [...prev, occ]
    );
  };

  const togglePlanDateItem = (key: string) => {
    setUncheckedPlanKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleAddManualPlanDate = () => {
    setManualAddError(null);
    if (!manualDateInput) {
      setManualAddError('Selecione uma data.');
      return;
    }
    if (manualDateInput < todayStr) {
      setManualAddError('Não é possível adicionar uma data que já passou.');
      return;
    }
    if (!manualOccasionInput) {
      setManualAddError('Selecione uma ocasião compatível com a data escolhida.');
      return;
    }
    if (!isOccasionAllowedForDate(manualDateInput, manualOccasionInput)) {
      setManualAddError(getIncompatibleOccasionMessage(manualDateInput, manualOccasionInput));
      return;
    }

    const existingSavedDuplicate = findDuplicateOccasionScale(
      scales,
      manualDateInput,
      manualOccasionInput
    );
    if (existingSavedDuplicate) {
      setManualAddError(getDuplicateOccasionMessage(manualDateInput, manualOccasionInput));
      return;
    }

    const activePlanItems = allPlanItems.filter(
      (item) => !uncheckedPlanKeys.includes(item.key)
    );
    const duplicateInPlan = findDuplicateOccasionScale(
      activePlanItems,
      manualDateInput,
      manualOccasionInput
    );
    if (duplicateInPlan) {
      setManualAddError(
        `Já existe uma escala de "${manualOccasionInput}" incluída no planejamento para ${formatDatePt(manualDateInput)}.`
      );
      return;
    }

    const newItem: MonthlyPlanItem = {
      key: `manual_${manualDateInput}_${manualOccasionInput}_${Date.now()}`,
      date: manualDateInput,
      occasion: manualOccasionInput,
      isManual: true,
    };
    setManualPlanItems((prev) => [...prev, newItem]);
  };

  const handleRemovePlanItem = (item: MonthlyPlanItem) => {
    if (item.isManual) {
      setManualPlanItems((prev) => prev.filter((m) => m.key !== item.key));
      setConfirmedManualConflictKeys((prev) => prev.filter((k) => k !== item.key));
    } else {
      setUncheckedPlanKeys((prev) => (prev.includes(item.key) ? prev : [...prev, item.key]));
    }
  };

  const proceedToMonthlyStep2 = () => {
    setMonthlySlots((prev) => {
      // Preserve any already-saved slots if user went back to step 1 and adjusted dates
      return selectedPlanItems.map((item) => {
        const existingSlot = prev.find(
          (s) => s.key === item.key || (s.date === item.date && s.occasion === item.occasion && s.savedScaleId)
        );
        return {
          key: item.key,
          date: item.date,
          occasion: item.occasion,
          savedScaleId: existingSlot?.savedScaleId,
        };
      });
    });
    setConfirmPartialFinishOpen(false);
    setMonthlyStep(2);
  };

  const handleAdvanceToMonthlyStep2 = () => {
    if (selectedPlanItems.length === 0) return;

    const manualOccupiedItems = selectedPlanItems.filter(
      (item) =>
        item.isManual &&
        preExistingScalesByDate.has(item.date) &&
        !confirmedManualConflictKeys.includes(item.key)
    );

    if (manualOccupiedItems.length > 0) {
      const uniqueConflictDates = Array.from(
        new Set(manualOccupiedItems.map((item) => item.date))
      );
      setMonthlyConflictModal({
        conflictKeys: manualOccupiedItems.map((item) => item.key),
        conflictDates: uniqueConflictDates.map((date) => ({
          date,
          existingScales: preExistingScalesByDate.get(date) || [],
        })),
      });
      return;
    }

    proceedToMonthlyStep2();
  };

  const getSlotSavedScale = (slot: MonthlyPlanSlot): Scale | undefined => {
    if (!slot.savedScaleId) return undefined;
    return scales.find((s) => s.id === slot.savedScaleId);
  };

  const completedSlotsCount = monthlySlots.filter((slot) => !!getSlotSavedScale(slot)).length;
  const pendingSlotsCount = monthlySlots.length - completedSlotsCount;

  const handleClickMonthlySlot = (slot: MonthlyPlanSlot) => {
    const savedScale = getSlotSavedScale(slot);
    if (savedScale) {
      openSingleScaleEdit(savedScale, slot.key);
    } else {
      openSingleScaleCreate({
        date: slot.date,
        occasion: slot.occasion,
        slotKey: slot.key,
      });
    }
  };

  const handleFinishMonthlyPlan = (force = false) => {
    if (completedSlotsCount === 0) {
      showToast('Preencha e salve ao menos uma escala antes de finalizar o planejamento.', 'warning');
      return;
    }
    if (pendingSlotsCount > 0 && !force) {
      setConfirmPartialFinishOpen(true);
      return;
    }
    setConfirmPartialFinishOpen(false);
    setMonthFilter(`${planYear}-${String(planMonth).padStart(2, '0')}`);
    setViewMode('list');
    showToast(`Planejamento mensal finalizado! ${completedSlotsCount} escala(s) cadastrada(s).`);
  };

  // Synchronous view/scale resolution prevents any intermediate render of the scales list
  const effectiveViewMode: ScaleViewMode = openEditScaleIdTrigger
    ? isLeader
      ? 'single_form'
      : 'detail'
    : selectedScaleIdTrigger
    ? 'detail'
    : viewMode;

  const effectiveActiveScaleId: string | null =
    openEditScaleIdTrigger && !isLeader
      ? openEditScaleIdTrigger
      : selectedScaleIdTrigger || activeScaleId;

  // Repertoire inside Scale Detail
  const activeScale = scales.find((s) => s.id === effectiveActiveScaleId);

  const openAddSongsModalForScale = (scale: Scale) => {
    if (!canManageRepertoire) return;
    setRepertoireTargetScaleId(scale.id);
    setSongModalSearch('');
    const orderedIds = [...scale.songs]
      .sort((a, b) => a.order - b.order)
      .map((s) => s.songId);
    setSelectedSongIdsForModal(Array.from(new Set(orderedIds)));
    setAddSongsModalOpen(true);
  };

  const openAddSongsModal = () => {
    if (!activeScale) return;
    openAddSongsModalForScale(activeScale);
  };

  const handleConfirmAddSongs = async () => {
    const targetScale = scales.find((s) => s.id === (repertoireTargetScaleId || activeScale?.id));
    if (!targetScale || savingRepertoire) return;

    const uniqueSelected = Array.from(new Set(selectedSongIdsForModal));
    const existingKept = [...targetScale.songs]
      .sort((a, b) => a.order - b.order)
      .filter((s) => uniqueSelected.includes(s.songId));
    const existingIds = new Set(existingKept.map((s) => s.songId));
    const newlyAdded = uniqueSelected
      .filter((id) => !existingIds.has(id))
      .map((id, idx) => ({
        songId: id,
        order: existingKept.length + idx + 1,
      }));

    const finalSongs: ScaleSongItem[] = [...existingKept, ...newlyAdded].map((s, idx) => ({
      ...s,
      order: idx + 1,
    }));

    setSavingRepertoire(true);
    const res = await updateScaleSongs(targetScale.id, finalSongs);
    setSavingRepertoire(false);
    if (res.ok) {
      showToast('Repertório da escala atualizado!');
      setAddSongsModalOpen(false);
      setRepertoireTargetScaleId(null);
    }
  };

  const handleMoveSongForScale = async (
    scale: Scale,
    index: number,
    direction: 'up' | 'down'
  ) => {
    if (!canManageRepertoire || reorderingScaleId) return;
    const arr = [...scale.songs]
      .filter((item) => songs.some((s) => s.id === item.songId))
      .sort((a, b) => a.order - b.order);
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= arr.length) return;
    const temp = arr[index];
    arr[index] = arr[target];
    arr[target] = temp;

    setReorderingScaleId(scale.id);
    await updateScaleSongs(
      scale.id,
      arr.map((s, idx) => ({ ...s, order: idx + 1 }))
    );
    setReorderingScaleId(null);
  };

  const handleMoveSong = async (index: number, direction: 'up' | 'down') => {
    if (!activeScale) return;
    await handleMoveSongForScale(activeScale, index, direction);
  };

  const handleCopyWhatsApp = (scale: Scale) => {
    const text = formatScaleForWhatsApp(scale, people, functions, songs);
    navigator.clipboard.writeText(text);
    setCopiedId(scale.id);
    showToast('Resumo da escala copiado para compartilhar!');
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'scale') {
      await deleteScale(deleteTarget.scale.id);
      if (effectiveActiveScaleId === deleteTarget.scale.id) {
        handleBackToScalesList();
      }
    } else if (deleteTarget.kind === 'scale_song') {
      await removeSongFromScale(deleteTarget.scaleId, deleteTarget.songId);
    }
    setDeleteTarget(null);
  };

  const getDeleteItemLabel = () => {
    if (!deleteTarget) return undefined;
    if (deleteTarget.kind === 'scale') {
      const sc = deleteTarget.scale;
      return `${formatDatePt(sc.date)} — ${sc.title ? `${sc.title} (${sc.occasion})` : sc.occasion}`;
    }
    return `Música no repertório: ${deleteTarget.songTitle}`;
  };

  // Available months from existing scales
  const availableMonths = Array.from(new Set(scales.map((s) => s.date.slice(0, 7)))).sort();

  const filteredScales = scales
    .filter((s) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        s.occasion.toLowerCase().includes(q) ||
        (s.title && s.title.toLowerCase().includes(q)) ||
        formatDatePt(s.date).includes(q);
      const matchesMonth = monthFilter === 'todos' || s.date.startsWith(monthFilter);
      const matchesStatus = statusFilter === 'todos' || s.status === statusFilter;
      return matchesSearch && matchesMonth && matchesStatus;
    })
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (OCCASION_SORT_ORDER[a.occasion] ?? 99) - (OCCASION_SORT_ORDER[b.occasion] ?? 99)
    );

  const scalesPagination = usePagination(filteredScales, 5);

  return (
    <div className="space-y-6">
      {/* ===================================================================== */}
      {/* LISTAGEM DE ESCALAS                                                   */}
      {/* ===================================================================== */}
      {effectiveViewMode === 'list' && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-4">
            <div>
              <h1 className="text-base font-bold text-ink">Escalas</h1>
              <p className="text-xs text-ink-muted mt-0.5">
                {isLeader
                  ? 'Organize escalas individuais por data ou crie o planejamento completo do mês.'
                  : isUnlinkedUser
                  ? 'Consulte as escalas do ministério, os integrantes participantes e o repertório.'
                  : 'Consulte as escalas do ministério e gerencie as músicas do repertório.'}
              </p>
            </div>

            {isLeader && (
              <button
                type="button"
                onClick={() => setChoiceModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg shadow-xs transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nova escala</span>
              </button>
            )}
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Pesquisar por título, ocasião ou data..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  scalesPagination.resetPage();
                }}
                className="w-full pl-9 pr-4 py-2 text-xs bg-surface border border-line rounded-lg text-ink"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={monthFilter}
                onChange={(e) => {
                  setMonthFilter(e.target.value);
                  scalesPagination.resetPage();
                }}
                className="text-xs bg-surface border border-line rounded-lg px-3 py-2 text-ink"
              >
                <option value="todos">Todos os meses</option>
                {availableMonths.map((ym) => {
                  const [y, m] = ym.split('-');
                  return (
                    <option key={ym} value={ym}>
                      {getMonthNamePt(Number(m) - 1)} / {y}
                    </option>
                  );
                })}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'todos' | ScaleStatus);
                  scalesPagination.resetPage();
                }}
                className="text-xs bg-surface border border-line rounded-lg px-3 py-2 text-ink"
              >
                <option value="todos">Todas as situações</option>
                <option value="pendente">Pendente</option>
                <option value="em_montagem">Em montagem</option>
                <option value="completa">Confirmada</option>
              </select>
            </div>
          </div>

          {/* Scales List (Desktop Table + Mobile Expandable Cards) */}
          <div className="bg-surface border border-line rounded-xl overflow-hidden">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line bg-app-bg">
                    <th className="py-3 px-4 font-semibold text-ink whitespace-nowrap">Data</th>
                    <th className="py-3 px-3 font-semibold text-ink min-w-[200px] whitespace-nowrap">Título / Ocasião</th>
                    <th className="py-3 px-3 font-semibold text-ink text-center whitespace-nowrap">Músicos</th>
                    <th className="py-3 px-3 font-semibold text-ink text-center whitespace-nowrap">Músicas</th>
                    <th className="py-3 px-3 font-semibold text-ink whitespace-nowrap">Situação</th>
                    <th className="py-3 px-4 font-semibold text-ink text-right whitespace-nowrap">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {scalesPagination.paginatedItems.map((scale) => {
                    const statusMeta = getScaleStatusMeta(scale.status);
                    return (
                      <tr
                        key={scale.id}
                        onClick={() => openScaleDetail(scale.id)}
                        className="hover:bg-app-bg transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 font-mono font-semibold text-ink tabular-nums whitespace-nowrap">
                          {formatDatePt(scale.date)}
                        </td>
                        <td className="py-3 px-3 min-w-[200px]">
                          {scale.title ? (
                            <div>
                              <p className="font-semibold text-ink">{scale.title}</p>
                              <p className="text-[11px] text-ink-muted">{scale.occasion}</p>
                            </div>
                          ) : (
                            <span className="font-medium text-ink">{scale.occasion}</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center font-mono tabular-nums text-ink whitespace-nowrap">
                          {scale.participants.length}
                        </td>
                        <td className="py-3 px-3 text-center font-mono tabular-nums text-ink whitespace-nowrap">
                          {scale.songs.length}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${statusMeta.bg} ${statusMeta.text}`}
                          >
                            <ScaleStatusIcon status={scale.status} className="w-3 h-3 shrink-0" />
                            <span>{statusMeta.label}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div
                            className="flex items-center justify-end gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => openScaleDetail(scale.id)}
                              className="p-1.5 text-ink-muted hover:text-brand-primary hover:bg-brand-primary-soft rounded transition-colors"
                              title="Ver detalhes e repertório"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {isLeader && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openSingleScaleEdit(scale)}
                                  className="p-1.5 text-ink-muted hover:text-ink hover:bg-app-bg rounded transition-colors"
                                  title="Editar escala"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget({ kind: 'scale', scale })}
                                  className="p-1.5 text-ink-muted hover:text-status-error hover:bg-status-error-soft rounded transition-colors"
                                  title="Excluir"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {scalesPagination.paginatedItems.length > 0 && (
              <div className="md:hidden p-3 space-y-3 bg-app-bg/50">
                {scalesPagination.paginatedItems.map((scale) => {
                  const statusMeta = getScaleStatusMeta(scale.status);
                  const orderedSongs = [...scale.songs]
                    .filter((item) => songs.some((s) => s.id === item.songId))
                    .sort((a, b) => a.order - b.order);

                  return (
                    <ExpandableCard
                      key={scale.id}
                      ariaLabel={`Expandir escala ${scale.title || scale.occasion}`}
                      header={
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-ink tabular-nums">
                              {formatDatePt(scale.date)} · {getDayOfWeekName(scale.date)}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${statusMeta.bg} ${statusMeta.text}`}
                            >
                              <ScaleStatusIcon status={scale.status} className="w-3 h-3 shrink-0" />
                              <span>{statusMeta.label}</span>
                            </span>
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-ink leading-snug">
                              {scale.title || scale.occasion}
                            </p>
                            {scale.title && (
                              <p className="text-xs text-ink-muted mt-0.5">{scale.occasion}</p>
                            )}
                          </div>
                        </div>
                      }
                    >
                      {/* Resumo e Observações */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-muted font-mono tabular-nums">
                          <span>{scale.participants.length} músicos</span>
                          <span aria-hidden="true">·</span>
                          <span>{orderedSongs.length} músicas</span>
                        </div>

                        {scale.notes && (
                          <div className="p-2.5 bg-app-bg border border-line rounded-lg text-ink leading-relaxed">
                            <strong className="text-ink">Observações:</strong> {scale.notes}
                          </div>
                        )}
                      </div>

                      {/* Músicos escalados */}
                      <div className="pt-2 border-t border-line/70 space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-brand-primary" />
                          <span>Músicos escalados</span>
                        </p>
                        {scale.participants.length > 0 ? (
                          <div className="space-y-1.5 bg-app-bg border border-line rounded-lg p-2.5">
                            {scale.participants.map((item) => {
                              const person = people.find((p) => p.id === item.personId);
                              const fnNames = (item.functionIds || [])
                                .map((fid) => functions.find((f) => f.id === fid)?.name)
                                .filter(Boolean)
                                .join(' · ');
                              const unavail = getPersonUnavailabilityOnDate(item.personId, scale.date);

                              return (
                                <div key={item.id} className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="font-semibold text-ink">
                                      {person?.name || 'Músico'}
                                    </p>
                                    <p className="text-[11px] text-brand-secondary font-medium">
                                      {fnNames || 'Sem função definida'}
                                    </p>
                                  </div>
                                  {unavail && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-status-error shrink-0">
                                      <AlertTriangle className="w-3 h-3" />
                                      <span>Bloqueio</span>
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-ink-muted">Nenhum músico escalado.</p>
                        )}
                      </div>

                      {/* Repertório */}
                      <div className="pt-2 border-t border-line/70 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted flex items-center gap-1.5">
                            <Music className="w-3.5 h-3.5 text-brand-secondary" />
                            <span>Repertório</span>
                          </p>
                          {canManageRepertoire && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openAddSongsModalForScale(scale);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-brand-primary bg-brand-primary-soft hover:bg-brand-primary-border/40 border border-brand-primary-border rounded-lg transition-colors"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Adicionar música</span>
                            </button>
                          )}
                        </div>

                        {orderedSongs.length > 0 ? (
                          <div className="divide-y divide-line/60 bg-app-bg border border-line rounded-lg">
                            {orderedSongs.map((item, idx, arr) => {
                              const song = songs.find((s) => s.id === item.songId);
                              if (!song) return null;
                              const isBusy = reorderingScaleId === scale.id;
                              return (
                                <div
                                  key={item.songId}
                                  className="p-2.5 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0 flex items-center gap-2">
                                    <span className="font-mono font-bold text-ink-muted shrink-0">
                                      {idx + 1}.
                                    </span>
                                    <div className="min-w-0">
                                      <p className="font-medium text-ink truncate">
                                        {song.title}
                                      </p>
                                      <p className="font-mono text-[11px] font-bold text-brand-secondary">
                                        Tom: {song.churchKey || song.originalKey}
                                      </p>
                                    </div>
                                  </div>

                                  {canManageRepertoire && (
                                    <div
                                      className="flex items-center gap-1 shrink-0"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <button
                                        type="button"
                                        disabled={idx === 0 || isBusy}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleMoveSongForScale(scale, idx, 'up');
                                        }}
                                        aria-label={`Subir ${song.title}`}
                                        title="Mover para cima"
                                        className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-line bg-surface text-ink-muted hover:text-ink hover:bg-app-bg disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                                      >
                                        <ChevronUp className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={idx === arr.length - 1 || isBusy}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleMoveSongForScale(scale, idx, 'down');
                                        }}
                                        aria-label={`Descer ${song.title}`}
                                        title="Mover para baixo"
                                        className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-line bg-surface text-ink-muted hover:text-ink hover:bg-app-bg disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                                      >
                                        <ChevronDown className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setDeleteTarget({
                                            kind: 'scale_song',
                                            scaleId: scale.id,
                                            songId: song.id,
                                            songTitle: song.title,
                                          });
                                        }}
                                        aria-label={`Remover ${song.title}`}
                                        title="Remover música"
                                        className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-status-error-border bg-status-error-soft text-status-error hover:bg-status-error-border/40 transition-colors"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-ink-muted">Repertório ainda não definido.</p>
                        )}
                      </div>

                      {/* Ações */}
                      <div className="pt-2.5 border-t border-line/70 grid grid-cols-1 min-[320px]:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyWhatsApp(scale)}
                          className="min-[320px]:col-span-2 inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-2 text-xs font-medium text-ink bg-surface hover:bg-app-bg border border-line rounded-lg transition-colors text-center leading-tight"
                        >
                          {copiedId === scale.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-status-success shrink-0" />
                              <span className="text-status-success font-semibold">Copiado!</span>
                            </>
                          ) : (
                            <>
                              <Share2 className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                              <span>Copiar resumo</span>
                            </>
                          )}
                        </button>

                        {isLeader && (
                          <>
                            <button
                              type="button"
                              onClick={() => openSingleScaleEdit(scale)}
                              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-2 text-xs font-medium text-ink bg-surface hover:bg-app-bg border border-line rounded-lg transition-colors text-center leading-tight"
                            >
                              <Edit2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ kind: 'scale', scale })}
                              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-2 text-xs font-medium text-status-error bg-status-error-soft hover:bg-status-error-border/40 border border-status-error-border rounded-lg transition-colors text-center leading-tight"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Excluir</span>
                            </button>
                          </>
                        )}
                      </div>
                    </ExpandableCard>
                  );
                })}
              </div>
            )}

            {filteredScales.length === 0 && (
              <div className="p-10 text-center text-ink-muted">
                <CalendarCheck className="w-8 h-8 mx-auto text-line mb-2" />
                <p className="text-sm font-semibold text-ink">Nenhuma escala encontrada</p>
                <p className="text-xs text-ink-muted mt-1">
                  {isLeader
                    ? 'Clique em "Nova escala" para criar uma escala avulsa ou planejar o mês inteiro.'
                    : 'Nenhuma escala corresponde aos filtros informados.'}
                </p>
              </div>
            )}

            <PaginationBar
              totalItems={scalesPagination.totalItems}
              startIndex={scalesPagination.startIndex}
              endIndex={scalesPagination.endIndex}
              currentPage={scalesPagination.currentPage}
              totalPages={scalesPagination.totalPages}
              pageSize={scalesPagination.pageSize}
              singularLabel="escala"
              pluralLabel="escalas"
              onPageChange={scalesPagination.setPage}
              onPageSizeChange={scalesPagination.changePageSize}
            />
          </div>
        </>
      )}

      {/* ===================================================================== */}
      {/* CADASTRO / EDIÇÃO DE ESCALA DE UM DIA (Reutilizado no Planej. Mensal) */}
      {/* ===================================================================== */}
      {effectiveViewMode === 'single_form' && (
        openEditScaleIdTrigger && editingScaleId !== openEditScaleIdTrigger && stateLoading ? (
          <div className="max-w-3xl mx-auto w-full bg-surface border border-line rounded-xl p-10 text-center space-y-2">
            <div className="w-8 h-8 rounded-full border-2 border-brand-primary border-t-transparent animate-spin mx-auto" />
            <p className="text-xs font-medium text-ink-muted">Carregando detalhes da escala...</p>
          </div>
        ) : (
        <div className="max-w-3xl mx-auto w-full space-y-5">
          <button
            type="button"
            onClick={handleCancelOrBackFromSingleForm}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-brand-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>
              {activeMonthlySlotKey ? 'Voltar para datas do planejamento' : 'Voltar'}
            </span>
          </button>

          <div className="bg-surface border border-line rounded-xl p-6">
            <h2 className="text-base font-bold text-ink">
              {editingScaleId ? 'Editar escala' : 'Cadastrar escala de um dia'}
            </h2>
            <p className="text-xs text-ink-muted mt-0.5 mb-5">
              Defina a data, o tipo de ocasião, o título (quando necessário) e atribua os músicos e suas funções.
            </p>

            <form onSubmit={handleSaveSingleScale} className="space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-ink mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    min={todayStr}
                    value={formDate}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setFormDate(nextDate);
                      setFormError(null);
                      if (
                        formOccasion &&
                        (!nextDate || !isOccasionAllowedForDate(nextDate, formOccasion))
                      ) {
                        setFormOccasion('');
                      }
                    }}
                    className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                  />
                </div>

                <div>
                  <label className="block font-medium text-ink mb-1">Tipo de ocasião *</label>
                  <select
                    required
                    value={formOccasion}
                    disabled={!formDate}
                    onChange={(e) => {
                      setFormOccasion(e.target.value as OccasionType | '');
                      setFormError(null);
                    }}
                    className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink disabled:bg-app-bg disabled:text-ink-muted"
                  >
                    <option value="">
                      {formDate
                        ? 'Selecione uma ocasião...'
                        : 'Selecione uma data primeiro...'}
                    </option>
                    {allowedSingleFormOccasions.map((occ) => (
                      <option key={occ} value={occ}>
                        {occ}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-medium text-ink mb-1">
                    {formOccasion === 'Outra (evento especial)' ? 'Título *' : 'Título (opcional)'}
                  </label>
                  <input
                    type="text"
                    required={formOccasion === 'Outra (evento especial)'}
                    value={formTitle}
                    onChange={(e) => {
                      setFormTitle(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="Ex: Culto de Celebração, Congresso de Jovens, Conferência, Culto Especial..."
                    className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                  />
                </div>
              </div>

              {(() => {
                const duplicateMsg =
                  !activeMonthlySlotKey && singleDayDuplicateScale && formOccasion
                    ? getDuplicateOccasionMessage(formDate, formOccasion)
                    : null;
                const displayError = formError || duplicateMsg;
                if (!displayError) return null;
                return (
                  <div className="p-3 bg-status-error-soft border border-status-error-border rounded-lg text-status-error flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-status-error shrink-0" />
                    <span>{displayError}</span>
                  </div>
                );
              })()}

              {/* Seleção de músicos e múltiplas funções */}
              <div className="pt-3 border-t border-line/70 space-y-3">
                <label className="block font-semibold text-ink">
                  Músicos participantes ({formParticipants.length})
                </label>

                {formParticipants.length > 0 && (
                  <div className="divide-y divide-line/60 border border-line rounded-lg">
                    {formParticipants.map((item) => {
                      const person = people.find((p) => p.id === item.personId);
                      const fnNames = (item.functionIds || [])
                        .map((fid) => functions.find((f) => f.id === fid)?.name)
                        .filter(Boolean);
                      const unavail = getPersonUnavailabilityOnDate(item.personId, formDate);

                      return (
                        <div
                          key={item.id}
                          className="p-3 flex items-center justify-between gap-2 bg-surface"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-ink">
                                {person?.name || 'Músico'}
                              </span>
                              {fnNames.length > 0 && (
                                <>
                                  <span className="text-ink-muted">·</span>
                                  <span className="text-brand-secondary font-medium">
                                    {fnNames.join(' · ')}
                                  </span>
                                </>
                              )}
                            </div>
                            {unavail && (
                              <p className="text-[11px] text-status-error font-medium mt-0.5 flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                <span>
                                  Indisponível em {formatDatePt(formDate)}
                                  {unavail.reason ? `: ${unavail.reason}` : ''}
                                </span>
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveParticipant(item.id)}
                            className="p-1 text-ink-muted hover:text-status-error hover:bg-status-error-soft rounded transition-colors"
                            title="Remover músico"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Add musician controls */}
                <div className="p-3.5 bg-app-bg border border-line rounded-lg space-y-3">
                  <p className="text-[11px] font-semibold text-ink-muted">
                    Adicionar integrante à escala
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start">
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-medium text-ink-muted mb-1">
                        Músico
                      </label>
                      <select
                        value={selectedPersonToAdd}
                        onChange={(e) => handleSelectPersonChange(e.target.value)}
                        className="w-full px-2.5 py-2 border border-line rounded-lg bg-surface text-ink"
                      >
                        <option value="">
                          {availablePeopleToAdd.length === 0
                            ? 'Todos os músicos disponíveis já foram incluídos'
                            : 'Selecionar músico...'}
                        </option>
                        {availablePeopleToAdd.map((p) => {
                          const unavail = getPersonUnavailabilityOnDate(p.id, formDate);
                          return (
                            <option key={p.id} value={p.id}>
                              {p.name} {unavail ? '(Indisponível)' : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div className="sm:col-span-5 space-y-2">
                      <label className="block text-[11px] font-medium text-ink-muted mb-1">
                        Função
                      </label>
                      {selectedFunctionsToAdd.map((selectedFnId, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <select
                            value={selectedFnId}
                            disabled={!selectedPersonToAdd || allowedFunctionsForSelectedPerson.length === 0}
                            onChange={(e) => handleChangeFunctionSelect(idx, e.target.value)}
                            className="w-full px-2.5 py-2 border border-line rounded-lg bg-surface text-ink disabled:bg-app-bg disabled:text-ink-muted"
                          >
                            <option value="">
                              {!selectedPersonToAdd
                                ? 'Selecione um músico primeiro...'
                                : allowedFunctionsForSelectedPerson.length === 0
                                ? 'Músico sem funções vinculadas'
                                : 'Selecionar função...'}
                            </option>
                            {allowedFunctionsForSelectedPerson.map((fn) => {
                              const alreadyPickedElsewhere = selectedFunctionsToAdd.some(
                                (otherId, otherIdx) => otherIdx !== idx && otherId === fn.id
                              );
                              return (
                                <option
                                  key={fn.id}
                                  value={fn.id}
                                  disabled={alreadyPickedElsewhere}
                                >
                                  {fn.name}
                                  {alreadyPickedElsewhere ? ' (já selecionada)' : ''}
                                </option>
                              );
                            })}
                          </select>

                          {idx === 0 ? (
                            <button
                              type="button"
                              disabled={!selectedPersonToAdd || allowedFunctionsForSelectedPerson.length === 0}
                              onClick={handleAddFunctionSelect}
                              className="p-2 border border-line bg-surface hover:bg-app-bg disabled:opacity-40 text-ink rounded-lg shrink-0 transition-colors"
                              title="Adicionar mais uma função para este músico"
                              aria-label="Adicionar função"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRemoveFunctionSelect(idx)}
                              className="p-2 border border-line bg-surface hover:bg-status-error-soft hover:text-status-error text-ink-muted rounded-lg shrink-0 transition-colors"
                              title="Remover função"
                              aria-label="Remover função"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                      {selectedPersonObj && allowedFunctionsForSelectedPerson.length === 0 && (
                        <p className="text-[11px] text-status-warning font-medium">
                          Este músico não possui funções vinculadas no cadastro de Músicos.
                        </p>
                      )}
                    </div>

                    <div className="sm:col-span-2 sm:pt-5">
                      <button
                        type="button"
                        onClick={handleAddParticipant}
                        disabled={
                          !selectedPersonToAdd ||
                          allowedFunctionsForSelectedPerson.length === 0 ||
                          Boolean(selectedPersonUnavailability)
                        }
                        className="w-full px-3 py-2 bg-brand-primary text-white font-semibold rounded-lg hover:bg-brand-primary-hover disabled:opacity-40 whitespace-nowrap transition-colors"
                      >
                        Incluir
                      </button>
                    </div>
                  </div>

                  {/* Blocking alert if selected person is unavailable on formDate */}
                  {selectedPersonUnavailability && (
                    <div className="p-2.5 bg-status-error-soft border border-status-error-border rounded-lg text-[11px] text-status-error flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-status-error shrink-0" />
                      <span>
                        Inclusão bloqueada: este músico informou indisponibilidade para{' '}
                        <strong>{formatDatePt(formDate)}</strong>
                        {selectedPersonUnavailability.reason
                          ? ` (${selectedPersonUnavailability.reason})`
                          : ''}
                        {' '}e não pode ser adicionado a esta escala.
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-medium text-ink mb-1">Observações</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Horário de passagem de som, avisos para a equipe..."
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-line/70">
                <button
                  type="button"
                  onClick={handleCancelOrBackFromSingleForm}
                  className="px-4 py-2 text-xs font-medium text-ink-muted hover:text-ink hover:bg-app-bg rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingScale || isSingleDuplicateBlocked}
                  className={`px-5 py-2 text-xs font-semibold rounded-lg transition-colors ${
                    isSingleDuplicateBlocked
                      ? 'bg-ink-muted/25 text-ink-muted border border-line opacity-60 cursor-not-allowed shadow-none'
                      : 'text-white bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-40 disabled:cursor-not-allowed shadow-xs'
                  }`}
                >
                  {savingScale
                    ? 'Salvando...'
                    : editingScaleId
                    ? 'Salvar alterações'
                    : 'Salvar escala'}
                </button>
              </div>
            </form>
          </div>
        </div>
        )
      )}

      {/* ===================================================================== */}
      {/* PLANEJAMENTO MENSAL DE ESCALAS (ETAPA 1 E ETAPA 2)                    */}
      {/* ===================================================================== */}
      {effectiveViewMode === 'monthly_planner' && (
        <div className="max-w-5xl mx-auto w-full space-y-5">
          <button
            type="button"
            onClick={() => {
              if (monthlyStep === 2) {
                setMonthlyStep(1);
                setConfirmPartialFinishOpen(false);
              } else {
                setViewMode('list');
              }
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-brand-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>
              {monthlyStep === 2
                ? 'Voltar para seleção de datas'
                : 'Voltar para listagem de escalas'}
            </span>
          </button>

          {monthlyStep === 1 && (
            <div className="bg-surface border border-line rounded-xl p-6 space-y-6">
              <div>
                <h2 className="text-base font-bold text-ink">
                  Planejamento mensal de escalas
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Selecione os dias da semana para identificação automática, adicione datas específicas manualmente e avance para preencher cada escala individualmente.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 text-xs">
                {/* Left Column: Month/Year + Automatic Occasions + Manual Date */}
                <div className="md:col-span-5 space-y-5">
                  <div className="space-y-2.5">
                    <h3 className="font-bold text-ink">1. Mês e ano</h3>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={planMonth}
                        onChange={(e) => {
                          setPlanMonth(Number(e.target.value));
                          setUncheckedPlanKeys([]);
                          setManualPlanItems([]);
                          setConfirmedManualConflictKeys([]);
                          setMonthlyConflictModal(null);
                        }}
                        className="px-3 py-2 border border-line rounded-lg bg-surface text-ink font-medium"
                      >
                        {Array.from({ length: 12 }).map((_, idx) => (
                          <option key={idx + 1} value={idx + 1}>
                            {getMonthNamePt(idx)}
                          </option>
                        ))}
                      </select>

                      <select
                        value={planYear}
                        onChange={(e) => {
                          setPlanYear(Number(e.target.value));
                          setUncheckedPlanKeys([]);
                          setManualPlanItems([]);
                          setConfirmedManualConflictKeys([]);
                          setMonthlyConflictModal(null);
                        }}
                        className="px-3 py-2 border border-line rounded-lg bg-surface text-ink font-mono font-medium"
                      >
                        <option value={2026}>2026</option>
                        <option value={2027}>2027</option>
                        <option value={2028}>2028</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-line/70">
                    <h3 className="font-bold text-ink">
                      2. Dias da semana (identificação automática)
                    </h3>
                    <div className="space-y-2">
                      {WEEKLY_OCCASION_OPTIONS.map((occ) => {
                        const checked = planOccasions.includes(occ);
                        return (
                          <label
                            key={occ}
                            className={`flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                              checked
                                ? 'bg-brand-secondary-soft border-brand-secondary text-ink font-semibold'
                                : 'bg-surface border-line text-ink hover:bg-app-bg'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePlanOccasion(occ)}
                              className="rounded"
                            />
                            <span>{occ}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Manual specific date adder */}
                  <div className="space-y-2.5 pt-3 border-t border-line/70">
                    <h3 className="font-bold text-ink">
                      3. Adicionar data específica manualmente
                    </h3>
                    <p className="text-[11px] text-ink-muted">
                      Inclua eventos extras, cultos especiais ou outros dias fora da rotina semanal.
                    </p>
                    <div className="p-3 bg-app-bg border border-line rounded-xl space-y-2.5">
                      <div>
                        <label className="block font-medium text-ink mb-1">Data</label>
                        <input
                          type="date"
                          min={todayStr}
                          value={manualDateInput}
                          onChange={(e) => {
                            const nextDate = e.target.value;
                            setManualDateInput(nextDate);
                            setManualAddError(null);
                            if (
                              manualOccasionInput &&
                              (!nextDate || !isOccasionAllowedForDate(nextDate, manualOccasionInput))
                            ) {
                              setManualOccasionInput('');
                            }
                          }}
                          className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                        />
                      </div>

                      <div>
                        <label className="block font-medium text-ink mb-1">Ocasião</label>
                        <select
                          value={manualOccasionInput}
                          disabled={!manualDateInput}
                          onChange={(e) => {
                            setManualOccasionInput(e.target.value as OccasionType | '');
                            setManualAddError(null);
                          }}
                          className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink disabled:bg-app-bg disabled:text-ink-muted"
                        >
                          <option value="">
                            {manualDateInput
                              ? 'Selecione uma ocasião...'
                              : 'Selecione uma data primeiro...'}
                          </option>
                          {allowedManualPlanOccasions.map((occ) => (
                            <option key={occ} value={occ}>
                              {occ}
                            </option>
                          ))}
                        </select>
                      </div>

                      {manualAddError && (
                        <p className="text-[11px] text-status-error font-medium">{manualAddError}</p>
                      )}

                      {!manualAddError &&
                        manualOccasionInput === 'Outra (evento especial)' &&
                        manualDateInput &&
                        (preExistingScalesByDate.get(manualDateInput)?.length || 0) > 0 && (
                          <div className="p-2.5 bg-status-warning-soft border border-status-warning-border rounded-lg text-[11px] text-status-warning flex items-start gap-2">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>
                              Já existem escalas cadastradas em {formatDatePt(manualDateInput)}. Ao adicionar e avançar, será solicitada confirmação.
                            </span>
                          </div>
                        )}

                      <button
                        type="button"
                        onClick={handleAddManualPlanDate}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-brand-primary bg-brand-primary-soft hover:bg-brand-primary-border/40 border border-brand-primary-border rounded-lg transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Adicionar data</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right Column: All selected dates preview & Next */}
                <div className="md:col-span-7 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-ink">
                      4. Datas selecionadas ({getMonthNamePt(planMonth - 1)}/{planYear})
                    </h3>
                    <span className="text-ink-muted">
                      <strong className="font-mono text-brand-secondary">{selectedPlanItems.length}</strong> escala(s) selecionada(s)
                    </span>
                  </div>

                  <div className="border border-line rounded-xl divide-y divide-line/60 max-h-[440px] overflow-y-auto">
                    {allPlanItems.map((item) => {
                      const isChecked = !uncheckedPlanKeys.includes(item.key);
                      const dayName = getDayOfWeekName(item.date);
                      const hasPreExistingOnDate =
                        item.isManual && (preExistingScalesByDate.get(item.date)?.length || 0) > 0;
                      return (
                        <div
                          key={item.key}
                          className={`flex items-center justify-between p-3 transition-colors ${
                            isChecked ? 'bg-surface hover:bg-app-bg' : 'bg-app-bg text-ink-muted'
                          }`}
                        >
                          <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => togglePlanDateItem(item.key)}
                              className="rounded"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`font-mono font-bold ${isChecked ? 'text-ink' : 'text-ink-muted'}`}>
                                  {formatDatePt(item.date)}
                                </span>
                                <span className="text-ink-muted">—</span>
                                <span className="font-medium">{dayName}</span>
                                {item.isManual && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand-secondary-soft text-brand-secondary border border-brand-secondary-border">
                                    Manual
                                  </span>
                                )}
                                {hasPreExistingOnDate && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-status-warning-soft text-status-warning border border-status-warning-border">
                                    Já existem escalas nesta data
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-ink-muted mt-0.5 truncate">
                                {item.occasion}
                              </p>
                            </div>
                          </label>

                          <button
                            type="button"
                            onClick={() => handleRemovePlanItem(item)}
                            className="p-1.5 text-ink-muted hover:text-status-error hover:bg-status-error-soft rounded shrink-0 transition-colors"
                            title="Remover data"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}

                    {allPlanItems.length === 0 && (
                      <div className="p-10 text-center text-ink-muted">
                        Nenhuma data disponível para planejamento neste filtro. Selecione dias da semana ou adicione uma data manualmente.
                      </div>
                    )}
                  </div>

                  {/* Preview & Next button */}
                  <div className="p-4 bg-app-bg border border-line rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-ink">
                        {selectedPlanItems.length} escala(s) pronta(s) para preenchimento
                      </p>
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        Na próxima etapa você poderá clicar em cada ocasião selecionada para cadastrar a respectiva escala.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={selectedPlanItems.length === 0}
                      onClick={handleAdvanceToMonthlyStep2}
                      className="px-5 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-40 rounded-lg shadow-xs whitespace-nowrap transition-colors"
                    >
                      Próximo
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ETAPA 2 DO PLANEJAMENTO MENSAL: CARDS CLICÁVEIS POR DATA */}
          {monthlyStep === 2 && (
            <div className="bg-surface border border-line rounded-xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-line/70">
                <div>
                  <h2 className="text-base font-bold text-ink">
                    Preenchimento das escalas — {getMonthNamePt(planMonth - 1)}/{planYear}
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Clique em uma data abaixo para cadastrar ou editar sua escala individual.
                  </p>
                </div>

                {/* Progress summary */}
                <div className="flex items-center gap-4 text-xs bg-app-bg border border-line rounded-xl px-4 py-2.5 shrink-0">
                  <div>
                    <span className="text-ink-muted">Concluídas:</span>{' '}
                    <strong className="font-mono text-status-success">{completedSlotsCount}</strong>
                  </div>
                  <span className="text-line" aria-hidden="true">|</span>
                  <div>
                    <span className="text-ink-muted">Pendentes:</span>{' '}
                    <strong className="font-mono text-status-warning">{pendingSlotsCount}</strong>
                  </div>
                  <span className="text-line" aria-hidden="true">|</span>
                  <div>
                    <span className="text-ink-muted">Total:</span>{' '}
                    <strong className="font-mono text-ink">{monthlySlots.length}</strong>
                  </div>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">
                    Progresso do planejamento ({completedSlotsCount} de {monthlySlots.length} escalas cadastradas)
                  </span>
                  <span className="font-mono font-semibold text-brand-primary">
                    {monthlySlots.length > 0
                      ? Math.round((completedSlotsCount / monthlySlots.length) * 100)
                      : 0}
                    %
                  </span>
                </div>
                <div className="h-2 bg-line/40 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-brand-primary transition-all duration-300 rounded-full"
                    style={{
                      width: `${
                        monthlySlots.length > 0
                          ? (completedSlotsCount / monthlySlots.length) * 100
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Clickable date cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {monthlySlots.map((slot) => {
                  const savedScale = getSlotSavedScale(slot);
                  const isDone = !!savedScale;
                  const dayName = getDayOfWeekName(slot.date);

                  return (
                    <button
                      key={slot.key}
                      type="button"
                      onClick={() => handleClickMonthlySlot(slot)}
                      className={`text-left p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 group ${
                        isDone
                          ? 'bg-status-success-soft/60 border-status-success-border hover:border-status-success hover:bg-status-success-soft'
                          : 'bg-surface border-line hover:border-brand-primary hover:bg-brand-primary-soft/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 w-full">
                        <div>
                          <p className="font-mono text-sm font-bold text-ink">
                            {formatDatePt(slot.date)}
                          </p>
                          <p className="text-xs font-medium text-ink-muted mt-0.5">
                            {dayName}
                          </p>
                        </div>

                        {isDone ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-status-success-soft text-status-success border border-status-success-border shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Concluída</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-status-warning-soft text-status-warning border border-status-warning-border shrink-0">
                            <Clock className="w-3 h-3" />
                            <span>Pendente</span>
                          </span>
                        )}
                      </div>

                      <div className="pt-2 border-t border-line/70 w-full flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-ink truncate">
                            {savedScale?.title ? savedScale.title : slot.occasion}
                          </p>
                          {savedScale?.title && (
                            <p className="text-[11px] text-ink-muted truncate">
                              {savedScale.occasion}
                            </p>
                          )}
                          {isDone && (
                            <p className="text-[11px] text-status-success mt-0.5 font-medium">
                              {savedScale.participants.length} músico(s) escalado(s)
                            </p>
                          )}
                        </div>

                        <span className="text-[11px] font-semibold text-brand-primary group-hover:underline shrink-0">
                          {isDone ? 'Editar' : 'Preencher'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Partial finish warning if pending > 0 */}
              {confirmPartialFinishOpen && (
                <div className="p-4 bg-status-warning-soft border border-status-warning-border rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2.5 text-status-warning">
                    <AlertTriangle className="w-4 h-4 text-status-warning shrink-0 mt-0.5" />
                    <p>
                      Ainda existem <strong>{pendingSlotsCount}</strong> data(s) pendente(s) sem escala salva.
                      Apenas as <strong>{completedSlotsCount}</strong> escala(s) concluída(s) ficarão registradas. Deseja finalizar mesmo assim?
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmPartialFinishOpen(false)}
                      className="px-3 py-1.5 text-ink bg-surface border border-line hover:bg-app-bg rounded-lg font-medium transition-colors"
                    >
                      Continuar preenchendo
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFinishMonthlyPlan(true)}
                      className="px-3.5 py-1.5 font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg transition-colors"
                    >
                      Finalizar agora
                    </button>
                  </div>
                </div>
              )}

              {/* Footer Finalize Action */}
              <div className="pt-4 border-t border-line/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <p className="text-ink-muted">
                  {pendingSlotsCount === 0
                    ? 'Todas as datas do planejamento foram preenchidas e salvas.'
                    : `Restam ${pendingSlotsCount} data(s) pendente(s) de preenchimento.`}
                </p>

                <button
                  type="button"
                  disabled={completedSlotsCount === 0}
                  onClick={() => handleFinishMonthlyPlan(false)}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-40 rounded-lg shadow-xs whitespace-nowrap self-end sm:self-auto transition-colors"
                >
                  Finalizar planejamento mensal
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* DETALHES DA ESCALA COM REPERTÓRIO                                     */}
      {/* ===================================================================== */}
      {effectiveViewMode === 'detail' && !activeScale && (
        stateLoading ? (
          <div className="max-w-5xl mx-auto w-full bg-surface border border-line rounded-xl p-10 text-center space-y-2">
            <div className="w-8 h-8 rounded-full border-2 border-brand-primary border-t-transparent animate-spin mx-auto" />
            <p className="text-xs font-medium text-ink-muted">Carregando detalhes da escala...</p>
          </div>
        ) : (
          <div className="max-w-5xl mx-auto w-full bg-surface border border-line rounded-xl p-10 text-center space-y-3">
            <CalendarCheck className="w-8 h-8 mx-auto text-line" />
            <p className="text-sm font-semibold text-ink">Escala não encontrada</p>
            <p className="text-xs text-ink-muted">
              A escala solicitada não está disponível ou foi removida.
            </p>
            <button
              type="button"
              onClick={handleBackToScalesList}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar</span>
            </button>
          </div>
        )
      )}

      {effectiveViewMode === 'detail' && activeScale && (() => {
        const activeStatusMeta = getScaleStatusMeta(activeScale.status);
        return (
        <div className="max-w-5xl mx-auto w-full space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleBackToScalesList}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-brand-primary self-start transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopyWhatsApp(activeScale)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink bg-surface border border-line hover:bg-app-bg rounded-lg transition-colors"
              >
                {copiedId === activeScale.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-status-success" />
                    <span className="text-status-success font-semibold">Copiado!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5 text-ink-muted" />
                    <span>Copiar resumo</span>
                  </>
                )}
              </button>

              {isLeader && (
                <button
                  type="button"
                  onClick={() => openSingleScaleEdit(activeScale, undefined, true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg transition-colors"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Editar escala</span>
                </button>
              )}
            </div>
          </div>

          <div className="bg-surface border border-line rounded-xl p-6 space-y-6">
            {/* Scale Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-line/70">
              <div>
                <h1 className="text-xl font-bold text-ink">
                  {activeScale.title || activeScale.occasion}
                </h1>
                <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted mt-1.5">
                  <span className="font-mono font-semibold text-ink">
                    {getDayOfWeekName(activeScale.date)}, {formatDatePt(activeScale.date)}
                  </span>
                  {activeScale.title && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-ink">{activeScale.occasion}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${activeStatusMeta.bg} ${activeStatusMeta.text}`}
                  >
                    <ScaleStatusIcon status={activeScale.status} className="w-3 h-3 shrink-0" />
                    <span>{activeStatusMeta.label}</span>
                  </span>
                </div>
              </div>

              <div className="text-xs text-ink-muted font-mono tabular-nums">
                {activeScale.participants.length} músicos · {activeScale.songs.length} músicas
              </div>
            </div>

            {activeScale.notes && (
              <div className="p-3.5 bg-app-bg border border-line rounded-lg text-xs text-ink">
                <strong className="text-ink">Observações:</strong> {activeScale.notes}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left (5 cols): Músicos selecionados */}
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                    <Users className="w-4 h-4 text-brand-primary" />
                    <span>Músicos escalados</span>
                  </h2>
                </div>

                {activeScale.participants.length > 0 ? (
                  <div className="divide-y divide-line/60 border border-line rounded-xl">
                    {activeScale.participants.map((item) => {
                      const person = people.find((p) => p.id === item.personId);
                      const fnNames = (item.functionIds || [])
                        .map((fid) => functions.find((f) => f.id === fid)?.name)
                        .filter(Boolean)
                        .join(' · ');
                      const unavail = getPersonUnavailabilityOnDate(item.personId, activeScale.date);

                      return (
                        <div key={item.id} className="p-3 text-xs flex items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold text-ink">{person?.name || 'Músico'}</p>
                            <p className="text-brand-secondary font-medium mt-0.5">
                              {fnNames || 'Sem função definida'}
                            </p>
                          </div>
                          {unavail && (
                            <span
                              title={`Indisponível: ${unavail.reason || 'Data bloqueada'}`}
                              className="text-[11px] font-semibold text-status-error flex items-center gap-1"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>Bloqueio</span>
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-6 border border-dashed border-line rounded-xl text-center text-xs text-ink-muted">
                    <p>Nenhum músico atribuído ainda.</p>
                    {isLeader && (
                      <p className="text-ink-muted mt-1">
                        Utilize o botão "Editar escala" para adicionar músicos.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Right (7 cols): Seção de Repertório */}
              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                      <Music className="w-4 h-4 text-brand-secondary" />
                      <span>Repertório</span>
                    </h2>
                  </div>

                  {canManageRepertoire && (
                    <button
                      type="button"
                      onClick={openAddSongsModal}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 md:px-3 md:py-1.5 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg shadow-xs transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span className="md:hidden">Adicionar música</span>
                      <span className="hidden md:inline">Adicionar músicas</span>
                    </button>
                  )}
                </div>

                {activeScale.songs.length > 0 ? (
                  <>
                    <div className="hidden md:block divide-y divide-line/60 border border-line rounded-xl">
                      {[...activeScale.songs]
                        .sort((a, b) => a.order - b.order)
                        .map((item, idx, arr) => {
                          const song = songs.find((s) => s.id === item.songId);
                          if (!song) return null;
                          const statusMeta = getSongStatusMeta(song.status);

                          return (
                            <div
                              key={item.songId}
                              className="p-3.5 flex items-center justify-between gap-3 text-xs hover:bg-app-bg transition-colors"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="font-mono font-bold text-ink-muted w-5 text-center">
                                  {idx + 1}.
                                </span>
                                <div className="min-w-0">
                                  <p className="font-semibold text-ink truncate">
                                    {song.title}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-2 text-ink-muted mt-0.5">
                                    <span>{song.artist}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      Tom:{' '}
                                      <strong className="font-mono text-brand-secondary">
                                        {song.churchKey || song.originalKey}
                                      </strong>
                                    </span>
                                    {song.status !== 'conhecida' && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span
                                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border ${statusMeta.bg} ${statusMeta.text}`}
                                        >
                                          <SongStatusIcon status={song.status} className="w-2.5 h-2.5 shrink-0" />
                                          <span>{statusMeta.label}</span>
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {canManageRepertoire && (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => handleMoveSong(idx, 'up')}
                                    className="p-1 text-ink-muted hover:text-ink disabled:opacity-30 rounded transition-colors"
                                    title="Mover para cima"
                                  >
                                    <ChevronUp className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === arr.length - 1}
                                    onClick={() => handleMoveSong(idx, 'down')}
                                    className="p-1 text-ink-muted hover:text-ink disabled:opacity-30 rounded transition-colors"
                                    title="Mover para baixo"
                                  >
                                    <ChevronDown className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDeleteTarget({
                                        kind: 'scale_song',
                                        scaleId: activeScale.id,
                                        songId: song.id,
                                        songTitle: song.title,
                                      })
                                    }
                                    className="p-1 text-ink-muted hover:text-status-error hover:bg-status-error-soft rounded ml-1 transition-colors"
                                    title="Remover música"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>

                    <div className="md:hidden space-y-2.5">
                      {[...activeScale.songs]
                        .filter((item) => songs.some((s) => s.id === item.songId))
                        .sort((a, b) => a.order - b.order)
                        .map((item, idx, arr) => {
                          const song = songs.find((s) => s.id === item.songId);
                          if (!song) return null;
                          const statusMeta = getSongStatusMeta(song.status);
                          const isBusy = reorderingScaleId === activeScale.id;

                          return (
                            <ExpandableCard
                              key={item.songId}
                              ariaLabel={`Expandir música ${song.title}`}
                              header={
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="font-mono font-bold text-ink-muted text-xs shrink-0">
                                      {idx + 1}.
                                    </span>
                                    <p className="text-xs font-semibold text-ink truncate">
                                      {song.title}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2 pl-5">
                                    <span className="font-mono text-[11px] font-bold text-brand-secondary bg-brand-secondary-soft border border-brand-secondary-border px-1.5 py-0.5 rounded">
                                      Tom: {song.churchKey || song.originalKey}
                                    </span>
                                  </div>
                                </div>
                              }
                              headerActions={
                                canManageRepertoire ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={idx === 0 || isBusy}
                                      onClick={() => handleMoveSong(idx, 'up')}
                                      aria-label={`Subir ${song.title}`}
                                      title="Mover para cima"
                                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-line bg-surface text-ink-muted hover:text-ink hover:bg-app-bg disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                                    >
                                      <ChevronUp className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === arr.length - 1 || isBusy}
                                      onClick={() => handleMoveSong(idx, 'down')}
                                      aria-label={`Descer ${song.title}`}
                                      title="Mover para baixo"
                                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-line bg-surface text-ink-muted hover:text-ink hover:bg-app-bg disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                                    >
                                      <ChevronDown className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDeleteTarget({
                                          kind: 'scale_song',
                                          scaleId: activeScale.id,
                                          songId: song.id,
                                          songTitle: song.title,
                                        })
                                      }
                                      aria-label={`Remover ${song.title}`}
                                      title="Remover música"
                                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-status-error-border bg-status-error-soft text-status-error hover:bg-status-error-border/40 transition-colors"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : undefined
                              }
                            >
                              <div className="space-y-1.5 text-ink-muted">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span>
                                    <strong className="text-ink">Artista:</strong> {song.artist}
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${statusMeta.bg} ${statusMeta.text}`}
                                  >
                                    <SongStatusIcon status={song.status} className="w-3 h-3 shrink-0" />
                                    <span>{statusMeta.label}</span>
                                  </span>
                                </div>
                                {song.bpm && (
                                  <p className="text-[11px] text-ink-muted font-mono">
                                    Andamento: {song.bpm} BPM
                                  </p>
                                )}
                              </div>
                            </ExpandableCard>
                          );
                        })}
                    </div>
                  </>
                ) : (
                  <div className="p-8 border border-dashed border-line rounded-xl text-center text-xs text-ink-muted">
                    <Music className="w-7 h-7 mx-auto text-line mb-1.5" />
                    <p className="font-medium text-ink">Nenhuma música adicionada ao repertório</p>
                    <p className="text-ink-muted mt-0.5">
                      {canManageRepertoire
                        ? 'Clique em "Adicionar música" para selecionar da biblioteca do ministério.'
                        : 'Nenhuma música vinculada a esta escala até o momento.'}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* ===================================================================== */}
      {/* MODAL ESCOLHA ENTRE ESCALA DE UM DIA E ESCALA DO MÊS                  */}
      {/* ===================================================================== */}
      {choiceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 backdrop-blur-xs">
          <div className="bg-surface border border-line rounded-xl max-w-md w-full shadow-2xl p-6">
            <div className="flex items-start justify-between mb-1">
              <h3 className="text-base font-bold text-ink">Nova escala</h3>
              <button
                type="button"
                onClick={() => setChoiceModalOpen(false)}
                className="p-1 text-ink-muted hover:text-ink rounded transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-ink-muted mb-5">
              Como deseja cadastrar? Escolha entre uma data avulsa ou o planejamento mensal.
            </p>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => openSingleScaleCreate()}
                className="w-full p-4 rounded-xl border border-line hover:border-brand-primary hover:bg-brand-primary-soft/40 transition-all text-left flex items-start gap-3.5 group"
              >
                <div className="p-2.5 bg-app-bg text-ink rounded-lg group-hover:bg-brand-primary group-hover:text-white transition-colors">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-ink text-sm">Escala de um dia</h4>
                  <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                    Crie uma escala pontual selecionando a data, a ocasião e os músicos participantes.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={openMonthlyPlanner}
                className="w-full p-4 rounded-xl border border-line hover:border-brand-secondary hover:bg-brand-secondary-soft/40 transition-all text-left flex items-start gap-3.5 group"
              >
                <div className="p-2.5 bg-app-bg text-ink rounded-lg group-hover:bg-brand-secondary group-hover:text-white transition-colors">
                  <CalendarDays className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-ink text-sm">Escala do mês</h4>
                  <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                    Selecione o mês, dias da semana e datas específicas para preencher cada escala individualmente.
                  </p>
                </div>
              </button>
            </div>

            <div className="mt-5 pt-3 border-t border-line/70 flex justify-end">
              <button
                type="button"
                onClick={() => setChoiceModalOpen(false)}
                className="px-3.5 py-1.5 text-xs text-ink-muted hover:text-ink hover:bg-app-bg rounded-lg transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL ADICIONAR MÚSICAS AO REPERTÓRIO (MULTI-SELEÇÃO)                 */}
      {/* ===================================================================== */}
      {addSongsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-ink/50 backdrop-blur-xs">
          <div className="bg-surface border border-line rounded-xl max-w-lg w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-line flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-ink">Adicionar músicas ao repertório</h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  Pesquise e marque as músicas que farão parte desta escala.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAddSongsModalOpen(false);
                  setRepertoireTargetScaleId(null);
                }}
                className="p-1.5 text-ink-muted hover:text-ink rounded transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 sm:p-4 border-b border-line/70 bg-app-bg">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-ink-muted" />
                <input
                  type="text"
                  placeholder="Pesquisar por nome ou artista..."
                  value={songModalSearch}
                  onChange={(e) => setSongModalSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs bg-surface border border-line rounded-lg text-ink"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-line/60 p-2">
              {(() => {
                const modalFilteredSongs = songs.filter((s) => {
                  const q = songModalSearch.toLowerCase();
                  return (
                    s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q)
                  );
                });

                if (modalFilteredSongs.length === 0) {
                  return (
                    <div className="p-8 text-center text-xs text-ink-muted">
                      <Music className="w-7 h-7 mx-auto text-line mb-1.5" />
                      <p className="font-medium text-ink">Nenhuma música encontrada</p>
                      <p className="text-ink-muted mt-0.5">
                        {songs.length === 0
                          ? 'Cadastre músicas na biblioteca para adicioná-las ao repertório.'
                          : 'Tente outro termo na pesquisa acima.'}
                      </p>
                    </div>
                  );
                }

                return modalFilteredSongs.map((song) => {
                  const isChecked = selectedSongIdsForModal.includes(song.id);
                  const statusMeta = getSongStatusMeta(song.status);
                  return (
                    <label
                      key={song.id}
                      className={`flex items-center justify-between p-3 rounded-lg text-xs cursor-pointer min-h-[48px] transition-colors ${
                        isChecked ? 'bg-brand-secondary-soft/50' : 'hover:bg-app-bg'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            setSelectedSongIdsForModal((prev) =>
                              prev.includes(song.id)
                                ? prev.filter((id) => id !== song.id)
                                : Array.from(new Set([...prev, song.id]))
                            );
                          }}
                          className="w-4 h-4 rounded shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-ink truncate">{song.title}</p>
                          <p className="text-ink-muted text-[11px] truncate flex items-center gap-1.5">
                            <span>{song.artist}</span>
                            <span aria-hidden="true">·</span>
                            <span className={`inline-flex items-center gap-1 font-semibold ${statusMeta.text}`}>
                              <SongStatusIcon status={song.status} className="w-3 h-3 shrink-0" />
                              <span>{statusMeta.label}</span>
                            </span>
                          </p>
                        </div>
                      </div>

                      <span className="font-mono font-bold text-brand-secondary ml-3 shrink-0">
                        {song.churchKey || song.originalKey}
                      </span>
                    </label>
                  );
                });
              })()}
            </div>

            <div className="p-3.5 sm:p-4 border-t border-line bg-app-bg flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
              <span className="text-ink-muted">
                <strong className="font-mono text-ink">{selectedSongIdsForModal.length}</strong> música(s) selecionada(s)
              </span>

              <div className="grid grid-cols-2 sm:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAddSongsModalOpen(false);
                    setRepertoireTargetScaleId(null);
                  }}
                  className="px-3 py-2 sm:py-1.5 text-ink-muted hover:text-ink bg-surface sm:bg-transparent border border-line sm:border-0 hover:bg-line/30 rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={savingRepertoire}
                  onClick={handleConfirmAddSongs}
                  className="px-4 py-2 sm:py-1.5 font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 rounded-lg shadow-xs transition-colors"
                >
                  {savingRepertoire ? 'Salvando...' : 'Confirmar repertório'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL DE CONFIRMAÇÃO PARA DATAS MANUAIS EM DIAS COM ESCALAS           */}
      {/* ===================================================================== */}
      {monthlyConflictModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="monthly-conflict-confirm-title"
        >
          <div className="bg-surface border border-line rounded-xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-lg shrink-0 bg-status-warning-soft text-status-warning border border-status-warning-border">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 id="monthly-conflict-confirm-title" className="text-base font-bold text-ink">
                  Datas com escalas já cadastradas
                </h3>
                <div className="text-xs text-ink-muted mt-1.5 leading-relaxed space-y-2">
                  <p>
                    Já existem escalas cadastradas na(s) seguinte(s) data(s) adicionada(s) manualmente:
                  </p>
                  <ul className="space-y-1.5 max-h-40 overflow-y-auto bg-app-bg border border-line rounded-lg p-2.5 text-ink">
                    {monthlyConflictModal.conflictDates.map((entry) => (
                      <li key={entry.date}>
                        <span className="font-mono font-bold">{formatDatePt(entry.date)}</span>
                        <span className="text-ink-muted">
                          {' — '}
                          {entry.existingScales
                            .map((sc) => (sc.title ? `${sc.title} (${sc.occasion})` : sc.occasion))
                            .join(', ')}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p>Deseja realmente continuar e cadastrar outra escala nesta(s) data(s)?</p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-line/70">
              <button
                type="button"
                onClick={() => setMonthlyConflictModal(null)}
                className="px-4 py-2 text-xs font-medium text-ink-muted hover:text-ink hover:bg-app-bg rounded-lg transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const keysToConfirm = monthlyConflictModal.conflictKeys;
                  setMonthlyConflictModal(null);
                  setConfirmedManualConflictKeys((prev) =>
                    Array.from(new Set([...prev, ...keysToConfirm]))
                  );
                  proceedToMonthlyStep2();
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg shadow-xs transition-colors"
              >
                Sim, continuar
              </button>
            </div>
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
