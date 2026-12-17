from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.test import TestCase


class GeofencePermissionTests(TestCase):
    @patch("api.auth.set_registered_mods")
    def test_explicit_permission_for_config_read_and_write(self, _registered_mods):
        from api import views

        permission = Permission.objects.get(codename="can_manage_geofences")
        user = get_user_model().objects.create_user(username="map-admin")
        key = "api.can_manage_geofences"
        self.assertFalse(user.has_perm(key))
        user.user_permissions.add(permission)
        self.assertTrue(get_user_model().objects.get(pk=user.pk).has_perm(key))
        for endpoint, method in (
            (views.rcon_api.get_geofence_config, "GET"),
            (views.rcon_api.get_geofence_activity, "GET"),
            (views.rcon_api.set_geofence_objective, "POST"),
            (views.rcon_api.set_geofence_config, "POST"),
        ):
            self.assertEqual(views.ENDPOINT_PERMISSIONS[endpoint], key)
            self.assertEqual(views.RCON_ENDPOINT_HTTP_METHODS[endpoint], [method])
