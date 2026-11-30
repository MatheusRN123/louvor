import React, { useState } from 'react';
import { KeyRound, Lock, AlertTriangle, LogOut, CheckCircle2 } from 'lucide-react';
import { useMinistry } from '../../context/MinistryContext';

export const FirstAccessPasswordScreen: React.FC = () => {
  const { currentUser, completeFirstAccessPassword, logout } = useMinistry();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 6) {
      setError('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('A nova senha e a confirmação não conferem.');
      return;
    }

    setSubmitting(true);
    const res = await completeFirstAccessPassword(newPassword, confirmPassword);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Não foi possível atualizar a senha.');
    }
  };

  return (
    <div className="min-h-screen bg-app-bg flex flex-col justify-center items-center p-4 font-sans">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-ink text-white shadow-sm">
            <div className="w-7 h-7 rounded-lg bg-brand-primary text-white flex items-center justify-center font-bold text-xs font-mono">
              L+
            </div>
            <div className="flex items-center gap-0.5 leading-none">
              <span className="text-base font-bold tracking-tight">Louvor</span>
              <span className="text-base font-extrabold text-brand-accent">+</span>
            </div>
          </div>
          <p className="text-xs text-ink-muted">
            Sistema de Organização do Ministério de Louvor
          </p>
        </div>

        <div className="bg-surface border border-line rounded-2xl shadow-sm p-6 sm:p-7 space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-brand-secondary-soft border border-brand-secondary-border text-brand-secondary shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-ink">Alteração obrigatória de senha</h1>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                Olá, <strong className="text-ink">{currentUser?.name}</strong>. Como este é o seu
                primeiro acesso ao sistema, defina uma nova senha pessoal para liberar sua conta.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-medium text-ink mb-1">Nova senha *</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-ink-muted absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full pl-9 pr-3 py-2 bg-surface border border-line rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-primary/25 focus:border-brand-primary"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-ink mb-1">Confirmar nova senha *</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-ink-muted absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder="Repita a nova senha"
                  className="w-full pl-9 pr-3 py-2 bg-surface border border-line rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-primary/25 focus:border-brand-primary"
                />
              </div>
            </div>

            {error && (
              <div className="p-3 bg-status-error-soft border border-status-error-border rounded-lg text-status-error flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-status-error shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 rounded-lg shadow-xs transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Salvando nova senha...' : 'Definir nova senha e acessar'}</span>
            </button>
          </form>

          <div className="pt-3 border-t border-line/70 flex items-center justify-between text-xs">
            <span className="text-ink-muted font-mono">@{currentUser?.username}</span>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 text-ink-muted hover:text-status-error font-medium transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
