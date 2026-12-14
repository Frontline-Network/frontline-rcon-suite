# Aurora auf dem Smartphone

Die drei Ausgangsansichten des freigegebenen Entwurfs sind die Live-Liste, das hochziehbare Spielermenü und die Vorlagenauswahl. Die Screenshots zeigen die Umsetzung mit lokalen Beispieldaten. Die Namen, Spielstände und Texte stammen aus der Demo.

| Live-Spieler in Khe Sanh | Spieleraktionen | Nachrichtenvorlagen |
| --- | --- | --- |
| ![Live-Liste mit Teamwahl](list.jpg) | ![Menü mit Profil, Beobachten und Moderation](actions.jpg) | ![Mikrofonpflicht ist ausgewählt](templates.jpg) |

| Live-Spieler in Foy | Gespeicherte Gründe | Bearbeitbarer Entwurf |
| --- | --- | --- |
| ![HLL bei Nacht](foy.jpg) | ![Ausgewählter Teamkill-Grund](grounds.jpg) | ![Empfänger und Vorschau vor der Ausführung](kick-filled.jpg) |

## Gestaltung und Bedienung

Der Kartenkopf zeigt Server, Belegung, Karte und Restzeit. Ein Wechsel zwischen HLL und HLL Vietnam wechselt auch das Motiv. Khe Sanh hat ein eigenes Hintergrundbild. Fehlen passende Kartendaten, bleibt der Farbverlauf sichtbar. Die Liste zeigt beim Antippen den ausgewählten Spieler. Vorhandene Warnungen, VIP- und Beobachtungsmarkierungen bleiben erhalten.

Das Menü lässt sich am Griff öffnen und schließen. Ein zusätzlicher Textknopf öffnet die Details auch ohne Wischgeste. Der Zugriff auf Spieleraktionen richtet sich weiterhin nach den Berechtigungen. Die Bildschirmtastatur öffnet sich erst beim Tippen in ein Textfeld.

In der Vorlagenauswahl markiert ein Tipp den gewünschten Text. **Vorlage übernehmen** kopiert ihn in den Entwurf. Zurück lässt den Entwurf unverändert. Erst die separate Aktion im Formular schickt ihn ab. Bei erforderlicher zweiter Bestätigung bleibt auch diese erhalten.

## Seitenübersicht

Die Smartphone-Ansicht von Aurora gilt unter 900 Pixeln Breite. Die Galerie umfasst 93 Aufnahmen. Dazu zählen unterschiedliche Zustände derselben Ansicht und mehrere Einstellungsseiten, die dieselbe Formularstruktur verwenden.

| Bereich | Mobile Bedienung |
| --- | --- |
| Server und Live | Die Serverübersicht verlinkt direkt zu Teams, Karten, Autobalancer, Automatisierung, Diensten und Einstellungen. Unter „Details & Monitor“ zeigt die Live-Karte die Erfassung. |
| Meldungen und Sperrlisten | Offene Meldungen sind direkt unter der Auswahl des Bearbeitungsstands zu sehen. Weitere Kennzahlen lassen sich aufklappen. In der Listenverwaltung bleiben Hinweise zu ausstehenden Prüfungen sichtbar. |
| Akten und Profile | Die Suche, der Filter und der Einstieg in die Mehrfachauswahl stehen vor den Ergebnissen. Ein Antippen des Namens öffnet die Akte. Das Menü rechts öffnet die erlaubten Aktionen. Die Bereichswahl im Profil zeigt auch lange Namen vollständig an. |
| Statistiken und Protokolle | Die Live-Statistik fasst Kills, Tode, Spielzeit, K/D und Teamkills pro Spieler zusammen. Bei Live-Sitzungen ist die Tabelle weiter verfügbar. Filter im Spielarchiv und im Spielerverlauf sind aufklappbar. |
| Karten | Bei einem Wechsel sind die aktuelle und die nächste Karte nebeneinander zu sehen. Erst die Bestätigung löst die Aktion aus. Im Katalog sind Modus und Wetter über „Filter“ erreichbar. |
| Vorlagen und Kampagnen | Die Bibliothek zeigt eine Vorschau pro Eintrag. Ein Tipp auf einen Suchtreffer öffnet genau diesen Eintrag. Beim Rückweg bleibt die Suche erhalten. Zusammenfassungen von Kampagnen und der Begrüßung lassen sich aufklappen. |
| Dienste und Regeln | Die Bereichsauswahl öffnet eine Liste von unten. Eingaben bleiben beim Wechsel zwischen Regelabschnitten erhalten. Bei einer offenen Änderung im Konfigurationseditor fragt die App vor dem Verlassen nach. |
| Integrationen | Die Übersicht bietet Suche und Kategorien. Ein Modul öffnet seinen Editor mit eigenem Umschalter. Der Rückweg führt zur Übersicht. |
| Apps und Verwaltung | Auf der App-Seite lassen sich Zusatzinformationen pro App einblenden. Die Verwaltung hat eine Bereichsauswahl und separate Mobilstile im eingebetteten Django-Dokument. |

| Spielerakten | Kartenwechsel | Vorlagenbibliothek |
| --- | --- | --- |
| ![Suche, Filter und Mehrfachauswahl](records.jpg) | ![Aktuelle und nächste Karte mit Katalog](maps.jpg) | ![Vorlagen mit Textvorschau](library.jpg) |

| Spielhistorie | Level-Regeln | Integrationen |
| --- | --- | --- |
| ![Sitzungen im Spielerprofil](history.jpg) | ![Aktiver Abschnitt und Zusammenfassung](rules.jpg) | ![Editor eines Moduls](integration.jpg) |

| Teams | Meldungen | Live-Sitzungen |
| --- | --- | --- |
| ![Teamübersicht mit Filtern](team.jpg) | ![Warteschlange](incidents.jpg) | ![Spielerliste mit K/D und Tabellenumschaltung](sessions.jpg) |

## Prüfschritte mit lokalen Daten

1. Unter **Spielerakten** die Aktionen einer Person öffnen und schließen. Danach **Auswählen** antippen, eine Person markieren und die Auswahl mit **Fertig** beenden.
2. Unter **Nachrichtenvorlagen** nach „Serverregeln“ suchen. Den Treffer öffnen und **Bearbeiten** wählen. Titel und Text müssen zum Treffer gehören. Über **Abbrechen** und **Vorlagenbibliothek** zurückkehren. Die Suche bleibt erhalten.
3. In den **Level-Regeln** den Mindestwert ändern, den Abschnitt wechseln und zurückkehren. Den Wechsel zu einer anderen Seite abbrechen. Der Entwurf und die Speicheraktion bleiben sichtbar.
4. Eine Integration direkt öffnen. Über das Menü zu einer anderen Integration wechseln, ins Querformat drehen und zur ersten Integration zurückkehren.

## Prüfung und Grenzen

- Der visuelle Vergleich im internen Browser bei 390 × 844 Pixeln umfasste beide Kartenmotive, Spieleraktionen, Vorlagen und den Kickdialog. Der ausgewählte Grund steht direkt über dem Textfeld. Die zusätzliche Empfängervorschau zeigt den Text, den der Spieler erhält.
- Ein lokaler Durchlauf mit Testdaten prüfte 99 Routen einschließlich alter und neuer Integrationspfade bei 320 × 670, 360 × 800 und 844 × 390 Pixeln auf Seitenüberlauf, abgeschnittene Bedienelemente außerhalb lokaler Scrollbereiche und Laufzeitfehler. Dieser Durchlauf prüft das Layout. Er deckt keine vollständigen Schreibvorgänge für alle Einstellungen ab.
- Die eingebettete Administration wurde separat mit der Django-Testdatenbank und gerenderten Ansichten für Übersicht, Benutzerliste, Benutzer und Gruppe bei 320, 360 und 844 Pixeln geprüft.
- Dauerhafte Regressionstests stehen in [aurora-mobile.spec.mjs](../../rcongui/e2e/aurora-mobile.spec.mjs), [aurora-pages.spec.mjs](../../rcongui/e2e/aurora-pages.spec.mjs), [aurora-workflows.spec.mjs](../../rcongui/e2e/aurora-workflows.spec.mjs) und [aurora-match-status.spec.mjs](../../rcongui/e2e/aurora-match-status.spec.mjs). Die ersten drei starten mit leeren Browserdaten. Der bestehende Playwright-Standard bildet eine gespeicherte Vanguard-Auswahl ab.
- Das Manifest startet die Web-App in der Live-Ansicht. Der Betrieb setzt eine Verbindung zum RCON voraus. Es gibt keinen Offline-Speicher für Moderationsbefehle.
- Vor der Freigabe auf iOS und Android vom Homescreen starten, die Tastatur mit langen Gründen öffnen und in beide Richtungen drehen. Auf einem Testserver Anmeldung, Passwortwiederherstellung und echte Rechteprofile prüfen. Es wurden keine Befehle an echte Spieler gesendet.
