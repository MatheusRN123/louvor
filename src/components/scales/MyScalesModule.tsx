import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Calendar,
  CalendarClock,
  History,
  Eye,
  Music,
  Users,
  Clock,
  Search,
  UserX,
  RefreshCw,
  CheckCircle2,
  Layers,
  AlertTriangle,
} from 'lucide-react';
import { useMinistry } from '../../context/MinistryContext';
import { MyScaleItem, MyScalesResponse, ScaleStatus } from '../../types';
import { apiRequest } from '../../utils/apiClient';
import {
  formatDatePt,
  getDayOfWeekName,
  getScaleStatusMeta,
  getScalePeriodLabel,
  getTodayDateStr,
} from '../../utils/musicUtils';
import { ExpandableCard } from '../common/ExpandableCard';
import { PaginationBar, usePagination } from '../common/PaginationBar';

type MyScalesFilter = 'proximas' | 'anteriores' | 'todas';

interface MyScalesModuleProps {
  onOpenScaleDetail: (scaleId: string) => void;
}

const ScaleStatusIcon: React.FC<{ status: ScaleStatus; className?: string }> = ({
  status,
  className = 'w-3 h-3 shrink-0',
}) => {
  if (status === 'completa') return <CheckCircle2 className={className} aria-hidden="true" />;
  if (status === 'em_montagem') return <Layers className={className} aria-hidden="true" />;
  return <Clock className={className} aria-hidden="true" />;
};

export const MyScalesModule: React.FC<MyScalesModuleProps> = ({ onOpenScaleDetail }) => {
  const { currentUser, scales, people, functions } = useMinistry();

  const [data, setData] = useState<MyScalesResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [filterMode, setFilterMode] = useState<MyScalesFilter>('proximas');
  const [searchQuery, setSearchQuery] = useState('');

  const requestSeqRef = useRef(0);

  const fetchMyScales = useCallback(async (showSpinner = false) => {
    const seq = ++requestSeqRef.current;
    if (showSpinner) {
      setLoading(true);
    }
    setErrorMsg(null);
    try {
      const response = await apiRequest<MyScalesResponse>('/api/my-scales');
      if (seq !== requestSeqRef.current) return;
      setData(response);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Não foi possível carregar suas escalas no momento.';
      setErrorMsg(msg);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchMyScales(data === null);
  }, [fetchMyScales, currentUser?.id, currentUser?.personId, scales, people, functions]);

  const todayStr = getTodayDateStr();
  const allMyScales = data?.scales ?? [];

  const { upcomingCount, pastCount } = useMemo(() => {
    let upcoming = 0;
    let past = 0;
    for (const sc of allMyScales) {
      if (sc.date >= todayStr) {
        upcoming += 1;
      } else {
        past += 1;
      }
    }
    return { upcomingCount: upcoming, pastCount: past };
  }, [allMyScales, todayStr]);

  const filteredScales = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const byTime = allMyScales.filter((sc) => {
      if (filterMode === 'proximas') return sc.date >= todayStr;
      if (filterMode === 'anteriores') return sc.date < todayStr;
      return true;
    });

    const byQuery = query
      ? byTime.filter((sc) => {
          const eventText = `${sc.title || ''} ${sc.occasion}`.toLowerCase();
          const dateText = `${formatDatePt(sc.date)} ${getDayOfWeekName(sc.date)}`.toLowerCase();
          const funcsText = sc.myFunctions.map((f) => f.name).join(' ').toLowerCase();
          return (
            eventText.includes(query) ||
            dateText.includes(query) ||
            funcsText.includes(query)
          );
        })
      : byTime;

    return [...byQuery].sort((a: MyScaleItem, b: MyScaleItem) => {
      if (filterMode === 'proximas') {
        return a.date.localeCompare(b.date);
      }
      if (filterMode === 'anteriores') {
        return b.date.localeCompare(a.date);
      }
      const aUpcoming = a.date >= todayStr;
      const bUpcoming = b.date >= todayStr;
      if (aUpcoming !== bUpcoming) {
        return aUpcoming ? -1 : 1;
      }
      return aUpcoming ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
    });
  }, [allMyScales, filterMode, searchQuery, todayStr]);

  const {
    pageSize,
    currentPage,
    totalItems,
    totalPages,
    startIndex,
    endIndex,
    paginatedItems,
    setPage,
    changePageSize,
    resetPage,
  } = usePagination(filteredScales, 5);

  useEffect(() => {
    resetPage();
  }, [filterMode, searchQuery, resetPage]);

  const renderEventTitle = (scale: MyScaleItem) =>
    scale.title ? scale.title : scale.occasion;

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-ink">Minhas Escalas</h1>
            <p className="text-xs text-ink-muted mt-0.5">
              Carregando suas participações nas escalas do ministério...
            </p>
          </div>
        </div>
        <div className="bg-surface rounded-xl border border-line p-8 text-center">
          <div className="w-8 h-8 border-2 border-brand-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-medium text-ink-muted">Buscando suas escalas...</p>
        </div>
      </div>
    );
  }

  if (errorMsg && !data) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-ink">Minhas Escalas</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Acompanhe as escalas em que você participa no ministério.
          </p>
        </div>
        <div className="bg-surface rounded-xl border border-status-error-border p-6 text-center space-y-3">
          <AlertTriangle className="w-6 h-6 text-status-error mx-auto" />
          <p className="text-sm font-semibold text-ink">
            Não foi possível carregar suas escalas
          </p>
          <p className="text-xs text-ink-muted max-w-md mx-auto">{errorMsg}</p>
          <button
            type="button"
            onClick={() => fetchMyScales(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Tentar novamente</span>
          </button>
        </div>
      </div>
    );
  }

  // Usuário sem vínculo de músico
  if (data && !data.linked) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-ink">Minhas Escalas</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Visualize automaticamente as escalas em que você está escalado.
          </p>
        </div>

        <div className="bg-surface rounded-2xl border border-line p-8 sm:p-10 text-center shadow-2xs">
          <div className="w-12 h-12 rounded-xl bg-status-warning-soft border border-status-warning-border text-status-warning flex items-center justify-center mx-auto mb-4">
            <UserX className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-ink">
            Você não possui um cadastro de músico vinculado
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted mt-2 max-w-md mx-auto leading-relaxed">
            Para acompanhar suas escalas pessoais e funções atribuídas, solicite ao líder do
            ministério que vincule sua conta de usuário ao seu cadastro de músico.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-ink">Minhas Escalas</h1>
            {data?.person && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-brand-secondary-soft text-brand-secondary border border-brand-secondary-border">
                <span>Músico: {data.person.name}</span>
              </span>
            )}
          </div>
          <p className="text-xs text-ink-muted mt-1">
            Acompanhe todas as celebrações e eventos em que você está escalado.
          </p>
        </div>
      </div>

      {/* Top Indicators */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-surface rounded-xl border border-line p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-ink-muted">Próximas escalas</p>
            <p className="text-2xl font-bold text-ink mt-1 tabular-nums">
              {upcomingCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-brand-primary-soft border border-brand-primary-border text-brand-primary flex items-center justify-center shrink-0">
            <CalendarClock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-surface rounded-xl border border-line p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-ink-muted">Participações anteriores</p>
            <p className="text-2xl font-bold text-ink mt-1 tabular-nums">
              {pastCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-app-bg border border-line text-ink-muted flex items-center justify-center shrink-0">
            <History className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-surface rounded-xl border border-line p-3 sm:p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative w-full lg:flex-1 lg:max-w-md">
          <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar evento, data ou função..."
            aria-label="Buscar nas minhas escalas"
            className="w-full pl-9 pr-4 py-2 text-xs bg-app-bg border border-line rounded-lg text-ink transition-colors"
          />
        </div>

        <div
          role="tablist"
          aria-label="Filtrar minhas escalas"
          className="inline-flex flex-wrap items-center gap-1 bg-app-bg border border-line p-1 rounded-lg w-full lg:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filterMode === 'proximas'}
            onClick={() => setFilterMode('proximas')}
            className={`flex-1 sm:flex-initial px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              filterMode === 'proximas'
                ? 'bg-surface text-brand-secondary border border-brand-secondary-border shadow-2xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Próximas escalas ({upcomingCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterMode === 'anteriores'}
            onClick={() => setFilterMode('anteriores')}
            className={`flex-1 sm:flex-initial px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              filterMode === 'anteriores'
                ? 'bg-surface text-brand-secondary border border-brand-secondary-border shadow-2xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Escalas anteriores ({pastCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterMode === 'todas'}
            onClick={() => setFilterMode('todas')}
            className={`flex-1 sm:flex-initial px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              filterMode === 'todas'
                ? 'bg-surface text-brand-secondary border border-brand-secondary-border shadow-2xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Todas ({allMyScales.length})
          </button>
        </div>
      </div>

      {/* Empty States */}
      {allMyScales.length === 0 ? (
        <div className="bg-surface rounded-xl border border-line p-8 sm:p-10 text-center shadow-2xs">
          <div className="w-11 h-11 rounded-xl bg-app-bg border border-line text-ink-muted flex items-center justify-center mx-auto mb-3">
            <Calendar className="w-5 h-5" />
          </div>
          <h2 className="text-sm font-bold text-ink">
            Você ainda não está em nenhuma escala
          </h2>
          <p className="text-xs text-ink-muted mt-1.5 max-w-md mx-auto leading-relaxed">
            Quando o líder escalar você para uma celebração ou evento, todas as informações
            aparecerão automaticamente aqui.
          </p>
        </div>
      ) : filteredScales.length === 0 ? (
        <div className="bg-surface rounded-xl border border-line p-8 text-center shadow-2xs space-y-3">
          <p className="text-sm font-semibold text-ink">
            Nenhuma escala encontrada neste filtro
          </p>
          <p className="text-xs text-ink-muted">
            {searchQuery
              ? 'Tente ajustar o termo de busca ou trocar o filtro selecionado.'
              : filterMode === 'proximas'
              ? 'Você não possui próximas escalas agendadas no momento.'
              : 'Você ainda não possui participações em escalas anteriores.'}
          </p>
          {(searchQuery || filterMode !== 'todas') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setFilterMode('todas');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-brand-primary bg-brand-primary-soft hover:bg-brand-primary-border/40 border border-brand-primary-border rounded-lg transition-colors"
            >
              Ver todas as minhas escalas
            </button>
          )}
        </div>
      ) : (
        <>
          {/* DESKTOP VIEW: Structured Table */}
          <div className="hidden md:block bg-surface rounded-xl border border-line shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-app-bg border-b border-line text-[11px] font-semibold text-ink-muted uppercase tracking-wider">
                    <th className="py-3 px-4">Data</th>
                    <th className="py-3 px-4">Evento / Ocasião</th>
                    <th className="py-3 px-4">Período</th>
                    <th className="py-3 px-4">Instrumento / Função</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60 text-xs">
                  {paginatedItems.map((scale) => {
                    const statusMeta = getScaleStatusMeta(scale.status);
                    const periodLabel = getScalePeriodLabel(scale.occasion);
                    const isToday = scale.date === todayStr;
                    const isPast = scale.date < todayStr;

                    return (
                      <tr
                        key={scale.id}
                        className="hover:bg-app-bg transition-colors"
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap align-top">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-ink font-mono">
                              {formatDatePt(scale.date)}
                            </span>
                            {isToday && (
                              <span className="px-1.5 py-0.5 text-[10px] font-extrabold bg-brand-accent text-ink rounded">
                                Hoje
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-ink-muted mt-0.5">
                            {getDayOfWeekName(scale.date)}
                            {isPast ? ' · Anterior' : ''}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <p className="font-semibold text-ink">
                            {renderEventTitle(scale)}
                          </p>
                          {scale.title && (
                            <p className="text-[11px] text-ink-muted mt-0.5">
                              {scale.occasion}
                            </p>
                          )}
                          <p className="text-[11px] text-ink-muted mt-1">
                            {scale.participantsCount} músico(s) · {scale.songsCount} música(s)
                          </p>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap align-top text-ink-muted">
                          {periodLabel ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-ink">
                              <Clock className="w-3.5 h-3.5 text-ink-muted" />
                              <span>{periodLabel}</span>
                            </span>
                          ) : (
                            <span className="text-ink-muted">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          {scale.myFunctions.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {scale.myFunctions.map((fn) => (
                                <span
                                  key={fn.id}
                                  className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-brand-secondary-soft text-brand-secondary border border-brand-secondary-border"
                                >
                                  {fn.name}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[11px] text-ink-muted italic">
                              Função não especificada
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap align-top">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${statusMeta.bg} ${statusMeta.text}`}
                          >
                            <ScaleStatusIcon status={scale.status} className="w-3 h-3 shrink-0" />
                            <span>{statusMeta.label}</span>
                          </span>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap align-top text-right">
                          <button
                            type="button"
                            onClick={() => onOpenScaleDetail(scale.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-brand-primary bg-brand-primary-soft hover:bg-brand-primary-border/40 border border-brand-primary-border rounded-lg transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Visualizar</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <PaginationBar
              variant="card-footer"
              totalItems={totalItems}
              startIndex={startIndex}
              endIndex={endIndex}
              currentPage={currentPage}
              totalPages={totalPages}
              pageSize={pageSize}
              singularLabel="escala"
              pluralLabel="escalas"
              onPageChange={setPage}
              onPageSizeChange={changePageSize}
            />
          </div>

          {/* MOBILE VIEW: Expandable Cards */}
          <div className="md:hidden space-y-3">
            {paginatedItems.map((scale) => {
              const statusMeta = getScaleStatusMeta(scale.status);
              const periodLabel = getScalePeriodLabel(scale.occasion);
              const isToday = scale.date === todayStr;
              const primaryFn = scale.myFunctions[0];
              const extraFnCount = Math.max(0, scale.myFunctions.length - 1);

              return (
                <ExpandableCard
                  key={scale.id}
                  ariaLabel={`Detalhes da escala de ${formatDatePt(scale.date)}`}
                  header={
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                          <span className="font-semibold text-ink font-mono">
                            {formatDatePt(scale.date)}
                          </span>
                          <span>·</span>
                          <span>{getDayOfWeekName(scale.date)}</span>
                          {isToday && (
                            <span className="px-1.5 py-0.5 text-[10px] font-extrabold bg-brand-accent text-ink rounded">
                              Hoje
                            </span>
                          )}
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${statusMeta.bg} ${statusMeta.text}`}
                        >
                          <ScaleStatusIcon status={scale.status} className="w-3 h-3 shrink-0" />
                          <span>{statusMeta.label}</span>
                        </span>
                      </div>

                      <p className="text-sm font-bold text-ink leading-snug">
                        {renderEventTitle(scale)}
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="text-ink-muted">Função:</span>
                        {primaryFn ? (
                          <>
                            <span className="px-2 py-0.5 rounded-md font-medium bg-brand-secondary-soft text-brand-secondary border border-brand-secondary-border">
                              {primaryFn.name}
                            </span>
                            {extraFnCount > 0 && (
                              <span className="text-[11px] font-semibold text-brand-secondary">
                                +{extraFnCount}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-ink-muted italic">Não especificada</span>
                        )}
                      </div>
                    </div>
                  }
                >
                  <div className="space-y-3">
                    {scale.title && (
                      <div>
                        <p className="text-[11px] font-medium text-ink-muted">Ocasião</p>
                        <p className="text-xs font-medium text-ink mt-0.5">
                          {scale.occasion}
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-[11px] font-medium text-ink-muted">Período</p>
                        <p className="text-xs font-medium text-ink mt-0.5 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                          <span>{periodLabel || 'Não especificado'}</span>
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] font-medium text-ink-muted">Resumo</p>
                        <p className="text-xs text-ink mt-0.5 flex items-center gap-2">
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-ink-muted" />
                            {scale.participantsCount}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Music className="w-3.5 h-3.5 text-ink-muted" />
                            {scale.songsCount}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] font-medium text-ink-muted mb-1.5">
                        Suas funções nesta escala
                      </p>
                      {scale.myFunctions.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {scale.myFunctions.map((fn) => (
                            <span
                              key={fn.id}
                              className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-brand-secondary-soft text-brand-secondary border border-brand-secondary-border"
                            >
                              {fn.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-ink-muted italic">
                          Nenhuma função específica atribuída
                        </p>
                      )}
                    </div>

                    {scale.notes && (
                      <div className="p-2.5 rounded-lg bg-app-bg border border-line">
                        <p className="text-[11px] font-medium text-ink-muted">Observações</p>
                        <p className="text-xs text-ink mt-0.5 whitespace-pre-line">
                          {scale.notes}
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenScaleDetail(scale.id)}
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg transition-colors shadow-2xs"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Visualizar escala</span>
                    </button>
                  </div>
                </ExpandableCard>
              );
            })}

            <PaginationBar
              variant="inline"
              totalItems={totalItems}
              startIndex={startIndex}
              endIndex={endIndex}
              currentPage={currentPage}
              totalPages={totalPages}
              pageSize={pageSize}
              singularLabel="escala"
              pluralLabel="escalas"
              onPageChange={setPage}
              onPageSizeChange={changePageSize}
            />
          </div>
        </>
      )}
    </div>
  );
};
