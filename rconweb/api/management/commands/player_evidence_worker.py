"""Retry explicitly requested evidence deletions without retaining file content."""
import os
import time
import requests
from django.core.management.base import BaseCommand, CommandError
from sqlalchemy import select
from rcon import player_evidence as store
from rcon.models import AdminIncident, enter_session


def cleanup_query():
    """Keep the original installation-wide default unless explicitly scoped."""
    statement = select(store.PlayerEvidence.id).where(
        store.PlayerEvidence.state == 'deleted',
        store.PlayerEvidence.details['cleanup_pending'].as_boolean().is_(True),
    )
    server = os.getenv('PLAYER_EVIDENCE_CLEANUP_SERVER')
    if server is not None:
        if not (server.isascii() and server.isdecimal() and 0 < int(server) <= 2**31 - 1):
            raise CommandError('PLAYER_EVIDENCE_CLEANUP_SERVER must be a positive server number')
        statement = statement.join(
            AdminIncident, AdminIncident.id == store.PlayerEvidence.incident_id
        ).where(AdminIncident.server_number == int(server))
    return statement.limit(50)


class Command(BaseCommand):
    help = 'Reconcile the player evidence deletion outbox'
    requires_system_checks = []

    def add_arguments(self, parser):
        parser.add_argument('--once', action='store_true')

    def handle(self, *args, **options):
        from api.player_evidence import broker, BrokerError
        query = cleanup_query()
        while True:
            with enter_session() as session:
                ids = list(session.scalars(query))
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
