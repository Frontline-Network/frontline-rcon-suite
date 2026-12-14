# Aurora auf dem Smartphone

Die drei Ausgangsansichten des freigegebenen Entwurfs sind die Live-Liste, das hochziehbare Spielermenü und die Vorlagenauswahl. Die Screenshots zeigen die Umsetzung mit lokalen Beispieldaten. Die Namen, Spielstände und Texte stammen aus der Demo.

| Live-Spieler in Khe Sanh | Spieleraktionen | Nachrichtenvorlagen |
| --- | --- | --- |
| ![Live-Liste mit Teamwahl](list.jpg) | ![Menü mit Profil, Beobachten und Moderation](actions.jpg) | ![Mikrofonpflicht ist ausgewählt](templates.jpg) |

| Live-Spieler in Foy | Gespeicherte Gründe | Bearbeitbarer Entwurf |
| --- | --- | --- |
| ![HLL bei Nacht](foy.jpg) | ![Ausgewählter Regelverstoß](grounds.jpg) | ![Empfänger und Vorschau vor der Ausführung](kick-filled.jpg) |

## Gestaltung und Bedienung

Der Kartenkopf zeigt Server, Belegung, Karte und Restzeit. Ein Wechsel zwischen HLL und HLL Vietnam wechselt auch das Motiv. Khe Sanh hat ein eigenes Hintergrundbild. Fehlen passende Kartendaten, bleibt der Farbverlauf sichtbar. Die Liste zeigt beim Antippen den ausgewählten Spieler. Vorhandene Warnungen, VIP- und Beobachtungsmarkierungen bleiben erhalten.

Das Menü lässt sich am Griff öffnen und schließen. Ein zusätzlicher Textknopf öffnet die Details auch ohne Wischgeste. Der Zugriff auf Spieleraktionen richtet sich weiterhin nach den Berechtigungen. Die Bildschirmtastatur öffnet sich erst beim Tippen in ein Textfeld.

In der Vorlagenauswahl markiert ein Tipp den gewünschten Text. **Vorlage übernehmen** kopiert ihn in den Entwurf. Zurück lässt den Entwurf unverändert. Erst die separate Aktion im Formular schickt ihn ab. Bei erforderlicher zweiter Bestätigung bleibt auch diese erhalten.

## Seitenübersicht

| Bereich | Mobile Bedienung |
| --- | --- |
| Live, Teams und Live-Karte | Die Suche bleibt oben. Spielstand, Balance und Filter lassen sich aufklappen. Auf der Karte liegen Erfassung und Monitor unter „Details & Monitor“. |
| Meldungen und Moderation | Kompakte Kennzahlen schaffen Platz für die Warteschlange. In den Sperrlisten lassen sich Filter aufklappen. Sammelaktionen und Seitenauswahl haben Platz oberhalb der Navigation. |
| Spielerakten und Profile | Die Liste trennt Level und Plattform von der letzten Aktivität. Detailseiten haben einen Rückweg. Der Schalter für exakte Treffer steht unter dem Suchfeld. |
| Statistiken und Protokolle | Live-Sitzungen starten mit einer auswählbaren Spielerliste und Detailansicht von unten. Die vollständige Tabelle ist umschaltbar. Die Protokollnavigation darf umbrechen. |
| Kartenverwaltung, Server, Dienste und Automatisierung | Einheitliche Reiter und Eingaben, kompakte Aktionsleisten und Abstand zur Systemleiste. Die jeweilige Konfiguration behält ihre eigene Prüfung und Freigabe. |
| Vorlagen, Nachrichten und Integrationen | Ein Auswahlfeld zeigt die aktuelle Vorlagenkategorie. Ein geöffnetes Integrationsmodul rückt auf dem Smartphone in den sichtbaren Bereich. |
| Konto, Apps, Dokumentation und Administration | Die Anmeldung verwendet das vorhandene Frontline-Motiv. Die übrigen Bereiche verwenden die gemeinsamen Mobilstile. Die eingebettete Django-Verwaltung hat eigene Regeln für Karten, Tabellen, Formulare und Aktionen. |

| Teams | Meldungen | Live-Sitzungen |
| --- | --- | --- |
| ![Teamübersicht mit Filtern](team.jpg) | ![Warteschlange](incidents.jpg) | ![Spielerliste mit K/D und Tabellenumschaltung](sessions.jpg) |

## Prüfung und Grenzen

- Der visuelle Vergleich im internen Browser bei 390 × 844 Pixeln umfasste beide Kartenmotive, Spieleraktionen, Vorlagen und den Kickdialog. Der ausgewählte Grund steht direkt über dem Textfeld. Die zusätzliche Empfängervorschau zeigt den Text, den der Spieler erhält.
- Ein lokaler Durchlauf mit Testdaten prüfte 99 Routen einschließlich alter und neuer Integrationspfade bei 320 × 670, 360 × 800 und 844 × 390 Pixeln auf Seitenüberlauf, abgeschnittene Bedienelemente außerhalb lokaler Scrollbereiche und Laufzeitfehler. Dieser Durchlauf prüft das Layout. Er deckt keine vollständigen Schreibvorgänge für alle Einstellungen ab.
- Die eingebettete Administration wurde separat mit der Django-Testdatenbank und gerenderten Ansichten für Übersicht, Benutzerliste, Benutzer und Gruppe bei 320, 360 und 844 Pixeln geprüft.
- Dauerhafte Regressionstests stehen in [aurora-mobile.spec.mjs](../../rcongui/e2e/aurora-mobile.spec.mjs), [aurora-pages.spec.mjs](../../rcongui/e2e/aurora-pages.spec.mjs) und [aurora-match-status.spec.mjs](../../rcongui/e2e/aurora-match-status.spec.mjs). Die ersten beiden starten mit leeren Browserdaten. Der bestehende Playwright-Standard bildet eine gespeicherte Vanguard-Auswahl ab.
- Das Manifest startet die Web-App in der Live-Ansicht. Der Betrieb setzt eine Verbindung zum RCON voraus. Es gibt keinen Offline-Speicher für Moderationsbefehle.
- Vor der Freigabe auf iOS und Android vom Homescreen starten, die Tastatur mit langen Gründen öffnen und in beide Richtungen drehen. Auf einem Testserver Anmeldung, Passwortwiederherstellung und echte Rechteprofile prüfen. Es wurden keine Befehle an echte Spieler gesendet.
