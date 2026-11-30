export type PersonStatus = 'ativo' | 'inativo';

export interface Person {
  id: string;
  userId?: string;
  name: string;
  phone: string;
  email: string;
  functionIds: string[];
  status: PersonStatus;
  notes?: string;
}

export type UserRole = 'lider' | 'membro';
export type UserStatus = 'ativo' | 'inativo';

export interface UserAccount {
  id: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  role: UserRole;
  status: UserStatus;
  mustChangePassword: boolean;
  personId?: string;
  createdAt: string;
}

export interface Unavailability {
  id: string;
  personId: string;
  type: 'dia_unico' | 'periodo';
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD (igual ao startDate quando for dia único)
  reason?: string;
}

export type FunctionCategory =
  | 'Voz'
  | 'Cordas'
  | 'Teclas'
  | 'Percussão'
  | 'Sopro'
  | 'Outro';

export const FUNCTION_CATEGORIES: FunctionCategory[] = [
  'Voz',
  'Cordas',
  'Teclas',
  'Percussão',
  'Sopro',
  'Outro',
];

export interface MinistryFunction {
  id: string;
  name: string;
  category: FunctionCategory;
  description?: string;
}

export type SongStatus = 'conhecida' | 'nova' | 'precisa_ensaio';

export type SongLinkType = 'YouTube' | 'Spotify' | 'Cifra Club' | 'Outro';

export const SONG_LINK_TYPES: SongLinkType[] = [
  'YouTube',
  'Spotify',
  'Cifra Club',
  'Outro',
];

export interface SongLink {
  id?: string;
  type: SongLinkType;
  url: string;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  originalKey: string;
  churchKey: string;
  bpm?: number;
  links?: SongLink[];
  linkUrl?: string;
  linkType?: SongLinkType;
  status: SongStatus;
  chords?: string;
  lyrics?: string;
  notes?: string;
}

export type OccasionType =
  | 'Domingo de manhã'
  | 'Domingo à noite'
  | 'Quarta-feira à noite'
  | 'Sábado à noite'
  | 'Outra (evento especial)';

export const WEEKLY_OCCASION_OPTIONS: OccasionType[] = [
  'Domingo de manhã',
  'Domingo à noite',
  'Quarta-feira à noite',
  'Sábado à noite',
];

export const OCCASION_OPTIONS: OccasionType[] = [
  'Domingo de manhã',
  'Domingo à noite',
  'Quarta-feira à noite',
  'Sábado à noite',
  'Outra (evento especial)',
];

export interface ScaleParticipant {
  id: string;
  personId: string;
  functionIds: string[];
}

export interface ScaleSongItem {
  songId: string;
  order: number;
}

export type ScaleStatus = 'pendente' | 'em_montagem' | 'completa';

export interface Scale {
  id: string;
  date: string; // YYYY-MM-DD
  occasion: OccasionType;
  title?: string;
  participants: ScaleParticipant[];
  songs: ScaleSongItem[];
  status: ScaleStatus;
  notes?: string;
}

export interface MinistrySettings {
  churchName: string;
  ministryName: string;
  leaderName: string;
  leaderPhone: string;
}

export interface MyScaleFunctionItem {
  id: string;
  name: string;
  category: FunctionCategory;
}

export interface MyScaleItem {
  id: string;
  date: string; // YYYY-MM-DD
  occasion: OccasionType;
  title?: string;
  status: ScaleStatus;
  notes?: string;
  participantsCount: number;
  songsCount: number;
  myFunctionIds: string[];
  myFunctions: MyScaleFunctionItem[];
}

export interface MyScalesResponse {
  linked: boolean;
  person: { id: string; name: string } | null;
  scales: MyScaleItem[];
}
