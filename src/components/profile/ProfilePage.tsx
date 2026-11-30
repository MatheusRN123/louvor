import React from 'react';
import { User, Mail, Phone, Shield, Layers, CheckCircle2 } from 'lucide-react';
import { useMinistry } from '../../context/MinistryContext';
import { formatPhoneBr } from '../../utils/phoneUtils';

export const ProfilePage: React.FC = () => {
  const { currentUser, people, functions, isLeader, isUnlinkedUser } = useMinistry();

  if (!currentUser) return null;

  const linkedPerson = people.find(
    (p) => p.userId === currentUser.id || (currentUser.personId && p.id === currentUser.personId)
  );
  const linkedFunctionNames = (linkedPerson?.functionIds || [])
    .map((fid) => functions.find((f) => f.id === fid)?.name)
    .filter((name): name is string => Boolean(name));

  const initials = currentUser.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase())
    .join('');

  const roleHeaderLabel = isLeader
    ? 'Líder do Ministério'
    : isUnlinkedUser
    ? 'Usuário (sem vínculo de músico)'
    : 'Membro do Ministério';

  const roleDetailLabel = isLeader
    ? 'Líder'
    : isUnlinkedUser
    ? 'Usuário sem cadastro de músico'
    : 'Membro';

  return (
    <div className="space-y-6 max-w-3xl mx-auto w-full">
      <div className="border-b border-line pb-4">
        <h1 className="text-base font-bold text-ink">Perfil</h1>
        <p className="text-xs text-ink-muted mt-0.5">
          Informações pessoais e permissões da sua conta autenticada no sistema.
        </p>
      </div>

      <div className="bg-surface border border-line rounded-xl p-6 space-y-6">
        <div className="flex items-center gap-4 pb-5 border-b border-line/70">
          <div className="w-14 h-14 rounded-full bg-brand-primary text-white flex items-center justify-center font-bold text-lg font-mono shrink-0">
            {initials || 'L+'}
          </div>
          <div>
            <h2 className="text-lg font-bold text-ink">{currentUser.name}</h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted mt-0.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-brand-secondary-soft text-brand-secondary border border-brand-secondary-border font-semibold">
                <Shield className="w-3 h-3 shrink-0" />
                <span>{roleHeaderLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-status-success-soft text-status-success border border-status-success-border font-semibold">
                <CheckCircle2 className="w-3 h-3 shrink-0" />
                <span>Conta ativa</span>
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 bg-app-bg border border-line rounded-xl space-y-1">
            <span className="text-ink-muted flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-brand-primary" />
              Nome completo
            </span>
            <p className="font-semibold text-ink">{currentUser.name}</p>
          </div>

          <div className="p-4 bg-app-bg border border-line rounded-xl space-y-1">
            <span className="text-ink-muted flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-brand-primary" />
              Username
            </span>
            <p className="font-mono font-semibold text-ink">{currentUser.username}</p>
          </div>

          <div className="p-4 bg-app-bg border border-line rounded-xl space-y-1">
            <span className="text-ink-muted flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-brand-primary" />
              E-mail
            </span>
            <p className="font-semibold text-ink">{currentUser.email}</p>
          </div>

          <div className="p-4 bg-app-bg border border-line rounded-xl space-y-1">
            <span className="text-ink-muted flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-brand-primary" />
              Telefone
            </span>
            <p className="font-mono font-semibold text-ink">
              {formatPhoneBr(currentUser.phone) || 'Não informado'}
            </p>
          </div>

          <div className="p-4 bg-app-bg border border-line rounded-xl space-y-1 sm:col-span-2">
            <span className="text-ink-muted flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-brand-secondary" />
              Tipo de perfil
            </span>
            <p className="font-semibold text-ink">{roleDetailLabel}</p>
          </div>
        </div>

        <div className="pt-2 border-t border-line/70 text-xs space-y-2">
          <div className="flex items-center gap-1.5 font-semibold text-ink">
            <Layers className="w-4 h-4 text-brand-secondary" />
            <span>Funções vinculadas no ministério</span>
          </div>
          {!linkedPerson ? (
            <p className="text-ink-muted">
              Sua conta ainda não possui um cadastro de músico vinculado no ministério.
            </p>
          ) : linkedFunctionNames.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {linkedFunctionNames.map((fnName) => (
                <span
                  key={fnName}
                  className="inline-flex items-center px-2.5 py-1 rounded-md bg-brand-secondary-soft text-brand-secondary border border-brand-secondary-border font-medium"
                >
                  {fnName}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-ink-muted">
              Nenhuma função associada ao seu cadastro de músico até o momento.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
