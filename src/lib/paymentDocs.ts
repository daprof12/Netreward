// How a shop takes NRT payments, shown by the web app and the phone app.
// Describes supabase/functions/checkout-sessions and dispatch-merchant-webhook. Change them together.
// In texts, `…` is code and **…** is bold.
export type DocPart = { text: string } | { code: string } | { warning: string } | { list: string[] };

// The receiver below was tested as written.
const RECEIVER = `// Runs on YOUR SERVER (Node 18+, Express). Keep NRT_WEBHOOK_SECRET out of web pages and apps.
import express from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';

const app = express();

// The signature covers the exact text that was sent, so read the body as text, not as JSON.
app.post('/netreward', express.text({ type: '*/*', limit: '1mb' }), async (req, res) => {
  const time = req.get('x-nrt-timestamp') || '';
  const given = Buffer.from(req.get('x-nrt-signature') || '');
  const expected = Buffer.from(createHmac('sha256', process.env.NRT_WEBHOOK_SECRET)
    .update(time + '.' + req.body).digest('hex'));

  const fresh = Math.abs(Date.now() / 1000 - Number(time)) < 300;  // 5 minutes
  if (!fresh || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return res.sendStatus(401);
  }

  const message = JSON.parse(req.body);
  if (message.event === 'payment.completed') {
    // Your own code. It must do nothing if this session_id was handled before.
    await markOrderPaid(message.data.session_id, message.data.amount_nrt);
  }
  res.sendStatus(200);
});`;

export const paymentDocs = (endpoint: string): { title: string; parts: DocPart[] }[] => [
  { title: "1. Your key", parts: [
    { text: "Use the API key of your service or network. You find it on the Edit page of that service or network. Call from your server only: never put the key in a web page or an app." },
  ] },
  { title: "2. Ask for a payment", parts: [
    { code: `curl -X POST "${endpoint}" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "amount": 4.99,
    "currency": "USD",
    "description": "Order 12345",
    "metadata": { "order_id": "12345" },
    "success_url": "https://your-site.com/thanks",
    "cancel_url": "https://your-site.com/cart"
  }'` },
    { text: "The amount is converted to NRT at the current platform price. Use `\"currency\": \"NRT\"` to name the amount in NRT." },
  ] },
  { title: "3. Send your customer to the payment page", parts: [
    { code: `{
  "id": "7d0f…",
  "checkout_url": "https://netreward.online/pay?session=7d0f…",
  "status": "pending",
  "amount_nrt": 998,
  "expires_at": "2027-01-01T12:30:00Z",
  "merchant_name": "Your name",
  "qr_payload": "…"
}` },
    { text: "Open `checkout_url`, or show `qr_payload` as a QR code to scan in the app. The request is valid for 30 minutes. Save the `id` and the `amount_nrt` with the order." },
  ] },
  { title: "4. Check that you were paid", parts: [
    { warning: "Anyone can open your success page without paying. Deliver only after your server got a signed message (step 5) or checked the payment here." },
    { code: `curl "${endpoint}/SESSION_ID" \\
  -H "Authorization: Bearer YOUR_API_KEY"` },
    { code: `{
  "id": "7d0f…",
  "status": "completed",
  "paid": true,
  "amount_nrt": 998,
  "description": "Order 12345",
  "metadata": { "order_id": "12345" },
  "transaction_id": "b1a5…",
  "is_subscription": false,
  "created_at": "2027-01-01T12:00:00Z",
  "expires_at": "2027-01-01T12:30:00Z",
  "paid_at": "2027-01-01T12:04:10Z"
}` },
    { text: "Deliver only if `paid` is true and `amount_nrt` is the amount you saved with the order. The status is `pending`, `completed` or `expired`. A key reads the payments of its own service or network, and the ones you started in the app." },
  ] },
  { title: "5. Get a message when you are paid", parts: [
    { text: "Open Edit Service or Edit Network and save an address under Payment Messages. It must be public and start with https://. Copy the signing secret: it is shown once. We then send this to your address after each payment:" },
    { code: `POST /netreward
Content-Type: application/json
x-nrt-event: payment.completed
x-nrt-event-id: 3c1e…
x-nrt-timestamp: 1798804800
x-nrt-signature: 9f2a…      HMAC-SHA256 of timestamp + "." + body, in hex

{
  "id": "3c1e…",
  "event": "payment.completed",
  "created_at": "2027-01-01T12:04:10Z",
  "data": {
    "session_id": "7d0f…",
    "status": "completed",
    "amount_nrt": 998,
    "description": "Order 12345",
    "metadata": { "order_id": "12345" },
    "transaction_id": "b1a5…",
    "paid_by": "c9d2…",
    "is_subscription": false,
    "created_at": "2027-01-01T12:00:00Z",
    "paid_at": "2027-01-01T12:04:10Z"
  }
}` },
    { code: RECEIVER },
    { list: [
      "Answer with a 2xx status within 10 seconds. We don't follow redirects.",
      "If that fails we try again after 1 and 5 minutes, half an hour, and 2, 6, 12 and 24 hours. After 8 tries we stop, so use the check in step 4 for anything you miss.",
      "The same message can arrive twice, for example when your answer gets lost. It then has the same `id`. Handle each payment once.",
      "Payments you ask for in the NetReward app, with no API key, go to every address you saved.",
      "**Send test** on the Edit page sends the event `webhook.test`. Nobody has paid for it. The page also lists the last 20 messages and what your server answered.",
    ] },
  ] },
  { title: "6. Subscriptions", parts: [
    { text: "Add these to the request in step 2. The interval is `week`, `month` or `year`." },
    { code: `"is_subscription": true,
"billing_interval": "month"` },
    { text: "Your customer agrees to automatic renewal on the payment page. Without that they pay for one period only. The check in step 4 then also has:" },
    { code: `"subscription": {
  "id": "e41c…",
  "status": "active",
  "auto_renew": true,
  "billing_interval": "month",
  "amount_nrt": 998,
  "paid_until": "2027-02-01T12:04:10Z",
  "has_access": true
}` },
    { text: "Let the customer in while `has_access` is true. It stays true while we try a late payment again, and until the end of the paid period after they cancel. We try once a day and pause after 4 failed tries." },
    { list: [
      "`payment.completed` comes for every renewal, with the same `subscription_id`.",
      "`subscription.started`, `.payment_failed`, `.paused`, `.cancelled` and `.resumed` tell you about changes. Their data holds `subscription_id`, `status`, `paid_until` and `auto_renew`.",
    ] },
  ] },
  { title: "7. A ready-made button", parts: [
    { code: `<script src="https://netreward.online/pay.js"
        data-checkout-endpoint="/create-netreward-checkout"
        data-order-id="12345" defer></script>` },
    { text: "The button sends `order_id` to that address on your own server. Look up the price there, do step 2, and answer with the JSON you got. Your key and price then never reach the page." },
  ] },
  { title: "Errors", parts: [
    { text: "**401** the key is missing, wrong or switched off. **400** the amount, currency or session ID is not accepted. **404** this key has no such payment. **500** try again later." },
  ] },
];
