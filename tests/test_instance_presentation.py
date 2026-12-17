import pytest
from rcon.instance_presentation import host_resources_enabled, customer_health


@pytest.mark.parametrize('value,expected', [(None, False), ('false', False), ('1', False), ('true', True), ('TRUE', True)])
def test_customer_default_and_explicit_operator_mode(monkeypatch, value, expected):
    monkeypatch.delenv('HLL_OPERATOR_RESOURCES', raising=False)
    if value is not None:
        monkeypatch.setenv('HLL_OPERATOR_RESOURCES', value)
    assert host_resources_enabled() is expected


def test_customer_health_drops_host_measurements_histories_and_internal_details():
    health = {'generated_at': 'now', 'system_usage': {'cpu_usage': {'percent': 81}, 'disk_usage': {'percent': 45}},
              'components': {name: {'state': 'healthy', 'latency_ms': 123, 'history': ['private']} for name in ('redis', 'services', 'rcon', 'process')}}
    result = customer_health(health)
    assert result == {'generated_at': 'now', 'overall_state': 'healthy',
                      'components': {name: {'state': 'healthy'} for name in ('redis', 'services', 'rcon')}}


@pytest.mark.parametrize('state,overall', [('offline', 'offline'), ('degraded', 'degraded'), ('unknown', 'unknown')])
def test_customer_health_does_not_report_unavailable_components_as_healthy(state, overall):
    health = {'components': {name: {'state': 'healthy'} for name in ('redis', 'services', 'rcon')}}
    health['components']['rcon']['state'] = state
    assert customer_health(health)['overall_state'] == overall
