from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("api", "0042_player_evidence_access")]
    operations = [
        migrations.CreateModel(
            name="GeofenceAccess",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                )
            ],
            options={
                "managed": False,
                "default_permissions": (),
                "permissions": (
                    (
                        "can_manage_geofences",
                        "Can configure Warfare geofences and player actions",
                    ),
                ),
            },
        )
    ]
