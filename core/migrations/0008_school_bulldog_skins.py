"""Avatars become the six school bulldog skins.

The old emoji avatars (owl, fox, bulldog, cat, robot, astronaut) are gone; each
existing player gets the bulldog of their home school, which they can change on
their profile page.
"""

from django.db import migrations, models

SKINS = {"som", "medicine", "art", "law", "environment", "drama"}


def dress_existing_players(apps, schema_editor):
    Profile = apps.get_model("core", "Profile")
    for profile in Profile.objects.exclude(avatar__in=SKINS).only("id", "home_school"):
        skin = profile.home_school if profile.home_school in SKINS else "som"
        Profile.objects.filter(pk=profile.pk).update(avatar=skin)


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0007_profile_board_spot"),
    ]

    operations = [
        migrations.RunPython(dress_existing_players, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="profile",
            name="avatar",
            field=models.CharField(
                choices=[
                    ("som", "SOM bulldog"),
                    ("medicine", "Medicine bulldog"),
                    ("art", "Art bulldog"),
                    ("law", "Law bulldog"),
                    ("environment", "Environment bulldog"),
                    ("drama", "Drama bulldog"),
                ],
                max_length=20,
            ),
        ),
    ]
