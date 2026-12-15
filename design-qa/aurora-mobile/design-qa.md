# Aurora auf dem Smartphone

Die 93 Ansichten sind mit lokalen Beispieldaten bei 390 × 844 Pixeln aufgenommen. Jede Nummer entspricht dem gleich nummerierten Entwurf. Die Übersicht enthält auch Dialogzustände und Unterseiten, die dieselbe Formularlogik verwenden. Namen, Serverstände und Versionsangaben im Update-Kanal sind Testdaten.

| Bildübersicht | Enthaltene Ansichten |
| --- | --- |
| [01–06 · Spieleraktionen](views-01.jpg) | Live · Khe Sanh, Menü hochziehen, Nachricht auswählen, Live · Foy, Kickgrund auswählen, Text vor dem Kicken prüfen |
| [07–12 · Live und Server](views-02.jpg) | Serverübersicht, Meldungen, Teams, Live-Karte, Autobalancer, Mobile Übersicht |
| [13–24 · Moderation](views-03.jpg) | Spielerakten, Profil, Identitäten, Beweise, Moderationsverlauf, Vorfälle, Spielhistorie, Spielerprotokoll, Sperrlisten, Listen verwalten, VIP-Verwaltung, Wortfilter |
| [25–31 · Statistiken](views-04.jpg) | Live-Statistik, Live-Sitzungen, Spiele, Spielverlauf, Spielprotokolle, Sitzungsereignisse, Audit-Protokolle |
| [32–39 · Karten](views-05.jpg) | Karte wechseln, Rotation, Kartenfolge, Rotation einstellen, Sektoren, Abstimmung, Kartenpool, Abstimmung einstellen |
| [40–47 · Nachrichten](views-06.jpg) | Nachrichtenvorlagen, Gründe, Sprachen und Übersetzungen, Servermeldungen, Begrüßung, Begrüßungsvorlagen, Meldungsvorlagen, Automatische Vorlagen |
| [48–58 · Einstellungen](views-07.jpg) | Allgemein, Spiel, Servername, Admin-Kamera, App und Werkzeuge, Konsolen-Admins, Dienste, Spielserver, RCON, Steam, Log-Stream |
| [59–72 · Automatisierung](views-08.jpg) | Automatische Einstellungen, Level-Regeln, Truppführung, Seeding, Solo-Panzer, VAC, Teamkill, Namensfilter, Seeder-VIP, VIP-Belohnungen, Match-Statistiken, VIP-Bereinigung, Killrate, Autobalancer |
| [73–86 · Integrationen](views-09.jpg) | Übersicht, Audit, Admin-Ruf, Beobachtung, Kamera, Chat, Kills, Log-Zeilen, Scoreboard, Chat-Befehle, RCON-Befehle, Hosting, Apps, Discord Report Bot |
| [87–93 · Verwaltung](views-10.jpg) | Anmeldung, Administration, Benutzerliste, Benutzer bearbeiten, Gruppe bearbeiten, Update-Kanal, Dokumentation |

## Einstellungen, Filter und mobile Dialoge

Im letzten Durchgang wurden 99 Routen mit lokalen Testdaten bei 320 × 710, 390 × 844 und 844 × 390 Pixeln aufgerufen. Davon gehören 65 zu den Einstellungen. Elf davon sind frühere Adressen der Integrationen, die dieselben Editoren öffnen. Weitere 129 Aufnahmen zeigen Unterbereiche, Dialoge und Varianten der Spielerakte. Die drei Passwortseiten wurden jeweils im Fehlerzustand und mit simulierter erfolgreicher Formularinitialisierung geprüft. Es wurde kein Passwort geändert und keine E-Mail ausgelöst. Bei der eingebetteten Administration deckt dieser Routentest den Rahmen ab.

| Rundenzeiten | Rollen | Spielerfilter |
| --- | --- | --- |
| <img width="245" src="phone-timers.jpg" alt="Rundenzeit ändern"> | <img width="245" src="phone-roles.jpg" alt="Geschützte Rollen auswählen"> | <img width="245" src="phone-filters.jpg" alt="Spieler filtern"> |

| VIP-Vergaben | Theme und Farben | VIP hinzufügen |
| --- | --- | --- |
| <img width="245" src="phone-awards.jpg" alt="VIP-Vergabe prüfen"> | <img width="245" src="phone-themes.jpg" alt="Darstellung und Farben"> | <img width="245" src="phone-vip.jpg" alt="VIP anlegen"> |

[17 zusätzliche Touch-Tests](../../rcongui/e2e/aurora-settings-phone.spec.mjs) prüfen die Rundenzeit, das Öffnen einer früheren Runde im Autobalancer, rollenbezogene Levelgrenzen, das Einfügen von Platzhaltern, Auswahl und Rücknahme von Ausnahmen, Simulation, Chatbefehle, VIP-Journal, Kalender, vier Filterformulare, Theme-Vorschau, ältere Spielerakten und die Feldabstände der Match-Statistiken. Auf Geräten bleiben die Systemtastatur, der Start vom Homescreen und die reale Anmeldung separat zu prüfen.

## Live-Protokoll und Spielerakte

Die folgenden Aufnahmen ergänzen die Bildübersichten um die aktualisierten mobilen Abläufe. Sie zeigen lokale Testdaten einschließlich eines Beispielchats.

| Im Live-Protokoll | Ereignisse auswählen |
| --- | --- |
| ![Chat mit Zeit, Spieler und Nachricht](phone-log.jpg) | ![Ereignistypen und Anzeige im Auswahlmenü](phone-log-filters.jpg) |

| In der Spielerakte | Spieler und Konto |
| --- | --- |
| ![Profil mit Aktionen, Notiz und offenen Vorfällen](phone-player.jpg) | ![Kontodaten und kopierbare Kennungen eines Offline-Spielers](phone-account.jpg) |

1. Unter **Live** über die Ansichtssteuerung **Protokoll** öffnen. **Chat** auswählen und über das Filtersymbol die **Erweiterten Filter** öffnen. Zwei Ereignistypen markieren, **Fertig** wählen und den Entwurf abbrechen. Die bisherige Auswahl bleibt erhalten.
2. Unter **Anzeige anpassen** die Vorschau für Schriftgröße und Abstand testen. Die Änderungen werden erst beim Speichern übernommen.
3. Eine Spielerakte öffnen und auf den Bereich mit dem Avatar tippen. Lange Steam- und EOS-Kennungen müssen bei 320 Pixeln Breite vollständig kopierbar bleiben. In **Identität** zwischen **Soldat** und **Konto** wechseln. Berechtigungen für Notizen und Aktionen gelten auch auf dem Smartphone.

## Moderation

| Live-Spieler in Khe Sanh | Spieleraktionen | Nachrichtenvorlagen |
| --- | --- | --- |
| ![Live-Liste mit Teamwahl](list.jpg) | ![Menü mit Profil, Beobachten und Moderation](actions.jpg) | ![Mikrofonpflicht ist ausgewählt](templates.jpg) |

| Live-Spieler in Foy | Gespeicherte Gründe | Bearbeitbarer Entwurf |
| --- | --- | --- |
| ![HLL bei Nacht](foy.jpg) | ![Ausgewählter Teamkill-Grund](grounds.jpg) | ![Empfänger und Vorschau vor der Ausführung](kick-filled.jpg) |

## Gestaltung und Bedienung

Der Kartenkopf zeigt Server, Belegung, Karte und Restzeit. Ein Wechsel zwischen HLL und HLL Vietnam wechselt auch das Motiv. Khe Sanh und Foy bei Nacht haben eigene Hintergrundbilder. Für die anderen Karten nutzt Aurora die vorhandenen Motive des jeweiligen Spiels. Dazu gehören die 13 Bilder für Lake Balaton aus Update 22. Auch ältere Spielverläufe mit einem Platzhalterbild werden anhand ihrer Kartenkennung zugeordnet. In der Live-Karte folgt der Kopf dem angezeigten Bild der Runde, auch beim Abspielen eines älteren Ausschnitts. Das Archiv verwendet die Karte des gewählten Spiels. Auf der Anmeldeseite erscheint Foy ohne Abruf geschützter Serverdaten. Fehlen passende Kartendaten, bleibt der Farbverlauf sichtbar. Die Liste zeigt beim Antippen den ausgewählten Spieler. Vorhandene Warnungen, VIP- und Beobachtungsmarkierungen bleiben erhalten.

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
| Karten | Die aktuelle und die nächste Karte stehen über dem Katalog. Antippen markiert die Auswahl. „Wechsel prüfen“ öffnet die Bestätigung. Erst die Bestätigung löst die Aktion aus. Im Katalog sind Modus und Wetter über „Filter“ erreichbar. |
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

## Unterschiede zu den Entwürfen

- Der Bildschirm zeigt vorhandene RCON-Daten und berechtigte Aktionen. Die Anzahl der Einträge, der Status von Diensten und die verfügbaren Bearbeitungsschritte hängen von Server, Benutzer und Spiel ab. Die Prüfung deckt keine Live-Daten ab.
- Die Vorlagenauswahl übernimmt Text in den Entwurf. Die Bestätigung bleibt separat. Beim Kick eines einzelnen Spielers trägt die Taste den Spielernamen. Die Zurück-Taste im Kopf schließt den Entwurf ohne Ausführung.
- Bei Integrationen bleiben die echten Webhook-Eingaben und die Diagnose anstelle beispielhafter Kanalnamen und Chat-Vorschauen verfügbar. Das Formular zeigt maskierte Ziele und die tatsächlich unterstützten Schalter. In der Administration bleiben die Django-Formulare für Zugriffsrechte, Gruppen und Konten erhalten.
- Der Login bietet die vom Server unterstützte Anmeldung. Eine zusätzliche dauerhafte Sitzung lässt sich hier nicht aktivieren.

## Prüfschritte mit lokalen Daten

1. Unter **Spielerakten** die Aktionen einer Person öffnen und schließen. Danach **Auswählen** antippen, eine Person markieren und die Auswahl mit **Fertig** beenden.
2. Unter **Nachrichtenvorlagen** nach „Serverregeln“ suchen. Den Treffer öffnen und **Bearbeiten** wählen. Titel und Text müssen zum Treffer gehören. Über **Abbrechen** und **Vorlagenbibliothek** zurückkehren. Die Suche bleibt erhalten.
3. In den **Level-Regeln** den Mindestwert ändern, den Abschnitt wechseln und zurückkehren. Den Wechsel zu einer anderen Seite abbrechen. Der Entwurf und die Speicheraktion bleiben sichtbar.
4. Eine Integration direkt öffnen. Über das Menü zu einer anderen Integration wechseln, ins Querformat drehen und zur ersten Integration zurückkehren.

5. In **Teams** „Mehrere auswählen“ antippen. Ein Team auswählen und die Auswahl mit „Fertig“ aufheben. Das Antippen eines Spielernamens öffnet weiter die Spieleraktionen.
6. Unter **Rotation** eine Karte aufklappen und um eine Position verschieben. Im **Kartenpool** eine Karte zweimal antippen. Das Häkchen erscheint und verschwindet wieder. Bis zum Speichern bleibt der Serverstand gleich.
7. Unter **Servername** einen Namen eingeben, die Vorschau prüfen und „Namen wiederherstellen“ wählen. Im **Wortfilter** einen Beispielsatz testen. Die lokale Suche vergleicht enthaltene Begriffe unabhängig von der Großschreibung. Die Erkennung im Spiel kann abweichen.
8. Unter **Automatische Einstellungen** mit den Demodaten den Ablauf bei 39 und 40 Spielern prüfen. Nur bei 40 greift die Beispielregel. Die produktive Prüfung nutzt `preview_auto_settings`. Bei fehlenden Szenariowerten meldet die Vorschau eine unvollständige Prüfung. Speichern und Starten des Dienstes bleiben separate Aktionen.
9. Unter **Log-Ereignisse** nach „CONNECTED“ suchen, den Typ auswählen und das Suchfeld leeren. Die Auswahl der übrigen Typen muss erhalten bleiben. Beim **Scoreboard** den Kopfbereich aus- und wieder einschalten. Die lokale Vorschau folgt der Einstellung, ohne eine Nachricht an Discord zu senden.
10. In der **Administration** nach einem Benutzer suchen. Die Statusauswahl im Ergebnis muss den Suchbegriff erhalten. Das Aufklappen eines Formularabschnitts darf keine Felder zurücksetzen.

## Prüfung und Grenzen

- Der visuelle Vergleich im internen Browser bei 390 × 844 Pixeln umfasste beide Kartenmotive, Spieleraktionen, Vorlagen und den Kickdialog. Der ausgewählte Grund steht direkt über dem bearbeitbaren Text. Der Hinweis beim Kick erklärt, dass ein erneuter Beitritt möglich bleibt.
- Ein lokaler Durchlauf mit Testdaten prüfte 99 Routen einschließlich alter und neuer Integrationspfade bei 320 × 670, 390 × 844 und 844 × 390 Pixeln auf Seitenüberlauf, abgeschnittene Bedienelemente außerhalb lokaler Scrollbereiche und Laufzeitfehler. Dieser Durchlauf prüft das Layout. Er deckt keine vollständigen Schreibvorgänge für alle Einstellungen ab.
- Die eingebettete Administration wurde separat mit der Django-Testdatenbank und gerenderten Ansichten für Übersicht, Benutzerliste, Benutzer und Gruppe bei 320, 390 und 844 Pixeln geprüft.
- Dauerhafte Regressionstests stehen in [aurora-mobile.spec.mjs](../../rcongui/e2e/aurora-mobile.spec.mjs), [aurora-pages.spec.mjs](../../rcongui/e2e/aurora-pages.spec.mjs), [aurora-workflows.spec.mjs](../../rcongui/e2e/aurora-workflows.spec.mjs) und [aurora-match-status.spec.mjs](../../rcongui/e2e/aurora-match-status.spec.mjs). Die ersten drei starten mit leeren Browserdaten. Der bestehende Playwright-Standard bildet eine gespeicherte Vanguard-Auswahl ab.
- Das Manifest startet die Web-App in der Live-Ansicht. Der Betrieb setzt eine Verbindung zum RCON voraus. Es gibt keinen Offline-Speicher für Moderationsbefehle.
- Vor der Freigabe auf iOS und Android vom Homescreen starten, die Tastatur mit langen Gründen öffnen und in beide Richtungen drehen. Auf einem Testserver Anmeldung, Passwortwiederherstellung und echte Rechteprofile prüfen. Es wurden keine Befehle an echte Spieler gesendet.
