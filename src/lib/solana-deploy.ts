import { ComputeBudgetProgram, Connection, Keypair, PublicKey, SystemProgram, Transaction, type TransactionInstruction } from '@solana/web3.js';
import {
  AuthorityType, ExtensionType, TOKEN_2022_PROGRAM_ID, createAssociatedTokenAccountIdempotentInstruction, createInitializeInterestBearingMintInstruction, createInitializeMetadataPointerInstruction,
  createInitializeMintInstruction, createInitializeTransferFeeConfigInstruction, createMintToInstruction, createSetAuthorityInstruction, getAssociatedTokenAddressSync, getMintLen,
} from '@solana/spl-token';
import { TOKEN_METADATA_DISCRIMINATOR, createInitializeInstruction, createUpdateAuthorityInstruction, pack } from '@solana/spl-token-metadata';
import { MOST_RAW, split, toRaw, type TokenLaunchConfig } from './solana-types';

export type { TokenLaunchConfig } from './solana-types';
type Sign = (tx: Transaction) => Promise<Transaction>;
type Say = (msg: string) => void;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
export const isAddress = (s: string) => { try { return new PublicKey(s.trim()).toBase58() === s.trim(); } catch { return false; } };

/** Everything that is wrong with the plan, in words for the admin. Empty when it can be launched. */
export function launchProblems(c: TokenLaunchConfig): string[] {
  const out: string[] = [], supply = toRaw(c.supply, c.decimals), fee = toRaw(c.maxFee, c.decimals), total = c.buckets.reduce((a, b) => a + (Number(b.percentage) || 0), 0);
  if (!c.name.trim() || c.name.length > 32) out.push('The name needs 1 to 32 letters.');
  if (!/^[A-Za-z0-9]{1,10}$/.test(c.symbol)) out.push('The short name needs 1 to 10 letters or numbers.');
  if (!/^https:\/\/\S+\.\S+/.test(c.uri)) out.push('Publish the token details first, so wallets can show the name and logo.');
  if (!Number.isInteger(c.decimals) || c.decimals < 0 || c.decimals > 9) out.push('Decimals must be 0 to 9.');
  if (!supply || supply <= 0n) out.push('Write how much NRT to make.');
  else if (supply > MOST_RAW) out.push('That is more NRT than Solana can count with these decimals.');
  if (!(c.transferFeeBasisPoints >= 0 && c.transferFeeBasisPoints <= 10000)) out.push('The transfer fee must be 0 to 100%.');
  if (fee === null || fee > MOST_RAW) out.push('The highest fee is not a valid amount.');
  if (!(c.interestBasisPoints >= 0 && c.interestBasisPoints <= 32767)) out.push('The interest is not valid.');
  if (Math.abs(total - 100) > 0.001) out.push(`The parts add up to ${Math.round(total * 100) / 100}%, not 100%.`);
  for (const b of c.buckets) if (!(b.percentage > 0)) out.push(`${b.name || 'A part'} needs a share above 0%.`); else if (!isAddress(b.address)) out.push(`${b.name || 'A part'} needs a valid Solana address.`);
  if (c.owner && !isAddress(c.owner)) out.push('The address of the owner wallet is not valid.');
  return out;
}

// ── The instructions, apart from sending them, so they can be tried without a launch ──
const extensions = (c: TokenLaunchConfig) => [ExtensionType.TransferFeeConfig, ExtensionType.MetadataPointer, ...(c.interestBasisPoints > 0 ? [ExtensionType.InterestBearingConfig] : [])];
const details = (c: TokenLaunchConfig, payer: PublicKey, mint: PublicKey) => ({ updateAuthority: payer, mint, name: c.name, symbol: c.symbol, uri: c.uri, additionalMetadata: [] as [string, string][] });
export const mintSize = (c: TokenLaunchConfig) => getMintLen(extensions(c));
/** With the name, symbol and link: 4 bytes of header, then a marker, then the text. */
export const fullSize = (c: TokenLaunchConfig, payer: PublicKey, mint: PublicKey) => mintSize(c) + 4 + TOKEN_METADATA_DISCRIMINATOR.length + pack(details(c, payer, mint)).length;

export function createMint(c: TokenLaunchConfig, payer: PublicKey, mint: PublicKey, lamports: number): TransactionInstruction[] {
  return [
    SystemProgram.createAccount({ fromPubkey: payer, newAccountPubkey: mint, space: mintSize(c), lamports, programId: TOKEN_2022_PROGRAM_ID }),
    createInitializeTransferFeeConfigInstruction(mint, payer, payer, c.transferFeeBasisPoints, toRaw(c.maxFee, c.decimals)!, TOKEN_2022_PROGRAM_ID),
    createInitializeMetadataPointerInstruction(mint, payer, mint, TOKEN_2022_PROGRAM_ID),
    ...(c.interestBasisPoints > 0 ? [createInitializeInterestBearingMintInstruction(mint, payer, c.interestBasisPoints, TOKEN_2022_PROGRAM_ID)] : []),
    createInitializeMintInstruction(mint, c.decimals, payer, payer, TOKEN_2022_PROGRAM_ID), // must come after the extensions
  ];
}
export function writeDetails(c: TokenLaunchConfig, payer: PublicKey, mint: PublicKey, rent: number): TransactionInstruction[] {
  return [
    ...(rent > 0 ? [SystemProgram.transfer({ fromPubkey: payer, toPubkey: mint, lamports: rent })] : []),
    createInitializeInstruction({ programId: TOKEN_2022_PROGRAM_ID, metadata: mint, updateAuthority: payer, mint, mintAuthority: payer, name: c.name, symbol: c.symbol, uri: c.uri }),
  ];
}
export function giveSupply(c: TokenLaunchConfig, payer: PublicKey, mint: PublicKey): TransactionInstruction[] {
  const parts = split(toRaw(c.supply, c.decimals)!, c.buckets.map(b => b.percentage));
  return c.buckets.flatMap((b, i) => {
    // `true`: the vault of a multi-signature wallet such as Squads is a program address, and it may own tokens too.
    const to = new PublicKey(b.address), account = getAssociatedTokenAddressSync(mint, to, true, TOKEN_2022_PROGRAM_ID);
    return [createAssociatedTokenAccountIdempotentInstruction(payer, account, to, mint, TOKEN_2022_PROGRAM_ID), createMintToInstruction(mint, account, payer, parts[i], [], TOKEN_2022_PROGRAM_ID)];
  });
}
/** Every right over the token, not only making new NRT. Cannot be taken back by the launching wallet. */
export function handOver(c: TokenLaunchConfig, payer: PublicKey, mint: PublicKey): TransactionInstruction[] {
  if (!c.owner) return [];
  const to = new PublicKey(c.owner), rights = [AuthorityType.FreezeAccount, AuthorityType.TransferFeeConfig, AuthorityType.WithheldWithdraw, AuthorityType.MetadataPointer, ...(c.interestBasisPoints > 0 ? [AuthorityType.InterestRate] : []), AuthorityType.MintTokens];
  return [createUpdateAuthorityInstruction({ programId: TOKEN_2022_PROGRAM_ID, metadata: mint, oldAuthority: payer, newAuthority: to }), ...rights.map(r => createSetAuthorityInstruction(mint, payer, r, to, [], TOKEN_2022_PROGRAM_ID))];
}

async function confirm(connection: Connection, signature: string, lastBlock: number, say: Say, label: string) {
  for (let i = 1; ; i++) {
    await wait(2000);
    let value = null, height = 0;
    try { [value, height] = await Promise.all([connection.getSignatureStatus(signature, { searchTransactionHistory: true }).then(r => r.value), connection.getBlockHeight('confirmed')]); } catch { if (i > 90) throw new Error(`Solana gives no answer about "${label}". Look up ${signature} before you try again.`); continue; }
    if (value?.err) throw new Error(`"${label}" failed on Solana: ${JSON.stringify(value.err)}`);
    if (value?.confirmationStatus === 'confirmed' || value?.confirmationStatus === 'finalized') return;
    if (height > lastBlock + 20) throw new Error(`"${label}" was not accepted in time. Look up ${signature} before you try again.`);
    if (i % 5 === 0) say(`Waiting for Solana: ${label}`);
  }
}
/** Asks the wallet to sign, sends, and waits until Solana has it. */
export async function send(connection: Connection, steps: TransactionInstruction[], payer: PublicKey, sign: Sign, say: Say, label: string, extra: Keypair[] = []) {
  const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 300_000 }), ...steps), block = await connection.getLatestBlockhash('confirmed');
  tx.recentBlockhash = block.blockhash; tx.feePayer = payer;
  if (extra.length) tx.partialSign(...extra);
  say(`Sign in your wallet: ${label}`);
  const signed = await sign(tx), signature = await connection.sendRawTransaction(signed.serialize(), { skipPreflight: true, maxRetries: 5 });
  say(`Sent: ${label}`);
  await confirm(connection, signature, block.lastValidBlockHeight, say, label);
  say(`Done: ${label}`);
  return signature;
}

/** Makes the token in three or four signed steps. `made` is called as soon as the token exists, so its address is never lost. */
export async function deployNRT(connection: Connection, payer: PublicKey, sign: Sign, c: TokenLaunchConfig, say: Say, made: (mint: string) => Promise<void> | void) {
  const wrong = launchProblems(c);
  if (wrong.length) throw new Error(wrong[0]);
  const key = Keypair.generate(), mint = key.publicKey;
  const [rent, full] = await Promise.all([connection.getMinimumBalanceForRentExemption(mintSize(c)), connection.getMinimumBalanceForRentExemption(fullSize(c, payer, mint))]);
  await send(connection, createMint(c, payer, mint, rent), payer, sign, say, 'make the token', [key]);
  await made(mint.toBase58());
  await send(connection, writeDetails(c, payer, mint, full - rent), payer, sign, say, 'write name and logo');
  await send(connection, giveSupply(c, payer, mint), payer, sign, say, 'make and share out the NRT');
  if (c.owner) await send(connection, handOver(c, payer, mint), payer, sign, say, 'hand the rights to the owner wallet');
  return mint.toBase58();
}
