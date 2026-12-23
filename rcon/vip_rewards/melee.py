"""Private melee updates. The counters are snapshots of individual kill events."""

from rcon.vip_rewards.engine import periods

# Resolved once, when the durable notice is reserved for its first send.
RESULT_SLOT = "{vip_result}"


JOKES = {
    "de": (
        (
            "Alle rufen „Deckung!“, du verstehst „Besteck!“",
            "Ladehemmung? Dein Messer hat da einen Trick.",
            "Die Feldküche vermisst schon wieder ein Messer.",
            "Aufklärung meldet Feindkontakt. Sehr, sehr engen.",
            "Du hast die Nachladepause des Gegners sinnvoll genutzt.",
            "Munition gespart. Gegner filetiert.",
            "Er hat den Busch überprüft. Du warst der Busch.",
            "Einmal zurück zur Garni, hauchdünn geschnitten.",
            "Der wollte nur wissen, ob das Messer scharf ist.",
            "Der Scharfschütze hatte dich kurz im Auge. Ohne Zielfernrohr.",
            "Du hast beim Versteckspielen die Regeln geändert.",
            "Festes Schuhwerk, leise Schritte, scharfe Argumente.",
            "Der Kommandant wollte, dass du den Nachschub abschneidest.",
            "Der Funker sagt, die Leitung sei durch. Was hast du getan?",
            "Du bringst ein Messer zur Schießerei. Und gewinnst.",
            "Er fragte nach dem Weg zum HQ. Du hast ihn hingeschickt.",
            "Dein Gewehr hat sich gerade wegen Inaktivität abgemeldet.",
            "Der letzte Blick galt deinem Besteck.",
            "Der Koch empfiehlt heute Jägerschnitzel in Tarnfleck.",
            "Im Nahchat war noch ein deutliches „Huch!“ zu hören.",
        ),
        (
            "Spaten auf Helm. Die Dorfglocke hat Konkurrenz.",
            "Der Pionier bat um einen Hammer. Du hast improvisiert.",
            "Der Spaten hat gesprochen. Der Gegner schweigt.",
            "Du hast den Boden verdichtet. Der Helm war noch dazwischen.",
            "Der Gegner hat jetzt einen eigenen Planquadratmeter.",
            "Eigentlich solltest du nur einen Graben ausheben.",
            "Der Musikzug sucht noch jemanden fürs Schlagzeug.",
            "Du hast beim Verbuddeln der Mine noch was gefunden.",
            "Einmal Scheitel nachziehen, feldgrau und gratis.",
            "Der Helm saß locker. Jetzt sitzt er.",
            "Das war der lauteste Schleichangriff der Runde.",
            "Gartenarbeit erledigt. Der Rasen wehrt sich nicht mehr.",
            "Die Schaufel ist laut Handbuch ein Mehrzweckgerät.",
            "Der Kommandant wollte einen Durchbruch. Am Zaun!",
            "Der wollte Deckung. Jetzt hat er Erde.",
            "Ein kleiner Schritt für dich, ein großer Sprung zum HQ.",
            "Der Feldversuch „Helm oder Glocke?“ ist abgeschlossen.",
            "Klong! Das war kein Stein.",
            "Die Artillerie fragt, wer da ohne Freigabe einschlägt.",
            "Du solltest den Graben ausheben. Der war noch bewohnt!",
        ),
    ),
    "en": (
        ("The field kitchen wants its knife back.", "One less bullet on the expense report."),
        ("The shovel has spoken.", "Dig a trench, they said. A trench!"),
    ),
    "fr": (
        ("La cantine réclame son couteau.", "Encore une balle économisée !"),
        ("La pelle a parlé.", "On avait dit de creuser une tranchée !"),
    ),
}


def progress_text(info, cfg, player, now):
    lang = cfg.message_language
    jokes = JOKES[lang][int(info["spade"])]
    label, week_label, days_label = {
        "de": ("Nahkampf", "Woche", "Tage"),
        "en": ("Melee", "Week", "days"),
        "fr": ("Corps à corps", "Semaine", "jours"),
    }[lang]
    lines = [
        jokes[info["variant"] % len(jokes)],
        f'{label} {info["count"]}/{info["goal"]} · Ziel {cfg.melee.hours:g} h VIP'
        if lang == "de" else f'{label} {info["count"]}/{info["goal"]} · {cfg.melee.hours:g} h VIP',
    ]
    if cfg.weekly.enabled:
        day, week = periods(now, cfg.timezone)
        days = sum(week <= d <= day and seconds >= cfg.weekly.minutes * 60
                   for d, seconds in player.get("days", {}).items())
        lines.append(f"{week_label} {min(days, cfg.weekly.days)}/{cfg.weekly.days} {days_label}")
    return "\n".join([*lines, RESULT_SLOT])


def result_text(grant, cfg, used):
    lang = cfg.message_language
    i = ("de", "en", "fr").index(lang)
    if grant.status == "awarded":
        outcome = f"+{grant.credited_seconds / 3600:g} h VIP " + (
            "gutgeschrieben!", "credited!", "attribuées !")[i]
    elif grant.reason == "progress" and used >= cfg.daily_hours * 3600:
        outcome = ("24-h-Limit erreicht.", "24 h cap reached.", "Limite de 24 h atteinte.")[i]
    elif grant.reason == "progress":
        outcome = ""
    else:
        delay = cfg.opponent_cooldown_minutes
        outcome = {
            "opponent_cooldown": (f"Zählt nicht. Gleicher Gegner innerhalb von {delay} Min.",
                                  f"Same opponent within {delay} min. No point.",
                                  f"Même adversaire en moins de {delay} min. Aucun point."),
            "paused": ("VIP-Zähler pausiert.", "VIP tracking paused.", "Suivi VIP en pause."),
            "daily_budget": ("24-h-Limit erreicht.", "24 h cap reached.", "Limite de 24 h atteinte."),
            "rule_limit": ("Vergabelimit erreicht.", "Award limit reached.", "Limite de gains atteinte."),
            "permanent_vip": ("Du hast schon Dauer-VIP!", "Already permanent VIP!", "Déjà VIP permanent !"),
            "disabled_or_paused": ("Vergabe pausiert.", "Awards paused.", "Attributions en pause."),
        }.get(grant.reason, ("Gutschrift ungeklärt.", "Credit unconfirmed.", "Gain non confirmé."))[i]
    label = ("Letzte 24 h", "Last 24 h", "Dernières 24 h")[i]
    budget = f"{label} · {used / 3600:g}/{cfg.daily_hours:g} h VIP"
    return "\n".join(filter(None, (outcome, budget)))
