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
import { apiRequest, setAuthToken, setUnauthorizedHandler, ApiError } from '../utils/apiClient';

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

interface MinistryStatePayload {
  people: Person[];
  functions: MinistryFunction[];
  unavailabilities: Unavailability[];
  songs: Song[];
  scales: Scale[];
  settings: MinistrySettings;
  users: UserAccount[];
}

interface AuthStatusResponse {
  authenticated: boolean;
  user: UserAccount | null;
}

interface AuthLoginResponse {
  token: string;
  user: UserAccount;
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

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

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
      const state = await apiRequest<MinistryStatePayload>('/api/ministry/state');
      applyStatePayload(state);
    } finally {
      setStateLoading(false);
    }
  }, [applyStatePayload]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setCurrentUser(null);
      setStateLoading(false);
      clearDomainState();
    });
  }, [clearDomainState]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const status = await apiRequest<AuthStatusResponse>('/api/auth/status');
        if (!active) return;
        setCurrentUser(status.authenticated && status.user ? status.user : null);
        if (status.authenticated && status.user && !status.user.mustChangePassword) {
          const state = await apiRequest<MinistryStatePayload>('/api/ministry/state');
          if (active) applyStatePayload(state);
        }
      } catch {
        if (active) {
          setCurrentUser(null);
        }
      } finally {
        if (active) {
          setStateLoading(false);
          setAuthLoading(false);
        }
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [applyStatePayload]);

  // Auth actions
  const login = async (username: string, password: string): Promise<ActionResult> => {
    try {
      const res = await apiRequest<AuthLoginResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setAuthToken(res.token);
      setCurrentUser(res.user);
      if (!res.user.mustChangePassword) {
        await refreshState();
      } else {
        setStateLoading(false);
        clearDomainState();
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: extractErrorMessage(err, 'Falha ao realizar login.') };
    }
  };

  const logout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setCurrentUser(null);
    setStateLoading(false);
    clearDomainState();
    dismissToast();
  };

  const completeFirstAccessPassword = async (
    newPassword: string,
    confirmPassword: string
  ): Promise<ActionResult> => {
    try {
      const res = await apiRequest<{ user: UserAccount }>('/api/auth/first-access-password', {
        method: 'POST',
        body: JSON.stringify({ newPassword, confirmPassword }),
      });
      setCurrentUser(res.user);
      await refreshState();
      showToast('Senha definida com sucesso! Acesso liberado.');
      return { ok: true };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao definir nova senha.');
      return { ok: false, error };
    }
  };

  const changeOwnPassword = async (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string
  ): Promise<ActionResult> => {
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      showToast('Senha alterada com sucesso!');
      return { ok: true };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao alterar senha.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  // Users CRUD (Líder only)
  const addUser = async (data: {
    name: string;
    username: string;
    email: string;
    phone: string;
  }): Promise<ActionResult> => {
    try {
      const res = await apiRequest<{ user: UserAccount; people: Person[] }>('/api/users', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      setUsers((prev) => [res.user, ...prev]);
      setPeople(res.people);
      showToast(`Usuário "${res.user.name}" cadastrado! Senha inicial padrão: 123456.`);
      return { ok: true, id: res.user.id };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao cadastrar usuário.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  const updateUser = async (
    id: string,
    data: { name: string; username: string; email: string; phone: string }
  ): Promise<ActionResult> => {
    try {
      const res = await apiRequest<{ user: UserAccount; people: Person[] }>(`/api/users/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
      setUsers((prev) => prev.map((u) => (u.id === id ? res.user : u)));
      setPeople(res.people);
      if (currentUser?.id === id) {
        setCurrentUser(res.user);
      }
      showToast('Usuário atualizado!');
      return { ok: true, id: res.user.id };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao atualizar usuário.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  const toggleUserStatus = async (id: string): Promise<ActionResult> => {
    try {
      const res = await apiRequest<{ user: UserAccount; people: Person[] }>(
        `/api/users/${id}/status`,
        { method: 'PATCH' }
      );
      setUsers((prev) => prev.map((u) => (u.id === id ? res.user : u)));
      setPeople(res.people);
      showToast(
        res.user.status === 'ativo'
          ? `Usuário "${res.user.name}" ativado com sucesso.`
          : `Usuário "${res.user.name}" inativado.`
      );
      return { ok: true };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao alterar situação do usuário.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  const changeUserRole = async (id: string, role: UserRole): Promise<ActionResult> => {
    try {
      const res = await apiRequest<{ user: UserAccount; people: Person[] }>(
        `/api/users/${id}/role`,
        {
          method: 'PATCH',
          body: JSON.stringify({ role }),
        }
      );
      setUsers((prev) => prev.map((u) => (u.id === id ? res.user : u)));
      setPeople(res.people);
      showToast(
        res.user.role === 'lider'
          ? `Usuário "${res.user.name}" promovido a líder.`
          : `Usuário "${res.user.name}" rebaixado para membro.`
      );
      return { ok: true };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao alterar nível de acesso do usuário.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  // Pessoas / Músicos
  const addPerson = async (data: {
    userId: string;
    functionIds: string[];
    notes?: string;
  }): Promise<ActionResult> => {
    try {
      const res = await apiRequest<{ person: Person; people: Person[]; users: UserAccount[] }>(
        '/api/people',
        {
          method: 'POST',
          body: JSON.stringify(data),
        }
      );
      setPeople(res.people);
      if (res.users) {
        setUsers(res.users);
        if (currentUser) {
          const updatedSelf = res.users.find((u) => u.id === currentUser.id);
          if (updatedSelf) setCurrentUser(updatedSelf);
        }
      }
      showToast(`Músico "${res.person.name}" cadastrado com sucesso!`);
      return { ok: true, id: res.person.id };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao cadastrar músico.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  const updatePerson = async (
    id: string,
    data: { userId?: string; functionIds: string[]; notes?: string }
  ): Promise<ActionResult> => {
    try {
      const res = await apiRequest<{ person: Person; people: Person[]; users: UserAccount[] }>(
        `/api/people/${id}`,
        {
          method: 'PUT',
          body: JSON.stringify(data),
        }
      );
      setPeople(res.people);
      if (res.users) {
        setUsers(res.users);
        if (currentUser) {
          const updatedSelf = res.users.find((u) => u.id === currentUser.id);
          if (updatedSelf) setCurrentUser(updatedSelf);
        }
      }
      showToast('Cadastro do músico atualizado!');
      return { ok: true, id: res.person.id };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao atualizar músico.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  const deletePerson = async (id: string): Promise<ActionResult> => {
    const target = people.find((p) => p.id === id);
    try {
      const res = await apiRequest<{
        people: Person[];
        unavailabilities: Unavailability[];
        scales: Scale[];
        users: UserAccount[];
        snapshot: unknown;
      }>(`/api/people/${id}`, { method: 'DELETE' });

      setPeople(res.people);
      setUnavailabilities(res.unavailabilities);
      setScales(res.scales);
      if (res.users) {
        setUsers(res.users);
        if (currentUser) {
          const updatedSelf = res.users.find((u) => u.id === currentUser.id);
          if (updatedSelf) setCurrentUser(updatedSelf);
        }
      }

      showToast(`Músico "${target?.name || 'selecionado'}" excluído.`, 'info', async () => {
        const restored = await apiRequest<{
          people: Person[];
          unavailabilities: Unavailability[];
          scales: Scale[];
          users?: UserAccount[];
        }>('/api/people/restore', {
          method: 'POST',
          body: JSON.stringify(res.snapshot),
        });
        setPeople(restored.people);
        setUnavailabilities(restored.unavailabilities);
        setScales(restored.scales);
        if (restored.users) setUsers(restored.users);
      });
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        await refreshState().catch(() => {});
      }
      const error = extractErrorMessage(err, 'Erro ao excluir músico.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  // Funções
  const addFunction = async (data: Omit<MinistryFunction, 'id'>): Promise<ActionResult> => {
    try {
      const res = await apiRequest<{ fn: MinistryFunction; functions: MinistryFunction[] }>(
        '/api/functions',
        {
          method: 'POST',
          body: JSON.stringify(data),
        }
      );
      setFunctions(res.functions);
      showToast(`Função "${res.fn.name}" adicionada!`);
      return { ok: true, id: res.fn.id };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao cadastrar função.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  const updateFunction = async (
    id: string,
    data: Partial<MinistryFunction>
  ): Promise<ActionResult> => {
    try {
      const res = await apiRequest<{ fn: MinistryFunction; functions: MinistryFunction[] }>(
        `/api/functions/${id}`,
        {
          method: 'PUT',
          body: JSON.stringify(data),
        }
      );
      setFunctions(res.functions);
      showToast('Função atualizada!');
      return { ok: true, id: res.fn.id };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao atualizar função.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  const deleteFunction = async (id: string): Promise<ActionResult> => {
    const target = functions.find((f) => f.id === id);
    try {
      const res = await apiRequest<{
        functions: MinistryFunction[];
        people: Person[];
        scales: Scale[];
        snapshot: unknown;
      }>(`/api/functions/${id}`, { method: 'DELETE' });

      setFunctions(res.functions);
      setPeople(res.people);
      setScales(res.scales);

      showToast(`Função "${target?.name || 'selecionada'}" excluída.`, 'info', async () => {
        const restored = await apiRequest<{
          functions: MinistryFunction[];
          people: Person[];
          scales: Scale[];
        }>('/api/functions/restore', {
          method: 'POST',
          body: JSON.stringify(res.snapshot),
        });
        setFunctions(restored.functions);
        setPeople(restored.people);
        setScales(restored.scales);
      });
      return { ok: true };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao excluir função.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  // Indisponibilidades
  const addUnavailability = async (data: Omit<Unavailability, 'id'>): Promise<ActionResult> => {
    try {
      const res = await apiRequest<{ item: Unavailability; unavailabilities: Unavailability[] }>(
        '/api/unavailabilities',
        {
          method: 'POST',
          body: JSON.stringify(data),
        }
      );
      setUnavailabilities(res.unavailabilities);
      showToast('Indisponibilidade registrada no calendário!');
      return { ok: true, id: res.item.id };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao cadastrar indisponibilidade.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  const updateUnavailability = async (
    id: string,
    data: Partial<Unavailability>
  ): Promise<ActionResult> => {
    try {
      const res = await apiRequest<{ item: Unavailability; unavailabilities: Unavailability[] }>(
        `/api/unavailabilities/${id}`,
        {
          method: 'PUT',
          body: JSON.stringify(data),
        }
      );
      setUnavailabilities(res.unavailabilities);
      showToast('Período de indisponibilidade atualizado!');
      return { ok: true, id: res.item.id };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao atualizar indisponibilidade.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  const deleteUnavailability = async (id: string): Promise<ActionResult> => {
    try {
      const res = await apiRequest<{
        unavailabilities: Unavailability[];
        snapshot: unknown;
      }>(`/api/unavailabilities/${id}`, { method: 'DELETE' });

      setUnavailabilities(res.unavailabilities);

      showToast('Registro de indisponibilidade removido.', 'info', async () => {
        const restored = await apiRequest<{ unavailabilities: Unavailability[] }>(
          '/api/unavailabilities/restore',
          {
            method: 'POST',
            body: JSON.stringify(res.snapshot),
          }
        );
        setUnavailabilities(restored.unavailabilities);
      });
      return { ok: true };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao remover indisponibilidade.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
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
    try {
      const res = await apiRequest<{ song: Song; songs: Song[] }>('/api/songs', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      setSongs(res.songs);
      showToast(`Música "${res.song.title}" adicionada à biblioteca!`);
      return { ok: true, id: res.song.id };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao cadastrar música.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  const updateSong = async (id: string, data: Partial<Song>): Promise<ActionResult> => {
    try {
      const res = await apiRequest<{ song: Song; songs: Song[] }>(`/api/songs/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
      setSongs(res.songs);
      showToast('Informações da música atualizadas!');
      return { ok: true, id: res.song.id };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao atualizar música.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  const deleteSong = async (id: string): Promise<ActionResult> => {
    const target = songs.find((s) => s.id === id);
    try {
      const res = await apiRequest<{
        songs: Song[];
        scales: Scale[];
        snapshot: unknown;
      }>(`/api/songs/${id}`, { method: 'DELETE' });

      setSongs(res.songs);
      setScales(res.scales);

      showToast(`Música "${target?.title || 'selecionada'}" excluída.`, 'info', async () => {
        const restored = await apiRequest<{ songs: Song[]; scales: Scale[] }>(
          '/api/songs/restore',
          {
            method: 'POST',
            body: JSON.stringify(res.snapshot),
          }
        );
        setSongs(restored.songs);
        setScales(restored.scales);
      });
      return { ok: true };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao excluir música.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  // Escalas
  const addScale = async (data: Omit<Scale, 'id'>): Promise<ActionResult> => {
    try {
      const res = await apiRequest<{ scale: Scale; scales: Scale[] }>('/api/scales', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      setScales(res.scales);
      showToast('Escala criada com sucesso!');
      return { ok: true, id: res.scale.id };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao cadastrar escala.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  const updateScale = async (id: string, data: Partial<Scale>): Promise<ActionResult> => {
    try {
      const res = await apiRequest<{ scale: Scale; scales: Scale[] }>(`/api/scales/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
      setScales(res.scales);
      showToast('Escala atualizada!');
      return { ok: true, id: res.scale.id };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao atualizar escala.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  const deleteScale = async (id: string): Promise<ActionResult> => {
    const target = scales.find((sc) => sc.id === id);
    try {
      const res = await apiRequest<{ scales: Scale[]; snapshot: unknown }>(`/api/scales/${id}`, {
        method: 'DELETE',
      });
      setScales(res.scales);

      showToast(
        `Escala de ${target ? formatDatePt(target.date) : ''} excluída.`,
        'info',
        async () => {
          const restored = await apiRequest<{ scales: Scale[] }>('/api/scales/restore', {
            method: 'POST',
            body: JSON.stringify(res.snapshot),
          });
          setScales(restored.scales);
        }
      );
      return { ok: true };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao excluir escala.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  const updateScaleSongs = async (
    scaleId: string,
    newSongs: ScaleSongItem[]
  ): Promise<ActionResult> => {
    try {
      const res = await apiRequest<{ scale: Scale; scales: Scale[] }>(
        `/api/scales/${scaleId}/songs`,
        {
          method: 'PUT',
          body: JSON.stringify({ songs: newSongs }),
        }
      );
      setScales(res.scales);
      return { ok: true, id: res.scale.id };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao atualizar repertório da escala.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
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
    try {
      const res = await apiRequest<{ settings: MinistrySettings }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(data),
      });
      setSettings(res.settings);
      showToast('Configurações salvas com sucesso!');
      return { ok: true };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao salvar configurações.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
  };

  const resetAllData = async (): Promise<ActionResult> => {
    try {
      const res = await apiRequest<MinistryStatePayload>('/api/settings/reset', {
        method: 'POST',
      });
      applyStatePayload(res);
      showToast('Dados de demonstração restaurados!', 'info');
      return { ok: true };
    } catch (err) {
      const error = extractErrorMessage(err, 'Erro ao restaurar dados.');
      showToast(error, 'warning');
      return { ok: false, error };
    }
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
