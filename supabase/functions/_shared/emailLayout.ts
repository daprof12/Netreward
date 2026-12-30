// The one look of every NetReward email: account emails (accountEmails.ts) and the CRM (crm.ts). Email programs only understand tables and inline styles.

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
/** Part of the web app. Gmail and Outlook do not show SVG, so it is a PNG. The name stands next to it as text, for people who block pictures. */
export const LOGO = '/icons/icon-192.png';

export const heading = (t: string) => `<h1 class="t" style="${FONT};font-size:22px;line-height:1.3;margin:0 0 16px;color:#1A1A2E">${esc(t)}</h1>`;
/** `html` is already safe. */
export const paragraph = (html: string) => `<p class="t" style="${FONT};font-size:16px;line-height:1.5;margin:0 0 12px;color:#1A1A2E">${html}</p>`;
export const button = (label: string, url: string) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px 0"><tr><td style="background:#047857;border-radius:12px"><a href="${esc(url)}" style="${FONT};display:inline-block;padding:14px 22px;font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none">${esc(label)}</a></td></tr></table>`;
export const alarm = (t: string) => `<p class="alarm" style="${FONT};font-size:14px;line-height:1.5;margin:20px 0 0;padding:14px 16px;border-radius:12px;background:#FEF3C7;color:#78350F">${esc(t)}</p>`;
export const facts = (rows: [string, string][]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:12px 0 8px">${rows.map(([a, b]) => `<tr><td class="s line" style="${FONT};font-size:14px;color:#5B6472;padding:10px 12px 10px 0;border-top:1px solid #E1E5EA;vertical-align:top;width:38%">${esc(a)}</td><td class="t line" style="${FONT};font-size:14px;font-weight:600;color:#1A1A2E;padding:10px 0;border-top:1px solid #E1E5EA;word-break:break-word">${esc(b)}</td></tr>`).join('')}</table>`;

/** `content` and `foot` are safe HTML, made with the parts above. `hidden` is the line a mail program shows after the subject. */
export function layout(o: { subject: string; hidden: string; site: string; image?: string; content: string; foot: string }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(o.subject)}</title>
<style>@media (prefers-color-scheme:dark){.bg{background:#0D1117!important}.card{background:#1C2128!important;border-color:#30363D!important}.t{color:#E6EDF3!important}.s{color:#A8B1BB!important}.line{border-color:#30363D!important}.brand,.link{color:#34D399!important}.alarm{background:#2B2114!important;color:#FBBF24!important}}</style></head>
<body class="bg" style="margin:0;padding:0;background:#F6F8FA"><div style="display:none;max-height:0;overflow:hidden">${esc(o.hidden)}</div>
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F8FA"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="padding:0 4px 16px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:10px"><img src="${esc(o.site + LOGO)}" alt="" width="40" height="40" style="display:block;width:40px;height:40px;border:0"></td><td class="brand" style="${FONT};font-size:20px;font-weight:800;color:#047857">NetReward</td></tr></table></td></tr>
<tr><td class="card" style="background:#FFFFFF;border:1px solid #E1E5EA;border-radius:16px;overflow:hidden">${o.image ? `<img src="${esc(o.image)}" alt="" width="518" style="display:block;width:100%;height:auto;border:0;border-radius:15px 15px 0 0">` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:28px 24px">
${o.content}
</td></tr></table></td></tr>
<tr><td class="s" style="${FONT};font-size:13px;line-height:1.5;color:#5B6472;padding:16px 4px">${o.foot}</td></tr>
</table></td></tr></table></body></html>`;
}

const LINK = /\[([^\]\n]{1,60})\]\((https?:\/\/[^\s()]+)\)/, BARE = /https?:\/\/[^\s<>"]*[^\s<>".,;:!?)]/;
const anchor = (label: string, url: string) => `<a class="link" href="${esc(url)}" style="color:#047857;font-weight:600">${esc(label)}</a>`;
function inline(s: string) {
  let out = '', rest = s;
  for (;;) {
    const m = new RegExp(`${LINK.source}|${BARE.source}`).exec(rest); if (!m) return out + esc(rest).replace(/\n/g, '<br>');
    out += esc(rest.slice(0, m.index)).replace(/\n/g, '<br>') + (m[2] ? anchor(m[1], m[2]) : anchor(m[0], m[0])); rest = rest.slice(m.index + m[0].length);
  }
}
/** What an admin writes in the CRM: empty lines make paragraphs, "# " a heading, and [Words](link) alone on a line a button. */
export function written(body: string) {
  return body.replace(/\r/g, '').replace(/^(#\s.*|\[[^\]\n]{1,60}\]\(https?:\/\/[^\s()]+\)\s*)$/gm, '\n$1\n').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => {
    const b = new RegExp(`^${LINK.source}$`).exec(p);
    return b ? button(b[1], b[2]) : /^#\s/.test(p) ? heading(p.slice(2)) : paragraph(inline(p));
  }).join('\n');
}
/** The same words for SMS and for email programs without pictures. */
export const plain = (body: string) => body.replace(/^#\s+/gm, '').replace(new RegExp(LINK.source, 'g'), '$1: $2');
