"""Synthetic evidence records for the isolated real-image code-rollback probe."""
import hashlib
import json
import os
import sys
from datetime import datetime, timezone
from urllib.parse import urlsplit
from uuid import NAMESPACE_URL, uuid5


def identifiers():
    user = os.environ['REHEARSAL_USERNAME']
    return [str(uuid5(NAMESPACE_URL, f'frontline-upgrade/{user}/{kind}'))
            for kind in ('empty-case', 'attached-case', 'ordinary-report', 'evidence')]


def snapshot():
    import psycopg2
    case_a, case_b, ordinary, evidence = identifiers()
    connection = psycopg2.connect(os.environ['HLL_DB_URL'])
    connection.set_session(readonly=True)
    try:
        result = {}
        with connection.cursor() as cursor:
            for name, query, parameters, count in (
                ('cases', 'SELECT row_to_json(t)::text FROM admin_incident t WHERE id = ANY(%s) ORDER BY id', ([case_a, case_b],), 2),
                ('events', 'SELECT row_to_json(t)::text FROM admin_incident_event t WHERE incident_id = ANY(%s) ORDER BY id', ([case_a, case_b],), 2),
                ('evidence', 'SELECT row_to_json(t)::text FROM player_evidence t WHERE id = %s', (evidence,), 1),
            ):
                cursor.execute(query, parameters)
                rows = cursor.fetchall()
                assert len(rows) == count, (name, len(rows), count)
                result[name] = {'count': len(rows), 'sha256': hashlib.sha256('\n'.join(row[0] for row in rows).encode()).hexdigest()}
            cursor.execute('SELECT count(*) FROM admin_incident WHERE id = %s', (ordinary,))
            assert cursor.fetchone()[0] == 0, 'Ordinary report retention must still work'
        return result
    finally:
        connection.close()


def seed():
    from sqlalchemy import text
    from rcon.models import AdminIncident, AdminIncidentEvent, enter_session, get_engine
    from rcon.player_evidence import PlayerEvidence
    case_a, case_b, ordinary, evidence = identifiers()
    actor = os.environ['REHEARSAL_USERNAME']
    old = datetime(2000, 1, 1, tzinfo=timezone.utc)
    with enter_session() as session:
        for case_id in (case_a, case_b, ordinary):
            case = AdminIncident(id=case_id, server_number=3, source='manual', status='resolved',
                revision=1, reason='Isolated rollback fixture', created_at=old, updated_at=old,
                case_details=None if case_id == ordinary else {'title': 'Permanent rollback fixture'})
            if case_id != ordinary:
                case.events.append(AdminIncidentEvent(actor=actor, event_type='case_created',
                    payload={'fixture': True}, created_at=old))
            session.add(case)
        session.flush()
        session.add(PlayerEvidence(id=evidence, incident_id=case_b, kind='link', state='ready',
            details={'url': 'https://example.invalid/rollback-evidence'}, created_by=actor, created_at=old))
    # Deliberately use the OLD worker predicate, scoped only to owned fixture IDs.
    # The migration's database guard must preserve both permanent cases.
    with get_engine().begin() as connection:
        result = connection.execute(text('DELETE FROM admin_incident WHERE id IN (:a,:b,:ordinary) AND updated_at < :cutoff'),
            {'a': case_a, 'b': case_b, 'ordinary': ordinary, 'cutoff': datetime(2020, 1, 1, tzinfo=timezone.utc)})
        assert result.rowcount == 1, 'Old retention must remove only the ordinary fixture report'
    return snapshot()


if __name__ == '__main__':
    assert os.getenv('CRCON_UPGRADE_REHEARSAL') == 'isolated'
    assert urlsplit(os.environ['HLL_DB_URL']).hostname == '127.0.0.1'
    assert os.environ['REHEARSAL_USERNAME'].startswith('upgrade-fixture-')
    print(json.dumps({'seed': seed, 'snapshot': snapshot}[sys.argv[1]](), sort_keys=True))
