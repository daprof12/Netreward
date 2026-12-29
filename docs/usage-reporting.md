# Usage reporting

How a service, store or network reports data usage so that its users earn NRT.

1. Create a **signing secret**: Edit Service, Edit Network, or the store dashboard. It is shown once and stays on your server.
2. A user joins your campaign, presses **Get code** on it in NetReward and enters the code on your site while signed in there. A code works once, for 10 minutes.
3. Your server swaps the code for a **member ID** and saves it with that user's account.
4. Your server reports what the member used. NetReward pays from your campaign budget.

## What a report is worth

GB that earn × the campaign's NRT per GB (1 GB = 1,000,000,000 bytes, up and down together). That amount leaves your budget. By default the user gets 85%; 10% (service provider) and 5% (network) are set aside as cashback. When the budget runs out the campaign ends.

## Use earns, transfers don't

Members do nothing extra: they use your service or network as usual and you report it. Say what each report was with `activity`:

| activity | for | earns |
|---|---|---|
| `session` (default) | playing, watching, browsing, working, everyday network use | yes |
| `cloud_play` | a game streamed from the cloud. It uses gigabytes, but earns like normal play | yes |
| `download` | installing or updating a game or app, downloading files | no |
| `upload` | uploading files | no |
| `sync` | cloud sync and backup | no |

If one visit had both, send two events with different `session_id`s. For PlayStation, Steam, the App Store or Google Play that means the install as `download` and the time in the game as `session`.

A `session` that moves data at download speed is counted as a download and flagged. Each category also has limits per user and campaign. Starting values (NetReward can change them):

| category | GB per hour of use | hours a day | GB a day |
|---|---|---|---|
| Gaming | 0.3 | 8 | 2 |
| Streaming, Music | 3 | 8 | 15 |
| Social | 1 | 6 | 5 |
| SaaS, AI, Productivity, Finance | 0.5 | 8 | 3 |
| Browsing | 0.5 | 8 | 3 |
| Ecommerce, Shopping | 0.5 | 4 | 2 |
| Cloud | 1 | 8 | 5 |
| Telecommunication, Mobile Network, Satellite | 2 | 24 | 5 |
| Fiber, Broadband | 4 | 24 | 20 |
| Other, All | 1 | 8 | 5 |

Use above a limit is recorded but not paid. Send reports at least once a day; anything older than 7 days is refused. The answer shows `activity`, `data_gb`, `paid_gb` and, when something was not paid, `limit` (`transfer`, `download_speed`, `hourly_gb`, `daily_hours`, `daily_gb`).

## Sign your requests

```js
// Runs on YOUR SERVER (Node 18+). Keep NRT_SIGNING_SECRET out of web pages and apps.
import { createHmac } from 'node:crypto';

const URL = 'https://pmpeyfkbqipfnhokfksl.supabase.co/functions/v1/tracking';

export async function netreward(path, data) {
  const body = JSON.stringify(data);
  const time = String(Math.floor(Date.now() / 1000));
  const res = await fetch(URL + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-sp-api-key': 'YOUR_API_KEY',
      'x-nrt-timestamp': time,
      'x-hmac-sig': createHmac('sha256', process.env.NRT_SIGNING_SECRET)
        .update(time + '.' + body).digest('hex'),
    },
    body,
  });
  return res.json();
}
```

The signature is the hex HMAC-SHA256 of `timestamp + "." + raw body`. A timestamp more than 5 minutes off is refused. Networks send `x-isp-api-key` instead of `x-sp-api-key`.

## Link a member

```js
// The user typed the code from their NetReward app into your site.
const { member_id, error } = await netreward('/link', { code: 'AB12C-D34EF' });
// Save member_id with the user's account on your side.
```

## Report usage

```js
const reply = await netreward('', {
  events: [{
    member_id,                     // from the link step
    session_id: 'play-88231',      // your own ID; the same one is never paid twice
    bytes_up: 1200000,
    bytes_down: 52428800,
    duration_seconds: 600,
    activity: 'session',           // session or cloud_play earn. download, upload and sync
                                   // (installs, updates, backups) are recorded but don't
    // gaming_platform: 'steam',   // games only: steam, playstation, xbox,
    //                             // nintendo_switch, oculus_vr, android, ios, web
    // player_id: 'xKiller99',     // games: who played. Must be the ID they added in NetReward.
    // category: 'Gaming',         // stores only: the kind of app this was
  }],                              // up to 100 events in one request
});
// reply.results[0].status: success, recorded, duplicate or error
```

Answers per event:

| status | meaning |
|---|---|
| `success` | Counted and added to the user's rewards |
| `recorded` | Counted, but it paid nothing |
| `duplicate` | This session_id was reported before; not paid again |
| `error` | Refused, see `message`. `code` can be `unknown_member` (ask for a new code), `not_joined`, `platform_not_added` (the player has not added that gaming platform in NetReward; send it again after they do) or `invalid_event` |

Send up to 100 events in one request and up to 600 requests a minute; above that the answer is 429. Bytes and seconds are whole numbers. Impossible speeds are refused. If you get no answer, send the same events again: the session_id keeps them from being paid twice.

## Let web pages measure usage (services and stores)

Off by default, because a user can change what their own browser reports. Turn it on next to your signing secret and set a daily limit per user.

```html
// Your server: an address that only signed-in users of your site can open.
app.get('/netreward-pass', requireLogin, async (req, res) => {
  res.json(await netreward('/pass', { member_id: req.user.netrewardMemberId }));
});

<!-- Your web page -->
<script src="https://cdn.netreward.online/tracker.js"
        data-pass-url="/netreward-pass"
        data-category="streaming" defer></script>
```

A pass is for one member and lasts 15 minutes. The script fetches a new one by itself.
