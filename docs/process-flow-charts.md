# NetReward — Process Flow Charts & Visual Diagrams

**Visual Companion to the Operations & Revenue Playbook**

*Version 1.0 — June 2026*

---

## 1. Master Revenue Ecosystem Flow

```mermaid
graph TB
    subgraph "REVENUE INPUTS"
        SP["Service Providers<br/>Campaign Deposits"]
        Users["Users<br/>Deposits & Trades"]
        Merchants["Merchants<br/>Checkout Volume"]
        Investors["Investors<br/>Seed Capital"]
    end

    subgraph "FEE COLLECTION ENGINE"
        CF["Campaign Fees<br/>2-5%"]
        DF["Deposit Fees<br/>0-2%"]
        WF["Withdrawal Fees<br/>1-3%"]
        PF["P2P Fees<br/>0.5% x2"]
        SF["Scan2Pay Fees<br/>1.5%"]
        EF["Exchange Fees<br/>0.3-1%"]
        GF["Gas Fee Margin<br/>~0.001 SOL"]
    end

    subgraph "REVENUE ALLOCATION"
        RP["Revenue Pool<br/>100% of Fees"]
        BB["80% Buy-Back<br/>& Liquidity"]
        OM["15% Operations<br/>& Marketing"]
        RV["5% Reserve<br/>& Emergency"]
    end

    subgraph "TOKEN VALUE ENGINE"
        DEX["DEX Liquidity<br/>Raydium/Orca"]
        BUY["Open Market<br/>Buy-Backs"]
        BURN["Fee Burns<br/>Supply Reduction"]
        NHS["NHS Score<br/>Increases"]
        PRICE["NRT Price<br/>Appreciates"]
    end

    SP --> CF
    Users --> DF
    Users --> WF
    Users --> PF
    Merchants --> SF
    Users --> EF
    Users --> GF

    CF --> RP
    DF --> RP
    WF --> RP
    PF --> RP
    SF --> RP
    EF --> RP
    GF --> RP

    RP --> BB
    RP --> OM
    RP --> RV

    BB --> DEX
    BB --> BUY
    BB --> BURN

    DEX --> NHS
    BUY --> NHS
    BURN --> NHS
    NHS --> PRICE

    style SP fill:#6366f1,color:#fff
    style Users fill:#10b981,color:#fff
    style Merchants fill:#f59e0b,color:#fff
    style Investors fill:#ec4899,color:#fff
    style RP fill:#7c3aed,color:#fff
    style PRICE fill:#14F195,color:#000
```

---

## 2. Off-Chain Revenue → Token Appreciation Loop

```mermaid
graph LR
    subgraph "COLLECT"
        A1["Campaign Fees"]
        A2["Withdrawal Fees"]
        A3["P2P Fees"]
        A4["Checkout Fees"]
        A5["Deposit Fees"]
    end

    subgraph "ALLOCATE"
        B1["80%<br/>Token Value"]
        B2["20%<br/>Operations"]
    end

    subgraph "EXECUTE"
        C1["40%<br/>DEX Liquidity"]
        C2["25%<br/>Market Buy"]
        C3["15%<br/>Treasury"]
    end

    subgraph "RESULT"
        D1["Price ↑"]
        D2["Liquidity ↑"]
        D3["Confidence ↑"]
    end

    A1 --> B1
    A2 --> B1
    A3 --> B1
    A4 --> B1
    A5 --> B1

    A1 --> B2
    A2 --> B2

    B1 --> C1
    B1 --> C2
    B1 --> C3

    C1 --> D2
    C2 --> D1
    C3 --> D3

    D1 --> E["More Users"]
    D2 --> E
    D3 --> E
    E --> F["More Revenue"]
    F --> A1

    style B1 fill:#10b981,color:#fff
    style B2 fill:#6366f1,color:#fff
    style D1 fill:#14F195,color:#000
    style E fill:#f59e0b,color:#fff
```

---

## 3. User Data → NRT Reward Pipeline

```mermaid
sequenceDiagram
    participant User as User Device
    participant SDK as Tracker SDK
    participant Edge as Edge Function
    participant Redis as Redis Cache
    participant RE as Reward Engine
    participant Wallet as User Wallet
    participant SP as SP Wallet
    participant ISP as ISP Wallet

    User->>SDK: Uses internet normally
    SDK->>SDK: Measures bytes up/down
    SDK->>Edge: HMAC-signed telemetry event
    
    Edge->>Edge: 1. Verify HMAC signature
    Edge->>Redis: 2. Check session dedup
    Redis-->>Edge: Not duplicate ✓
    Edge->>Edge: 3. Volume anomaly check
    Edge->>Edge: 4. Speed anomaly check
    Edge->>Edge: 5. Campaign budget check
    
    Edge->>RE: Validated telemetry
    RE->>RE: Calculate NRT reward
    Note over RE: NRT = (bytes/1GB) × base_rate × NHS × campaign_bonus

    RE->>Wallet: 85% NRT credited
    RE->>SP: 10% NRT credited
    RE->>ISP: 5% NRT credited

    Note over Wallet,ISP: All credits are atomic, off-chain ledger entries
```

---

## 4. SP Campaign Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Registration: SP signs up
    Registration --> KYC: Business docs submitted
    KYC --> Verified: Admin approves
    KYC --> Rejected: Admin rejects
    Rejected --> KYC: Resubmit

    Verified --> ServiceCreation: Register app/service
    ServiceCreation --> SDKIntegration: Integrate tracker SDK
    SDKIntegration --> CampaignCreation: Define budget & targets

    CampaignCreation --> Funding: Deposit NRT to escrow
    Funding --> Live: Campaign goes live
    
    Live --> Active: Users join & earn
    Active --> BudgetLow: Budget < 10%
    BudgetLow --> Refunded: SP stops campaign
    BudgetLow --> Funded: SP tops up budget
    Funded --> Active
    Active --> Completed: Budget exhausted
    Completed --> CampaignCreation: Create new campaign
    Refunded --> [*]
```

---

## 5. P2P Trade Flow

```mermaid
sequenceDiagram
    participant Seller
    participant Platform as NetReward P2P
    participant Escrow as NRT Escrow
    participant Buyer
    participant Dispute as Dispute Center

    Seller->>Platform: Create sell offer (price, amount, methods)
    Platform->>Platform: Validate offer within ±15% of platform rate
    
    Buyer->>Platform: Browse offers → select one
    Buyer->>Platform: Initiate trade
    Platform->>Escrow: Lock seller's NRT in escrow
    Platform->>Buyer: Start 15-min payment timer
    
    Buyer->>Seller: Send fiat via selected method
    Buyer->>Platform: Upload payment proof

    alt Seller confirms payment
        Seller->>Platform: Confirm payment received
        Platform->>Escrow: Release NRT to buyer
        Escrow->>Buyer: NRT credited (minus 0.5% fee)
        Platform->>Platform: 0.5% fee from each party
        Buyer->>Seller: Rate trade ⭐
        Seller->>Buyer: Rate trade ⭐
    else Seller disputes
        Seller->>Dispute: Open dispute
        Dispute->>Dispute: Review evidence + chat
        Dispute->>Platform: Admin decision
        Platform->>Escrow: Release per decision
    else Timer expires
        Platform->>Escrow: Auto-release back to seller
        Platform->>Buyer: Trade cancelled
    end
```

---

## 6. Treasury Management Flow

```mermaid
graph TB
    subgraph "FIAT INFLOW"
        Deposits["User Deposits<br/>(OPay, Paystack, Stripe)"]
        Fees["Platform Fees<br/>(All fee types)"]
        InvFunds["Investor Funds<br/>(SAFT agreements)"]
    end

    subgraph "COUNTRY OPERATING ACCOUNTS"
        NG["🇳🇬 Nigeria<br/>GTBank (NGN)"]
        GH["🇬🇭 Ghana<br/>Local Bank (GHS)"]
        KE["🇰🇪 Kenya<br/>Local Bank (KES)"]
        US["🇺🇸 USA<br/>Mercury (USD)"]
    end

    subgraph "ALLOCATION"
        Tax["Tax Reserve<br/>(Per Country Rates)"]
        Ops["Operations<br/>(5% of revenue)"]
        Mkt["Marketing<br/>(12% of revenue)"]
        BB["Buy-Back Pool<br/>(80% of revenue)"]
    end

    subgraph "ON-CHAIN TREASURY"
        Multi["Multi-Sig Vault<br/>3-of-5 Squads"]
        LP["DEX Liquidity<br/>Raydium NRT/USDC"]
        Reserve["USDC Reserve<br/>Backing Supply"]
        SOL["SOL Gas Fund<br/>Operations"]
    end

    subgraph "FIAT OUTFLOW"
        WD["User Withdrawals<br/>(NRT → Fiat)"]
        Pay["Vendor Payments<br/>(APIs, hosting)"]
        TaxPay["Tax Remittance<br/>(Quarterly)"]
    end

    Deposits --> NG
    Deposits --> GH
    Deposits --> KE
    Deposits --> US
    Fees --> NG
    InvFunds --> US

    NG --> Tax
    NG --> Ops
    NG --> Mkt
    NG --> BB

    BB --> Multi
    Multi --> LP
    Multi --> Reserve
    Multi --> SOL

    NG --> WD
    US --> Pay
    Tax --> TaxPay

    style Multi fill:#7c3aed,color:#fff
    style LP fill:#14F195,color:#000
    style Tax fill:#ef4444,color:#fff
```

---

## 7. User Buy/Sell/Withdraw Flow

```mermaid
graph TB
    subgraph "BUY NRT"
        B1["Instant Purchase<br/>(Platform Rate)"]
        B2["P2P Marketplace<br/>(Market Rate)"]
        B3["DEX Swap<br/>(On-Chain Rate)"]
    end

    subgraph "EARN NRT"
        E1["Data Rewards<br/>(85% of campaign)"]
        E2["Referral Bonus<br/>(5-20 NRT)"]
        E3["SP/ISP Cashback<br/>(10% / 5%)"]
    end

    subgraph "USER WALLET"
        W["NRT Balance<br/>Platform Wallet"]
    end

    subgraph "SPEND NRT"
        S1["Scan2Pay<br/>Merchant QR"]
        S2["Subscriptions<br/>Auto-Pay"]
        S3["P2P Sell<br/>To Other Users"]
        S4["Withdraw<br/>NRT → Fiat"]
        S5["On-Chain Transfer<br/>To Solana Wallet"]
    end

    subgraph "FIAT SETTLEMENT"
        F1["Bank Account<br/>(Direct Transfer)"]
        F2["Mobile Money<br/>(OPay, M-Pesa)"]
        F3["Card Refund<br/>(If Applicable)"]
    end

    B1 --> W
    B2 --> W
    B3 --> W
    E1 --> W
    E2 --> W
    E3 --> W

    W --> S1
    W --> S2
    W --> S3
    W --> S4
    W --> S5

    S4 --> F1
    S4 --> F2
    S4 --> F3

    style W fill:#6366f1,color:#fff
    style S4 fill:#10b981,color:#fff
```

---

## 8. KYC Verification Flow

```mermaid
stateDiagram-v2
    [*] --> Unverified: User registers
    
    Unverified --> LivenessCheck: Start verification
    LivenessCheck --> TurnHead: Step 1
    TurnHead --> OpenMouth: Step 2
    OpenMouth --> RotateHead: Step 3
    RotateHead --> SelfieCapture: Capture selfie

    SelfieCapture --> DocumentUpload: Liveness passed
    
    state DocumentUpload {
        GovernmentID --> BusinessDocs: If SP/ISP/Store
        GovernmentID --> Ready: If User role
        BusinessDocs --> ISPLicense: If ISP
        BusinessDocs --> StorePlatformProof: If Store
        ISPLicense --> Ready
        StorePlatformProof --> Ready
    }

    Ready --> Submitted: Submit for review
    Submitted --> Pending: In admin queue
    
    Pending --> Verified: Admin approves ✅
    Pending --> Rejected: Admin rejects ❌
    
    Rejected --> LivenessCheck: Resubmit
    Verified --> [*]: Full access granted
```

---

## 9. Merchant Checkout Settlement

```mermaid
sequenceDiagram
    participant Customer
    participant App as NetReward App
    participant Backend as Supabase Backend
    participant Merchant as Merchant Wallet
    participant Webhook as Merchant Webhook

    Customer->>App: Scan merchant QR code
    App->>App: Display payment amount
    Customer->>App: Confirm payment (PIN/biometric)
    
    App->>Backend: Submit payment request
    Backend->>Backend: Validate: balance ≥ amount
    Backend->>Backend: Deduct NRT from customer
    Backend->>Backend: Calculate fee (1.5%)
    Backend->>Merchant: Credit NRT (amount - 1.5%)
    Backend->>Backend: Log fee to revenue pool
    
    Backend-->>App: Payment success ✅
    Backend-->>Webhook: payment.received event
    
    Note over Merchant: Merchant options:
    Note over Merchant: 1. Hold NRT (value ↑)
    Note over Merchant: 2. Auto-convert to fiat
    Note over Merchant: 3. Spend on services
    
    alt Auto-settlement enabled
        Backend->>Backend: Daily batch conversion
        Backend->>Merchant: Fiat deposited to bank
        Backend-->>Webhook: settlement.completed event
    end
```

---

## 10. Investor Lifecycle Flow

```mermaid
graph LR
    subgraph "ENTRY"
        A["Investor Contact"]
        B["Pitch Deck Review"]
        C["KYC + Proof of Funds"]
        D["SAFT Agreement"]
        E["Fiat Deposit"]
    end

    subgraph "ALLOCATION"
        F["2x NRT Value<br/>$10K → $20K NRT"]
        G["Vesting Schedule<br/>6mo cliff + 24mo"]
    end

    subgraph "HOLDING PERIOD"
        H["Monthly Reports"]
        I["NHS Price Growth"]
        J["Quarterly Proof<br/>of Reserves"]
    end

    subgraph "EXIT OPTIONS"
        K["P2P Marketplace"]
        L["DEX Sale<br/>Raydium/Orca"]
        M["CEX Sale<br/>Post-Listing"]
        N["Fiat Withdrawal<br/>Via Gateway"]
    end

    A --> B --> C --> D --> E --> F --> G
    G --> H --> I --> J
    J --> K
    J --> L
    J --> M
    J --> N

    style F fill:#10b981,color:#fff
    style I fill:#14F195,color:#000
```

---

## 11. Government Tax Revenue Collection

```mermaid
graph TB
    subgraph "TAXABLE EVENTS"
        T1["NRT → Fiat<br/>Withdrawal"]
        T2["P2P Trades<br/>Fiat Exchange"]
        T3["Merchant<br/>Checkout"]
        T4["SP/ISP<br/>NRT Income"]
        T5["Capital Gains<br/>on NRT Holdings"]
    end

    subgraph "TAX ENGINE"
        TR["country_tax_rates<br/>table lookup"]
        TC["Tax Calculation<br/>gross × rate"]
        TD["tax_deductions<br/>ledger entry"]
    end

    subgraph "TAX SETTLEMENT"
        TA["Tax Reserve<br/>Account"]
        TF["Quarterly<br/>Filing"]
        TG["Government<br/>Treasury"]
    end

    T1 --> TR
    T2 --> TR
    T3 --> TR
    T4 --> TR
    T5 --> TR

    TR --> TC --> TD --> TA --> TF --> TG

    style TG fill:#ef4444,color:#fff
    style TR fill:#6366f1,color:#fff
```

---

## 12. Global Scaling Timeline

```mermaid
gantt
    title NetReward Global Expansion Roadmap
    dateFormat  YYYY-MM
    axisFormat  %b %Y

    section Phase 1 - Nigeria
    SEC VASP Registration       :done, p1a, 2026-07, 2026-09
    OPay Integration Live       :done, p1b, 2026-07, 2026-08
    10K Users Milestone         :active, p1c, 2026-09, 2026-12
    10 SP Integrations          :p1d, 2026-09, 2026-12
    5 ISP Partnerships          :p1e, 2026-10, 2027-01

    section Phase 2 - Pan-Africa
    Ghana Entry (Paystack+MTN)  :p2a, 2027-01, 2027-03
    Kenya Entry (M-Pesa+Safaricom) :p2b, 2027-01, 2027-03
    South Africa Entry          :p2c, 2027-03, 2027-05
    50K Users Across 4 Countries:p2d, 2027-03, 2027-06

    section Phase 3 - Expansion
    UAE Entry (VARA License)    :p3a, 2027-06, 2027-09
    India Entry                 :p3b, 2027-06, 2027-09
    SE Asia Entry               :p3c, 2027-09, 2027-12
    200K Users Milestone        :p3d, 2027-09, 2028-01

    section Phase 4 - Global
    USA (MSB/MTL)               :p4a, 2028-01, 2028-06
    UK (FCA Registration)       :p4b, 2028-01, 2028-06
    EU Markets                  :p4c, 2028-03, 2028-09
    1M Users Global             :p4d, 2028-06, 2028-12

    section Token Milestones
    DEX Launch (Raydium)        :milestone, m1, 2026-09, 0d
    Tier 3 CEX (MEXC)           :milestone, m2, 2026-12, 0d
    Tier 2 CEX (KuCoin)         :milestone, m3, 2027-06, 0d
    Tier 1 CEX (Binance)        :milestone, m4, 2028-06, 0d
```

---

## 13. Payment Gateway Routing Decision Tree

```mermaid
graph TB
    Start["User Initiates Payment"]
    
    Start --> Country{"User Country?"}
    
    Country -->|Nigeria| NG{"Payment Type?"}
    NG -->|Mobile Money| OPay["OPay<br/>1.5% fee"]
    NG -->|Bank Transfer| PS1["Paystack<br/>1.5% + ₦100"]
    NG -->|Card| PS2["Paystack<br/>1.5% + ₦100"]
    
    Country -->|Ghana| GH["Flutterwave<br/>or Paystack"]
    Country -->|Kenya| KE["M-Pesa<br/>via Flutterwave"]
    Country -->|South Africa| ZA["Paystack<br/>or Flutterwave"]
    
    Country -->|USA/UK/EU| Intl["Stripe<br/>2.9% + $0.30"]
    Country -->|Other| Global["Rapyd<br/>Variable"]
    
    Country -->|Crypto| Crypto["Solana DEX<br/>~$0.00025 gas"]

    style Start fill:#6366f1,color:#fff
    style OPay fill:#1FC44D,color:#fff
    style Intl fill:#635BFF,color:#fff
    style Crypto fill:#14F195,color:#000
```

---

## 14. $150K Allocation Breakdown

```mermaid
pie title $150,000 Seed Capital Allocation
    "Liquidity Pool ($50K)" : 33
    "Marketing ($35K)" : 23
    "Infrastructure ($30K)" : 20
    "Treasury/Payout ($15K)" : 10
    "Legal/Compliance ($12K)" : 8
    "Working Capital ($8K)" : 5
```

---

## 15. NRT Value Flywheel

```mermaid
graph TB
    A["More SPs<br/>Create Campaigns"] --> B["More NRT<br/>Purchased"]
    B --> C["Price Pressure ↑"]
    C --> D["NRT Value<br/>Increases"]
    D --> E["More Users<br/>Attracted"]
    E --> F["More Data<br/>Consumed"]
    F --> G["More Fees<br/>Generated"]
    G --> H["80% Buy-Back<br/>Executed"]
    H --> C
    F --> A
    E --> I["More P2P<br/>Trading"]
    I --> G

    style D fill:#14F195,color:#000,stroke:#14F195
    style H fill:#10b981,color:#fff
    style A fill:#6366f1,color:#fff
```

---

*These diagrams are designed to be rendered in any Markdown viewer that supports Mermaid syntax (GitHub, GitLab, Notion, Obsidian, VS Code with Mermaid extension).*

*© 2026 NetReward Technologies. All rights reserved.*
