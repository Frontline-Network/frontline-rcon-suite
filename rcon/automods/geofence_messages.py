"""Shared catalog bindings and recipient-specific Warfare messages."""

from rcon import player_messages

TEMPLATES = {
    "join": {
        "de": "Zonenregeln für dein Team · {score}\n{rules}",
        "en": "Zone rules for your team · {score}\n{rules}",
        "fr": "Règles de zone de votre équipe · {score}\n{rules}",
    },
    "opened": {
        "de": "Neu freigegeben für dein Team · {opened} ({score})\n{rules}",
        "en": "Newly open to your team · {opened} ({score})\n{rules}",
        "fr": "Ouverture pour votre équipe · {opened} ({score})\n{rules}",
    },
    "closed": {
        "de": "Wieder gesperrt für dein Team · {closed} ({score})\n{rules}",
        "en": "Closed again for your team · {closed} ({score})\n{rules}",
        "fr": "De nouveau interdit à votre équipe · {closed} ({score})\n{rules}",
    },
    "changed": {
        "de": "Dein Team · {score}\nNeu frei · {opened}\nWieder gesperrt · {closed}\n{rules}",
        "en": "Your team · {score}\nNewly open · {opened}\nClosed again · {closed}\n{rules}",
        "fr": "Votre équipe · {score}\nOuverture · {opened}\nFermeture · {closed}\n{rules}",
    },
    "warning": {
        "de": "Geofence · {zone} ({cell}) – Bitte verlasse die Sperrzone.",
        "en": "Geofence · {zone} ({cell}) – Please leave the restricted area.",
        "fr": "Zone interdite · {zone} ({cell}) – Veuillez quitter la zone.",
    },
    "warning_timed": {
        "de": "Geofence · {zone} ({cell}) – Bitte verlasse die Sperrzone. Du hast {seconds} Sekunden Zeit.",
        "en": "Geofence · {zone} ({cell}) – Leave the restricted area within {seconds} seconds.",
        "fr": "Zone interdite · {zone} ({cell}) – Quittez la zone dans les {seconds} secondes.",
    },
    "punish": {
        "de": "Geofence · {zone} ({cell}) – Sperrzone nicht rechtzeitig verlassen.",
        "en": "Geofence · {zone} ({cell}) – You did not leave the restricted area in time.",
        "fr": "Zone interdite · {zone} ({cell}) – Vous n’avez pas quitté la zone à temps.",
    },
    "immediate": {
        "de": "Geofence · {zone} ({cell}) – Gesperrten Bereich betreten.",
        "en": "Geofence · {zone} ({cell}) – You entered a restricted area.",
        "fr": "Zone interdite · {zone} ({cell}) – Vous avez pénétré dans une zone interdite.",
    },
    "hq_kill": {
        "de": "Geofence · Du hast einen Gegner im geschützten HQ ({zone}) getötet. Das gilt auch für Schüsse von außerhalb.",
        "en": "Geofence · You killed an enemy inside a protected HQ ({zone}). Shots from outside also count.",
        "fr": "Vous avez tué un ennemi dans un QG protégé ({zone}). Les tirs depuis l’extérieur comptent aussi.",
    },
    "hq_protection": {
        "de": "Nicht ins geschützte HQ schießen. Wer dort einen Gegner tötet, wird auch bei Schüssen von außerhalb bestraft. Der Puffer zählt für Kills nicht.",
        "en": "Do not fire into protected HQs. Killing an enemy inside is punished even if you fire from outside. The buffer does not count for kills.",
        "fr": "Ne tirez pas dans les QG protégés. Tuer un ennemi à l’intérieur est sanctionné même si vous tirez de l’extérieur. La marge ne compte pas pour les éliminations.",
    },
    "rule_observe": {
        "de": "Zutritt wird protokolliert · {zones}",
        "en": "Entry is logged · {zones}",
        "fr": "Entrées enregistrées · {zones}",
    },
    "rule_warn": {
        "de": "Gesperrt · {zones} – Bei Zutritt wirst du verwarnt.",
        "en": "Off limits · {zones} – You will be warned on entry.",
        "fr": "Accès interdit · {zones} – Avertissement à l’entrée.",
    },
    "rule_punish": {
        "de": "Gesperrt · {zones} – Nach der Warnung hast du {seconds} Sekunden zum Verlassen, sonst folgt eine Strafe.",
        "en": "Off limits · {zones} – Leave within {seconds} seconds of the warning or face punishment.",
        "fr": "Accès interdit · {zones} – Après l’avertissement, sortez sous {seconds} secondes pour éviter la sanction.",
    },
    "rule_immediate": {
        "de": "Gesperrt · {zones} – Bei Zutritt wirst du sofort bestraft.",
        "en": "Off limits · {zones} – Entry results in immediate punishment.",
        "fr": "Accès interdit · {zones} – Sanction immédiate à l’entrée.",
    },
    "rule_clear": {
        "de": "Für dein Team sind derzeit keine Zonen gesperrt.",
        "en": "No zones are currently off limits for your team.",
        "fr": "Aucune zone n’est actuellement interdite à votre équipe.",
    },
    "rule_sectors": {
        "de": "Sektoren für dein Team · {sectors}. Beachte zusätzliche Sperren.",
        "en": "Your team's sectors · {sectors}. Other restrictions may apply.",
        "fr": "Secteurs de votre équipe · {sectors}. Respectez les autres restrictions.",
    },
}


def bindings():
    for action, defaults in TEMPLATES.items():
        yield {
            "key": "automod.geofences." + action,
            "source": defaults["de"],
            "defaults": defaults,
            "group": "automod",
            "action": action,
        }


def render(action, player_id, *, locale_variables=None, **variables):
    defaults = TEMPLATES[action]
    return player_messages.render(
        "automod.geofences." + action,
        defaults["de"],
        player_id=player_id,
        variables=variables,
        defaults=defaults,
        locale_variables=locale_variables,
    )
