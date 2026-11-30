import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import {
  Person,
  MinistryFunction,
  Unavailability,
  Song,
  Scale,
  ScaleSongItem,
  MinistrySettings,
  UserAccount,
  UserRole,
} from '../types';
import { INITIAL_SETTINGS } from '../data/initialData';
import { formatDatePt } from '../utils/musicUtils';
import {
  loadLocalDb,
  getCurrentSessionUser,
  getMinistryStateLocal,
  loginLocal,
  logoutLocal,
  completeFirstAccessPasswordLocal,
  changeOwnPasswordLocal,
  addUserLocal,
  updateUserLocal,
  toggleUserStatusLocal,
  changeUserRoleLocal,
  addPersonLocal,
  updatePersonLocal,
  deletePersonLocal,
  restorePersonLocal,
  addFunctionLocal,
  updateFunctionLocal,
  deleteFunctionLocal,
  restoreFunctionLocal,
  addUnavailabilityLocal,
  updateUnavailabilityLocal,
  deleteUnavailabilityLocal,
  restoreUnavailabilityLocal,
  addSongLocal,
  updateSongLocal,
  deleteSongLocal,
  restoreSongLocal,
  addScaleLocal,
  updateScaleLocal,
  deleteScaleLocal,
  restoreScaleLocal,
  updateScaleSongsLocal,
  updateSettingsLocal,
  resetAllDataLocal,
  MinistryStatePayload,
} from '../services/localMinistryStore';

export interface ToastMessage {
  id: string;
  text: string;
  type: 'success' | 'info' | 'warning';
  onUndo?: () => Promise<void> | void;
}

export interface ActionResult {
  ok: boolean;
  id?: string;
  error?: string;
}

interface MinistryContextType {
  // Auth & Session
  authLoading: boolean;
  stateLoading: boolean;
  currentUser: UserAccount | null;
  isLeader: boolean;
  isMember: boolean;
  isUnlinkedUser: boolean;
  linkedPerson: Person | undefined;
  login: (username: string, password: string) => Promise<ActionResult>;
  logout: () => Promise<void>;
  completeFirstAccessPassword: (
    newPassword: string,
    confirmPassword: string
  ) => Promise<ActionResult>;
  changeOwnPassword: (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string
  ) => Promise<ActionResult>;
  refreshState: () => Promise<void>;

  // Usuários (Líder only)
  users: UserAccount[];
  addUser: (data: { name: string; username: string; email: string; phone: string }) => Promise<ActionResult>;
  updateUser: (id: string, data: { name: string; username: string; email: string; phone: string }) => Promise<ActionResult>;
  toggleUserStatus: (id: string) => Promise<ActionResult>;
  changeUserRole: (id: string, role: UserRole) => Promise<ActionResult>;

  // Músicos
  people: Person[];
  addPerson: (data: { userId: string; functionIds: string[]; notes?: string }) => Promise<ActionResult>;
  updatePerson: (id: string, data: { userId?: string; functionIds: string[]; notes?: string }) => Promise<ActionResult>;
  deletePerson: (id: string) => Promise<ActionResult>;

  // Funções do ministério
  functions: MinistryFunction[];
  addFunction: (fn: Omit<MinistryFunction, 'id'>) => Promise<ActionResult>;
  updateFunction: (id: string, data: Partial<MinistryFunction>) => Promise<ActionResult>;
  deleteFunction: (id: string) => Promise<ActionResult>;

  // Indisponibilidade
  unavailabilities: Unavailability[];
  addUnavailability: (item: Omit<Unavailability, 'id'>) => Promise<ActionResult>;
  updateUnavailability: (id: string, data: Partial<Unavailability>) => Promise<ActionResult>;
  deleteUnavailability: (id: string) => Promise<ActionResult>;
  getPersonUnavailabilityOnDate: (personId: string, dateStr: string) => Unavailability | undefined;
  getPersonUnavailabilities: (personId: string) => Unavailability[];

  // Músicas
  songs: Song[];
  addSong: (song: Omit<Song, 'id'>) => Promise<ActionResult>;
  updateSong: (id: string, data: Partial<Song>) => Promise<ActionResult>;
  deleteSong: (id: string) => Promise<ActionResult>;

  // Escalas
  scales: Scale[];
  addScale: (scale: Omit<Scale, 'id'>) => Promise<ActionResult>;
  updateScale: (id: string, data: Partial<Scale>) => Promise<ActionResult>;
  deleteScale: (id: string) => Promise<ActionResult>;
  updateScaleSongs: (scaleId: string, songs: ScaleSongItem[]) => Promise<ActionResult>;
  removeSongFromScale: (scaleId: string, songId: string) => Promise<ActionResult>;

  // Configurações
  settings: MinistrySettings;
  updateSettings: (data: Partial<MinistrySettings>) => Promise<ActionResult>;
  resetAllData: () => Promise<ActionResult>;

  // Notificações
  toast: ToastMessage | null;
  showToast: (text: string, type?: ToastMessage['type'], onUndo?: () => Promise<void> | void) => void;
  dismissToast: () => void;
}

const MinistryContext = createContext<MinistryContextType | undefined>(undefined);

export const MinistryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authLoading, setAuthLoading] = useState(true);
  const [stateLoading, setStateLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [functions, setFunctions] = useState<MinistryFunction[]>([]);
  const [unavailabilities, setUnavailabilities] = useState<Unavailability[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);
  const [scales, setScales] = useState<Scale[]>([]);
  const [settings, setSettings] = useState<MinistrySettings>(INITIAL_SETTINGS);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  const clearDomainState = useCallback(() => {
    setUsers([]);
    setPeople([]);
    setFunctions([]);
    setUnavailabilities([]);
    setSongs([]);
    setScales([]);
    setSettings(INITIAL_SETTINGS);
  }, []);

  const showToast = useCallback(
    (text: string, type: ToastMessage['type'] = 'success', onUndo?: () => Promise<void> | void) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToast({ id, text, type, onUndo });
      toastTimerRef.current = window.setTimeout(() => {
        setToast((curr) => (curr?.id === id ? null : curr));
        toastTimerRef.current = null;
      }, onUndo ? 8000 : 3800);
    },
    []
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const applyStatePayload = useCallback((state: MinistryStatePayload) => {
    setPeople(state.people || []);
    setFunctions(state.functions || []);
    setUnavailabilities(state.unavailabilities || []);
    setSongs(state.songs || []);
    setScales(state.scales || []);
    setSettings(state.settings || INITIAL_SETTINGS);
    setUsers(state.users || []);
  }, []);

  const refreshState = useCallback(async () => {
    setStateLoading(true);
    try {
      const sessionUser = getCurrentSessionUser();
      setCurrentUser(sessionUser);
      if (sessionUser && !sessionUser.mustChangePassword) {
        applyStatePayload(getMinistryStateLocal(sessionUser));
      } else {
        clearDomainState();
      }
    } finally {
      setStateLoading(false);
    }
  }, [applyStatePayload, clearDomainState]);

  useEffect(() => {
    // Garante que os dados iniciais e o usuário matheus sejam gravados no localStorage na primeira abertura
    loadLocalDb();
    const sessionUser = getCurrentSessionUser();
    setCurrentUser(sessionUser);
    if (sessionUser && !sessionUser.mustChangePassword) {
      applyStatePayload(getMinistryStateLocal(sessionUser));
    } else {
      clearDomainState();
    }
    setStateLoading(false);
    setAuthLoading(false);
  }, [applyStatePayload, clearDomainState]);

  // Auth actions
  const login = async (username: string, password: string): Promise<ActionResult> => {
    const res = loginLocal(username, password);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    setCurrentUser(res.user);
    if (!res.user.mustChangePassword) {
      applyStatePayload(getMinistryStateLocal(res.user));
    } else {
      clearDomainState();
    }
    setStateLoading(false);
    return { ok: true };
  };

  const logout = async () => {
    logoutLocal();
    setCurrentUser(null);
    setStateLoading(false);
    clearDomainState();
    dismissToast();
  };

  const completeFirstAccessPassword = async (
    newPassword: string,
    confirmPassword: string
  ): Promise<ActionResult> => {
    const res = completeFirstAccessPasswordLocal(newPassword, confirmPassword);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    setCurrentUser(res.user);
    applyStatePayload(getMinistryStateLocal(res.user));
    showToast('Senha definida com sucesso! Acesso liberado.');
    return { ok: true };
  };

  const changeOwnPassword = async (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string
  ): Promise<ActionResult> => {
    const res = changeOwnPasswordLocal(currentPassword, newPassword, confirmPassword);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setCurrentUser(res.user);
    showToast('Senha alterada com sucesso!');
    return { ok: true };
  };

  // Users CRUD (Líder only)
  const addUser = async (data: {
    name: string;
    username: string;
    email: string;
    phone: string;
  }): Promise<ActionResult> => {
    const res = addUserLocal(data);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setUsers((prev) => [res.user, ...prev]);
    setPeople(res.people);
    showToast(`Usuário "${res.user.name}" cadastrado! Senha inicial padrão: 123456.`);
    return { ok: true, id: res.user.id };
  };

  const updateUser = async (
    id: string,
    data: { name: string; username: string; email: string; phone: string }
  ): Promise<ActionResult> => {
    const res = updateUserLocal(id, data);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setUsers((prev) => prev.map((u) => (u.id === id ? res.user : u)));
    setPeople(res.people);
    if (currentUser?.id === id) {
      setCurrentUser(res.user);
    }
    showToast('Usuário atualizado!');
    return { ok: true, id: res.user.id };
  };

  const toggleUserStatus = async (id: string): Promise<ActionResult> => {
    const res = toggleUserStatusLocal(id);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setUsers((prev) => prev.map((u) => (u.id === id ? res.user : u)));
    setPeople(res.people);
    showToast(
      res.user.status === 'ativo'
        ? `Usuário "${res.user.name}" ativado com sucesso.`
        : `Usuário "${res.user.name}" inativado.`
    );
    return { ok: true };
  };

  const changeUserRole = async (id: string, role: UserRole): Promise<ActionResult> => {
    const res = changeUserRoleLocal(id, role);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setUsers((prev) => prev.map((u) => (u.id === id ? res.user : u)));
    setPeople(res.people);
    showToast(
      res.user.role === 'lider'
        ? `Usuário "${res.user.name}" promovido a líder.`
        : `Usuário "${res.user.name}" rebaixado para membro.`
    );
    return { ok: true };
  };

  // Pessoas / Músicos
  const addPerson = async (data: {
    userId: string;
    functionIds: string[];
    notes?: string;
  }): Promise<ActionResult> => {
    const res = addPersonLocal(data);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setPeople(res.people);
    setUsers(res.users);
    if (currentUser) {
      const updatedSelf = res.users.find((u) => u.id === currentUser.id);
      if (updatedSelf) setCurrentUser(updatedSelf);
    }
    showToast(`Músico "${res.person.name}" cadastrado com sucesso!`);
    return { ok: true, id: res.person.id };
  };

  const updatePerson = async (
    id: string,
    data: { userId?: string; functionIds: string[]; notes?: string }
  ): Promise<ActionResult> => {
    const res = updatePersonLocal(id, data);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setPeople(res.people);
    setUsers(res.users);
    if (currentUser) {
      const updatedSelf = res.users.find((u) => u.id === currentUser.id);
      if (updatedSelf) setCurrentUser(updatedSelf);
    }
    showToast('Cadastro do músico atualizado!');
    return { ok: true, id: res.person.id };
  };

  const deletePerson = async (id: string): Promise<ActionResult> => {
    const target = people.find((p) => p.id === id);
    const res = deletePersonLocal(id);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }

    setPeople(res.people);
    setUnavailabilities(res.unavailabilities);
    setScales(res.scales);
    setUsers(res.users);
    if (currentUser) {
      const updatedSelf = res.users.find((u) => u.id === currentUser.id);
      if (updatedSelf) setCurrentUser(updatedSelf);
    }

    showToast(`Músico "${target?.name || 'selecionado'}" excluído.`, 'info', async () => {
      const restored = restorePersonLocal(res.snapshot);
      if (!restored.ok) {
        throw new Error(restored.error);
      }
      setPeople(restored.people);
      setUnavailabilities(restored.unavailabilities);
      setScales(restored.scales);
      setUsers(restored.users);
      if (currentUser) {
        const updatedSelf = restored.users.find((u) => u.id === currentUser.id);
        if (updatedSelf) setCurrentUser(updatedSelf);
      }
    });
    return { ok: true };
  };

  // Funções
  const addFunction = async (data: Omit<MinistryFunction, 'id'>): Promise<ActionResult> => {
    const res = addFunctionLocal(data);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setFunctions(res.functions);
    showToast(`Função "${res.fn.name}" adicionada!`);
    return { ok: true, id: res.fn.id };
  };

  const updateFunction = async (
    id: string,
    data: Partial<MinistryFunction>
  ): Promise<ActionResult> => {
    const res = updateFunctionLocal(id, data);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setFunctions(res.functions);
    showToast('Função atualizada!');
    return { ok: true, id: res.fn.id };
  };

  const deleteFunction = async (id: string): Promise<ActionResult> => {
    const target = functions.find((f) => f.id === id);
    const res = deleteFunctionLocal(id);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }

    setFunctions(res.functions);
    setPeople(res.people);
    setScales(res.scales);

    showToast(`Função "${target?.name || 'selecionada'}" excluída.`, 'info', async () => {
      const restored = restoreFunctionLocal(res.snapshot);
      if (!restored.ok) {
        throw new Error(restored.error);
      }
      setFunctions(restored.functions);
      setPeople(restored.people);
      setScales(restored.scales);
    });
    return { ok: true };
  };

  // Indisponibilidades
  const addUnavailability = async (data: Omit<Unavailability, 'id'>): Promise<ActionResult> => {
    const res = addUnavailabilityLocal(data);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setUnavailabilities(res.unavailabilities);
    showToast('Indisponibilidade registrada no calendário!');
    return { ok: true, id: res.item.id };
  };

  const updateUnavailability = async (
    id: string,
    data: Partial<Unavailability>
  ): Promise<ActionResult> => {
    const res = updateUnavailabilityLocal(id, data);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setUnavailabilities(res.unavailabilities);
    showToast('Período de indisponibilidade atualizado!');
    return { ok: true, id: res.item.id };
  };

  const deleteUnavailability = async (id: string): Promise<ActionResult> => {
    const res = deleteUnavailabilityLocal(id);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }

    setUnavailabilities(res.unavailabilities);

    showToast('Registro de indisponibilidade removido.', 'info', async () => {
      const restored = restoreUnavailabilityLocal(res.snapshot);
      if (!restored.ok) {
        throw new Error(restored.error);
      }
      setUnavailabilities(restored.unavailabilities);
    });
    return { ok: true };
  };

  const getPersonUnavailabilityOnDate = (personId: string, dateStr: string) => {
    return unavailabilities.find(
      (u) => u.personId === personId && dateStr >= u.startDate && dateStr <= u.endDate
    );
  };

  const getPersonUnavailabilities = (personId: string) => {
    return unavailabilities
      .filter((u) => u.personId === personId)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  };

  // Músicas
  const addSong = async (data: Omit<Song, 'id'>): Promise<ActionResult> => {
    const res = addSongLocal(data);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setSongs(res.songs);
    showToast(`Música "${res.song.title}" adicionada à biblioteca!`);
    return { ok: true, id: res.song.id };
  };

  const updateSong = async (id: string, data: Partial<Song>): Promise<ActionResult> => {
    const res = updateSongLocal(id, data);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setSongs(res.songs);
    showToast('Informações da música atualizadas!');
    return { ok: true, id: res.song.id };
  };

  const deleteSong = async (id: string): Promise<ActionResult> => {
    const target = songs.find((s) => s.id === id);
    const res = deleteSongLocal(id);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }

    setSongs(res.songs);
    setScales(res.scales);

    showToast(`Música "${target?.title || 'selecionada'}" excluída.`, 'info', async () => {
      const restored = restoreSongLocal(res.snapshot);
      if (!restored.ok) {
        throw new Error(restored.error);
      }
      setSongs(restored.songs);
      setScales(restored.scales);
    });
    return { ok: true };
  };

  // Escalas
  const addScale = async (data: Omit<Scale, 'id'>): Promise<ActionResult> => {
    const res = addScaleLocal(data);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setScales(res.scales);
    showToast('Escala criada com sucesso!');
    return { ok: true, id: res.scale.id };
  };

  const updateScale = async (id: string, data: Partial<Scale>): Promise<ActionResult> => {
    const res = updateScaleLocal(id, data);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setScales(res.scales);
    showToast('Escala atualizada!');
    return { ok: true, id: res.scale.id };
  };

  const deleteScale = async (id: string): Promise<ActionResult> => {
    const target = scales.find((sc) => sc.id === id);
    const res = deleteScaleLocal(id);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setScales(res.scales);

    showToast(
      `Escala de ${target ? formatDatePt(target.date) : ''} excluída.`,
      'info',
      async () => {
        const restored = restoreScaleLocal(res.snapshot);
        if (!restored.ok) {
          throw new Error(restored.error);
        }
        setScales(restored.scales);
      }
    );
    return { ok: true };
  };

  const updateScaleSongs = async (
    scaleId: string,
    newSongs: ScaleSongItem[]
  ): Promise<ActionResult> => {
    const res = updateScaleSongsLocal(scaleId, newSongs);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setScales(res.scales);
    return { ok: true, id: res.scale.id };
  };

  const removeSongFromScale = async (scaleId: string, songId: string): Promise<ActionResult> => {
    const targetScale = scales.find((s) => s.id === scaleId);
    if (!targetScale) return { ok: false, error: 'Escala não encontrada.' };
    const previousSongs = targetScale.songs;
    const removedSong = songs.find((s) => s.id === songId);

    const nextSongs = previousSongs
      .filter((s) => s.songId !== songId)
      .sort((a, b) => a.order - b.order)
      .map((s, idx) => ({ ...s, order: idx + 1 }));

    const result = await updateScaleSongs(scaleId, nextSongs);
    if (!result.ok) return result;

    showToast(
      `Música "${removedSong?.title || 'selecionada'}" removida do repertório.`,
      'info',
      async () => {
        await updateScaleSongs(scaleId, previousSongs);
      }
    );
    return { ok: true };
  };

  // Configurações
  const updateSettings = async (data: Partial<MinistrySettings>): Promise<ActionResult> => {
    const res = updateSettingsLocal(data);
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    setSettings(res.settings);
    showToast('Configurações salvas com sucesso!');
    return { ok: true };
  };

  const resetAllData = async (): Promise<ActionResult> => {
    const res = resetAllDataLocal();
    if (!res.ok) {
      showToast(res.error, 'warning');
      return { ok: false, error: res.error };
    }
    applyStatePayload(res);
    showToast('Dados de demonstração restaurados!', 'info');
    return { ok: true };
  };

  const isLeader = currentUser?.role === 'lider';
  const linkedPerson = currentUser
    ? people.find(
        (p) => p.userId === currentUser.id || (currentUser.personId && p.id === currentUser.personId)
      )
    : undefined;
  const isMember = Boolean(currentUser && currentUser.role === 'membro' && linkedPerson);
  const isUnlinkedUser = Boolean(currentUser && currentUser.role === 'membro' && !linkedPerson);

  return (
    <MinistryContext.Provider
      value={{
        authLoading,
        stateLoading,
        currentUser,
        isLeader,
        isMember,
        isUnlinkedUser,
        linkedPerson,
        login,
        logout,
        completeFirstAccessPassword,
        changeOwnPassword,
        refreshState,
        users,
        addUser,
        updateUser,
        toggleUserStatus,
        changeUserRole,
        people,
        addPerson,
        updatePerson,
        deletePerson,
        functions,
        addFunction,
        updateFunction,
        deleteFunction,
        unavailabilities,
        addUnavailability,
        updateUnavailability,
        deleteUnavailability,
        getPersonUnavailabilityOnDate,
        getPersonUnavailabilities,
        songs,
        addSong,
        updateSong,
        deleteSong,
        scales,
        addScale,
        updateScale,
        deleteScale,
        updateScaleSongs,
        removeSongFromScale,
        settings,
        updateSettings,
        resetAllData,
        toast,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </MinistryContext.Provider>
  );
};

export const useMinistry = () => {
  const ctx = useContext(MinistryContext);
  if (!ctx) throw new Error('useMinistry deve ser usado dentro de MinistryProvider');
  return ctx;
};
