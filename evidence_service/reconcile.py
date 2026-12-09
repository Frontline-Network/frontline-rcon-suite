"""Operator scheduler: every minute reconcile failed deletes/expired uploads."""
import os
import time
import httpx

if __name__ == '__main__':
    base = os.environ.get('EVIDENCE_INTERNAL_URL', 'http://127.0.0.1:8080')
    while True:
        try:
            result = httpx.post(base + '/operator/reconcile', headers={
                'Authorization': 'Bearer ' + os.environ['EVIDENCE_OPERATOR_TOKEN']}, timeout=120)
            result.raise_for_status()
        except httpx.HTTPError:
            print('Evidence reconciliation unavailable; retrying', flush=True)
        time.sleep(60)
