import { Connection, PublicKey } from '@solana/web3.js';
import { TOKEN_2022_PROGRAM_ID, getMint, getTokenMetadata, getTransferFeeConfig } from '@solana/spl-token';
import { fromRaw } from './solana-types';

export interface ChainToken { mint: string; decimals: number; supply: string; mintRight: string | null; freezeRight: string | null; fee: { percent: number; most: string; right: string | null; collect: string | null } | null; name: string | null; symbol: string | null; uri: string | null; detailsRight: string | null }
const NOBODY = PublicKey.default.toBase58(), text = (k?: PublicKey | null) => { const s = k?.toBase58(); return !s || s === NOBODY ? null : s; };

/** What Solana itself says about the token. */
export async function readToken(connection: Connection, address: string): Promise<ChainToken> {
  let mint: PublicKey;
  try { mint = new PublicKey(address.trim()); } catch { throw new Error('That is not a Solana address.'); }
  const account = await connection.getAccountInfo(mint);
  if (!account) throw new Error('Solana has no token at this address.');
  if (!account.owner.equals(TOKEN_2022_PROGRAM_ID)) throw new Error('This address is not a Token-2022 token, so NetReward cannot pay with it.');
  const [m, d] = await Promise.all([getMint(connection, mint, 'confirmed', TOKEN_2022_PROGRAM_ID), getTokenMetadata(connection, mint, 'confirmed', TOKEN_2022_PROGRAM_ID)]), f = getTransferFeeConfig(m);
  return {
    mint: mint.toBase58(), decimals: m.decimals, supply: fromRaw(m.supply, m.decimals), mintRight: text(m.mintAuthority), freezeRight: text(m.freezeAuthority),
    fee: f && { percent: f.newerTransferFee.transferFeeBasisPoints / 100, most: fromRaw(f.newerTransferFee.maximumFee, m.decimals), right: text(f.transferFeeConfigAuthority), collect: text(f.withdrawWithheldAuthority) },
    name: d?.name || null, symbol: d?.symbol || null, uri: d?.uri || null, detailsRight: text(d?.updateAuthority),
  };
}
