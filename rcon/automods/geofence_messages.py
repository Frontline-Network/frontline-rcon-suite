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
        "de": "{zone} ({cell}) – Bitte verlasse die Sperrzone.",
        "en": "{zone} ({cell}) – Please leave the restricted area.",
        "fr": "Zone interdite · {zone} ({cell}) – Veuillez quitter la zone.",
    },
    "warning_timed": {
        "de": "{zone} ({cell}) – Bitte verlasse die Sperrzone. Du hast {seconds} Sekunden Zeit.",
        "en": "{zone} ({cell}) – Leave the restricted area within {seconds} seconds.",
        "fr": "Zone interdite · {zone} ({cell}) – Quittez la zone dans les {seconds} secondes.",
    },
    "punish": {
        "de": "{zone} ({cell}) – Sperrzone nicht rechtzeitig verlassen.",
        "en": "{zone} ({cell}) – You did not leave the restricted area in time.",
        "fr": "Zone interdite · {zone} ({cell}) – Vous n’avez pas quitté la zone à temps.",
    },
    "immediate": {
        "de": "{zone} ({cell}) – Gesperrten Bereich betreten.",
        "en": "{zone} ({cell}) – You entered a restricted area.",
        "fr": "Zone interdite · {zone} ({cell}) – Vous avez pénétré dans une zone interdite.",
    },
    "node_entry": {
        "de": "Du darfst {zone} und den Puffer nur zum Node-Abbau betreten. Kills im HQ und Kills aus dem HQ oder Puffer heraus werden sofort bestraft.",
        "en": "You may enter {zone} and its buffer only to dismantle nodes. Kills inside the HQ and kills from the HQ or buffer are punished immediately.",
        "fr": "Accès à {zone} et à sa marge uniquement pour démanteler les nœuds. Toute élimination dans le QG ou depuis le QG ou sa marge entraîne une sanction immédiate.",
    },
    "node_kill": {
        "de": "Du hast einen Gegner im geschützten HQ oder aus dessen Schutzzone heraus getötet. Der Zutritt zu {zone} und dem Puffer ist nur zum Node-Abbau erlaubt.",
        "en": "You killed an enemy inside a protected HQ or from its protected area. You may only enter {zone} and its buffer to dismantle nodes.",
        "fr": "Vous avez tué un ennemi dans un QG protégé ou depuis sa zone protégée. L’accès à {zone} et à sa marge est réservé au démantèlement des nœuds.",
    },
    "node_rules": {
        "de": "Nur zum Node-Abbau zugänglich · {zones}. Kills im HQ und Kills aus dem HQ oder Puffer heraus werden sofort bestraft.",
        "en": "Node dismantling only · {zones}. Killing an enemy inside an HQ or from the HQ or its buffer results in immediate punishment.",
        "fr": "Démantèlement des nœuds uniquement · {zones}. Toute élimination dans un QG ou depuis le QG ou sa marge entraîne une sanction immédiate.",
    },
    "hq_kill": {
        "de": "Du hast einen Gegner im geschützten HQ ({zone}) getötet. Das gilt auch für Schüsse von außerhalb.",
        "en": "You killed an enemy inside a protected HQ ({zone}). Shots from outside also count.",
        "fr": "Vous avez tué un ennemi dans un QG protégé ({zone}). Les tirs depuis l’extérieur comptent aussi.",
    },
    "hq_warning": {
        "de": "Basecamping ist verboten – Verlasse die Sperrzone.",
        "en": "Basecamping is not allowed – Leave the restricted area.",
        "fr": "Le camping de base est interdit – Quittez la zone protégée.",
    },
    "hq_warning_timed": {
        "de": "Basecamping ist verboten – Verlasse die Sperrzone innerhalb von {seconds} Sekunden.",
        "en": "Basecamping is not allowed – Leave the restricted area within {seconds} seconds.",
        "fr": "Le camping de base est interdit – Quittez la zone protégée dans les {seconds} secondes.",
    },
    "hq_punish": {
        "de": "Basecamping ist verboten – Du hast die Sperrzone nicht rechtzeitig verlassen.",
        "en": "Basecamping is not allowed – You did not leave the restricted area in time.",
        "fr": "Le camping de base est interdit – Vous n’avez pas quitté la zone protégée à temps.",
    },
    "hq_immediate": {
        "de": "Basecamping ist verboten – Du hast die Sperrzone am gegnerischen HQ betreten.",
        "en": "Basecamping is not allowed – You entered the restricted area around the enemy HQ.",
        "fr": "Le camping de base est interdit – Vous avez pénétré dans la zone protégée du QG ennemi.",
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
