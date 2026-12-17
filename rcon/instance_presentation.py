"""Presentation policy set by the operator's deployment, never customer roles."""
import os


def host_resources_enabled():
    return os.getenv('HLL_OPERATOR_RESOURCES', '').strip().lower() == 'true'


def customer_health(health):
    """Allowlist component states; never return host measurements or history."""
    components = health.get('components', {})
    states = {name: {'state': components.get(name, {}).get('state', 'unknown')}
              for name in ('redis', 'services', 'rcon')}
    values = [value['state'] for value in states.values()]
    state = ('offline' if 'offline' in values else 'degraded'
             if any(value in ('degraded', 'critical') for value in values)
             else 'unknown' if 'unknown' in values else 'healthy')
    return {'generated_at': health.get('generated_at'), 'overall_state': state,
            'components': states}
