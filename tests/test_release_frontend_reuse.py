"""A prebuilt frontend may skip compilation, never release verification."""
import os
from pathlib import Path
import subprocess
from unittest.mock import patch

import pytest
import yaml

ROOT = Path(__file__).parents[1]
DIGEST = 'sha256:' + '1' * 64
OTHER = 'sha256:' + '2' * 64
REFERENCE = 'ghcr.io/frontline-network/frontline-rcon-suite-frontend:v0.9.43'


def workflow():
    return yaml.safe_load((ROOT / '.github/workflows/docker-images.yml').read_text())


def run_guard(tmp_path, requested='', reported=DIGEST, missing=False):
    step = next(s for s in workflow()['jobs']['frontend']['steps'] if s.get('id') == 'reuse')
    code = step['run'].split("<<'PY'\n", 1)[1].rsplit('\nPY', 1)[0]
    output = tmp_path / 'outputs'
    error = subprocess.CalledProcessError(1, ['docker']) if missing else None
    with patch.dict(os.environ, {'FRONTEND_REFERENCE': REFERENCE, 'REQUESTED_DIGEST': requested,
                                 'GITHUB_OUTPUT': str(output)}), patch('subprocess.check_output',
            side_effect=error, return_value=f'Name: {REFERENCE}\nDigest: {reported}\n') as registry:
        exec(compile(code, 'frontend-reuse-guard', 'exec'), {})
        registry.assert_called_once_with(['docker', 'buildx', 'imagetools', 'inspect', REFERENCE], text=True)
    return output


@pytest.mark.parametrize('requested', ['', DIGEST])
def test_automatic_and_explicit_reuse_are_bound_to_the_exact_version_tag(tmp_path, requested):
    assert run_guard(tmp_path, requested).read_text() == 'digest=' + DIGEST + '\n'


@pytest.mark.parametrize('requested', ['latest', OTHER, DIGEST + '\nother=unsafe'])
def test_malformed_or_mismatched_digest_cannot_be_exported(tmp_path, requested):
    with pytest.raises(ValueError):
        run_guard(tmp_path, requested)
    assert not (tmp_path / 'outputs').exists()


def test_missing_automatic_tag_falls_back_to_building(tmp_path):
    assert not run_guard(tmp_path, missing=True).exists()


def test_explicit_missing_digest_fails_instead_of_silently_substituting_a_build(tmp_path):
    with pytest.raises(subprocess.CalledProcessError):
        run_guard(tmp_path, DIGEST, missing=True)
    assert not (tmp_path / 'outputs').exists()


def test_reuse_output_cannot_bypass_source_architecture_or_browser_verification():
    jobs = workflow()['jobs']
    frontend = jobs['frontend']
    assert frontend['outputs']['digest'] == '${{ steps.reuse.outputs.digest || steps.build.outputs.digest }}'
    build = next(s for s in frontend['steps'] if s.get('id') == 'build')
    assert build['if'] == "steps.reuse.outputs.digest == ''"
    reuse = next(s for s in frontend['steps'] if s.get('id') == 'reuse')
    assert 'github.event_name == \'release\'' in reuse['if']
    assert 'needs.source.outputs.version' in reuse['env']['FRONTEND_REFERENCE']
    assert 'continue-on-error' not in reuse
    verify = jobs['verify-published-images']
    assert {'backend', 'frontend'} <= set(verify['needs'])
    assert "needs.backend.result == 'success' && needs.frontend.result == 'success'" in verify['if']
    assert any('verify_release_images.py' in s.get('run', '') for s in verify['steps'])
    assert any('playwright test' in s.get('run', '') for s in verify['steps'])
    assert 'verify-published-images' in jobs['promote-stable']['needs']
