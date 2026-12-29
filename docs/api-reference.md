# NetReward API reference

Three things talk to each other: your server, NetReward, and your customer.

| I want to | Use | Who |
|---|---|---|
| Report usage so that members earn NRT | [Usage reporting](usage-reporting.md) | Services, networks, stores |
| Get paid in NRT, once or every month | [Payments](#payments) | Services, networks, stores |
| Know when I was paid | [Messages to your server](#messages-to-your-server) | Services, networks, stores |

Base address: `https://pmpeyfkbqipfnhokfksl.supabase.co/functions/v1`

There is no separate test environment and no app library to install. Everything is plain HTTPS and JSON.

## Keys

| What | Where | Used for |
|---|---|---|
| API key | Edit Service or Edit Network | Payments, and to name your service in usage reports. Keep it on your server. |
| Signing secret for usage | Same page, Usage Reporting | Signs your usage reports. Shown once. |
| Signing secret for payment messages | Same page, Payment Messages | You check our messages with it. Shown once. |

## Payments

### Create a checkout

`POST /checkout-sessions`, with `Authorization: Bearer YOUR_API_KEY`

```bash
curl -X POST "https://pmpeyfkbqipfnhokfksl.supabase.co/functions/v1/checkout-sessions" \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "amount": 4.99, "currency": "USD", "description": "Premium", "order_id": "12345" }'
```

| Field | | |
|---|---|---|
| `amount` | required | More than 0 |
| `currency` | `USD` | A currency the platform has a rate for, or `NRT`. The amount is turned into NRT when you create the checkout. |
| `description` | | What the customer sees |
| `order_id` | | Your own order number. Comes back as `metadata.order_id`. |
| `metadata` | | An object, 4,000 characters at most |
| `success_url`, `cancel_url` | | Where the customer goes afterwards |
| `is_subscription` | `false` | `true` for a payment that repeats |
| `billing_interval` | `month` | `week`, `month` or `year`. Only for subscriptions. |

Answer:

```json
{
  "id": "7d0f…",
  "checkout_url": "https://netreward.online/pay?session=7d0f…",
  "status": "pending",
  "amount_nrt": 998,
  "expires_at": "2027-01-01T12:30:00Z",
  "merchant_name": "Merchant",
  "qr_payload": "…"
}
```

Send the customer to `checkout_url`. It is valid for 30 minutes. Save `id` and `amount_nrt` with the order.

### Check a payment

`GET /checkout-sessions/{id}`, with the same key. From a server only.

```json
{
  "id": "7d0f…",
  "status": "completed",
  "paid": true,
  "amount_nrt": 998,
  "description": "Premium",
  "metadata": { "order_id": "12345" },
  "transaction_id": "b1a5…",
  "is_subscription": true,
  "billing_interval": "month",
  "subscription_id": "e41c…",
  "created_at": "2027-01-01T12:00:00Z",
  "expires_at": "2027-01-01T12:30:00Z",
  "paid_at": "2027-01-01T12:04:10Z",
  "subscription": {
    "id": "e41c…",
    "status": "active",
    "auto_renew": true,
    "billing_interval": "month",
    "amount_nrt": 998,
    "paid_until": "2027-02-01T12:04:10Z",
    "has_access": true
  }
}
```

`status` is `pending`, `completed` or `expired`. `subscription` is `null` for a single payment.
Deliver only if `paid` is true and `amount_nrt` is what you saved with the order. Anyone can open your success page without paying.

### Errors

| Status | Meaning |
|---|---|
| 400 | An amount, currency, interval or session ID is not accepted. See `error`. |
| 401 | The key is missing, wrong or switched off |
| 404 | This key has no such payment |
| 405 | Use POST or GET |
| 500 | Try again later |

### Subscriptions

1. Create a checkout with `"is_subscription": true` and a `billing_interval`.
2. The customer agrees to automatic renewal on the payment page. Without that they pay for one period, and `auto_renew` is false.
3. NetReward charges the same amount of NRT every period. The customer is reminded 3 days and 1 day before.
4. If a payment fails, the status is `past_due`. We try once a day. After 4 failed tries it is `paused`.

Ask one question to decide if a customer may come in: is `has_access` true? It stays true while a late payment is being tried again, and until the end of a paid period after they cancel.

The price in NRT stays the same for the life of the subscription. To change it, let the customer subscribe again: the new plan replaces the old one for that service.

### Pay button for websites

Your server creates the checkout, so your key and price stay with you:

```html
<script src="https://netreward.online/pay.js"
        data-checkout-endpoint="/create-netreward-checkout"
        data-order-id="12345" defer></script>
```

```js
// Runs on YOUR SERVER (Node 18+, Express). Look the price up yourself. Never take it from the page.
app.post('/create-netreward-checkout', express.json(), async (req, res) => {
  const order = await findOrder(req.body.order_id, req.user);   // your own code
  const answer = await fetch('https://pmpeyfkbqipfnhokfksl.supabase.co/functions/v1/checkout-sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.NRT_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: order.total, currency: 'USD', order_id: order.id, description: order.name }),
  });
  res.status(answer.status).json(await answer.json());
});
```

| Attribute | |
|---|---|
| `data-checkout-endpoint` | Address on your own site that creates the checkout |
| `data-order-id` | Sent to that address as `order_id` |
| `data-attach-to` | CSS selector of your own button to use |
| `data-container` | CSS selector of the element to put our button in |

Older pages have `data-api-key` and `data-amount` in the page. That still works, but every visitor can read the key and change the amount. Move to `data-checkout-endpoint`, then create a new key.

## Messages to your server

Save an `https://` address under Payment Messages on the Edit page.

| Event | When |
|---|---|
| `payment.completed` | A customer paid. Also for every renewal. |
| `subscription.started` | A customer agreed to automatic renewal and paid |
| `subscription.payment_failed` | A renewal failed for the first time. We try once a day and do not repeat this message. |
| `subscription.paused` | 4 tries failed, or the service is closed |
| `subscription.cancelled` | The customer cancelled. They keep access until `paid_until`. |
| `subscription.resumed` | The customer started it again before `paid_until`, so nothing was charged. Later than that you get `payment.completed`. |
| `webhook.test` | You pressed Send test. Nobody has paid. |

```json
{
  "id": "3c1e…",
  "event": "payment.completed",
  "created_at": "2027-01-01T12:04:10Z",
  "data": {
    "session_id": "7d0f…",
    "status": "completed",
    "amount_nrt": 998,
    "description": "Premium",
    "metadata": { "order_id": "12345" },
    "transaction_id": "b1a5…",
    "paid_by": "c9d2…",
    "is_subscription": true,
    "subscription_id": "e41c…",
    "created_at": "2027-01-01T12:00:00Z",
    "paid_at": "2027-01-01T12:04:10Z"
  }
}
```

```json
{
  "id": "77ab…",
  "event": "subscription.cancelled",
  "created_at": "2027-01-20T09:00:00Z",
  "data": {
    "subscription_id": "e41c…",
    "status": "cancelled",
    "amount_nrt": 998,
    "billing_interval": "month",
    "session_id": "7d0f…",
    "customer": "c9d2…",
    "paid_until": "2027-02-01T12:04:10Z",
    "auto_renew": false
  }
}
```

Headers: `x-nrt-event`, `x-nrt-event-id`, `x-nrt-timestamp`, `x-nrt-signature`.
The signature is the hex HMAC-SHA256 of `timestamp + "." + raw body`, with your signing secret. Refuse a message with a wrong signature or a timestamp more than 5 minutes off. A tested example for Node is in the app under **Accept NRT payments**.

- Answer with a 2xx status within 10 seconds. We don't follow redirects.
- If that fails we try again after 1 and 5 minutes, half an hour, and 2, 6, 12 and 24 hours. After 8 tries we stop.
- The same message can arrive twice, with the same `id`. Handle each one once.
