"""Keep server discovery scoped to the lifetime of the API container."""

import logging
import threading
import time
from pathlib import Path

from redis.exceptions import RedisError

from rcon.utils import ApiKey

API_REGISTRATION_FILE = Path("/tmp/crcon_api_registration")
logger = logging.getLogger(__name__)


def renew_registration(api_key, registration):
    while True:
        try:
            if not api_key.renew_key(registration):
                # Another container now owns this server number.
                return
        except RedisError:
            logger.warning("Could not renew server registration. Retrying shortly.")
        time.sleep(api_key.LEASE_SECONDS // 6)


def start_renewal():
    registration = API_REGISTRATION_FILE.read_text(encoding="utf-8")
    threading.Thread(
        target=renew_registration,
        args=(ApiKey(), registration),
        name="api-registration",
        daemon=True,
    ).start()
