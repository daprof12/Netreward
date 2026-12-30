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

## Releases are locked
A full run that passes leaves a pass for exactly the code it tested: server functions, migrations, database structure and tests.
Change one of them, or let a test fail, and the pass is gone. Changes to pages alone keep it, because these tests do not open pages.

Release with one command. It runs the tests first when there is no pass, and stops when one fails:

```
npm run release -- web
npm run release -- landing
npm run release -- functions crm-worker account-emails
npm run release -- sql security-fixes/54_automatic_work.sql
npm run release -- android
npm run release -- desktop
npm run release -- extension
```

The same lock stops `prepare-upload.mjs`, a Cloudflare upload started by hand, the desktop and add-on builds, and `git push`
(switch it on once per computer: `git config core.hooksPath .githooks`). It cannot stop `supabase functions deploy`,
`supabase db query`, `eas build` or the Supabase website, so use the command above instead of those.

On GitHub, `.github/workflows/money-tests.yml` runs first and every release waits for it. The database structure is not in the public
repository, so releases from GitHub stop until it is there.
