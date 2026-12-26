import { AppError, type Bindings } from './context';

/**
 * The logo must be a public PNG: Gmail blocks SVG, data: URIs and localhost.
 * Served by the web app; on localhost a green badge stands in.
 */
function logoHtml(env: Bindings) {
  const origin = (env.WEB_ORIGINS ?? '').split(',')[0]?.trim() ?? '';
  if (origin.startsWith('https://')) {
    return `<img src="${origin}/email-logo.png" width="56" height="56" alt="Lilotri" style="display:block;border:0;border-radius:14px">`;
  }
  return '<div style="width:56px;height:56px;border-radius:14px;background:#1e6b3f;color:#fff;font-size:30px;line-height:56px;text-align:center">🌱</div>';
}

function codeEmailHtml(env: Bindings, code: string) {
  const font = "-apple-system,'Segoe UI',Roboto,'Noto Sans Gujarati',Arial,sans-serif";
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Your Lilotri code</title></head>
<body style="margin:0;padding:0;background:#f4f6ef">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${code} is your sign-in code. It expires in 10 minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f6ef">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:440px;background:#ffffff;border:1px solid #dde3d3;border-radius:20px;font-family:${font};color:#17251c">
<tr><td align="center" style="padding:32px 28px 8px">
${logoHtml(env)}
<p style="margin:14px 0 0;font-size:22px;font-weight:700;color:#14492b">Lilotri</p>
<p style="margin:2px 0 0;font-size:15px;color:#4e5c52">લીલોતરી</p>
</td></tr>
<tr><td align="center" style="padding:20px 28px 0">
<p style="margin:0;font-size:16px;line-height:24px">Here is your sign-in code:</p>
</td></tr>
<tr><td align="center" style="padding:16px 28px">
<div style="display:inline-block;padding:14px 14px 14px 22px;background:#e3efe4;border-radius:14px;font-family:'SF Mono',Menlo,Consolas,'Courier New',monospace;font-size:34px;font-weight:700;letter-spacing:8px;color:#14492b;user-select:all">${code}</div>
</td></tr>
<tr><td align="center" style="padding:0 28px 28px">
<p style="margin:0;font-size:14px;line-height:21px;color:#4e5c52">Enter it in Lilotri to continue. It expires in <b>10 minutes</b>.</p>
</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid #dde3d3">
<p style="margin:0;font-size:12px;line-height:18px;color:#4e5c52;text-align:center">Didn't ask for this? Ignore this email: nobody can sign in without the code. Never share it with anyone.</p>
</td></tr>
</table>
<p style="margin:16px 0 0;font-family:${font};font-size:12px;color:#4e5c52">Lilotri · Plant one tree a day across Gujarat</p>
</td></tr>
</table>
</body></html>`;
}

/** Sends the sign-in code through Brevo's transactional email API (plain HTTPS, works on Workers). */
export async function sendCode(env: Bindings, to: string, code: string) {
  if (!env.BREVO_API_KEY || !env.MAIL_FROM) {
    if (env.DEV_MAIL_LOG === '1') {
      console.log(`[dev mail] sign-in code for ${to}: ${code}`);
      return;
    }
    throw new AppError(503, 'MAIL_UNAVAILABLE', "We can't send emails right now. Try again later.");
  }
  const text = `Your Lilotri sign-in code is ${code}\n\nEnter it in Lilotri to continue. It expires in 10 minutes.\n\nDidn't ask for this? Ignore this email: nobody can sign in without the code. Never share it with anyone.`;
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { email: env.MAIL_FROM, name: 'Lilotri' },
      to: [{ email: to }],
      subject: `${code} is your Lilotri code`,
      textContent: text,
      htmlContent: codeEmailHtml(env, code),
    }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!res?.ok) {
    console.error('brevo send failed', res?.status, res ? (await res.text()).slice(0, 300) : 'network');
    throw new AppError(503, 'MAIL_UNAVAILABLE', "We couldn't send the email. Try again in a minute.");
  }
}
