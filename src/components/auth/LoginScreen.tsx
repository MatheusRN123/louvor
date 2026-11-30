import React, { useState } from 'react';
import {
  Lock,
  User,
  AlertTriangle,
  LogIn,
  Mail,
  ArrowLeft,
  KeyRound,
  CheckCircle2,
  Send,
} from 'lucide-react';
import { useMinistry } from '../../context/MinistryContext';
import { apiRequest, ApiError } from '../../utils/apiClient';

type AuthScreenMode = 'login' | 'forgot_email' | 'forgot_code' | 'forgot_new_password';

export const LoginScreen: React.FC = () => {
  const { login } = useMinistry();

  const [mode, setMode] = useState<AuthScreenMode>('login');

  // Login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loginSuccessMsg, setLoginSuccessMsg] = useState<string | null>(null);

  // Forgot / Reset password state
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoverySubmitting, setRecoverySubmitting] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoveryInfo, setRecoveryInfo] = useState<string | null>(null);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoginSuccessMsg(null);
    if (!username.trim() || !password) {
      setError('Informe seu username e senha.');
      return;
    }
    setSubmitting(true);
    const res = await login(username.trim(), password);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Username ou senha inválidos.');
    }
  };

  const openForgotFlow = () => {
    setError(null);
    setLoginSuccessMsg(null);
    setRecoveryError(null);
    setRecoveryInfo(null);
    setVerificationCode('');
    setResetToken('');
    setNewPassword('');
    setConfirmPassword('');
    setMode('forgot_email');
  };

  const backToLogin = () => {
    setRecoveryError(null);
    setRecoveryInfo(null);
    setVerificationCode('');
    setResetToken('');
    setNewPassword('');
    setConfirmPassword('');
    setMode('login');
  };

  const handleRequestResetCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError(null);
    setRecoveryInfo(null);

    const trimmedEmail = recoveryEmail.trim();
    if (!trimmedEmail) {
      setRecoveryError('Informe seu e-mail cadastrado.');
      return;
    }

    setRecoverySubmitting(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email: trimmedEmail }),
        }
      );
      setVerificationCode('');
      setResetToken('');
      setRecoveryInfo(
        res.message ||
          'Se este e-mail estiver cadastrado no sistema, um código de verificação foi enviado para ele.'
      );
      setMode('forgot_code');
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Não foi possível solicitar o código de recuperação.';
      setRecoveryError(msg);
    } finally {
      setRecoverySubmitting(false);
    }
  };

  const handleResendCode = async () => {
    setRecoveryError(null);
    const trimmedEmail = recoveryEmail.trim();
    if (!trimmedEmail) {
      setRecoveryError('Informe o e-mail para reenviar o código.');
      return;
    }
    setRecoverySubmitting(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email: trimmedEmail }),
        }
      );
      setRecoveryInfo(
        res.message ||
          'Se este e-mail estiver cadastrado no sistema, um novo código foi enviado.'
      );
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Não foi possível reenviar o código no momento.';
      setRecoveryError(msg);
    } finally {
      setRecoverySubmitting(false);
    }
  };

  const handleVerifyCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError(null);

    const trimmedEmail = recoveryEmail.trim();
    const trimmedCode = verificationCode.trim();

    if (!trimmedEmail) {
      setRecoveryError('Volte e informe o e-mail cadastrado.');
      return;
    }
    if (!/^\d{6}$/.test(trimmedCode)) {
      setRecoveryError('Informe o código de verificação de 6 dígitos.');
      return;
    }

    setRecoverySubmitting(true);
    try {
      const res = await apiRequest<{ ok: boolean; resetToken: string; message: string }>(
        '/api/auth/verify-reset-code',
        {
          method: 'POST',
          body: JSON.stringify({
            email: trimmedEmail,
            code: trimmedCode,
          }),
        }
      );
      setResetToken(res.resetToken);
      setNewPassword('');
      setConfirmPassword('');
      setRecoveryError(null);
      setRecoveryInfo(res.message || 'Código confirmado! Agora escolha sua nova senha.');
      setMode('forgot_new_password');
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Código inválido ou expirado.';
      setRecoveryError(msg);
    } finally {
      setRecoverySubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError(null);

    const trimmedEmail = recoveryEmail.trim();

    if (!trimmedEmail || !resetToken) {
      setRecoveryError('Sessão de verificação expirada. Solicite um novo código.');
      return;
    }
    if (newPassword.length < 6) {
      setRecoveryError('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setRecoveryError('A nova senha e a confirmação não conferem.');
      return;
    }

    setRecoverySubmitting(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        '/api/auth/reset-password',
        {
          method: 'POST',
          body: JSON.stringify({
            email: trimmedEmail,
            resetToken,
            newPassword,
            confirmPassword,
          }),
        }
      );
      setVerificationCode('');
      setResetToken('');
      setNewPassword('');
      setConfirmPassword('');
      setRecoveryInfo(null);
      setRecoveryError(null);
      setPassword('');
      setLoginSuccessMsg(
        res.message || 'Senha redefinida com sucesso! Agora você pode entrar com sua nova senha.'
      );
      setMode('login');
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Não foi possível redefinir a senha.';
      setRecoveryError(msg);
    } finally {
      setRecoverySubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-app-bg flex flex-col justify-center items-center p-4 font-sans">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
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

        {/* Tela 1: Login */}
        {mode === 'login' && (
          <div className="bg-surface border border-line rounded-2xl shadow-sm p-6 sm:p-7 space-y-5">
            <div>
              <h1 className="text-lg font-bold text-ink">Entrar no sistema</h1>
              <p className="text-xs text-ink-muted mt-1">
                Informe seu username e senha para acessar as escalas, músicas e informações do ministério.
              </p>
            </div>

            {loginSuccessMsg && (
              <div className="p-3 bg-status-success-soft border border-status-success-border rounded-lg text-status-success text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-status-success shrink-0" />
                <span>{loginSuccessMsg}</span>
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium text-ink mb-1">Username</label>
                <div className="relative">
                  <User className="w-4 h-4 text-ink-muted absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      setError(null);
                    }}
                    placeholder="matheus"
                    className="w-full pl-9 pr-3 py-2 bg-surface border border-line rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-primary/25 focus:border-brand-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-ink mb-1">Senha</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-ink-muted absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError(null);
                    }}
                    placeholder="91892873"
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
                <LogIn className="w-4 h-4" />
                <span>{submitting ? 'Entrando...' : 'Entrar'}</span>
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={openForgotFlow}
                  className="text-xs font-medium text-brand-primary hover:text-brand-primary-hover hover:underline transition-colors"
                >
                  Esqueceu a senha?
                </button>
              </div>

              <div className="pt-3 border-t border-line/60 text-center text-[11px] text-ink-muted">
                Acesso padrão: usuário <span className="font-mono font-medium text-ink/80">matheus</span> · senha{' '}
                <span className="font-mono font-medium text-ink/80">91892873</span>
              </div>
            </form>
          </div>
        )}

        {/* Tela 2: Informar e-mail */}
        {mode === 'forgot_email' && (
          <div className="bg-surface border border-line rounded-2xl shadow-sm p-6 sm:p-7 space-y-5">
            <button
              type="button"
              onClick={backToLogin}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar</span>
            </button>

            <div>
              <h1 className="text-lg font-bold text-ink">Esqueceu a senha?</h1>
              <p className="text-xs text-ink-muted mt-1">
                Informe seu e-mail cadastrado. Se ele existir no sistema, enviaremos um código de 6 dígitos para o e-mail inserido.
              </p>
            </div>

            <form onSubmit={handleRequestResetCode} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium text-ink mb-1">E-mail cadastrado</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-ink-muted absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    autoCapitalize="none"
                    value={recoveryEmail}
                    onChange={(e) => {
                      setRecoveryEmail(e.target.value);
                      setRecoveryError(null);
                    }}
                    placeholder="voce@exemplo.com"
                    className="w-full pl-9 pr-3 py-2 bg-surface border border-line rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-primary/25 focus:border-brand-primary"
                  />
                </div>
              </div>

              {recoveryError && (
                <div className="p-3 bg-status-error-soft border border-status-error-border rounded-lg text-status-error flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-status-error shrink-0 mt-0.5" />
                  <span>{recoveryError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={recoverySubmitting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 rounded-lg shadow-xs transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>{recoverySubmitting ? 'Enviando código...' : 'Enviar código'}</span>
              </button>
            </form>
          </div>
        )}

        {/* Tela 3: Somente o código */}
        {mode === 'forgot_code' && (
          <div className="bg-surface border border-line rounded-2xl shadow-sm p-6 sm:p-7 space-y-5">
            <button
              type="button"
              onClick={() => {
                setRecoveryError(null);
                setMode('forgot_email');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar</span>
            </button>

            <div>
              <h1 className="text-lg font-bold text-ink">Confirmar código</h1>
              <p className="text-xs text-ink-muted mt-1">
                Digite o código de 6 dígitos enviado para{' '}
                <span className="font-medium text-ink">{recoveryEmail}</span>.
              </p>
            </div>

            {recoveryInfo && (
              <div className="p-3 bg-brand-primary-soft border border-brand-primary-border rounded-lg text-ink text-xs flex items-start gap-2">
                <Mail className="w-4 h-4 text-brand-primary shrink-0 mt-0.5" />
                <span>{recoveryInfo}</span>
              </div>
            )}

            <form onSubmit={handleVerifyCodeSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium text-ink mb-1">
                  Código de verificação (6 dígitos)
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-ink-muted absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="one-time-code"
                    value={verificationCode}
                    onChange={(e) => {
                      setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                      setRecoveryError(null);
                    }}
                    placeholder="000000"
                    className="w-full pl-9 pr-3 py-2 bg-surface border border-line rounded-lg font-mono tracking-widest focus:outline-hidden focus:ring-2 focus:ring-brand-primary/25 focus:border-brand-primary"
                  />
                </div>
              </div>

              {recoveryError && (
                <div className="p-3 bg-status-error-soft border border-status-error-border rounded-lg text-status-error flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-status-error shrink-0 mt-0.5" />
                  <span>{recoveryError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={recoverySubmitting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 rounded-lg shadow-xs transition-colors"
              >
                <KeyRound className="w-4 h-4" />
                <span>{recoverySubmitting ? 'Verificando código...' : 'Enviar código'}</span>
              </button>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={handleResendCode}
                  disabled={recoverySubmitting}
                  className="text-xs font-medium text-brand-primary hover:text-brand-primary-hover hover:underline disabled:opacity-50"
                >
                  Reenviar código
                </button>
                <button
                  type="button"
                  onClick={backToLogin}
                  className="text-xs font-medium text-ink-muted hover:text-ink"
                >
                  Voltar para o login
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Tela 4: Nova senha e confirmar senha (após verificar código) */}
        {mode === 'forgot_new_password' && (
          <div className="bg-surface border border-line rounded-2xl shadow-sm p-6 sm:p-7 space-y-5">
            <button
              type="button"
              onClick={backToLogin}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar</span>
            </button>

            <div>
              <h1 className="text-lg font-bold text-ink">Nova senha</h1>
              <p className="text-xs text-ink-muted mt-1">
                Defina e confirme a nova senha para a conta vinculada ao e-mail{' '}
                <span className="font-medium text-ink">{recoveryEmail}</span>.
              </p>
            </div>

            {recoveryInfo && (
              <div className="p-3 bg-status-success-soft border border-status-success-border rounded-lg text-status-success text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-status-success shrink-0 mt-0.5" />
                <span>{recoveryInfo}</span>
              </div>
            )}

            <form onSubmit={handleResetPasswordSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium text-ink mb-1">
                  Nova senha (mín. 6 caracteres)
                </label>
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
                      setRecoveryError(null);
                    }}
                    placeholder="Digite sua nova senha"
                    className="w-full pl-9 pr-3 py-2 bg-surface border border-line rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-primary/25 focus:border-brand-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-ink mb-1">
                  Confirmar nova senha
                </label>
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
                      setRecoveryError(null);
                    }}
                    placeholder="Repita a nova senha"
                    className="w-full pl-9 pr-3 py-2 bg-surface border border-line rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-primary/25 focus:border-brand-primary"
                  />
                </div>
              </div>

              {recoveryError && (
                <div className="p-3 bg-status-error-soft border border-status-error-border rounded-lg text-status-error flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-status-error shrink-0 mt-0.5" />
                  <span>{recoveryError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={recoverySubmitting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 rounded-lg shadow-xs transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{recoverySubmitting ? 'Salvando nova senha...' : 'Redefinir senha'}</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
