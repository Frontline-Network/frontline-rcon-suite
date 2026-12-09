"""Retry explicitly requested evidence deletions without retaining file content."""
import time
import requests
from django.core.management.base import BaseCommand
from sqlalchemy import select
from rcon import player_evidence as store
from rcon.models import enter_session


class Command(BaseCommand):
    help = 'Reconcile the player evidence deletion outbox'
    requires_system_checks = []

    def add_arguments(self, parser):
        parser.add_argument('--once', action='store_true')

    def handle(self, *args, **options):
        from api.player_evidence import broker, BrokerError
        while True:
            with enter_session() as session:
                ids = list(session.scalars(select(store.PlayerEvidence.id).where(
                    store.PlayerEvidence.state == 'deleted',
                    store.PlayerEvidence.details['cleanup_pending'].as_boolean().is_(True)).limit(50)))
            for evidence_id in ids:
                try:
                    broker('DELETE', 'files/' + evidence_id)
                except BrokerError as exc:
                    if exc.status != 404:
                        continue
                except requests.RequestException:
                    continue
                store.cleanup_complete(evidence_id)
            if options.get('once'):
                return
            time.sleep(60)
