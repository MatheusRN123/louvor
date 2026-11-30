import crypto from 'node:crypto';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_REGEX = /^\d{6}$/;

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function parseBody(body) {
  if (!body) return {};
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof body === 'object' ? body : {};
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const body = parseBody(req.body);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const registered = body.registered !== false;
  const rawCode = typeof body.code === 'string' ? body.code.trim() : '';
  const rawName = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
  const rawUsername = typeof body.username === 'string' ? body.username.trim().slice(0, 64) : '';

  if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
    return res.status(400).json({ error: 'Informe um endereço de e-mail válido.' });
  }

  if (rawCode && !CODE_REGEX.test(rawCode)) {
    return res.status(400).json({ error: 'Código de verificação inválido.' });
  }

  const apiKey =
    typeof process.env.RESEND_API_KEY === 'string' ? process.env.RESEND_API_KEY.trim() : '';
  if (!apiKey) {
    return res.status(503).json({
      error: 'O envio de e-mails não está configurado no servidor (RESEND_API_KEY ausente).',
    });
  }

  const neutralSuccess = {
    ok: true,
    message:
      'Se este e-mail estiver cadastrado no sistema, um código de verificação de 6 dígitos foi enviado para ele.',
  };

  if (!registered) {
    return res.status(200).json(neutralSuccess);
  }

  const code = rawCode || String(crypto.randomInt(100000, 1000000));
  const displayName = rawName || 'integrante';
  const usernameLine = rawUsername
    ? `da conta "${rawUsername}" no sistema Louvor+`
    : 'da sua conta no sistema Louvor+';
  const usernameHtml = rawUsername
    ? `da conta <strong>${escapeHtml(rawUsername)}</strong> no sistema Louvor+`
    : 'da sua conta no sistema Louvor+';

  const from =
    (typeof process.env.RESEND_FROM === 'string' && process.env.RESEND_FROM.trim()) ||
    'Louvor+ <onboarding@resend.dev>';

  const subject = 'Louvor+ — Código para redefinição de senha';
  const textBody = [
    `Olá, ${displayName}!`,
    '',
    `Recebemos uma solicitação para redefinir a senha ${usernameLine}.`,
    '',
    `Seu código de verificação é: ${code}`,
    '',
    'Este código expira em 15 minutos.',
    'Se você não solicitou a redefinição de senha, ignore este e-mail.',
  ].join('\n');

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
      <h2 style="margin: 0 0 12px; font-size: 18px; color: #0f172a;">Redefinição de senha — Louvor+</h2>
      <p style="margin: 0 0 12px; font-size: 14px; line-height: 1.5;">
        Olá, <strong>${escapeHtml(displayName)}</strong>!
      </p>
      <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5;">
        Recebemos uma solicitação para redefinir a senha ${usernameHtml}.
      </p>
      <div style="background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 8px; padding: 16px; text-align: center; margin-bottom: 16px;">
        <div style="font-size: 12px; color: #4338ca; margin-bottom: 6px;">Seu código de verificação</div>
        <div style="font-size: 28px; font-weight: 700; letter-spacing: 6px; font-family: monospace; color: #312e81;">
          ${escapeHtml(code)}
        </div>
      </div>
      <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.5;">
        Este código expira em 15 minutos. Se você não solicitou esta alteração, pode ignorar este e-mail.
      </p>
    </div>
  `.trim();

  try {
    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });

    if (!resendResponse.ok) {
      const errorData = await resendResponse.json().catch(() => null);
      console.error('Resend API error:', resendResponse.status, errorData?.name || '');
      return res.status(502).json({
        error:
          'Não foi possível enviar o e-mail de redefinição no momento. Verifique a configuração do Resend e tente novamente.',
      });
    }

    return res.status(200).json(neutralSuccess);
  } catch (err) {
    console.error(
      'Failed to call Resend API:',
      err instanceof Error ? err.message : 'Unknown error'
    );
    return res.status(502).json({
      error: 'Erro ao se comunicar com o serviço de envio de e-mail. Tente novamente em instantes.',
    });
  }
}
