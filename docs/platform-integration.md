# NetReward Platform Integration Guide

This document outlines how service providers (Game developers, SaaS creators, Streaming platforms, Ecommerce) can integrate the NetReward ecosystem to track user bandwidth/usage, reward users with NRT tokens, and allow users to spend their NRT tokens on in-app purchases or subscriptions.

## 1. Single API Key Architecture

NetReward uses a **Single API Key** architecture for both **Data Tracking** and **Payments**.

1. **Obtain your API Key**: Register your game as a Service Provider (SP) on the NetReward Publisher Dashboard.
2. **Select Category**: Set your campaign category (e.g. "Gaming", "SaaS", "Ecommerce") to ensure you benefit from optimized bandwidth tracking rates and targeted rewards.
3. **Copy your API key** from the Edit Service page. Keep it on your server. Usage reports are signed with a separate signing secret.

---

## 2. Report usage

Follow [Usage reporting](usage-reporting.md). For a game, add `gaming_platform` to every report: `steam`, `playstation`, `xbox`, `nintendo_switch`, `oculus_vr`, `android`, `ios` or `web`.

The player must also have added their username for that platform in NetReward (Campaigns → My Accounts). Until then the report is refused with `platform_not_added`; send it again after they do.

---

## 3. Payments and subscriptions

Use the same API key from your server. See [Payments](api-reference.md#payments) and [Messages to your server](api-reference.md#messages-to-your-server).
