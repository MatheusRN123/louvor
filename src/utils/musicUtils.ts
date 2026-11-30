import type {
  SongStatus,
  ScaleStatus,
  OccasionType,
  Scale,
  Person,
  MinistryFunction,
  Song,
  SongLink,
  SongLinkType,
} from '../types/index.ts';
import { SONG_LINK_TYPES } from '../types/index.ts';

export function getTodayDateStr(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDatePt(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const [year, month, day] = parts;
  return `${day}/${month}/${year}`;
}

export function formatDateShortPt(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}`;
}

export function getDayOfWeekName(dateStr: string): string {
  if (!dateStr) return '';
  const date = new Date(dateStr + 'T12:00:00');
  const days = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
  return days[date.getDay()];
}

export function getMonthNamePt(monthIndex: number): string {
  const months = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
  ];
  return months[monthIndex] || '';
}

export function getSongStatusMeta(status: SongStatus) {
  switch (status) {
    case 'conhecida':
      return {
        label: 'Conhecida',
        description: 'Música já dominada pelo ministério.',
        dot: 'bg-status-success',
        text: 'text-status-success',
        bg: 'bg-status-success-soft border-status-success-border',
        iconKind: 'check' as const,
      };
    case 'nova':
      return {
        label: 'Nova',
        description: 'Música recém-adicionada ao repertório.',
        dot: 'bg-brand-secondary',
        text: 'text-brand-secondary',
        bg: 'bg-brand-secondary-soft border-brand-secondary-border',
        iconKind: 'spark' as const,
      };
    case 'precisa_ensaio':
      return {
        label: 'Precisa de ensaio',
        description: 'Música que requer prática antes do culto.',
        dot: 'bg-status-warning',
        text: 'text-status-warning',
        bg: 'bg-status-warning-soft border-status-warning-border',
        iconKind: 'warning' as const,
      };
  }
}

export function getScaleStatusMeta(status: ScaleStatus) {
  switch (status) {
    case 'completa':
      return {
        label: 'Confirmada',
        shortLabel: 'Conf.',
        description: 'Escala completa com músicos e repertório definidos.',
        dot: 'bg-status-success',
        text: 'text-status-success',
        bgSoft: 'bg-status-success-soft',
        bg: 'bg-status-success-soft border-status-success-border',
        borderPattern: 'border-2 border-solid border-status-success',
        iconKind: 'check' as const,
      };
    case 'em_montagem':
      return {
        label: 'Em montagem',
        shortLabel: 'Mont.',
        description: 'Escala em andamento: músicos ou repertório ainda sendo definidos.',
        dot: 'bg-brand-secondary',
        text: 'text-brand-secondary',
        bgSoft: 'bg-brand-secondary-soft',
        bg: 'bg-brand-secondary-soft border-brand-secondary-border',
        borderPattern: 'border-2 border-dashed border-brand-secondary',
        iconKind: 'layers' as const,
      };
    case 'pendente':
      return {
        label: 'Pendente',
        shortLabel: 'Pend.',
        description: 'Escala aguardando definição de músicos e repertório.',
        dot: 'bg-status-warning',
        text: 'text-status-warning',
        bgSoft: 'bg-status-warning-soft',
        bg: 'bg-status-warning-soft border-status-warning-border',
        borderPattern: 'border-2 border-dotted border-status-warning',
        iconKind: 'clock' as const,
      };
  }
}

export function getScalePeriodLabel(occasion: OccasionType): string | null {
  switch (occasion) {
    case 'Domingo de manhã':
      return 'Manhã';
    case 'Domingo à noite':
    case 'Quarta-feira à noite':
    case 'Sábado à noite':
      return 'Noite';
    default:
      return null;
  }
}

export function isSafeSongLinkUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeSongLinkType(type: unknown): SongLinkType {
  if (typeof type === 'string' && SONG_LINK_TYPES.includes(type as SongLinkType)) {
    return type as SongLinkType;
  }
  return 'Outro';
}

export function getSongLinks(
  song: Pick<Song, 'links' | 'linkUrl' | 'linkType'>
): SongLink[] {
  if (Array.isArray(song.links)) {
    return song.links
      .filter((item): item is SongLink => Boolean(item && typeof item.url === 'string'))
      .map((item, idx) => ({
        id: typeof item.id === 'string' && item.id ? item.id : `link-${idx}`,
        type: normalizeSongLinkType(item.type),
        url: item.url.trim(),
      }))
      .filter((item) => item.url.length > 0 && isSafeSongLinkUrl(item.url));
  }

  if (typeof song.linkUrl === 'string' && song.linkUrl.trim() && isSafeSongLinkUrl(song.linkUrl.trim())) {
    return [
      {
        id: 'legacy-link-0',
        type: normalizeSongLinkType(song.linkType || 'Outro'),
        url: song.linkUrl.trim(),
      },
    ];
  }

  return [];
}

export function getSongLinkTypeMeta(type: SongLinkType) {
  switch (type) {
    case 'YouTube':
      return {
        label: 'YouTube',
        badge: 'bg-status-error-soft text-status-error border-status-error-border',
        dot: 'bg-status-error',
      };
    case 'Spotify':
      return {
        label: 'Spotify',
        badge: 'bg-status-success-soft text-status-success border-status-success-border',
        dot: 'bg-status-success',
      };
    case 'Cifra Club':
      return {
        label: 'Cifra Club',
        badge: 'bg-status-warning-soft text-status-warning border-status-warning-border',
        dot: 'bg-status-warning',
      };
    default:
      return {
        label: 'Outro',
        badge: 'bg-app-bg text-ink border-line',
        dot: 'bg-ink-muted',
      };
  }
}

export function formatScaleForWhatsApp(
  scale: Scale,
  people: Person[],
  functions: MinistryFunction[],
  songs: Song[]
): string {
  const dayName = getDayOfWeekName(scale.date);
  const formattedDate = formatDatePt(scale.date);
  const occasionLabel = scale.title ? `${scale.title} (${scale.occasion})` : scale.occasion;

  let msg = `🎵 *ESCALA DE LOUVOR*\n`;
  msg += `📅 *${dayName}, ${formattedDate}* — ${occasionLabel}\n`;

  if (scale.participants.length > 0) {
    msg += `\n👥 *MÚSICOS ESCALADOS:*\n`;
    scale.participants.forEach((p) => {
      const person = people.find((item) => item.id === p.personId);
      const funcNames = (p.functionIds || [])
        .map((fid) => functions.find((f) => f.id === fid)?.name)
        .filter(Boolean)
        .join(', ');
      msg += `• ${person ? person.name : 'Integrante'}${funcNames ? ` — ${funcNames}` : ''}\n`;
    });
  } else {
    msg += `\n👥 *Músicos:* A definir\n`;
  }

  if (scale.songs.length > 0) {
    msg += `\n🎶 *REPERTÓRIO:*\n`;
    [...scale.songs]
      .sort((a, b) => a.order - b.order)
      .forEach((item, idx) => {
        const song = songs.find((s) => s.id === item.songId);
        if (song) {
          msg += `${idx + 1}. *${song.title}* — Tom: ${song.churchKey || song.originalKey}\n`;
        }
      });
  } else {
    msg += `\n🎶 *Repertório:* A definir\n`;
  }

  if (scale.notes) {
    msg += `\nℹ️ *Obs:* ${scale.notes}\n`;
  }

  return msg;
}

export const PREDEFINED_UNIQUE_OCCASIONS: readonly OccasionType[] = [
  'Domingo de manhã',
  'Domingo à noite',
  'Quarta-feira à noite',
  'Sábado à noite',
];

export function isPredefinedUniqueOccasion(occasion: OccasionType): boolean {
  return PREDEFINED_UNIQUE_OCCASIONS.includes(occasion);
}

export function findDuplicateOccasionScale<
  T extends { id?: string; date: string; occasion: OccasionType }
>(
  scales: readonly T[],
  date: string,
  occasion: OccasionType,
  excludeScaleId?: string | null
): T | undefined {
  if (!date || !isPredefinedUniqueOccasion(occasion)) return undefined;
  return scales.find(
    (s) =>
      (excludeScaleId ? s.id !== excludeScaleId : true) &&
      s.date === date &&
      s.occasion === occasion
  );
}

export function getDuplicateOccasionMessage(date: string, occasion: OccasionType): string {
  return `Já existe uma escala de "${occasion}" cadastrada para ${formatDatePt(date)}.`;
}

export function getAllowedOccasionsForDate(dateStr: string): OccasionType[] {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return [];
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  const dateObj = new Date(year, month - 1, day);
  if (
    Number.isNaN(dateObj.getTime()) ||
    dateObj.getFullYear() !== year ||
    dateObj.getMonth() !== month - 1 ||
    dateObj.getDate() !== day
  ) {
    return [];
  }

  const dow = dateObj.getDay();
  if (dow === 0) {
    return ['Domingo de manhã', 'Domingo à noite', 'Outra (evento especial)'];
  }
  if (dow === 3) {
    return ['Quarta-feira à noite', 'Outra (evento especial)'];
  }
  if (dow === 6) {
    return ['Sábado à noite', 'Outra (evento especial)'];
  }
  return ['Outra (evento especial)'];
}

export function isOccasionAllowedForDate(
  dateStr: string,
  occasion: unknown
): occasion is OccasionType {
  if (typeof occasion !== 'string') return false;
  return getAllowedOccasionsForDate(dateStr).includes(occasion as OccasionType);
}

export function getIncompatibleOccasionMessage(dateStr: string, occasion: OccasionType): string {
  const dayName = getDayOfWeekName(dateStr);
  if (!dayName) {
    return `A ocasião "${occasion}" não é compatível com a data selecionada.`;
  }
  return `A ocasião "${occasion}" não é compatível com ${dayName} (${formatDatePt(dateStr)}).`;
}
