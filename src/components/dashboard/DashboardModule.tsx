import React, { useState, useRef } from 'react';
import {
  Users,
  Music,
  CalendarCheck,
  CalendarDays,
  Plus,
  ChevronRight,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Clock,
  Layers,
  Info,
} from 'lucide-react';
import { useMinistry } from '../../context/MinistryContext';
import {
  formatDatePt,
  getDayOfWeekName,
  getScaleStatusMeta,
  getMonthNamePt,
  getTodayDateStr,
} from '../../utils/musicUtils';
import { Scale, ScaleStatus } from '../../types';
import { PaginationBar, usePagination } from '../common/PaginationBar';
import { ExpandableCard } from '../common/ExpandableCard';

interface DashboardModuleProps {
  onNavigate: (module: 'pessoas' | 'musicas' | 'escalas') => void;
  onOpenNewPerson: () => void;
  onOpenNewSong: () => void;
  onOpenNewScale: () => void;
  onOpenScaleDetail: (scaleId: string) => void;
  onOpenScaleEdit: (scaleId: string) => void;
}

const ScaleStatusIcon: React.FC<{ status: ScaleStatus; className?: string }> = ({
  status,
  className = 'w-3 h-3 shrink-0',
}) => {
  if (status === 'completa') return <CheckCircle2 className={className} aria-hidden="true" />;
  if (status === 'em_montagem') return <Layers className={className} aria-hidden="true" />;
  return <Clock className={className} aria-hidden="true" />;
};

export const DashboardModule: React.FC<DashboardModuleProps> = ({
  onNavigate,
  onOpenNewPerson,
  onOpenNewSong,
  onOpenNewScale,
  onOpenScaleDetail,
  onOpenScaleEdit,
}) => {
  const { people, users, songs, scales, isLeader, isMember, isUnlinkedUser } = useMinistry();

  const todayStr = getTodayDateStr();
  const [selectedCalDate, setSelectedCalDate] = useState<string>(todayStr);
  const dayButtonRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  const activeUserIds = new Set(users.filter((u) => u.status === 'ativo').map((u) => u.id));
  const activeMusiciansCount = isLeader
    ? people.filter((p) => Boolean(p.userId && activeUserIds.has(p.userId))).length
    : 0;
  const totalSongs = songs.length;
  const knownSongs = songs.filter((s) => s.status === 'conhecida').length;

  const sortedScales = [...scales].sort((a, b) => a.date.localeCompare(b.date));
  const upcomingScales = sortedScales.filter((s) => s.date >= todayStr);
  const pendingScales = upcomingScales.filter((s) => s.status !== 'completa');

  const {
    pageSize: pendingPageSize,
    currentPage: safePendingPage,
    totalItems: totalPending,
    totalPages: totalPendingPages,
    startIndex: pendingStartIndex,
    endIndex: pendingEndIndex,
    paginatedItems: paginatedPendingScales,
    setPage: setPendingPage,
    changePageSize: changePendingPageSize,
  } = usePagination(pendingScales, 5);

  // Calendar grid for current month
  const now = new Date();
  const year = now.getFullYear();
  const monthIndex = now.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const firstDayOfWeek = new Date(year, monthIndex, 1).getDay();
  const currentMonthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;

  const effectiveSelectedDate = selectedCalDate.startsWith(currentMonthPrefix)
    ? selectedCalDate
    : `${currentMonthPrefix}01`;

  const selectedDayScales = scales.filter((s) => s.date === effectiveSelectedDate);

  const kpiGridCols = isLeader
    ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
    : isMember
    ? 'grid-cols-1 sm:grid-cols-2'
    : 'grid-cols-1';

  const getPendingReasonText = (scale: Scale): string => {
    const missingParticipants = scale.participants.length === 0;
    const missingSongs = scale.songs.length === 0;
    if (missingParticipants && missingSongs) return 'Sem músicos e sem repertório';
    if (missingParticipants) return 'Falta definir músicos';
    if (missingSongs) return 'Falta definir repertório';
    return 'Em preenchimento';
  };

  const getPendingActionLabel = (scale: Scale): string => {
    if (isLeader) return 'Completar escala';
    if (isMember && scale.songs.length === 0) return 'Completar repertório';
    if (isMember) return 'Ver escala';
    return 'Visualizar';
  };

  const handlePendingScaleClick = (scale: Scale) => {
    if (isLeader && scale.participants.length === 0) {
      onOpenScaleEdit(scale.id);
      return;
    }
    onOpenScaleDetail(scale.id);
  };

  const handleCalendarKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, day: number) => {
    let targetDay: number | null = null;
    if (e.key === 'ArrowRight') targetDay = Math.min(daysInMonth, day + 1);
    else if (e.key === 'ArrowLeft') targetDay = Math.max(1, day - 1);
    else if (e.key === 'ArrowDown') targetDay = Math.min(daysInMonth, day + 7);
    else if (e.key === 'ArrowUp') targetDay = Math.max(1, day - 7);
    else if (e.key === 'Home') targetDay = 1;
    else if (e.key === 'End') targetDay = daysInMonth;

    if (targetDay !== null && targetDay !== day) {
      e.preventDefault();
      const targetDateStr = `${currentMonthPrefix}${String(targetDay).padStart(2, '0')}`;
      setSelectedCalDate(targetDateStr);
      dayButtonRefs.current[targetDay]?.focus();
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome & Quick Access Header */}
      <div className="bg-ink text-white rounded-2xl p-6 sm:p-7 border border-ink flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
        <div>
          <p className="text-xs font-semibold text-brand-accent">
            Visão Geral · {getMonthNamePt(monthIndex)} de {year}
          </p>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white mt-1 text-balance">
            Organização do Ministério de Louvor
          </h1>
          <p className="text-xs sm:text-sm text-line mt-1.5 max-w-xl leading-relaxed">
            {isLeader
              ? 'Acompanhe músicos cadastrados, biblioteca de repertório e o calendário de escalas em um só lugar.'
              : isUnlinkedUser
              ? 'Consulte a agenda do ministério, os integrantes escalados e os repertórios definidos para cada culto.'
              : 'Acompanhe a agenda de escalas, consulte o repertório do ministério e registre suas indisponibilidades.'}
          </p>
        </div>

        {/* Acesso rápido respeitando os 3 perfis */}
        {!isUnlinkedUser && (
          <div className="w-full lg:w-auto grid grid-cols-1 min-[340px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2.5">
            {isLeader && (
              <button
                type="button"
                onClick={onOpenNewPerson}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-medium text-white bg-white/10 hover:bg-white/15 border border-white/20 rounded-lg transition-colors whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5 text-brand-primary-border shrink-0" />
                <span>Cadastrar músico</span>
              </button>
            )}

            {(isLeader || isMember) && (
              <button
                type="button"
                onClick={onOpenNewSong}
                className={`${
                  !isLeader ? 'min-[340px]:col-span-2 sm:col-span-1' : ''
                } inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-medium text-white bg-white/10 hover:bg-white/15 border border-white/20 rounded-lg transition-colors whitespace-nowrap`}
              >
                <Music className="w-3.5 h-3.5 text-brand-secondary-border shrink-0" />
                <span>Cadastrar música</span>
              </button>
            )}

            {isLeader && (
              <button
                type="button"
                onClick={onOpenNewScale}
                className="min-[340px]:col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg transition-colors shadow-xs whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Nova escala</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* KPI Metrics Strip */}
      <div className={`grid ${kpiGridCols} gap-4`}>
        {isLeader && (
          <button
            type="button"
            onClick={() => onNavigate('pessoas')}
            className="text-left bg-surface border border-line rounded-xl p-4 hover:border-brand-primary transition-colors group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-muted">Músicos cadastrados</span>
              <Users className="w-4 h-4 text-brand-primary" />
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-ink font-mono tabular-nums">
                {activeMusiciansCount}
              </span>
              <span className="text-xs text-ink-muted">
                {activeMusiciansCount === 1 ? 'músico ativo' : 'músicos ativos'}
              </span>
            </div>
            <div className="mt-3 pt-2.5 border-t border-line/60 flex items-center justify-between text-xs text-brand-primary font-semibold">
              <span>Gerenciar músicos</span>
              <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>
        )}

        {(isLeader || isMember) && (
          <button
            type="button"
            onClick={() => onNavigate('musicas')}
            className="text-left bg-surface border border-line rounded-xl p-4 hover:border-brand-primary transition-colors group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-muted">Músicas cadastradas</span>
              <Music className="w-4 h-4 text-brand-secondary" />
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-ink font-mono tabular-nums">
                {totalSongs}
              </span>
              <span className="text-xs text-ink-muted">
                {knownSongs} conhecidas
              </span>
            </div>
            <div className="mt-3 pt-2.5 border-t border-line/60 flex items-center justify-between text-xs text-brand-primary font-semibold">
              <span>Abrir biblioteca</span>
              <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>
        )}

        <button
          type="button"
          onClick={() => onNavigate('escalas')}
          className="text-left bg-surface border border-line rounded-xl p-4 hover:border-brand-primary transition-colors group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">Escalas agendadas</span>
            <CalendarCheck className="w-4 h-4 text-brand-primary" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-ink font-mono tabular-nums">
              {upcomingScales.length}
            </span>
            <span className="text-xs text-ink-muted">
              {upcomingScales[0] ? `próxima ${formatDatePt(upcomingScales[0].date).slice(0, 5)}` : 'nenhuma'}
            </span>
          </div>
          <div className="mt-3 pt-2.5 border-t border-line/60 flex items-center justify-between text-xs text-brand-primary font-semibold">
            <span>Ver todas as escalas</span>
            <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
          </div>
        </button>
      </div>

      {/* Escalas pendentes + Calendário de Escalas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Escalas pendentes para conclusão */}
        <div className="lg:col-span-5 bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                {pendingScales.length > 0 ? (
                  <AlertCircle className="w-4 h-4 text-status-warning shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-status-success shrink-0" />
                )}
                <span>Escalas pendentes</span>
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Escalas futuras que ainda precisam ser preenchidas ou concluídas.
              </p>
            </div>
            <span
              className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-md tabular-nums shrink-0 border ${
                pendingScales.length > 0
                  ? 'bg-brand-accent-soft text-status-warning border-brand-accent-border'
                  : 'bg-app-bg text-ink border-line'
              }`}
            >
              {pendingScales.length}
            </span>
          </div>

          {totalPending > 0 ? (
            <>
              <div className="hidden md:block divide-y divide-line/60 border border-line rounded-xl overflow-hidden">
                {paginatedPendingScales.map((scale) => {
                  const statusMeta = getScaleStatusMeta(scale.status);
                  const pendingReason = getPendingReasonText(scale);
                  const actionLabel = getPendingActionLabel(scale);

                  return (
                    <div
                      key={scale.id}
                      className="p-3.5 bg-surface hover:bg-app-bg transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-ink tabular-nums">
                            {formatDatePt(scale.date)}
                          </span>
                          <span className="text-[11px] text-ink-muted">
                            {getDayOfWeekName(scale.date)}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${statusMeta.bg} ${statusMeta.text}`}
                          >
                            <ScaleStatusIcon status={scale.status} className="w-3 h-3 shrink-0" />
                            <span>{statusMeta.label}</span>
                          </span>
                        </div>

                        <p className="text-xs font-semibold text-ink truncate">
                          {scale.title ? `${scale.title} · ${scale.occasion}` : scale.occasion}
                        </p>

                        <p className="text-[11px] text-status-warning font-medium flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span>{pendingReason}</span>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handlePendingScaleClick(scale)}
                        className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold text-brand-primary bg-brand-primary-soft hover:bg-brand-primary-border/40 border border-brand-primary-border rounded-lg transition-colors shrink-0 self-start sm:self-center whitespace-nowrap"
                      >
                        <span>{actionLabel}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="md:hidden space-y-2.5">
                {paginatedPendingScales.map((scale) => {
                  const statusMeta = getScaleStatusMeta(scale.status);
                  const pendingReason = getPendingReasonText(scale);
                  const actionLabel = getPendingActionLabel(scale);

                  return (
                    <ExpandableCard
                      key={scale.id}
                      ariaLabel={`Expandir escala pendente ${scale.title || scale.occasion}`}
                      header={
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-ink tabular-nums">
                              {formatDatePt(scale.date)}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${statusMeta.bg} ${statusMeta.text}`}
                            >
                              <ScaleStatusIcon status={scale.status} className="w-3 h-3 shrink-0" />
                              <span>{statusMeta.label}</span>
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-ink leading-snug">
                            {scale.title ? `${scale.title} · ${scale.occasion}` : scale.occasion}
                          </p>
                        </div>
                      }
                    >
                      <div className="space-y-1.5 bg-app-bg border border-line rounded-lg p-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                          <span>{getDayOfWeekName(scale.date)}</span>
                          <span className="font-mono tabular-nums">
                            {scale.participants.length} músicos · {scale.songs.length} músicas
                          </span>
                        </div>
                        <p className="text-xs text-status-warning font-medium flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{pendingReason}</span>
                        </p>
                      </div>

                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => handlePendingScaleClick(scale)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-brand-primary bg-brand-primary-soft hover:bg-brand-primary-border/40 border border-brand-primary-border rounded-lg transition-colors"
                        >
                          <span>{actionLabel}</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </ExpandableCard>
                  );
                })}
              </div>

              <PaginationBar
                variant="inline"
                totalItems={totalPending}
                startIndex={pendingStartIndex}
                endIndex={pendingEndIndex}
                currentPage={safePendingPage}
                totalPages={totalPendingPages}
                pageSize={pendingPageSize}
                singularLabel="escala"
                pluralLabel="escalas"
                onPageChange={setPendingPage}
                onPageSizeChange={changePendingPageSize}
              />
            </>
          ) : (
            <div className="p-8 text-center border border-dashed border-line rounded-xl text-xs text-ink-muted space-y-1.5">
              <CheckCircle2 className="w-7 h-7 mx-auto text-status-success" />
              <p className="font-semibold text-ink">Nenhuma escala pendente</p>
              <p className="text-ink-muted">
                Todas as próximas escalas já estão com músicos e repertório definidos.
              </p>
            </div>
          )}
        </div>

        {/* Calendário de Escalas (acessível para deuteranopia, toque e teclado) */}
        <div className="lg:col-span-7 bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-brand-primary shrink-0" />
                <span>Calendário de Escalas — {getMonthNamePt(monthIndex)}/{year}</span>
              </h2>
              <p className="text-[11px] text-ink-muted mt-0.5">
                Toque, clique ou navegue pelo teclado em qualquer dia para ler o significado e os detalhes da escala.
              </p>
            </div>
          </div>

          <div
            role="grid"
            aria-label={`Calendário de escalas de ${getMonthNamePt(monthIndex)} de ${year}`}
            className="grid grid-cols-7 gap-1 sm:gap-2 text-center text-xs"
          >
            {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
              <div key={d} role="columnheader" className="text-[11px] font-semibold text-ink-muted py-1">
                {d}
              </div>
            ))}

            {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
              <div key={`empty-${idx}`} aria-hidden="true" className="min-h-[54px] sm:min-h-[64px]" />
            ))}

            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const dateStr = `${currentMonthPrefix}${String(day).padStart(2, '0')}`;
              const dayScales = scales.filter((s) => s.date === dateStr);
              const isToday = dateStr === todayStr;
              const isSelected = dateStr === effectiveSelectedDate;

              const hasPending = dayScales.some((s) => s.status === 'pendente');
              const hasInProgress = dayScales.some((s) => s.status === 'em_montagem');
              const primaryStatus: ScaleStatus | null =
                dayScales.length === 0
                  ? null
                  : hasPending
                  ? 'pendente'
                  : hasInProgress
                  ? 'em_montagem'
                  : 'completa';
              const primaryMeta = primaryStatus ? getScaleStatusMeta(primaryStatus) : null;

              let cellSurfaceClass = 'bg-surface text-ink border border-line/80 hover:bg-app-bg hover:border-brand-primary';
              if (primaryMeta) {
                cellSurfaceClass = `${primaryMeta.bgSoft} ${primaryMeta.borderPattern} text-ink hover:brightness-95`;
              } else if (isToday) {
                cellSurfaceClass = 'bg-ink text-white border-2 border-solid border-ink hover:bg-ink/90';
              }

              const ariaSummary =
                dayScales.length > 0
                  ? dayScales
                      .map(
                        (s) =>
                          `${s.title ? `${s.title} (${s.occasion})` : s.occasion}: ${getScaleStatusMeta(s.status).label}`
                      )
                      .join('; ')
                  : 'Dia livre, sem escalas cadastradas';

              const fullAriaLabel = `${formatDatePt(dateStr)}, ${getDayOfWeekName(dateStr)}${
                isToday ? ', Hoje' : ''
              }. ${ariaSummary}`;

              return (
                <button
                  key={day}
                  ref={(el) => {
                    dayButtonRefs.current[day] = el;
                  }}
                  type="button"
                  onClick={() => setSelectedCalDate(dateStr)}
                  onFocus={() => setSelectedCalDate(dateStr)}
                  onKeyDown={(e) => handleCalendarKeyDown(e, day)}
                  aria-label={fullAriaLabel}
                  aria-pressed={isSelected}
                  className={`min-h-[54px] sm:min-h-[64px] p-1 sm:p-1.5 rounded-lg flex flex-col items-center justify-between transition-all cursor-pointer font-mono tabular-nums text-xs ${cellSurfaceClass} ${
                    isSelected
                      ? 'ring-2 ring-brand-primary ring-offset-2 ring-offset-surface shadow-xs'
                      : ''
                  }`}
                >
                  <div className="w-full flex items-center justify-between gap-0.5">
                    <span className={`font-bold leading-none ${isToday && !primaryMeta ? 'text-white' : 'text-ink'}`}>
                      {day}
                    </span>
                    {dayScales.length > 1 && (
                      <span className="text-[9px] font-sans font-bold px-1 rounded bg-surface/90 text-ink border border-line leading-tight">
                        {dayScales.length}x
                      </span>
                    )}
                  </div>

                  <div className="w-full flex flex-col items-center gap-0.5 mt-1">
                    {primaryMeta && primaryStatus && (
                      <span
                        className={`w-full inline-flex items-center justify-center gap-0.5 text-[9px] sm:text-[10px] font-sans font-bold leading-tight ${primaryMeta.text}`}
                      >
                        <ScaleStatusIcon status={primaryStatus} className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                        <span className="truncate">{primaryMeta.shortLabel}</span>
                      </span>
                    )}

                    {isToday && (
                      <span className="px-1 py-px rounded bg-brand-accent text-ink text-[9px] font-sans font-extrabold leading-none">
                        Hoje
                      </span>
                    )}

                    {!primaryMeta && !isToday && (
                      <span className="text-[9px] font-sans text-ink-muted leading-none">
                        Livre
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Legenda textual com ícone, padrão de borda e cor */}
          <div className="pt-3 border-t border-line/70 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-ink">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-status-success-soft text-status-success border-2 border-solid border-status-success font-semibold">
                <CheckCircle2 className="w-3 h-3 shrink-0" />
                <span>Conf.</span>
              </span>
              <span className="text-ink-muted">Escala confirmada</span>
            </span>

            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-brand-secondary-soft text-brand-secondary border-2 border-dashed border-brand-secondary font-semibold">
                <Layers className="w-3 h-3 shrink-0" />
                <span>Mont.</span>
              </span>
              <span className="text-ink-muted">Em montagem</span>
            </span>

            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-status-warning-soft text-status-warning border-2 border-dotted border-status-warning font-semibold">
                <Clock className="w-3 h-3 shrink-0" />
                <span>Pend.</span>
              </span>
              <span className="text-ink-muted">Pendente</span>
            </span>

            <span className="inline-flex items-center gap-1.5">
              <span className="px-1.5 py-0.5 rounded bg-brand-accent text-ink font-extrabold text-[10px]">
                Hoje
              </span>
              <span className="text-ink-muted">({formatDatePt(todayStr).slice(0, 5)})</span>
            </span>
          </div>

          {/* Painel legível de explicação do dia selecionado (mouse, toque e teclado) */}
          <div
            role="region"
            aria-live="polite"
            aria-label="Explicação do dia selecionado no calendário"
            className="bg-app-bg border border-brand-primary-border rounded-xl p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Info className="w-4 h-4 text-brand-primary shrink-0" />
                <span className="font-mono text-xs font-bold text-ink tabular-nums">
                  {formatDatePt(effectiveSelectedDate)}
                </span>
                <span className="text-xs font-medium text-ink-muted">
                  {getDayOfWeekName(effectiveSelectedDate)}
                </span>
                {effectiveSelectedDate === todayStr && (
                  <span className="px-1.5 py-0.5 rounded bg-brand-accent text-ink text-[10px] font-extrabold">
                    Hoje
                  </span>
                )}
              </div>
              <span className="text-[11px] font-semibold text-ink-muted">
                {selectedDayScales.length === 0
                  ? 'Sem escalas nesta data'
                  : `${selectedDayScales.length} ${selectedDayScales.length === 1 ? 'escala' : 'escalas'}`}
              </span>
            </div>

            {selectedDayScales.length > 0 ? (
              <div className="space-y-2.5">
                {selectedDayScales.map((scale) => {
                  const statusMeta = getScaleStatusMeta(scale.status);
                  const isIncomplete = scale.status !== 'completa';

                  return (
                    <div
                      key={scale.id}
                      className="bg-surface border border-line rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${statusMeta.bgSoft} ${statusMeta.text} ${statusMeta.borderPattern}`}
                          >
                            <ScaleStatusIcon status={scale.status} className="w-3 h-3 shrink-0" />
                            <span>{statusMeta.label}</span>
                          </span>
                          <span className="text-xs font-bold text-ink">
                            {scale.title ? `${scale.title} · ${scale.occasion}` : scale.occasion}
                          </span>
                        </div>

                        <p className="text-xs text-ink-muted leading-relaxed">
                          {statusMeta.description}
                          {isIncomplete ? ` (${getPendingReasonText(scale)}).` : ''}
                        </p>

                        <p className="text-[11px] font-mono text-ink-muted tabular-nums">
                          {scale.participants.length}{' '}
                          {scale.participants.length === 1 ? 'músico' : 'músicos'} · {scale.songs.length}{' '}
                          {scale.songs.length === 1 ? 'música' : 'músicas'}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenScaleDetail(scale.id)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg transition-colors shrink-0 self-start sm:self-center whitespace-nowrap"
                      >
                        <span>Ver escala</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-ink-muted leading-relaxed">
                Dia livre: nenhuma escala cadastrada para {formatDatePt(effectiveSelectedDate)}.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
