import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { adminKey } from '../_shared/keys.ts';
import bs58 from 'npm:bs58@6.0.0';
import { corsHeaders, json, requireUser, safeEqual } from '../_shared/security.ts';

/**
 * auto-generate-wallet
 *
 * Gives a user a Solana address if they don't have one. Called by the app for the signed-in user, or by a
 * database webhook on public.wallets that sends the service-role key.
 * The private key is encrypted here with WALLET_ENCRYPTION_KEY (32 random bytes, base64) and never leaves the server.
 */
/** A Solana key pair is plain Ed25519. The Solana library is too heavy here: loading it exceeds the CPU limit. */
async function newKeypair() {
  const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair;
  const publicBytes = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  // Solana's secret key format: the 32-byte seed (the end of the pkcs8 data) followed by the public key.
  const secretKey = new Uint8Array(64);
  secretKey.set(pkcs8.slice(-32));
  secretKey.set(publicBytes, 32);
  return { publicKey: bs58.encode(publicBytes), secretKey };
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const secretKeyOfProject = adminKey();
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, secretKeyOfProject);

    // Our own server names the user and proves itself with the secret key. Anyone else gets their own wallet only.
    let userId: string;
    if (safeEqual(req.headers.get('apikey') ?? '', secretKeyOfProject)) {
      userId = (await req.json())?.record?.user_id;
      if (!userId) throw new Error('No record or user_id found in webhook payload');
    } else {
      userId = (await requireUser(req, supabase)).id;
    }

    const master = Uint8Array.from(atob(Deno.env.get('WALLET_ENCRYPTION_KEY') ?? ''), (c) => c.charCodeAt(0));
    if (master.length !== 32) throw new Error('WALLET_ENCRYPTION_KEY is not configured');

    const { data: wallet, error } = await supabase.from('wallets').select('solana_public_key').eq('user_id', userId).maybeSingle();
    if (error || !wallet) throw new Error('Wallet not found');
    if (wallet.solana_public_key) return json({ success: true, publicKey: wallet.solana_public_key });

    const { publicKey, secretKey } = await newKeypair();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await crypto.subtle.importKey('raw', master, 'AES-GCM', false, ['encrypt']);
    // The address is bound to the ciphertext, so keys can't be swapped between wallets unnoticed.
    const sealed = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(publicKey) }, key, secretKey);

    const { data: saved, error: saveError } = await supabase.rpc('save_generated_wallet', {
      p_user_id: userId, p_public_key: publicKey,
      p_encrypted_key: toBase64(new Uint8Array(sealed)), p_iv: toBase64(iv),
    });
    if (saveError) throw new Error(saveError.message);
    return json({ success: true, publicKey: saved });
  } catch (error: any) {
    console.error('auto-generate-wallet error:', error.message);
    return json({ success: false, error: error.message }, 400);
  }
});
