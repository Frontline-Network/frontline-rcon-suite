from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('api', '0041_user_appearance_default')]
    operations = [migrations.CreateModel(
        name='PlayerEvidenceAccess',
        fields=[('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID'))],
        options={'managed': False, 'default_permissions': (), 'permissions': (
            ('can_view_player_evidence', 'View private player case files and evidence'),
            ('can_manage_player_evidence', 'Create and edit permanent player case files'),
            ('can_upload_player_evidence', 'Attach evidence to player case files'),
            ('can_export_player_evidence', 'Export player case files and original evidence'),
            ('can_delete_player_evidence', 'Remove original evidence with an audited reason'),
        )})]
