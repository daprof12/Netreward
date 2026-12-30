import { reportFault, serve } from '../_shared/monitor.ts';
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.21.0";
import { adminKey } from '../_shared/keys.ts';
import { hmacHex, safeEqual } from '../_shared/security.ts';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  adminKey()
);

/**
 * MOCK COMPLIANCE MIDDLEWARE (Chainalysis / Elliptic Placeholder)
 * Scans the originating wallet address for tainted funds, OFAC sanctions, 
 * or historical involvement with mixers/tumblers.
 */
async function checkTaintedFunds(walletAddress: string, network: string): Promise<{ isSafe: boolean; riskScore: number }> {
  // TODO: Replace this with real Chainalysis/Elliptic API calls using Deno.env.get('CHAINALYSIS_API_KEY')
  console.log(`[Compliance] Scanning ${walletAddress} on ${network} for tainted funds...`);
  
  // Simulated asynchronous compliance check
  await new Promise(resolve => setTimeout(resolve, 500));
  
  // Dummy logic: reject addresses starting with "0xBAD" or "BAD"
  const isTainted = walletAddress.toUpperCase().includes('BAD');
  
  return {
    isSafe: !isTainted,
    riskScore: isTainted ? 99 : 10 // scale 1-100
  };
}

/**
 * "DECIMALS TRAP" MITIGATION
 * Safely scales raw token amounts from the blockchain down to normalized units 
 * before ingestion into the application's SQL/NoSQL systems.
 */
function normalizeDecimals(rawAmount: string | number, network: string): number {
  const amountStr = String(rawAmount);
  // Using BigInt for safe math on large raw integer values if needed, 
  // but keeping it simple for floating point conversion here.
  const raw = Number(amountStr);
  
  switch (network.toUpperCase()) {
    case 'ETHEREUM':
    case 'BSC':
      return raw / Math.pow(10, 18); // 18 decimals
      
    case 'SOLANA':
    case 'TON':
      return raw / Math.pow(10, 9);  // 9 decimals
      
    case 'TRON':
    case 'TRC20':
      return raw / Math.pow(10, 6);  // 6 decimals
      
    default:
      console.warn(`[Decimal Trap Warning] Unknown network ${network}, assuming 18 decimals by default.`);
      return raw / Math.pow(10, 18);
  }
}

/**
 * ASYNCHRONOUS SETTLEMENT PATTERN
 * Processes the BVNK webhook payload asynchronously, applying compliance checks 
 * and decimal normalizations before crediting the user.
 */
serve(async (req) => {
  try {
    const signature = req.headers.get('BVNK-Signature');
    if (!signature) {
      return new Response('Unauthorized', { status: 401 });
    }

    // Off until BVNK_WEBHOOK_SECRET is set. CONFIRM the signing method with BVNK before setting it.
    // Crediting below also needs its own database function: process_instant_purchase does not fit this call.
    const secret = Deno.env.get('BVNK_WEBHOOK_SECRET');
    if (!secret) return new Response('BVNK deposits are not enabled', { status: 503 });
    const rawBody = await req.text();
    if (!safeEqual(await hmacHex('SHA-256', secret, rawBody), signature.toLowerCase())) {
      return new Response('Unauthorized', { status: 401 });
    }

    const payload = JSON.parse(rawBody);
    const eventType = payload.type; // e.g., 'TRANSACTION_CONFIRMED'
    
    // Only process confirmed transactions
    if (eventType !== 'TRANSACTION_CONFIRMED') {
      return new Response('Ignored', { status: 200 });
    }

    const { 
      transactionId, 
      network, 
      currency, 
      rawAmount, 
      senderAddress, 
      reference // Our internal order UUID or User ID
    } = payload.data;

    // 1. Compliance Scan (Tainted Funds Check)
    const { isSafe, riskScore } = await checkTaintedFunds(senderAddress, network);
    
    if (!isSafe) {
      console.error(`[COMPLIANCE ALERT] Transaction ${transactionId} blocked. High Risk Score: ${riskScore}. Address: ${senderAddress}`);
      reportFault('bvnk-listener', 'A payment was held back because of its high risk', transactionId);
      // Log failed transaction for compliance officer review
      await supabase.from('compliance_alerts').insert({
        transaction_id: transactionId,
        wallet_address: senderAddress,
        network,
        risk_score: riskScore,
        status: 'blocked',
        alert_reason: 'Chainalysis/Elliptic flagged as tainted/sanctioned'
      });
      return new Response('Transaction Blocked by Compliance', { status: 403 });
    }

    // 2. Resolve Decimals Trap
    const normalizedAmount = normalizeDecimals(rawAmount, network);
    console.log(`[Deposit] Normalized ${rawAmount} raw units on ${network} to ${normalizedAmount} ${currency}`);

    // 3. Asynchronous Settlement (Credit User)
    // Update transaction to 'completed' and trigger smart contract or internal ledger NRT distribution
    const { error: updateError } = await supabase.rpc('process_instant_purchase', {
      p_reference: reference,
      p_amount_fiat: normalizedAmount, // Usually represented in USD equivalent via BVNK
      p_payment_method: 'BVNK Crypto'
    });

    if (updateError) {
      throw new Error(`Failed to credit user: ${updateError.message}`);
    }

    return new Response(JSON.stringify({ success: true, message: 'Settled asynchronously' }), { 
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err: any) {
    console.error('Webhook Error:', err);
    return new Response(`Webhook Error: ${err.message}`, { status: 500 });
  }
});
