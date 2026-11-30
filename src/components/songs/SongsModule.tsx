import React, { useState, useEffect, useRef } from 'react';
import {
  Music,
  Plus,
  Search,
  ExternalLink,
  Edit2,
  Trash2,
  ArrowLeft,
  Eye,
  X,
  CheckCircle2,
  Sparkles,
  AlertTriangle,
  Link2,
} from 'lucide-react';
import { useMinistry } from '../../context/MinistryContext';
import { Song, SongStatus, SongLink, SongLinkType, SONG_LINK_TYPES } from '../../types';
import {
  getSongStatusMeta,
  getSongLinks,
  getSongLinkTypeMeta,
  isSafeSongLinkUrl,
} from '../../utils/musicUtils';
import { ConfirmDeleteModal } from '../common/ConfirmDeleteModal';
import { PaginationBar, usePagination } from '../common/PaginationBar';
import { ExpandableCard } from '../common/ExpandableCard';

interface EditableSongLink {
  rowKey: string;
  id?: string;
  type: SongLinkType;
  url: string;
}

type SongViewMode = 'list' | 'create' | 'edit' | 'detail';

interface SongsModuleProps {
  openCreateModalTrigger?: boolean;
  onResetCreateModalTrigger?: () => void;
}

const SongStatusIcon: React.FC<{ status: SongStatus; className?: string }> = ({
  status,
  className = 'w-3 h-3 shrink-0',
}) => {
  if (status === 'conhecida') return <CheckCircle2 className={className} aria-hidden="true" />;
  if (status === 'nova') return <Sparkles className={className} aria-hidden="true" />;
  return <AlertTriangle className={className} aria-hidden="true" />;
};

export const SongsModule: React.FC<SongsModuleProps> = ({
  openCreateModalTrigger,
  onResetCreateModalTrigger,
}) => {
  const { songs, addSong, updateSong, deleteSong } = useMinistry();

  const [viewMode, setViewMode] = useState<SongViewMode>('list');
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | SongStatus>('todos');

  // Form states
  const linkRowCounterRef = useRef(0);
  const createEmptyLinkRow = (type: SongLinkType = 'YouTube'): EditableSongLink => {
    linkRowCounterRef.current += 1;
    return {
      rowKey: `song-link-row-${linkRowCounterRef.current}`,
      type,
      url: '',
    };
  };

  const [formTitle, setFormTitle] = useState('');
  const [formArtist, setFormArtist] = useState('');
  const [formOriginalKey, setFormOriginalKey] = useState('C');
  const [formChurchKey, setFormChurchKey] = useState('C');
  const [formBpm, setFormBpm] = useState('');
  const [formLinks, setFormLinks] = useState<EditableSongLink[]>(() => [createEmptyLinkRow()]);
  const [formError, setFormError] = useState<string | null>(null);
  const [formStatus, setFormStatus] = useState<SongStatus>('conhecida');
  const [formChords, setFormChords] = useState('');
  const [formLyrics, setFormLyrics] = useState('');
  const [formNotes, setFormNotes] = useState('');

  // Delete confirmation state
  const [songToDelete, setSongToDelete] = useState<Song | null>(null);

  useEffect(() => {
    if (openCreateModalTrigger) {
      openCreateSong();
      onResetCreateModalTrigger?.();
    }
  }, [openCreateModalTrigger]);

  const openCreateSong = () => {
    setSelectedSongId(null);
    setFormTitle('');
    setFormArtist('');
    setFormOriginalKey('C');
    setFormChurchKey('C');
    setFormBpm('');
    setFormLinks([createEmptyLinkRow('YouTube')]);
    setFormError(null);
    setFormStatus('conhecida');
    setFormChords('');
    setFormLyrics('');
    setFormNotes('');
    setViewMode('create');
  };

  const openEditSong = (song: Song) => {
    const existingLinks = getSongLinks(song);
    setSelectedSongId(song.id);
    setFormTitle(song.title);
    setFormArtist(song.artist);
    setFormOriginalKey(song.originalKey);
    setFormChurchKey(song.churchKey);
    setFormBpm(song.bpm ? String(song.bpm) : '');
    setFormLinks(
      existingLinks.length > 0
        ? existingLinks.map((item) => {
            linkRowCounterRef.current += 1;
            return {
              rowKey: `song-link-row-${linkRowCounterRef.current}`,
              id: item.id,
              type: item.type,
              url: item.url,
            };
          })
        : [createEmptyLinkRow('YouTube')]
    );
    setFormError(null);
    setFormStatus(song.status);
    setFormChords(song.chords || '');
    setFormLyrics(song.lyrics || '');
    setFormNotes(song.notes || '');
    setViewMode('edit');
  };

  const openDetailSong = (song: Song) => {
    setSelectedSongId(song.id);
    setViewMode('detail');
  };

  const handleAddLinkRow = () => {
    setFormLinks((prev) => [...prev, createEmptyLinkRow('YouTube')]);
    setFormError(null);
  };

  const handleChangeLinkRow = (
    rowKey: string,
    field: 'type' | 'url',
    value: string
  ) => {
    setFormLinks((prev) =>
      prev.map((row) =>
        row.rowKey === rowKey
          ? {
              ...row,
              [field]: field === 'type' ? (value as SongLinkType) : value,
            }
          : row
      )
    );
    setFormError(null);
  };

  const handleRemoveLinkRow = (rowKey: string) => {
    setFormLinks((prev) => {
      if (prev.length <= 1) {
        return [{ ...prev[0], id: undefined, url: '' }];
      }
      return prev.filter((row) => row.rowKey !== rowKey);
    });
    setFormError(null);
  };

  const handleSaveSong = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formArtist.trim()) return;

    for (let i = 0; i < formLinks.length; i += 1) {
      const trimmedUrl = formLinks[i].url.trim();
      if (trimmedUrl && !isSafeSongLinkUrl(trimmedUrl)) {
        setFormError(
          `URL inválida no link ${i + 1}. Informe um endereço começando com http:// ou https://.`
        );
        return;
      }
    }

    const cleanedLinks: SongLink[] = formLinks
      .map((row) => ({
        id: row.id,
        type: row.type,
        url: row.url.trim(),
      }))
      .filter((row) => row.url.length > 0);

    const payload = {
      title: formTitle.trim(),
      artist: formArtist.trim(),
      originalKey: formOriginalKey.trim() || 'C',
      churchKey: formChurchKey.trim() || formOriginalKey.trim() || 'C',
      bpm: formBpm ? Number(formBpm) : undefined,
      links: cleanedLinks,
      linkUrl: cleanedLinks[0]?.url,
      linkType: cleanedLinks[0]?.type,
      status: formStatus,
      chords: formChords.trim() || undefined,
      lyrics: formLyrics.trim() || undefined,
      notes: formNotes.trim() || undefined,
    };

    setFormError(null);

    if (viewMode === 'edit' && selectedSongId) {
      const res = await updateSong(selectedSongId, payload);
      if (res.ok) {
        setViewMode('detail');
      } else if (res.error) {
        setFormError(res.error);
      }
    } else {
      const res = await addSong(payload);
      if (res.ok && res.id) {
        setSelectedSongId(res.id);
        setViewMode('detail');
      } else if (res.error) {
        setFormError(res.error);
      }
    }
  };

  const filteredSongs = songs.filter((s) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'todos' || s.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const songsPagination = usePagination(filteredSongs, 5);

  const detailSong = songs.find((s) => s.id === selectedSongId);

  // =========================================================================
  // SCREEN 10: BIBLIOTECA DE MÚSICAS
  // =========================================================================
  if (viewMode === 'list') {
    return (
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <h1 className="text-base font-bold text-ink">Músicas</h1>
            <p className="text-xs text-ink-muted mt-0.5">
              Músicas registradas pelo ministério com tons, links, letras e cifras.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateSong}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg shadow-xs transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova música</span>
          </button>
        </div>

        {/* Status Filter Tabs & Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Pesquisar por nome da música ou artista..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                songsPagination.resetPage();
              }}
              className="w-full pl-9 pr-4 py-2 text-xs bg-surface border border-line rounded-lg text-ink"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-app-bg border border-line rounded-lg overflow-x-auto">
            {[
              { id: 'todos', label: `Todas (${songs.length})` },
              { id: 'conhecida', label: `Conhecida (${songs.filter((s) => s.status === 'conhecida').length})` },
              { id: 'nova', label: `Nova (${songs.filter((s) => s.status === 'nova').length})` },
              { id: 'precisa_ensaio', label: `Precisa de ensaio (${songs.filter((s) => s.status === 'precisa_ensaio').length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.id as any);
                  songsPagination.resetPage();
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-surface text-brand-secondary border border-brand-secondary-border shadow-xs font-semibold'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Songs List (Desktop Table + Mobile Expandable Cards) */}
        <div className="bg-surface border border-line rounded-xl overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-line bg-app-bg">
                  <th className="py-3 px-4 font-semibold text-ink min-w-[180px] whitespace-nowrap">Música</th>
                  <th className="py-3 px-3 font-semibold text-ink min-w-[160px] whitespace-nowrap">Artista / Ministério</th>
                  <th className="py-3 px-3 font-semibold text-ink text-center whitespace-nowrap">Tom utilizado</th>
                  <th className="py-3 px-3 font-semibold text-ink whitespace-nowrap">Situação</th>
                  <th className="py-3 px-4 font-semibold text-ink text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {songsPagination.paginatedItems.map((song) => {
                  const statusMeta = getSongStatusMeta(song.status);
                  const songLinks = getSongLinks(song);
                  return (
                    <tr
                      key={song.id}
                      onClick={() => openDetailSong(song)}
                      className="hover:bg-app-bg transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-semibold text-ink min-w-[180px]">
                        {song.title}
                      </td>
                      <td className="py-3 px-3 text-ink-muted min-w-[160px]">{song.artist}</td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded font-mono font-bold text-brand-secondary bg-brand-secondary-soft border border-brand-secondary-border">
                          {song.churchKey || song.originalKey}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${statusMeta.bg} ${statusMeta.text}`}
                        >
                          <SongStatusIcon status={song.status} className="w-3 h-3 shrink-0" />
                          <span>{statusMeta.label}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div
                          className="flex items-center justify-end gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {songLinks.length === 1 && (
                            <a
                              href={songLinks[0].url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 text-ink-muted hover:text-brand-primary hover:bg-brand-primary-soft rounded transition-colors"
                              title={`Abrir no ${songLinks[0].type}`}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {songLinks.length > 1 && (
                            <button
                              type="button"
                              onClick={() => openDetailSong(song)}
                              className="inline-flex items-center gap-0.5 px-1.5 py-1 text-ink-muted hover:text-brand-primary hover:bg-brand-primary-soft rounded text-[10px] font-semibold transition-colors"
                              title={`Ver ${songLinks.length} links nos detalhes`}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>{songLinks.length}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openDetailSong(song)}
                            className="p-1.5 text-ink-muted hover:text-brand-primary hover:bg-brand-primary-soft rounded transition-colors"
                            title="Ver detalhes"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditSong(song)}
                            className="p-1.5 text-ink-muted hover:text-ink hover:bg-app-bg rounded transition-colors"
                            title="Editar"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSongToDelete(song)}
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

          {songsPagination.paginatedItems.length > 0 && (
            <div className="md:hidden p-3 space-y-3 bg-app-bg/50">
              {songsPagination.paginatedItems.map((song) => {
                const statusMeta = getSongStatusMeta(song.status);
                const churchKey = song.churchKey || song.originalKey;
                const songLinks = getSongLinks(song);

                return (
                  <ExpandableCard
                    key={song.id}
                    ariaLabel={`Expandir música ${song.title}`}
                    header={
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ink leading-snug">
                              {song.title}
                            </p>
                            <p className="text-xs text-ink-muted mt-0.5 truncate">
                              {song.artist}
                            </p>
                          </div>
                          <span className="font-mono text-xs font-bold text-brand-secondary bg-brand-secondary-soft border border-brand-secondary-border px-2 py-0.5 rounded shrink-0">
                            {churchKey}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold border ${statusMeta.bg} ${statusMeta.text}`}
                          >
                            <SongStatusIcon status={song.status} className="w-3 h-3 shrink-0" />
                            <span>{statusMeta.label}</span>
                          </span>
                          {songLinks.length > 0 && (
                            <span className="text-ink-muted">
                              · {songLinks.length}{' '}
                              {songLinks.length === 1 ? 'link' : 'links'}
                            </span>
                          )}
                        </div>
                      </div>
                    }
                  >
                    {/* Detalhes musicais */}
                    <div className="grid grid-cols-2 gap-2.5 bg-app-bg border border-line rounded-lg p-2.5 text-ink">
                      <div>
                        <span className="text-[11px] text-ink-muted block">Tom utilizado</span>
                        <span className="font-mono font-bold text-brand-secondary">{churchKey}</span>
                      </div>
                      <div>
                        <span className="text-[11px] text-ink-muted block">Tom original</span>
                        <span className="font-mono font-semibold text-ink">
                          {song.originalKey || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-ink-muted block">Andamento (BPM)</span>
                        <span className="font-mono text-ink">
                          {song.bpm ? `${song.bpm} BPM` : 'Não informado'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-ink-muted block">Cifra / Letra</span>
                        <span className="text-ink">
                          {[
                            song.chords ? 'Cifra' : null,
                            song.lyrics ? 'Letra' : null,
                          ]
                            .filter(Boolean)
                            .join(' e ') || 'Não cadastradas'}
                        </span>
                      </div>
                    </div>

                    {songLinks.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-medium text-ink-muted block">
                          Links de referência
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {songLinks.map((link, lIdx) => {
                            const typeMeta = getSongLinkTypeMeta(link.type);
                            return (
                              <a
                                key={link.id || `${song.id}-link-${lIdx}`}
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-opacity hover:opacity-85 ${typeMeta.badge}`}
                              >
                                <Link2 className="w-3 h-3 shrink-0" />
                                <span>{typeMeta.label}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {song.notes && (
                      <div className="p-2.5 bg-app-bg border border-line rounded-lg text-ink leading-relaxed">
                        <strong className="text-ink">Observações:</strong> {song.notes}
                      </div>
                    )}

                    {/* Ações */}
                    <div className="pt-2.5 border-t border-line/70 grid grid-cols-1 min-[320px]:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openDetailSong(song)}
                        className={`${
                          songLinks.length === 1 ? '' : 'min-[320px]:col-span-2'
                        } inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-2 text-xs font-semibold text-brand-primary bg-brand-primary-soft hover:bg-brand-primary-border/40 border border-brand-primary-border rounded-lg transition-colors text-center leading-tight`}
                      >
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        <span>Ver detalhes</span>
                      </button>

                      {songLinks.length === 1 && (
                        <a
                          href={songLinks[0].url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-2 text-xs font-medium text-ink bg-surface hover:bg-app-bg border border-line rounded-lg transition-colors text-center leading-tight"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          <span>{songLinks[0].type}</span>
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => openEditSong(song)}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-2 text-xs font-medium text-ink bg-surface hover:bg-app-bg border border-line rounded-lg transition-colors text-center leading-tight"
                      >
                        <Edit2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSongToDelete(song)}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-2 text-xs font-medium text-status-error bg-status-error-soft hover:bg-status-error-border/40 border border-status-error-border rounded-lg transition-colors text-center leading-tight"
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

          {filteredSongs.length === 0 && (
            <div className="p-10 text-center text-ink-muted">
              <Music className="w-8 h-8 mx-auto text-line mb-2" />
              <p className="text-sm font-semibold text-ink">Nenhuma música encontrada</p>
              <p className="text-xs text-ink-muted mt-1">
                Limpe os filtros ou cadastre uma nova música na biblioteca.
              </p>
            </div>
          )}

          <PaginationBar
            totalItems={songsPagination.totalItems}
            startIndex={songsPagination.startIndex}
            endIndex={songsPagination.endIndex}
            currentPage={songsPagination.currentPage}
            totalPages={songsPagination.totalPages}
            pageSize={songsPagination.pageSize}
            singularLabel="música"
            pluralLabel="músicas"
            onPageChange={songsPagination.setPage}
            onPageSizeChange={songsPagination.changePageSize}
          />
        </div>

        <ConfirmDeleteModal
          isOpen={!!songToDelete}
          itemLabel={songToDelete ? `${songToDelete.title} — ${songToDelete.artist}` : undefined}
          onCancel={() => setSongToDelete(null)}
          onConfirm={async () => {
            if (songToDelete) {
              await deleteSong(songToDelete.id);
              setSongToDelete(null);
            }
          }}
        />
      </div>
    );
  }

  // =========================================================================
  // SCREEN 11: CADASTRO / EDIÇÃO DE MÚSICA
  // =========================================================================
  if (viewMode === 'create' || viewMode === 'edit') {
    return (
      <div className="max-w-3xl mx-auto w-full space-y-5">
        <button
          type="button"
          onClick={() => setViewMode('list')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-brand-primary transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Voltar</span>
        </button>

        <div className="bg-surface border border-line rounded-xl p-6">
          <h2 className="text-base font-bold text-ink">
            {viewMode === 'edit' ? `Editar música · ${formTitle}` : 'Cadastrar nova música'}
          </h2>
          <p className="text-xs text-ink-muted mt-0.5 mb-5">
            Preencha as informações musicais, link de referência, cifra e letra.
          </p>

          <form onSubmit={handleSaveSong} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-ink mb-1">Nome da música *</label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Ex: Bondade de Deus"
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                />
              </div>

              <div>
                <label className="block font-medium text-ink mb-1">Artista ou ministério *</label>
                <input
                  type="text"
                  required
                  value={formArtist}
                  onChange={(e) => setFormArtist(e.target.value)}
                  placeholder="Ex: Isaías Saad"
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className="block font-medium text-ink mb-1">Tom original</label>
                <input
                  type="text"
                  value={formOriginalKey}
                  onChange={(e) => setFormOriginalKey(e.target.value)}
                  placeholder="Ex: Ab"
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink font-mono font-semibold"
                />
              </div>

              <div>
                <label className="block font-medium text-ink mb-1">Tom utilizado *</label>
                <input
                  type="text"
                  required
                  value={formChurchKey}
                  onChange={(e) => setFormChurchKey(e.target.value)}
                  placeholder="Ex: F"
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface font-mono font-bold text-brand-secondary"
                />
              </div>

              <div>
                <label className="block font-medium text-ink mb-1">BPM (opcional)</label>
                <input
                  type="number"
                  value={formBpm}
                  onChange={(e) => setFormBpm(e.target.value)}
                  placeholder="Ex: 70"
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-ink mb-1">Situação</label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as SongStatus)}
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                >
                  <option value="conhecida">Conhecida</option>
                  <option value="nova">Nova</option>
                  <option value="precisa_ensaio">Precisa de ensaio</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-line/70">
              <div>
                <label className="block font-medium text-ink">
                  Links de referência (opcional)
                </label>
                <p className="text-[11px] text-ink-muted mt-0.5">
                  Adicione um ou mais links (YouTube, Spotify, Cifra Club ou outros) usando o botão +.
                </p>
              </div>

              <div className="space-y-2">
                {formLinks.map((row, idx) => (
                  <div
                    key={row.rowKey}
                    className="flex flex-col sm:flex-row sm:items-center gap-2"
                  >
                    <select
                      aria-label={`Tipo do link ${idx + 1}`}
                      value={row.type}
                      onChange={(e) =>
                        handleChangeLinkRow(row.rowKey, 'type', e.target.value)
                      }
                      className="w-full sm:w-40 shrink-0 px-2.5 py-2 border border-line rounded-lg bg-surface text-ink"
                    >
                      {SONG_LINK_TYPES.map((typeOption) => (
                        <option key={typeOption} value={typeOption}>
                          {typeOption}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <input
                        type="url"
                        aria-label={`URL do link ${idx + 1}`}
                        value={row.url}
                        onChange={(e) =>
                          handleChangeLinkRow(row.rowKey, 'url', e.target.value)
                        }
                        placeholder="https://..."
                        className="w-full min-w-0 flex-1 px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                      />

                      {idx === 0 && (
                        <button
                          type="button"
                          onClick={handleAddLinkRow}
                          className="p-2 border border-line bg-surface hover:bg-app-bg text-ink rounded-lg shrink-0 transition-colors"
                          title="Adicionar mais um link para esta música"
                          aria-label="Adicionar link"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      )}

                      {(formLinks.length > 1 || row.url.trim() !== '') && (
                        <button
                          type="button"
                          onClick={() => handleRemoveLinkRow(row.rowKey)}
                          className="p-2 border border-line bg-surface hover:bg-status-error-soft hover:text-status-error text-ink-muted rounded-lg shrink-0 transition-colors"
                          title="Remover este link"
                          aria-label={`Remover link ${idx + 1}`}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {formError && (
                <p className="text-xs font-medium text-status-error bg-status-error-soft border border-status-error-border rounded-lg px-3 py-2 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-line/70">
              <div>
                <label className="block font-medium text-ink mb-1">Cifra</label>
                <textarea
                  rows={6}
                  value={formChords}
                  onChange={(e) => setFormChords(e.target.value)}
                  placeholder="[Intro] G  D  Em  C..."
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-ink mb-1">Letra</label>
                <textarea
                  rows={6}
                  value={formLyrics}
                  onChange={(e) => setFormLyrics(e.target.value)}
                  placeholder="Cole os versos e o refrão..."
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-ink mb-1">Observações</label>
              <textarea
                rows={2}
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Dicas de arranjo, dinâmica ou andamento..."
                className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
              />
            </div>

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
                className="px-5 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg shadow-xs transition-colors"
              >
                {viewMode === 'edit' ? 'Salvar alterações' : 'Cadastrar música'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SCREEN 12: DETALHES DA MÚSICA
  // =========================================================================
  if (viewMode === 'detail' && detailSong) {
    const statusMeta = getSongStatusMeta(detailSong.status);
    const detailLinks = getSongLinks(detailSong);

    return (
      <div className="max-w-4xl mx-auto w-full space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-brand-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar para biblioteca de músicas</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openEditSong(detailSong)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg transition-colors"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Editar música</span>
            </button>
          </div>
        </div>

        <div className="bg-surface border border-line rounded-xl p-6 space-y-6">
          {/* Header summary */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-line/70">
            <div>
              <h1 className="text-xl font-bold text-ink">{detailSong.title}</h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted mt-1.5">
                <span className="font-medium text-ink">{detailSong.artist}</span>
                <span aria-hidden="true">·</span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${statusMeta.bg} ${statusMeta.text}`}
                >
                  <SongStatusIcon status={detailSong.status} className="w-3 h-3 shrink-0" />
                  <span>{statusMeta.label}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Tom utilizado:{' '}
                  <strong className="font-mono text-brand-secondary bg-brand-secondary-soft border border-brand-secondary-border px-1.5 py-0.5 rounded">
                    {detailSong.churchKey}
                  </strong>
                </span>
                {detailSong.originalKey !== detailSong.churchKey && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Tom original: <span className="font-mono text-ink">{detailSong.originalKey}</span>
                    </span>
                  </>
                )}
                {detailSong.bpm && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-ink">{detailSong.bpm} BPM</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Links de referência */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-ink">
              Links de referência ({detailLinks.length})
            </h3>
            {detailLinks.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {detailLinks.map((link, idx) => {
                  const typeMeta = getSongLinkTypeMeta(link.type);
                  return (
                    <a
                      key={link.id || `${detailSong.id}-detail-link-${idx}`}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2.5 p-3 rounded-xl border border-line bg-app-bg hover:bg-surface hover:border-brand-primary transition-colors min-w-0 group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold border shrink-0 ${typeMeta.badge}`}
                        >
                          <Link2 className="w-3 h-3 shrink-0" />
                          {typeMeta.label}
                        </span>
                        <span className="text-xs text-ink-muted truncate group-hover:text-brand-primary">
                          {link.url}
                        </span>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-ink-muted group-hover:text-brand-primary shrink-0" />
                    </a>
                  );
                })}
              </div>
            ) : (
              <div className="p-3.5 bg-app-bg border border-dashed border-line rounded-lg text-xs text-ink-muted">
                Nenhum link de referência cadastrado para esta música.
              </div>
            )}
          </div>

          {detailSong.notes && (
            <div className="p-3.5 bg-app-bg border border-line rounded-lg text-xs text-ink">
              <strong className="text-ink">Observações:</strong> {detailSong.notes}
            </div>
          )}

          {/* Cifra & Letra */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <h3 className="text-xs font-bold text-ink mb-2">Cifra</h3>
              {detailSong.chords ? (
                <pre className="p-4 bg-ink text-white rounded-xl font-mono text-xs leading-relaxed whitespace-pre-wrap overflow-x-auto border border-ink">
                  {detailSong.chords}
                </pre>
              ) : (
                <div className="p-6 bg-app-bg border border-dashed border-line rounded-xl text-xs text-ink-muted text-center">
                  Cifra não cadastrada.
                </div>
              )}
            </div>

            <div>
              <h3 className="text-xs font-bold text-ink mb-2">Letra</h3>
              {detailSong.lyrics ? (
                <div className="p-4 bg-app-bg border border-line rounded-xl text-xs leading-relaxed whitespace-pre-wrap text-ink">
                  {detailSong.lyrics}
                </div>
              ) : (
                <div className="p-6 bg-app-bg border border-dashed border-line rounded-xl text-xs text-ink-muted text-center">
                  Letra não cadastrada.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
