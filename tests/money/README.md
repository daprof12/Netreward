# Money tests

These tests check that NRT is never made, lost or taken by the wrong person when people earn, claim, pay and withdraw.
They run on a fresh database on this computer or on GitHub. They hold no real data and cannot reach the live project.

```
npm run test:money
```

Docker must be running, with about 1 GB of free memory. A run takes about three minutes; the first one longer.

| Command | What it does |
| --- | --- |
| `npm run test:money` | Makes the database, tests, and removes it |
| `npm run test:money -- --keep` | Leaves the database running |
| `npm run test:money -- --again` | Tests again on the running database (20 seconds) |
| `npm run test:money -- --sql my-change.sql` | Tries a database change before it goes to live |
| `npm run test:money:refresh` | Saves the structure of the live database again (reads only) |

## When you change the database
1. Run the tests with `--sql` and the new script. Only when they pass, run the script on live.
2. Then run `npm run test:money:refresh`, so the next test starts from what is live now.
3. If you opened a function to users on purpose, run `npm run test:money -- --keep --approve` and look at what changed in
   `setup/open-functions.txt`. Never approve a function that adds NRT.

New files in `supabase/migrations` are tried automatically.

## What is tested
| File | Subject |
| --- | --- |
| `1-earning` | Campaign budgets, signed reports, shares, limits, double reports, refunds |
| `2-claiming` | Own rewards only, once only, tax, the service's share |
| `3-paying` | Checkout, buying NRT (Paystack messages), trades between users |
| `4-withdrawing` | Bank and Solana requests, identity, rates, admin decisions, authenticator app |
| `5-access` | Which functions and tables visitors and users can reach |

Each of the first four files also counts all NRT before and after: wallets, campaigns, rewards, trades, withdrawals, tax and treasury must add up.

Not tested: a real Solana payment, real Paystack, OPay, Flutterwave or BVNK, the screens, and subscriptions.

## Restoring a backup into a new Supabase project
Supabase opens every new function to all visitors, and a backup does not close them again. Run the last three lines of
`setup/before.sql` **before** you load the backup. Afterwards compare the open functions with `setup/open-functions.txt`.
Without this, visitors could call functions that add NRT.

## Releases
`.github/workflows/money-tests.yml` runs on every pull request, and before the web app, the database, the phone app or
the desktop app is released. A failed test stops the release.
