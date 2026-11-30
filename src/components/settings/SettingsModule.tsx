import React, { useState, useEffect } from 'react';
import { Settings, Save, Church, RotateCcw, KeyRound, AlertTriangle } from 'lucide-react';
import { useMinistry } from '../../context/MinistryContext';
import {
  formatPhoneBr,
  handlePhoneMaskChange,
  isValidBrPhone,
  normalizePhoneDigits,
} from '../../utils/phoneUtils';

export const SettingsModule: React.FC = () => {
  const { currentUser, settings, updateSettings, resetAllData, changeOwnPassword } = useMinistry();
  const isLeader = currentUser?.role === 'lider';

  // Ministry settings (Líder only)
  const [churchName, setChurchName] = useState(settings.churchName);
  const [ministryName, setMinistryName] = useState(settings.ministryName);
  const [leaderName, setLeaderName] = useState(settings.leaderName);
  const [leaderPhone, setLeaderPhone] = useState(formatPhoneBr(settings.leaderPhone));
  const [ministryError, setMinistryError] = useState<string | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  // Personal password change (All authenticated users)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    setChurchName(settings.churchName);
    setMinistryName(settings.ministryName);
    setLeaderName(settings.leaderName);
    setLeaderPhone(formatPhoneBr(settings.leaderPhone));
    setMinistryError(null);
  }, [settings]);

  const handleSaveMinistry = async (e: React.FormEvent) => {
    e.preventDefault();
    setMinistryError(null);
    if (leaderPhone.trim() && !isValidBrPhone(leaderPhone)) {
      setMinistryError('Informe um telefone de contato válido com DDD no formato (XX) XXXXX-XXXX ou (XX) XXXX-XXXX.');
      return;
    }
    await updateSettings({
      churchName: churchName.trim(),
      ministryName: ministryName.trim(),
      leaderName: leaderName.trim(),
      leaderPhone: leaderPhone.trim() ? normalizePhoneDigits(leaderPhone) : '',
    });
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);

    if (newPassword.length < 6) {
      setPasswordError('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('A nova senha e a confirmação não conferem.');
      return;
    }
    if (currentPassword === newPassword) {
      setPasswordError('A nova senha deve ser diferente da senha atual.');
      return;
    }

    setChangingPassword(true);
    const res = await changeOwnPassword(currentPassword, newPassword, confirmPassword);
    setChangingPassword(false);

    if (!res.ok) {
      setPasswordError(res.error || 'Não foi possível alterar a senha.');
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto w-full">
      <div className="border-b border-line pb-4">
        <h1 className="text-base font-bold text-ink flex items-center gap-2">
          <Settings className="w-5 h-5 text-brand-primary" />
          <span>Configurações</span>
        </h1>
        <p className="text-xs text-ink-muted mt-0.5">
          {isLeader
            ? 'Altere sua senha de acesso, gerencie os dados gerais do ministério e restaure dados iniciais quando necessário.'
            : 'Gerencie sua senha pessoal de acesso ao sistema.'}
        </p>
      </div>

      {/* Alteração de senha (Líder e Membro) */}
      <form onSubmit={handleChangePassword} className="bg-surface border border-line rounded-xl p-6 space-y-4 text-xs">
        <div className="flex items-center gap-2 pb-3 border-b border-line/70">
          <KeyRound className="w-4 h-4 text-brand-primary" />
          <h2 className="text-sm font-bold text-ink">Alterar senha</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block font-medium text-ink mb-1">Senha atual *</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                setPasswordError(null);
              }}
              placeholder="Sua senha atual"
              className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
            />
          </div>

          <div>
            <label className="block font-medium text-ink mb-1">Nova senha *</label>
            <input
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setPasswordError(null);
              }}
              placeholder="Mínimo 6 caracteres"
              className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
            />
          </div>

          <div>
            <label className="block font-medium text-ink mb-1">Confirmar nova senha *</label>
            <input
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setPasswordError(null);
              }}
              placeholder="Repita a nova senha"
              className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
            />
          </div>
        </div>

        {passwordError && (
          <div className="p-3 bg-status-error-soft border border-status-error-border rounded-lg text-status-error flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-status-error shrink-0" />
            <span>{passwordError}</span>
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={changingPassword}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 rounded-lg shadow-xs transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{changingPassword ? 'Salvando...' : 'Atualizar senha'}</span>
          </button>
        </div>
      </form>

      {/* Configurações do Ministério (Somente Líder) */}
      {isLeader && (
        <form onSubmit={handleSaveMinistry} className="space-y-6 text-xs">
          <div className="bg-surface border border-line rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-line/70">
              <Church className="w-4 h-4 text-brand-primary" />
              <h2 className="text-sm font-bold text-ink">Identificação do Ministério</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-ink mb-1">Nome da igreja *</label>
                <input
                  type="text"
                  required
                  value={churchName}
                  onChange={(e) => setChurchName(e.target.value)}
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                />
              </div>

              <div>
                <label className="block font-medium text-ink mb-1">Nome do ministério *</label>
                <input
                  type="text"
                  required
                  value={ministryName}
                  onChange={(e) => setMinistryName(e.target.value)}
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                />
              </div>

              <div>
                <label className="block font-medium text-ink mb-1">Líder responsável *</label>
                <input
                  type="text"
                  required
                  value={leaderName}
                  onChange={(e) => setLeaderName(e.target.value)}
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink"
                />
              </div>

              <div>
                <label className="block font-medium text-ink mb-1">Telefone de contato</label>
                <input
                  type="tel"
                  inputMode="tel"
                  maxLength={15}
                  value={leaderPhone}
                  onChange={(e) => {
                    setLeaderPhone((prev) => handlePhoneMaskChange(e.target.value, prev));
                    setMinistryError(null);
                  }}
                  placeholder="(11) 98765-4321"
                  className="w-full px-3 py-2 border border-line rounded-lg bg-surface text-ink font-mono"
                />
              </div>
            </div>

            {ministryError && (
              <div className="p-3 bg-status-error-soft border border-status-error-border rounded-lg text-status-error flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-status-error shrink-0" />
                <span>{ministryError}</span>
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg shadow-xs transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Salvar alterações</span>
              </button>
            </div>
          </div>

          <div className="bg-surface border border-line rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-line/70">
              <RotateCcw className="w-4 h-4 text-ink" />
              <h2 className="text-sm font-bold text-ink">Dados de Demonstração</h2>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-ink">Restaurar dados iniciais do protótipo</p>
                <p className="text-ink-muted mt-0.5">
                  Restaura a lista padrão de músicos, funções, indisponibilidades, músicas e escalas de Novembro/2026.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setResetConfirmOpen(true)}
                className="px-3.5 py-2 font-semibold text-ink bg-app-bg hover:bg-line/30 border border-line rounded-lg whitespace-nowrap self-start sm:self-center transition-colors"
              >
                Restaurar dados
              </button>
            </div>

            {resetConfirmOpen && (
              <div className="p-3.5 bg-status-error-soft border border-status-error-border rounded-lg text-status-error flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Confirmar restauração? Todas as alterações atuais serão substituídas pelos dados de exemplo.
                  </span>
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setResetConfirmOpen(false)}
                    className="px-3 py-1 text-ink hover:bg-surface rounded border border-line transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await resetAllData();
                      setResetConfirmOpen(false);
                    }}
                    className="px-3 py-1 font-semibold text-white bg-status-error hover:bg-status-error-hover rounded transition-colors"
                  >
                    Confirmar
                  </button>
                </div>
              </div>
            )}
          </div>
        </form>
      )}
    </div>
  );
};
