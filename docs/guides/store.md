# NetReward for stores

Reward shoppers and accept NRT at your checkout.

## Verify your business

Send your business documents once per account type. You need this before your first campaign. Our team checks them, and you get a notification with the decision.

In the app: **Verify** (`/settings/kyc`)

## Add your store service

Each service has its own API key. Our team approves it before it can have a campaign.

In the app: **Add a service** (`/campaigns/create-store-service`)

## Accept NRT payments

1. Copy the API key on the Edit page. Keep it on your server.
2. Your server creates a checkout and sends the customer to the payment page.
3. Save an address under Payment Messages. We tell your server when the customer has paid.
4. Deliver only after that signed message, or after your server checked the payment.

In the app: **Payment API** (`/documentation/payment`)

## Ask for a payment in person

Open Scan to pay, enter the amount and show the code. Hand over the goods when your screen says it is paid.

In the app: **Scan to pay** (`/wallet/scan-to-pay`)

## Sell subscriptions

Customers can pay every week, month or year. They must agree to automatic renewal on the payment page. If they do not, they pay for one period only. We remind them 3 days and 1 day before each payment. If a payment fails we try again once a day, and pause the subscription after 4 failed tries.

In the app: **See subscribers** (`/settings/subscriptions`)

## Launch a campaign

The full budget leaves your wallet when you launch and is kept for the campaign. When you stop it, what nobody earned comes back to you. A fee for a featured place is not returned. Each report is worth its GB × your NRT per GB. By default the member gets 85%, and 15% is set aside as cashback.

In the app: **New campaign** (`/campaigns/create-store`)
