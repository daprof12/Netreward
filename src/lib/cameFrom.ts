import { supabase } from '@/lib/supabase';

const KEY = 'nr-came-from';
/** Remembers the tracked link of a post or campaign for 30 days, on this device only. */
export function rememberCode(code: string) { try { localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() })); } catch { /* storage is off */ } }
export function rememberedCode(): string | null { try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return v && Date.now() - v.at < 30 * 864e5 && /^\w{4,20}$/.test(v.code) ? v.code : null; } catch { return null; } }
/** After signing in: counts a new member for the post they came from. The server ignores accounts that are older than two days. */
export async function sendRememberedCode() { const code = rememberedCode(); if (!code) return; const { error } = await (supabase as any).rpc('crm_signup_from', { p_code: code }); if (!error) try { localStorage.removeItem(KEY); } catch { /* storage is off */ } }
