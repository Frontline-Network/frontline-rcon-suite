# Spielerassistenz und Discord-Fallakten

Diese Erweiterung ist standardmäßig ausgeschaltet. Bestehende Voice- und
Teamkill-Regeln sowie sämtliche bisherigen Antwortformen bleiben erhalten.
Der Code aktiviert keine Produktivkonfiguration und führt kein Deployment aus.

## Bedienung

Unter **Apps → Discord Report Bot → KI & Report-Admin** gibt es zusätzlich
**Spielerassistenz und Fallakten**. Forum-Ausgabe und Assistenz lassen sich
getrennt einschalten. Das vorhandene Textkanal-Ziel bleibt erforderlich.

Ein Discord-Forum muss bereits existieren. Seine Kanal-ID und optional die IDs
vorhandener Status- oder Kategorie-Tags werden in den Einstellungen hinterlegt.
Der Dienst prüft Guild, Kanaltyp und Zugriffsüberschreibungen vor der Ausgabe:
`@everyone` muss „Kanal ansehen“ verweigert werden. Expliziter Zugriff ist nur
für die konfigurierten Moderatorenrollen und den Bot erlaubt. Discord-Serveradmins
haben weiterhin ihren administrativen Zugriff. Der Bot braucht die normalen
Lese-, Nachrichten-, Thread- und Verlauf-Rechte im Forum; eine pauschale
Administratorberechtigung ist nicht erforderlich.

Neue Moderationsfälle erhalten einen Forumsbeitrag mit drei aktualisierten
Bot-Nachrichten: Übersicht und Entscheidung, Belege und offene Fragen, Dialog und
Verlauf. Meldungen werden als Behauptungen gekennzeichnet. Die Übersicht enthält
Status, Zuständigkeit und nächsten Schritt. Der Verlauf-Button zeigt den gesamten
gespeicherten Verlauf seitenweise. Notizen und Lesezugriffe übernehmen den Fall
nicht. Explizite Übernahme und bestätigte Maßnahmen stoppen die Automatik.
Beim manuellen Abschluss einer Forum-Akte kann die Rückmeldung an den Spieler
geprüft, geändert oder durch Leerlassen unterdrückt werden.

Im bisherigen Textkanal erscheint eine seitenweise Übersicht offener Fälle.
Discord-Archivierung schließt einen Fall nicht ab. Historische Textkanal-Fälle
werden nicht automatisch in das Forum migriert. Doppelmeldungen werden mit dem
vorhandenen offenen Fall verknüpft; zusätzliche Meldungen sind kein neuer Beweis.

Beitragstitel nennen Server, Kategorie und betroffenen Spieler. Kategorie- und
Prioritäts-Tags lassen sich unter den optionalen Filter-Einstellungen zuordnen.
Cheat-Verdacht wird für die menschliche Prüfung priorisiert; dies ist keine
Feststellung eines Regelverstoßes und erlaubt keine automatische Sanktion.

## Regel- und Wissensfreigabe

Serverregeln und öffentliche Hilfe werden als Quelle eingegeben. Der vorhandene
KI-Zugang erstellt daraus einen Entwurf mit Quellenbelegen. Öffentliche Antworten
und interne Regeln werden getrennt angezeigt und können bearbeitet oder entfernt
werden. **Geprüften Entwurf freigeben** speichert eine vom Server vergebene Version,
Inhaltshash, Zeitpunkt und freigebenden Admin. Öffentliche Antworten sind auf 500
Zeichen begrenzt, damit eine freigegebene Antwort vollständig ins Spiel passt.
Jede Freigabe bleibt als eigene
Revision in CRCON erhalten. Ein Entwurf allein aktiviert keine Assistenz.
Regeländerungen benötigen eine neue Freigabe. Regeländerungen und Änderungen der
Assistenzkonfiguration stoppen betroffene laufende Abläufe einschließlich ihrer
delegierten Prüfungen; verspätete Modellergebnisse werden verworfen.

Die Betriebsart **Vorschau** führt zu einer Admin-Entscheidung. **Aktiv** darf
freigegebene Abläufe ausführen. Neue Chat-/Namensmaßnahmen haben eine zusätzliche,
standardmäßig ausgeschaltete Freigabe. Die Freigabe von Kick-Regeln und die
Aktivierung neuer Maßnahmen erfordern die bestehende Kick-Berechtigung.
Die Vorschau übernimmt neu eingehende Reports zur manuellen Bewertung. Für diese
Fälle werden auch delegierte automatische Maßnahmen unterdrückt.

Freie semantische Regeln bleiben manuell. Neue automatische Chat-Maßnahmen
erfordern einen exakt freigegebenen vollständigen Chattext, verifizierte aktuelle
Logs und dieselbe bestätigte Spielersitzung. Ein Hinweis muss nachweislich
zugestellt sein. Ein Kick benötigt eine **neue** passende Beobachtung nach diesem
Hinweis, eine weiterhin gültige Freigabe und eine zugestellte Moderationsakte.
Eine unveränderte Anzeige eines Spielernamens beweist keine neue Handlung oder
die Möglichkeit einer Namensänderung; hier gibt es keinen automatischen Kick.
Cheat-Verdacht, widersprüchliche Belege und Banns bleiben manuell.

Nach einem zugestellten Hinweis kann eine erneute vollständige Live-Prüfung den
Fall auch ohne weitere Maßnahme abschließen: bei einer bestätigten
Namenskorrektur oder ohne weiteren passenden Chat-Verstoß im geprüften Zeitraum.
Der Timer plant diese Prüfung; fehlender Kontext oder unvollständige Logs lassen
den Fall offen. Allein der Ablauf einer Frist schließt ihn nicht ab.

Voice und Teamkills verwenden ihre bestehenden Prüfungen. Bei Rückfragen wird
der vollständige Dialog zusätzlich zur unveränderten Originalmeldung an deren
Einordnung übergeben. Ursprüngliche und aktuelle Spielerzuordnung sowie
Verbindungssitzungen werden weiterhin verglichen. Die Assistenz schaltet eine
deaktivierte bestehende Voice-/Teamkill-Regel nicht ein.

## Spielerführung und Ausfälle

Die primäre Kontaktmöglichkeit bleibt die direkte Spielnachricht. Spieler brauchen
weder Discord noch Fallnummern. Der Bot bestätigt den Eingang, stellt höchstens
zwei Rückfragen und verwendet für öffentliche Antworten ausschließlich
freigegebenes Wissen. Rückfragen stammen aus einem sicheren übersetzten Katalog;
freie Modelltexte können keine internen Regeln als Spielernachricht versenden.
Interne Prüfhinweise und die Identität des Melders erscheinen nicht in Hinweisen
an den gemeldeten Spieler. Das optionale Discord-Spielerpanel unterstützt auch
allgemeine Meldungen und private Rückfragen für nicht verknüpfte Spieler.

Die Antwortfrist beginnt erst nach bestätigter Zustellung: standardmäßig 120
Sekunden, mit einer Erinnerung nach 60 Sekunden. Eine fehlende Antwort beendet
den Fall nicht. Bei einer Übergabe gibt es eine ehrliche Warteinformation und
einmal nach fünf Minuten einen weiteren Hinweis. Danach werden nur Änderungen
gemeldet. Unklare Zustellungen oder Maßnahmen werden nicht blind wiederholt.
Voice-Fragen und allgemeine Rückfragen dürfen sich beim selben Spieler nicht
überlappen. Alle bisherigen Voice-Kommandos und kurzen Antworten bleiben gültig.

Modellanfragen nutzen ausschließlich den bereits konfigurierten API-Key oder
Codex-Zugang, ohne kostenpflichtigen Ausweichanbieter. Es gibt höchstens sechs
Assistenzaufrufe je Fall. Die vorhandene Voice-/Teamkill-Einordnung behält ihren
eigenen begrenzten Aufruf. Eine Anfrage wird vor dem Netzwerkaufruf reserviert.
Nur eine explizite Rückmeldung „nicht gestartet, belegt“ erlaubt einen weiteren
Zulassungsversuch innerhalb des Zeitlimits. Timeout oder unbekanntes Ergebnis
führen zur manuellen Prüfung.

CRCON speichert Originaltexte, Dialoge, Belegreferenzen und tatsächliche
Zustellergebnisse. Zentral werden nur technische Zuordnungen, Statuswerte,
Discord-IDs, Hashes und Nutzungszahlen gespeichert. Der neue AI-Vertrag hat
Version 1; das bisherige Ereignisformat bleibt kompatibel. Die neue Konfiguration
liegt in einer eigenen `ReportAssistanceUserConfig`-Zeile und erweitert die alte,
streng validierte `ReportAdminUserConfig` nicht.

## Gestufter Pilot und Rückfall

1. Vollständige CI abwarten: Backend mit PostgreSQL/Redis, zentrale SQLite- und
   PostgreSQL-Tests einschließlich parallelem Start/Forum-Projektion, expliziter
   DST-Test ohne Skip, Frontend-Build und Browser-Tests.
2. Vor einem später beauftragten Deployment Datenbanken, Redis, Konfigurationen,
   Compose-Dateien und konkrete Image-IDs sichern; Wiederherstellung der Sicherung
   prüfen und beide bisherigen Images für den Rückfall behalten.
3. Zuerst den zentralen Dienst aktualisieren, anschließend RCON3 mit zusammen
   geprüften Backend-/Frontend-Images. Die Feature-Schalter bleiben zunächst aus.
4. Privates Forum prüfen und nur die Forum-Ausgabe einschalten. Akten, Aktionen,
   Tags, Rollen, offene Übersicht und Archivierung mit Testfällen prüfen.
5. Regeln/Wissen freigeben, Assistenz zunächst in Vorschau prüfen. Danach Hilfe
   und Spielerführung aktivieren; neue Maßnahmen bleiben zunächst ausgeschaltet.
6. Neue Maßnahmen erst nach freigegebenen Testfällen einschalten. Bestätigte
   Fehlhandlungen, unklare Aktionen, fehlende Zustellungen oder Rollenfehler
   stoppen den Pilot. Erfasste Fälle bleiben zur manuellen Bearbeitung erhalten.

Für einen Rückfall zunächst Assistenz, neue Maßnahmen und Forum-Ausgabe über die
neuen Einstellungen ausschalten. Der Backend-Outbox veröffentlicht offene
Forum-Fälle wieder als Karten im bisherigen Textkanal. Vor einem Downgrade auf
einen alten zentralen Dienst deren bestätigte Zustellung prüfen. Alte Forum-Akten
und CRCON-Journale bleiben erhalten; die ursprünglichen Forum-Buttons werden nach
der Umstellung nicht mehr als aktuelle Aktionsquelle akzeptiert. Danach zuerst
RCON3, anschließend den zentralen Dienst auf die gesicherten Images zurücksetzen.
Neue Daten nicht durch eine ältere Datenbanksicherung überschreiben, solange kein
ausdrücklicher Datenbank-Restore erforderlich und freigegeben ist.

Bei einem unbekannten Discord-POST-Ergebnis sucht der Dienst nach der eindeutig
zugehörigen Bot-Nachricht. Er legt keine zweite Akte an, wenn das Ergebnis nicht
bestätigt werden kann. Eine solche Zustellung bleibt fehlerhaft/offen und muss
anhand der vorhandenen Akte und der technischen Zuordnung überprüft werden.

## Gedrosselte Zustellung und Profilentwürfe

Die Outbox fasst überholte `assistance_layout`-Aufträge je Fall zusammen. Die
ursprünglichen Ereignisse bleiben im Journal; nur deren überholte Zustellungen
werden mit `superseded_layout:<event-id>` abgeschlossen. Der neueste gewünschte
Stand bleibt offen. Neue Reports und Aktionen stehen vor dieser Hintergrundarbeit.
Die Forum-Einrichtung gilt zunächst für neue Reports. Bisherige Textkarten bleiben
erhalten. Layout-Aufträge werden nur für bereits bestätigte Forum-Akten erzeugt;
überholte Aufträge für reine Textkarten bestätigt der Dienst ohne Discord-Aufruf.
Bereits bestätigte Zustellungen erzeugen keine zweite Akte.

Ein gemeinsamer Redis-Schlüssel pro Installation begrenzt die Zustellung auf
einen laufenden HTTP-Aufruf und mindestens 1,5 Sekunden Abstand nach dessen Ende.
Reine Bestätigungen ohne Discord-Aufruf können nach 0,1 Sekunden weiterlaufen.
Eine Ratenbegrenzung pausiert auch andere Worker dieser Installation entsprechend
`Retry-After`. Bei Redis-Ausfall wird die Zustellung angehalten. Der zentrale
Discord-Dienst taktet zusätzlich die Bot- und Kanalanfragen und beachtet die
Discord-Budgetheader. Er wiederholt keinen HTTP-Aufruf automatisch. Dadurch
werden Bestandsaufträge kontrolliert abgearbeitet, ohne das Limit hochzusetzen.
Externe Ratenbegrenzungen bleiben möglich und werden als Wartezeit behandelt.

Profilentwürfe erhalten ein eigenes KI-Zeitbudget von 90 Sekunden; Live-Fälle
behalten 35 Sekunden. Backend und mitgelieferter Nginx-Proxy warten 100 bzw.
110 Sekunden. Ein zusätzlicher Hosting-Proxy muss vor dem Rollout ebenfalls
mindestens 110 Sekunden erlauben. Fehlerprotokolle unterscheiden Zeitüberschreitung,
ungültige strukturierte Antworten und Anbieterfehler, ohne Quelltexte oder
Zugangsdaten zu protokollieren. Unklare KI-Aufrufe werden nicht automatisch
wiederholt; Freigabe und Aktivierung bleiben separate Administratorschritte.

Foren und Tags werden aus dem verbundenen Discord-Server ausgewählt. Passende
vorhandene Tags werden anhand ihres Namens vorgeschlagen, ohne Tags oder Kanäle
anzulegen. Tags bleiben optional; bei einem Forum mit Tag-Pflicht wird ein
Standard-Tag aus der Liste ausgewählt. Vor dem Einschalten prüft der Dienst den
privaten Zugriff, die konfigurierten Adminrollen und die effektiven Bot-Rechte.
Ein anderes Zielforum kann erst gewählt werden, wenn die offenen Forum-Akten
abgeschlossen sind; so bleiben ihre Zustellung und Aktionen erreichbar.
Die eigene Forum-Speicheraktion verändert weder die KI-Freigabe noch laufende
Spieler-Dialoge. Eine Änderung der Forum-Ausgabe ist keine neue Regel-Freigabe.
