// The guides people read in the app. docs/guides/*.md is made from this file: node scripts/build-guides.mjs
export interface GuideSection { title: string; steps?: string[]; text?: string; to?: string; button?: string }
export interface Guide { id: 'user' | 'sp' | 'isp' | 'store' | 'influencer' | 'admin'; name: string; intro: string; sections: GuideSection[] }

const subscriptions: GuideSection = {
  title: 'Sell subscriptions',
  text: 'Customers can pay every week, month or year. They must agree to automatic renewal on the payment page. If they do not, they pay for one period only. We remind them 3 days and 1 day before each payment. If a payment fails we try again once a day, and pause the subscription after 4 failed tries.',
  to: '/settings/subscriptions', button: 'See subscribers',
};
const payments: GuideSection = {
  title: 'Accept NRT payments',
  steps: ['Copy the API key on the Edit page. Keep it on your server.', 'Your server creates a checkout and sends the customer to the payment page.', 'Save an address under Payment Messages. We tell your server when the customer has paid.', 'Deliver only after that signed message, or after your server checked the payment.'],
  to: '/documentation/payment', button: 'Payment API',
};
const verify: GuideSection = {
  title: 'Verify your business',
  text: 'Send your business documents once per account type. You need this before your first campaign. Our team checks them, and you get a notification with the decision.',
  to: '/settings/kyc', button: 'Verify',
};
const budget = 'The full budget leaves your wallet when you launch and is kept for the campaign. When you stop it, what nobody earned comes back to you. A fee for a featured place is not returned.';
const worth = 'Each report is worth its GB × your NRT per GB. By default the member gets 85%, and 15% is set aside as cashback.';

export const guides: Guide[] = [
  {
    id: 'user', name: 'Members', intro: 'Earn NRT for services, games and internet you already use.',
    sections: [
      { title: 'Start earning', steps: ['Open Campaigns and join one from a provider you use.', 'Press Get code on the campaign. Sign in at the provider and enter the code there. It works once, for 10 minutes.', 'Use the service as you always do. The provider reports your use and your NRT grows by itself.', 'Press Claim on the Home page to move what you earned to your wallet. If your country has a tax rate, the tax is taken off first.'], to: '/campaigns', button: 'Find a campaign' },
      { title: 'What counts', text: 'Playing, watching, browsing and working count. Installs, updates, uploads and backups are recorded but do not earn, because they use a lot of data without you using the service. Each kind of service also has a daily limit. Use above it is not paid.' },
      { title: 'Games', text: 'Add your player ID for each platform you play on before you join a game campaign. One player ID can belong to one NetReward account only.', to: '/settings/my-accounts', button: 'My game accounts' },
      { title: 'Pay with NRT', steps: ['Scan the code in the shop, or press Pay with NetReward on a website.', 'Check the name and the amount.', 'Confirm. A payment cannot be undone, so ask the shop if you need a refund.'], to: '/wallet/scan-to-pay', button: 'Scan to pay' },
      { title: 'Subscriptions', text: 'A subscription renews only if you agreed to it. We remind you 3 days and 1 day before. Cancel at any time: you keep what you paid for until the end of the period.', to: '/settings/subscriptions', button: 'My subscriptions' },
      { title: 'Buy and sell NRT with other people', steps: ['Choose an offer and start the trade. The NRT of the seller is locked.', 'The buyer pays by bank and marks the trade as paid.', 'The seller checks the bank account, not a picture, and then releases the NRT.', 'Problem? Open a dispute. The NRT stays locked until our team decides.'], to: '/wallet/deposit/p2p', button: 'P2P market' },
      { title: 'Withdraw', text: 'The account name must match your verified identity. A withdrawal can take up to 24 hours. If it is rejected, the NRT comes back to your wallet.', to: '/wallet', button: 'Wallet' },
      { title: 'Keep your account safe', text: 'Set a PIN or fingerprint. We ask for it when you open the app, withdraw or release a trade. NetReward never asks for your password, your PIN or a code by chat, phone or e-mail.', to: '/settings/security', button: 'Security' },
      { title: 'Your privacy', text: 'Providers report how much data you used, for how long, and what kind of use it was. They do not report what you watched, wrote or visited. Leave a campaign or disconnect a provider at any time.', to: '/settings/privacy', button: 'Privacy' },
    ],
  },
  {
    id: 'sp', name: 'Service providers', intro: 'Reward customers for using your app, game or website, and accept NRT.',
    sections: [
      verify,
      { title: 'Add your service', text: 'Choose the category that fits best. It decides how much use a day can earn. Our team approves the service before it can have a campaign.', to: '/campaigns/create-service', button: 'Add a service' },
      { title: 'Report usage', steps: ['Create a signing secret on the Edit Service page. It is shown once.', 'Let members enter their code on your site. Your server swaps it for a member ID.', 'Send how much each member used, at least once a day. Mark installs and updates as download.'], to: '/documentation/sdk', button: 'Usage reporting' },
      { title: 'Launch a campaign', text: `${budget} ${worth}`, to: '/campaigns/create-campaign', button: 'New campaign' },
      payments, subscriptions,
    ],
  },
  {
    id: 'isp', name: 'Internet providers', intro: 'Reward customers for everyday use of your network.',
    sections: [
      verify,
      { title: 'Add your network', text: 'Fill in its type and coverage. Our team approves it before it can have a campaign.', to: '/campaigns/create-network', button: 'Add a network' },
      { title: 'Report usage', steps: ['Create a signing secret on the Edit Network page. It is shown once.', 'A customer gives you the code from their app. Swap it for a member ID and save it with their account.', 'Send the usage of each period, for example every hour from your RADIUS accounting. The ready-made script nrt_agent.py does this from a CSV file.'], to: '/documentation/sdk', button: 'Usage reporting' },
      { title: 'Launch a campaign', text: `${budget} ${worth}`, to: '/campaigns/create-isp-campaign', button: 'New campaign' },
      payments, subscriptions,
    ],
  },
  {
    id: 'store', name: 'Stores', intro: 'Reward shoppers and accept NRT at your checkout.',
    sections: [
      verify,
      { title: 'Add your store service', text: 'Each service has its own API key. Our team approves it before it can have a campaign.', to: '/campaigns/create-store-service', button: 'Add a service' },
      payments,
      { title: 'Ask for a payment in person', text: 'Open Scan to pay, enter the amount and show the code. Hand over the goods when your screen says it is paid.', to: '/wallet/scan-to-pay', button: 'Scan to pay' },
      subscriptions,
      { title: 'Launch a campaign', text: `${budget} ${worth}`, to: '/campaigns/create-store', button: 'New campaign' },
    ],
  },
  {
    id: 'influencer', name: 'Influencers', intro: 'Get paid for posts about campaigns.',
    sections: [
      { title: 'Add your social accounts', text: 'Posts only count from an account you added.', to: '/influencer/accounts', button: 'My accounts' },
      { title: 'Do a task', steps: ['Choose a task and enrol with your country and channel.', 'Post it with the text you are given.', 'Send the link to your post.', 'Our team looks at the post. When it is approved, the NRT is paid to your wallet.'], to: '/earning-tasks', button: 'Tasks' },
      { title: 'If a post is rejected', text: 'You see the reason with the task. Keep the post public until you are paid: we cannot approve a post we cannot open.', to: '/influencer/posts', button: 'My posts' },
    ],
  },
  {
    id: 'admin', name: 'Admins', intro: 'Daily work and the actions that need care.',
    sections: [
      { title: 'Every day', steps: ['Check identity requests. Give a reason when you reject one, because the person reads it.', 'Handle withdrawals. Mark one as completed only after the bank confirms it.', 'Answer P2P disputes. Compare the bank statement, not a picture.', 'Approve new services and networks.'] },
      { title: 'Freeze NRT', text: 'For an attack or a serious error. Nobody can withdraw, pay, trade, claim or fund campaigns. Subscription payments wait and are not counted as failed. It does not stop tokens that are already on Solana.' },
      { title: 'Paying from the treasury', text: 'Leaderboard prizes and influencer payments leave the treasury at once and cannot be taken back. Check the treasury balance first.' },
      { title: 'Usage limits', text: 'Reward Settings holds the GB per hour, hours a day and GB a day for each category. A new limit counts for reports that arrive after you save it.' },
      { title: 'Audit log', text: 'Important admin actions are saved with your name. Do not share an admin login.' },
    ],
  },
];
