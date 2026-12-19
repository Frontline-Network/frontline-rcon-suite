"""Player-facing report text. The Discord channel has its own language."""

from rcon import player_messages

STATUS = {
    "received": {
        "de": "Dein Admin-Report ist eingegangen.",
        "en": "We received your report.",
        "fr": "Nous avons reçu ton signalement.",
    },
    "claimed": {
        "de": "Dein Admin-Report wird jetzt bearbeitet.",
        "en": "An admin is reviewing your report.",
        "fr": "Un admin examine ton signalement.",
    },
    "resolved": {
        "de": "Dein Admin-Report wurde abgeschlossen.",
        "en": "Your report has been resolved.",
        "fr": "Ton signalement a été traité.",
    },
    "dismissed": {
        "de": "Dein Admin-Report wurde abgelehnt.",
        "en": "Your report was dismissed.",
        "fr": "Ton signalement a été rejeté.",
    },
}
DEFAULT_REPORTER_TEMPLATES = {key: texts["de"] for key, texts in STATUS.items()}

PROMPTS = {
    "prompt": {
        "de": (
            "Hallo! Was ist passiert? Nenne bitte auch den Spieler oder das Squad, um das es geht. "
            "Antworte innerhalb von zwei Minuten in deiner Sprache im Spielchat. "
            "Dein Team oder Squad kann deine Antwort lesen."
        ),
        "en": (
            "Hi! How can I help? Please tell me what happened. "
            "If someone is involved, include their player or squad name. "
            "Reply in your own language in game chat within two minutes. "
            "Your team or squad can see your chat reply."
        ),
        "fr": (
            "Bonjour ! Que s’est-il passé ? Précise le nom du joueur ou de l’escouade concernée. "
            "Réponds dans ta langue dans le chat du jeu dans les deux minutes. "
            "Ton équipe ou ton escouade peut lire ta réponse."
        ),
    },
    "explicit_prompt": {
        "de": "Hallo! Schreibe !admin und danach, was passiert ist, in den Spielchat. Du kannst in deiner Sprache schreiben.",
        "en": (
            "Hi! How can I help? Please type !admin followed by what happened in game chat. "
            "You can write in your own language."
        ),
        "fr": "Bonjour ! Dans le chat du jeu, écris !admin puis explique ce qui s’est passé dans ta langue.",
    },
    "detail": {
        "de": "Was ist im Spiel passiert? Eine kurze Beschreibung reicht.",
        "en": "What happened in the game? A short description is enough.",
        "fr": "Que s’est-il passé en jeu ? Une courte description suffit.",
        "pl": "Co się stało w grze? Wystarczy krótki opis.",
        "nl": "Wat is er in het spel gebeurd? Een korte beschrijving is genoeg.",
    },
}

RECEIPTS = {
    "review": {
        "de": "Deine Cheatmeldung zu {target_name} ist eingegangen. Die Daten werden geprüft; Admins entscheiden über Maßnahmen.",
        "en": "Your cheat report about {target_name} was received. Evidence is being reviewed; admins decide on any action.",
        "fr": "Votre signalement de triche concernant {target_name} a été reçu. Les preuves sont examinées ; les administrateurs décident des mesures à prendre.",
    },
    "kicked": {
        "de": "Deine Meldung wurde bearbeitet: {target_name} wurde vom Server gekickt.",
        "en": "Your report was handled: {target_name} was kicked from the server.",
        "fr": "Votre signalement a été traité : {target_name} a été expulsé du serveur.",
    },
}


def definition(key, source=None):
    if key in STATUS:
        original = DEFAULT_REPORTER_TEMPLATES[key]
        if not isinstance(source, str) or (key == "received" and not source):
            source = original
        # A community's own wording may contain different promises or instructions.
        defaults = STATUS[key] if source == original else {}
    else:
        defaults = PROMPTS[key] if key in PROMPTS else RECEIPTS[key]
        source = defaults["en"]
    return {
        "key": f"reports.{key}",
        "group": "reports",
        "action": "message",
        "source": source,
        "defaults": defaults,
    }


def bindings(templates):
    for key in STATUS:
        yield definition(key, templates.get(key))
    for key in (*PROMPTS, *RECEIPTS):
        yield definition(key)


def render(key, reporter_id, *, source=None, legacy=None, **variables):
    item = definition(key, source)
    if key in STATUS:
        legacy = item["source"]
    if not reporter_id:
        return legacy if legacy is not None else item["source"]
    value = player_messages.render(
        item["key"],
        item["source"],
        player_id=reporter_id,
        defaults=item["defaults"],
        variables=variables,
    )
    # Disabled routing and failed lookups must preserve the configured receipt
    # language or the existing chat follow-up, including bilingual messages.
    if legacy is not None and not isinstance(value, player_messages.LocalizedText):
        return legacy
    return value
