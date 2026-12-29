# Multi-Sig Wallet Organization & Security Infrastructure

When setting up backend infrastructure for the **NetReward** cryptocurrency integrations (specifically via BVNK or direct chain deposits), our core engineering team must adhere to strict multi-signature security protocols. Single-signature wallets represent a critical single point of failure and are strictly prohibited for treasury or operational aggregation.

As noted, we already utilize **Squads Protocol** on Solana for the issuance of our native NRT token. The following outlines the organization for the remaining networks.

## Supported Networks & Corresponding Multi-Sig Solutions

When receiving fiat-crypto settled funds from the BVNK gateway, funds MUST be routed to the respective multi-sig address for that network.

### 1. Solana (SOL, SPL Tokens)
- **Protocol:** [Squads Protocol](https://squads.so/)
- **Status:** **ACTIVE (Already setup during NRT Token creation)**
- **Configuration:** 3-of-5 signature requirement.
- **Routing:** All SOL or SPL deposits (e.g., USDC-SPL) settled by the gateway must route directly to the Squads treasury address.

### 2. Ethereum & Binance Smart Chain (ETH, BSC, ERC-20, BEP-20)
- **Protocol:** [Safe (formerly Gnosis Safe)](https://safe.global/)
- **Status:** Required Implementation
- **Configuration:** 
  - Deploy a primary Safe on Ethereum Mainnet.
  - Deploy an identical Safe (same address mapping if possible via deterministic deployment) on Binance Smart Chain.
  - Require a 3-of-5 threshold, distributing signer keys amongst founders and legal/financial compliance officers.

### 3. The Open Network (TON)
- **Protocol:** [Tonkeeper Multi-sig (or native TON multi-sig wallet)](https://tonkeeper.com/)
- **Status:** Required Implementation
- **Configuration:** 
  - Utilize a v4R2 or designated multi-sig smart contract.
  - Require a 2-of-3 or 3-of-5 threshold.
  - Due to the asynchronous nature of TON smart contracts, internal transaction tracking mechanisms must be updated to handle multi-step consensus.

### 4. TRON (TRC-20)
- **Protocol:** Native TRON Multi-Sig Permissions
- **Status:** Required Implementation
- **Configuration:**
  - TRON handles multi-sig differently by assigning weights to private keys within a single account's permission structure.
  - Configure the `active_permission` weights such that it requires at least 3 authorized keys (e.g., weight 1 each, threshold 3).

---

## Operations & Withdrawal Rules

1. **Gateway Settlements:** Set the webhook withdrawal addresses inside the BVNK dashboard exclusively to these verified multi-sig contract addresses.
2. **Key Storage:** Signer keys must be stored in hardware wallets (e.g., Ledger, Trezor) combined with secure physical custody. No hot wallet browser extensions should hold a signer key directly without hardware backing.
3. **No Automatic Signatures:** Do NOT construct backend bots that automatically co-sign transactions to bypass the multi-sig security. All treasury movements back to exchanges or fiat off-ramps must require manual founder approval. 
4. **Asynchronous Delays:** The combination of Chainalysis checks and multi-sig approvals means users might experience delays if large transactions are flagged. This is an intended security friction.
