# ISP Integration

ISPs report how much data each linked customer used. Customers earn NRT from the ISP's own campaign.
The full description of requests and answers is in [Usage reporting](../usage-reporting.md).

## 1. Credentials
Dashboard → Networks → Edit Network:
- **API key**: names your network.
- **Signing secret**: press "Create secret". It is shown once. Keep it on your server.

## 2. The agent
`nrt_agent.py` needs Python 3.8 or newer and nothing else.

```bash
export NRT_ISP_KEY="your API key"
export NRT_SIGNING_SECRET="your signing secret"

# A customer gives you the code from their NetReward app. Save the member ID it prints with their account.
python3 nrt_agent.py link AB12C-D34EF

# Report usage from a CSV file
python3 nrt_agent.py report usage.csv
```

`usage.csv`, one line per customer and period (for example from your RADIUS accounting):
```csv
member_id,session_id,bytes_up,bytes_down,duration_seconds,activity
3f0c...,cust-88231-2026-05-08T09,1200000,52428800,3600,session
```
`session_id` is your own ID for that customer and period. Sending the same one again is safe: it is never paid twice.
`activity` is optional. `session` is normal use and earns. If you can tell app installs, updates and backups apart (for example traffic to the PlayStation, Steam, App Store or Google Play download servers), report them on their own line as `download`, `upload` or `sync`: they are recorded but don't earn. Traffic at download speed is treated as a download anyway.
Run the report command from cron or a systemd timer, for example every hour. Usage older than 7 days is refused.
