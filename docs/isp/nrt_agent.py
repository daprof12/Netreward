#!/usr/bin/env python3
"""NetReward agent for ISPs: links customers and reports their data usage. Needs only Python 3.8+.

    export NRT_ISP_KEY=...  NRT_SIGNING_SECRET=...
    python3 nrt_agent.py link AB12C-D34EF
    python3 nrt_agent.py report usage.csv

usage.csv columns: member_id, session_id, bytes_up, bytes_down, duration_seconds, and if you know it, activity:
  session   normal use (the default). This earns.
  download, upload, sync   app and game installs, updates, backups. Recorded, but these don't earn.
Send usage at least once a day; anything older than 7 days is refused.
"""
import argparse
import csv
import hashlib
import hmac
import json
import os
import sys
import time
import urllib.error
import urllib.request

ENDPOINT = os.environ.get('NRT_ENDPOINT', 'https://pmpeyfkbqipfnhokfksl.supabase.co/functions/v1/tracking')
BATCH = 100


def send(path, data):
    body = json.dumps(data)
    timestamp = str(int(time.time()))
    signature = hmac.new(os.environ['NRT_SIGNING_SECRET'].encode(), f'{timestamp}.{body}'.encode(), hashlib.sha256).hexdigest()
    request = urllib.request.Request(ENDPOINT + path, data=body.encode(), headers={
        'Content-Type': 'application/json',
        'x-isp-api-key': os.environ['NRT_ISP_KEY'],
        'x-nrt-timestamp': timestamp,
        'x-hmac-sig': signature,
    })
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        sys.exit(f'NetReward refused the request ({error.code}): {error.read().decode(errors="replace")}')
    except urllib.error.URLError as error:
        sys.exit(f'Could not reach NetReward: {error.reason}. It is safe to run this again.')


def main():
    parser = argparse.ArgumentParser(description='NetReward agent for ISPs')
    commands = parser.add_subparsers(dest='command', required=True)
    commands.add_parser('link', help="swap a customer's code for their member ID").add_argument('code')
    commands.add_parser('report', help='report usage from a CSV file').add_argument('file')
    args = parser.parse_args()
    for name in ('NRT_ISP_KEY', 'NRT_SIGNING_SECRET'):
        if not os.environ.get(name):
            sys.exit(f'Set {name} first.')

    if args.command == 'link':
        print(send('/link', {'code': args.code})['member_id'])
        return

    with open(args.file, newline='', encoding='utf-8-sig') as file:
        events = [{
            'member_id': row['member_id'].strip(),
            'session_id': row['session_id'].strip(),
            'bytes_up': int(row['bytes_up']),
            'bytes_down': int(row['bytes_down']),
            'duration_seconds': int(row['duration_seconds']),
            'activity': (row.get('activity') or 'session').strip(),
        } for row in csv.DictReader(file)]

    failed = 0
    for start in range(0, len(events), BATCH):
        for result in send('', {'events': events[start:start + BATCH]})['results']:
            if result['status'] == 'error':
                failed += 1
                print(f"{result['session_id']}: {result.get('message')}", file=sys.stderr)
    print(f'{len(events) - failed} of {len(events)} reports accepted')
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
