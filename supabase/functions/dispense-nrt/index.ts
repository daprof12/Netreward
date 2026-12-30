import { reportFault, serve } from '../_shared/monitor.ts';
// Keep these versions fixed: without them the function never starts on Supabase.
import { Connection, Keypair, PublicKey, Transaction } from "npm:@solana/web3.js@1.98.4";
import { createTransferCheckedInstruction, getAssociatedTokenAddressSync, getMint, createAssociatedTokenAccountInstruction, TOKEN_2022_PROGRAM_ID } from "npm:@solana/spl-token@0.4.14";
import bs58 from "npm:bs58@6.0.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import { adminKey } from '../_shared/keys.ts';
import { corsHeaders, json, readSetting, requireAdmin } from '../_shared/security.ts';

/**
 * Pays an approved crypto withdrawal from the treasury wallet.
 *
 * Admin only. The request names a withdrawal and nothing else: amount, address and token all come from
 * the database. The signature is saved before sending, so calling this again checks on the first payment
 * and never makes a second one.
 */

/** "12.5" with 9 decimals -> 12500000000n. The decimals come from the token itself: NRT tokens differ in this. */
function toBaseUnits(amount: string, decimals: number): bigint {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(amount), rest = (m?.[2] ?? '').replace(/0+$/, '');
  if (rest.length > decimals) throw new Error(`The token has only ${decimals} decimals`);
  const units = m ? BigInt(m[1] + rest.padEnd(decimals, '0')) : 0n;
  if (units <= 0n) throw new Error('Invalid withdrawal amount');
  return units;
}

async function call(db: any, fn: string, args: Record<string, unknown>) {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', adminKey());
    const admin = await requireAdmin(req, db, 'withdrawals');

    const { withdrawal_id } = await req.json();
    if (!withdrawal_id) throw new Error('withdrawal_id is required');

    // Check the setup before claiming the withdrawal.
    const secret = Deno.env.get('TREASURY_SECRET_KEY');
    if (!secret) throw new Error('TREASURY_SECRET_KEY not configured on server');
    const mintAddress = await readSetting(db, 'nrt_mint_address');
    if (!mintAddress) throw new Error('NRT Mint Address not configured');
    const treasury = Keypair.fromSecretKey(bs58.decode(secret));
    const mint = new PublicKey(mintAddress);
    const connection = new Connection(Deno.env.get('SOLANA_RPC_URL') || 'https://solana-rpc.publicnode.com', 'confirmed');

    const payout = await call(db, 'begin_crypto_payout', { p_withdrawal_id: withdrawal_id, p_admin_id: admin.id });

    // Already sent earlier: find out what happened to that payment.
    if (payout.state === 'sent') {
      const { signature, last_valid_block } = payout;
      const height = await connection.getBlockHeight('finalized');
      const status = (await connection.getSignatureStatuses([signature], { searchTransactionHistory: true })).value[0];
      if (status && !status.err && status.confirmationStatus !== 'processed') {
        await call(db, 'finish_crypto_payout', { p_withdrawal_id: withdrawal_id, p_signature: signature });
        return json({ success: true, signature });
      }
      if (status?.err && status.confirmationStatus === 'finalized') {
        await call(db, 'reset_crypto_payout', { p_withdrawal_id: withdrawal_id, p_attempt: null, p_signature: signature });
        throw new Error('The payment failed on Solana. The withdrawal is pending again.');
      }
      if (!status && height > Number(last_valid_block) + 300) {
        // Long past the last block it could have landed in. Still ask a person to look before paying again.
        return json({
          success: false, expired: true, signature,
          error: `Payment ${signature} was not found on Solana and has expired. Check it on a Solana explorer. If it really is missing, clear it with reset_crypto_payout (see security-fixes/README.md).`,
        });
      }
      return json({ success: false, processing: true, signature, error: 'The payment was sent and is still confirming. Check again in a minute.' });
    }

    let signature = '';
    let raw: Uint8Array;
    let latest: { blockhash: string; lastValidBlockHeight: number };
    try {
      const destination = new PublicKey(payout.address);
      const { decimals } = await getMint(connection, mint, 'confirmed', TOKEN_2022_PROGRAM_ID);
      const units = toBaseUnits(String(payout.amount), decimals);
      const from = getAssociatedTokenAddressSync(mint, treasury.publicKey, false, TOKEN_2022_PROGRAM_ID);
      const to = getAssociatedTokenAddressSync(mint, destination, false, TOKEN_2022_PROGRAM_ID);

      const tx = new Transaction();
      if (!(await connection.getAccountInfo(to))) {
        tx.add(createAssociatedTokenAccountInstruction(treasury.publicKey, to, destination, mint, TOKEN_2022_PROGRAM_ID));
      }
      // "Checked" names the token and its decimals. A token with a transfer fee refuses the plain transfer.
      tx.add(createTransferCheckedInstruction(from, mint, to, treasury.publicKey, units, decimals, [], TOKEN_2022_PROGRAM_ID));
      latest = await connection.getLatestBlockhash('confirmed');
      tx.recentBlockhash = latest.blockhash;
      tx.feePayer = treasury.publicKey;

      const check = await connection.simulateTransaction(tx, [treasury]);
      if (check.value.err) throw new Error(`Solana rejected the payment: ${JSON.stringify(check.value.err)}`);

      tx.sign(treasury);
      raw = tx.serialize();
      signature = bs58.encode(tx.signature!);
      await call(db, 'record_crypto_payout', {
        p_withdrawal_id: withdrawal_id, p_attempt: payout.attempt, p_signature: signature,
        p_last_valid_block: latest.lastValidBlockHeight,
      });
    } catch (e) {
      // Nothing was sent, so it is safe to hand the withdrawal back.
      await db.rpc('reset_crypto_payout', { p_withdrawal_id: withdrawal_id, p_attempt: payout.attempt, p_signature: null });
      throw e;
    }

    // From here the payment may exist. Never reset on an error; the next call checks the signature.
    try {
      await connection.sendRawTransaction(raw, { skipPreflight: true, maxRetries: 5 });
      const confirmation = await connection.confirmTransaction({ signature, ...latest }, 'confirmed');
      if (confirmation.value.err) throw new Error('Transaction failed on-chain');
      await call(db, 'finish_crypto_payout', { p_withdrawal_id: withdrawal_id, p_signature: signature });
      return json({ success: true, signature });
    } catch (e: any) {
      console.error('dispense-nrt after signing:', signature, e.message);
      reportFault('dispense-nrt', `A payout was sent but not confirmed: ${e.message}`, signature);
      return json({ success: false, processing: true, signature, error: 'The payment was sent but not confirmed yet. Check again in a minute.' });
    }
  } catch (error: any) {
    console.error('dispense-nrt error:', error.message);
    return json({ success: false, error: error.message }, 400);
  }
});
