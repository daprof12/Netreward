// The words and the look of the emails about security and money. The database decides who gets which one: security-fixes/53_account_emails.sql.

type Data = Record<string, any>;
interface Email { subject: string; title: string; lines: string[]; facts?: [string, string][]; button?: [label: string, path: string]; /** What to do when it was somebody else. */ alarm?: string }

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const amount = (n: unknown) => Number(n).toLocaleString('en', { maximumFractionDigits: 6 });
const money = (n: unknown, cur: unknown) => `${cur} ${Number(n).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const when = (at: unknown) => `${new Date(String(at ?? new Date().toISOString())).toLocaleString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })} UTC`;
const place = (d: Data) => (d.crypto ? `the Solana address ending in ${d.ends}` : [d.bank ?? 'your bank account', d.ends && `account ending in ${d.ends}`].filter(Boolean).join(', '));
const NOT_YOU = 'If this was not you, change your password now. Then write to us through Support in the app.';
const SECURITY = '/settings/security';

export const EMAILS: Record<string, { name: string; sample: Data; make: (d: Data) => Email }> = {
  signin: {
    name: 'New sign-in', sample: { device: 'Chrome on Windows', ip: '203.0.113.7' },
    make: (d) => ({ subject: 'New sign-in to your NetReward account', title: 'New sign-in', lines: ['Somebody signed in to your account from a device or network that we have not seen before. If it was you, there is nothing to do.'], facts: [['Device', d.device], ...(d.ip ? [['Network address', d.ip] as [string, string]] : []), ['Time', when(d.at)]], button: ['Check your security', SECURITY], alarm: NOT_YOU }),
  },
  password: {
    name: 'Password changed', sample: {},
    make: (d) => ({ subject: d.first ? 'A password was added to your account' : 'Your password was changed', title: d.first ? 'Password added' : 'Password changed', lines: [d.first ? 'You can now also sign in to NetReward with this email address and a password.' : 'The password of your NetReward account was changed.'], facts: [['Time', when(d.at)]], button: ['Check your security', SECURITY], alarm: 'If this was not you, choose “Forgot password” on the sign-in page now. Then write to us through Support in the app.' }),
  },
  address: {
    name: 'Email address changed', sample: { now: 'n***@example.com' },
    make: (d) => ({ subject: 'Your NetReward email address was changed', title: 'Email address changed', lines: [d.mine ? 'This is now the email address of your NetReward account. Use it to sign in.' : `Your account now uses ${d.now ?? 'another address'}. This address no longer works for signing in.`], facts: [['Time', when(d.at)]], alarm: d.mine ? 'If you do not know this account, write to us through Support in the app.' : 'If this was not you, somebody else may be in your account. Write to our support at once.' }),
  },
  second_step: {
    name: 'Authenticator app', sample: { on: false },
    make: (d) => ({ subject: d.on ? 'An authenticator app was added' : 'An authenticator app was removed', title: d.on ? 'Authenticator app added' : 'Authenticator app removed', lines: [d.on ? 'From now on we ask for a code from this app when you sign in.' : 'One of your authenticator apps no longer works for signing in. If it was the only one, your account is less protected.'], facts: [['Time', when(d.at)]], alarm: NOT_YOU }),
  },
  bank: {
    name: 'Bank account added', sample: { bank: 'Example Bank', ends: '4321' },
    make: (d) => ({ subject: d.changed ? 'Your bank account was changed' : 'A bank account was added', title: d.changed ? 'Bank account changed' : 'Bank account added', lines: ['Withdrawals from your NetReward wallet can now be paid to this account.'], facts: [['Bank', d.bank ?? 'Not named'], ['Account', `ends in ${d.ends}`], ['Time', when(d.at)]], button: ['See your accounts', '/settings/my-accounts'], alarm: NOT_YOU }),
  },
  withdrawal_asked: {
    name: 'Withdrawal requested', sample: { nrt: '2500', fiat: 18750, currency: 'NGN', bank: 'Example Bank', ends: '4321' },
    make: (d) => ({ subject: `You asked to withdraw ${amount(d.nrt)} NRT`, title: 'Withdrawal requested', lines: ['We received your request. Our team checks it, and you hear from us when it is paid.'], facts: [['Amount', `${amount(d.nrt)} NRT`], ...(d.fiat ? [['You get', money(d.fiat, d.currency)] as [string, string]] : []), ['Paid to', place(d)], ['Time', when(d.at)]], button: ['Open your wallet', '/wallet'], alarm: 'If this was not you, change your password now and write to our support at once, so we can stop the payment.' }),
  },
  withdrawal_sent: {
    name: 'Withdrawal paid', sample: { nrt: '2500', fiat: 18750, currency: 'NGN', bank: 'Example Bank', ends: '4321' },
    make: (d) => ({ subject: `Your withdrawal of ${amount(d.nrt)} NRT was sent`, title: 'Withdrawal sent', lines: [d.crypto ? 'The NRT is on its way to your Solana wallet. It usually arrives within a few minutes.' : 'The money is on its way. How fast it arrives depends on your bank.'], facts: [['Amount', `${amount(d.nrt)} NRT`], ...(d.fiat ? [['You get', money(d.fiat, d.currency)] as [string, string]] : []), ['Paid to', place(d)], ['Time', when(d.at)]], button: ['See your transactions', '/transactions'], alarm: 'If you did not ask for this, write to our support at once.' }),
  },
  withdrawal_back: {
    name: 'Withdrawal not completed', sample: { nrt: '2500', bank: 'Example Bank', ends: '4321' },
    make: (d) => ({ subject: `Your withdrawal of ${amount(d.nrt)} NRT was not completed`, title: 'Withdrawal not completed', lines: ['The withdrawal could not be paid. The NRT is back in your wallet.', 'Check that your account details are right before you try again. If you do not know why this happened, ask our support.'], facts: [['Amount', `${amount(d.nrt)} NRT`], ['Was to be paid to', place(d)], ['Time', when(d.at)]], button: ['Open your wallet', '/wallet'] }),
  },
  bought: {
    name: 'NRT bought', sample: { nrt: '1000', fiat: 7500, currency: 'NGN', reference: 'NRT-EXAMPLE-1' },
    make: (d) => ({ subject: `${amount(d.nrt)} NRT is in your wallet`, title: 'Payment received', lines: ['Thank you. Your payment arrived and the NRT is in your wallet.'], facts: [['You bought', `${amount(d.nrt)} NRT`], ['You paid', money(d.fiat, d.currency)], ['Reference', d.reference ?? 'none'], ['Time', when(d.at)]], button: ['Open your wallet', '/wallet'] }),
  },
  notice: {
    name: 'Payments and trades', sample: { title: 'Buyer Says They Paid', text: 'Check your bank. Release the NRT only when the money has arrived.', link: '/wallet/deposit/p2p' },
    make: (d) => ({ subject: d.title, title: d.title, lines: [d.text], button: d.link ? ['Open in NetReward', d.link] : undefined }),
  },
  admin: {
    name: 'Warning for admins', sample: { title: '3 things broke in the app', text: 'Open Security & System to see them.', link: '/admin/system' },
    make: (d) => ({ subject: `NetReward admin: ${d.title}`, title: d.title, lines: [d.text], facts: [['Time', when(d.at)]], button: ['Open Security & System', '/admin/system'] }),
  },
};
/** These come whatever the person chose, so the email must not offer to switch them off. */
const ALWAYS = new Set(['signin', 'password', 'address', 'second_step', 'bank', 'withdrawal_asked', 'withdrawal_sent', 'withdrawal_back', 'admin']);

/** First name only. Something that looks like a link or a sentence is left out: the person typed it at sign-up. */
const hello = (name?: string | null) => { const n = (name ?? '').trim().split(/\s+/)[0]; return /^[\p{L}\p{M}'’-]{2,24}$/u.test(n) ? `Hello ${n},` : 'Hello,'; };
const oneLine = (s: string) => s.replace(/[\r\n\t]+/g, ' ').slice(0, 150);

/** `support` is an address that also works for somebody who cannot sign in any more. */
export function render(kind: string, data: Data, name: string | null | undefined, site: string, support = '') {
  const k = EMAILS[kind]; if (!k) throw new Error(`Unknown email: ${kind}`);
  const e = k.make(data ?? {}); if (e.alarm && support) e.alarm += ` You can also write to ${support}.`;
  const url = (p: string) => site + p, always = ALWAYS.has(kind);
  const foot = kind === 'admin' ? 'You get this because your admin role includes the System area.' : always ? 'You always get emails like this one, because they protect your account.' : 'You can switch these emails off in the app: Settings, Notifications.';
  const safe = 'We never ask for your password, PIN or sign-in codes by email.';
  const font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(e.subject)}</title>
<style>@media (prefers-color-scheme:dark){.bg{background:#0D1117!important}.card{background:#1C2128!important;border-color:#30363D!important}.t{color:#E6EDF3!important}.s{color:#A8B1BB!important}.line{border-color:#30363D!important}.brand{color:#34D399!important}.alarm{background:#2B2114!important;color:#FBBF24!important}}</style></head>
<body class="bg" style="margin:0;padding:0;background:#F6F8FA"><div style="display:none;max-height:0;overflow:hidden">${esc(e.lines[0])}</div>
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F8FA"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td class="brand" style="${font};font-size:20px;font-weight:800;color:#047857;padding:0 4px 16px">NetReward</td></tr>
<tr><td class="card" style="background:#FFFFFF;border:1px solid #E1E5EA;border-radius:16px;padding:28px 24px">
<h1 class="t" style="${font};font-size:22px;line-height:1.3;margin:0 0 16px;color:#1A1A2E">${esc(e.title)}</h1>
<p class="t" style="${font};font-size:16px;line-height:1.5;margin:0 0 12px;color:#1A1A2E">${esc(hello(name))}</p>
${e.lines.map((l) => `<p class="t" style="${font};font-size:16px;line-height:1.5;margin:0 0 12px;color:#1A1A2E">${esc(l)}</p>`).join('\n')}
${e.facts?.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:12px 0 8px">${e.facts.map(([a, b]) => `<tr><td class="s line" style="${font};font-size:14px;color:#5B6472;padding:10px 12px 10px 0;border-top:1px solid #E1E5EA;vertical-align:top;width:38%">${esc(a)}</td><td class="t line" style="${font};font-size:14px;font-weight:600;color:#1A1A2E;padding:10px 0;border-top:1px solid #E1E5EA;word-break:break-word">${esc(b)}</td></tr>`).join('')}</table>` : ''}
${e.button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px 0 4px"><tr><td style="background:#047857;border-radius:12px"><a href="${esc(url(e.button[1]))}" style="${font};display:inline-block;padding:14px 22px;font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none">${esc(e.button[0])}</a></td></tr></table>` : ''}
${e.alarm ? `<p class="alarm" style="${font};font-size:14px;line-height:1.5;margin:20px 0 0;padding:14px 16px;border-radius:12px;background:#FEF3C7;color:#78350F">${esc(e.alarm)}</p>` : ''}
</td></tr>
<tr><td class="s" style="${font};font-size:13px;line-height:1.5;color:#5B6472;padding:16px 4px">${esc(foot)}<br>${safe}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [e.title, '', hello(name), ...e.lines, '', ...(e.facts ?? []).map(([a, b]) => `${a}: ${b}`), ...(e.facts?.length ? [''] : []), ...(e.button ? [`${e.button[0]}: ${url(e.button[1])}`, ''] : []), ...(e.alarm ? [e.alarm, ''] : []), foot, safe].join('\n');
  return { subject: oneLine(e.subject), html, text };
}
