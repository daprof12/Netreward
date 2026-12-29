# Tracker Embed Script (tracker.js)

The `tracker.js` script automatically monitors user data usage on your platform and reports it to the NetReward ecosystem. It dynamically detects the type of platform you operate (via `data-category`) and hooks into the correct browser APIs.

> A user can change what their own browser reports. That is why this is off until you turn it on, and capped per user per day. Reports from your server are safer.

## Installation

1. Create a signing secret, turn on "Let web pages measure usage" and set the daily limit (Edit Service; stores: dashboard).
2. On your server, add an address that returns a pass for the signed-in user. See [Usage reporting](../usage-reporting.md).
3. Add the script:

```html
<script
  src="https://cdn.netreward.online/tracker.js"
  data-pass-url="/netreward-pass"
  data-category="streaming"
  defer
></script>
```

## Configuration Attributes

| Attribute | Required | Description |
|---|---|---|
| `data-pass-url` | Yes, unless you call `NetRewardTracker.setPass(pass)` | Address on your own site that returns `{ "pass": "..." }`. |
| `data-category` | No | What to measure, see below. Without it only fetch and XMLHttpRequest calls are counted. |
| `data-gaming-platform` | Games | `steam`, `playstation`, `xbox`, `nintendo_switch`, `oculus_vr`, `android`, `ios` or `web`. |

Nothing is sent for visitors without a pass.

## Supported Categories

### `streaming`
Monitors all `<audio>` and `<video>` tags on the page. Tracks `play` and `pause` events. Calculates bytes consumed by multiplying `currentTime` by the bitrate.
**Tip:** Add `data-bitrate="320000"` to your audio tags to provide precise tracking instead of falling back to default estimates.

### `ai-service`
Monitors all `fetch` and `XMLHttpRequest` calls automatically. Perfect for ChatGPT-like applications. Accurately tracks prompt payload size (up) and generation response size (down).

### `ecommerce` & `browsing`
Hooks into the browser's `PerformanceResourceTiming` API to monitor all downloaded resources (images, JS, CSS, fonts, JSON) on every page load and SPA route change.

### `gaming`
Hooks into `WebSocket` connections to monitor binary frame payloads (`ArrayBuffer` / `Blob`) in real-time.

### `cloud`
Like `ai-service` but specifically tuned for large chunked streaming transfers.

### `social`
Monitors infinite scroll resource loads and media uploads.
