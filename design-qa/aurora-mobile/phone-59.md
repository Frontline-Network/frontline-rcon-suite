# Aurora auf dem Smartphone · 59 überarbeitete Ansichten

Die Nummern entsprechen der ursprünglichen Sichtprüfung von 99 Seiten. Diese Runde umfasst die 13 Ansichten mit deutlichem Desktop-Layout und die 46 gemischten Ansichten. Die Screenshots zeigen die lokale App mit Testdaten. Für die Administration wurde die eingebettete Django-Seite lokal gerendert. Die ältere Versionsangabe im Update-Beispiel stammt aus den Beispieldaten.

| Karte vormerken | Konsolen-Admin | VIP-Regeln |
| --- | --- | --- |
| ![Kartenauswahl](./phone-map.jpg) | ![Admin-Aktionen](./phone59-roles.jpg) | ![Regelliste](./phone59-vip.jpg) |
| **Administration** | **Ereignis prüfen** | **Befehle** |
| ![Administration](./phone59-admin.jpg) | ![Ereignisprüfung](./phone59-review.jpg) | ![Befehle](./phone59-commands.jpg) |

## Prüfablauf

- In Aurora auf Deutsch mit einem Testkonto alle unten aufgeführten Seiten bei 390 × 844 öffnen. Überschriften, Abstände, erkennbare Aktionen, Auswahlzustände und den aktiven Navigationspunkt vergleichen.
- Bei 320 × 710 und 844 × 390 zusätzlich die Breite und Erreichbarkeit von Bedienelementen prüfen. Für die Administration auch den eingebetteten Inhalt kontrollieren.
- Mit lokalen Testdaten eine Karte wählen und vor dem Wechsel abbrechen, eine Regel ändern und erneut öffnen, Servernamen wiederherstellen und Sitzungsereignisse ohne Speicherung schließen. Die Touch-Tests stehen unter anderem in [aurora-phone-tasks.spec.mjs](../../rcongui/e2e/aurora-phone-tasks.spec.mjs), [aurora-workflows.spec.mjs](../../rcongui/e2e/aurora-workflows.spec.mjs) und [aurora-settings-phone.spec.mjs](../../rcongui/e2e/aurora-settings-phone.spec.mjs).
- Echte Serveraktionen und Benachrichtigungen sind für die Sichtprüfung nicht erforderlich.

## Einzelansichten

| Nr. | Seite | Änderung |
| --- | --- | --- |
| 2 | Meldungen | „Neu“ zeigt ausschließlich neue Meldungen. Bereits übernommene Fälle haben ihren eigenen Reiter mit Zähler. |
| 4 | Teams | Team und Trupp bleiben im Blick. Spielstand und Filter öffnen sich separat, die untere Navigation markiert „Live“. |
| 5 | Live-Karte | Plus, Minus und Zurücksetzen sitzen unter der Karte. So lassen sich Maßstab und Bildausschnitt auch ohne Geste steuern. |
| 6 | Autobalancer | Die Live-Übersicht zeigt die Teamstärke und den aktuellen Handlungsbedarf. Die Konfiguration hat einen eigenen Einstieg. |
| 7 | Spielprotokolle | Die Uhrzeit steht bei jedem Ereignis. Das Datum erscheint beim ersten Eintrag und beim Tageswechsel. |
| 8 | Sperrlisten | Über das Listensymbol im Kopf geht es zur Verwaltung. Die Hauptaktion zum Hinzufügen bleibt unten erreichbar. |
| 9 | VIP-Verwaltung | Die Liste zeigt den VIP-Status. Erst „Auswählen“ blendet die Mehrfachauswahl ein. |
| 10 | Live-Statistik | Teamergebnis, Suche und Spieler stehen im Vordergrund. Filter und Mehrfachauswahl lassen sich getrennt öffnen. |
| 11 | Live-Sitzungen | Die Dauer ist direkt vergleichbar. Filter und Sortierung öffnen sich zusammen. Die Stapelauswahl ist bei Bedarf verfügbar. |
| 13 | Serversteuerung | Rückweg und aktive untere Navigation zeigen beide den Serverbereich. |
| 14 | Karte wechseln | Tippen markiert die aktuelle oder nächste Karte. Erst die Aktion am unteren Rand führt zur Bestätigung. |
| 16 | Kampagnen | Die Kampagne wird oben gewählt. Name, Kopie und Löschen stehen im Aktionsmenü. Die Nachricht bleibt direkt editierbar. |
| 17 | Dienste | Jeder Dienst zeigt zuerst Status und Namen. Erklärungen erscheinen beim Aufklappen. |
| 19 | Update-Kanal | Der Versionswähler zeigt die installierte Version. Im Verlauf entfallen doppelte Kennzeichen. Die angezeigte v0.8.8 gehört zum Testdatensatz. |
| 23 | Sperrlisten verwalten | Die Liste nennt Geltungsbereich und Wirkung. Antippen öffnet die Details mit Bearbeiten und Löschen. |
| 24 | Kartenfolge | Ein Tipp öffnet die Pfeile zum Verschieben um eine Position. Der Griff zum Ziehen bleibt verfügbar. |
| 25 | Kartenrotation einstellen | Unter dem Schalter steht die Reihenfolge mit Bildern. Beim Mischen bleibt der Hinweis auf die zufällige Reihenfolge sichtbar. |
| 29 | Spiel | Kartenauswahl und Wetterzustand stehen direkt untereinander. Die Hinweise zum Kartenwechsel und zur Datenqualität bleiben erhalten. |
| 30 | Servername | Die Vorschau aktualisiert sich beim Schreiben. Vorheriger Name und Wiederherstellen erscheinen, sobald sich der Entwurf ändert. |
| 31 | Admin-Kamera | Jeder Benachrichtigungskanal hat eine Schalterzeile. Gemeinsame Hinweise liegen unter „Wirkung & Hinweise“. |
| 33 | Rundenanalyse | Größere Zahlen und durch Trennlinien abgegrenzte Rangzeilen machen den Vergleich leichter. |
| 35 | Identität | Die Identitätskarte zeigt den Spielernamen im Kopf. Kopieren und Bearbeiten sind am rechten Rand ausgerichtet. |
| 36 | Beweise | Suche und Typen sind direkt erreichbar. Die übrigen Filter öffnen sich über das Symbol neben der Suche. |
| 37 | Moderationsverlauf | Suche und Filter stehen über der Chronik. Für berechtigte Nutzer bleibt die Notizaktion am Ende erreichbar. |
| 39 | Spielhistorie | Sitzungen zeigen Zeitspanne und Dauer getrennt. Unvollständige Spielzeiten sind gekennzeichnet. |
| 40 | Discord Report Bot | Der erste Schritt führt nach dem Datenschutzhinweis direkt zur Discord-Installation. Die Schrittauswahl bleibt oben. |
| 42 | Kartenrotation | Karten lassen sich durch Antippen und Pfeile oder durch Ziehen sortieren. Die nächste Karte ist hervorgehoben. |
| 43 | Sektoren | Größere Markierungen erleichtern die Auswahl. Der Zähler neben „Sektorfolge“ zeigt, wie viele Reihen gesetzt sind. |
| 44 | Kartenabstimmung | Die Kartenzeile öffnet die Stimmen. Entfernen liegt im eigenen Menü und erfordert weiterhin eine Bestätigung. |
| 45 | Sitzungsereignisse | Verknüpfen, Erstellen und Verwerfen führen in einen Dialog mit Spieler, Erläuterung und Pflichtgrund. |
| 47 | Willkommensnachricht | Der Entwurf kommt zuerst. Vorlagen und Spielvorschau lassen sich direkt darunter öffnen. |
| 48 | Konsolen-Admins | Antippen eines Administrators öffnet Profil, Rollenwechsel und Entfernen. Auswahl, Filter und Hinzufügen haben eigene Bedienelemente. |
| 49 | Wortfilter | Neue Wörter über das Plus hinzufügen. Lokaler Test und Import oder Export öffnen getrennte Menüs. |
| 50 | Automatische Einstellungen | Der Hauptknopf übernimmt den Entwurf für den aktuellen Server. Die serverübergreifende Aktion hat einen eigenen Dialog vor der Bestätigung. |
| 51 | Integrationen | Die Zeilen zeigen Funktion und, sofern bekannt, Status. Der Pfeil öffnet das gewählte Modul. |
| 59 | Level-Regeln | Der Startwert steht zwischen großen Schritten für Minus und Plus. Die Bezeichnung bleibt sichtbar. |
| 60 | Trupps ohne Truppführer | Die Mindestspielerzahl steht mit ihrer Einheit in einer einzigen Karte. Weitere Hinweise öffnen sich getrennt. |
| 61 | Seeding-Regeln | Der Startwert des Automods steht direkt beim Regler. Die Erläuterung des Grenzwerts bleibt lesbar. |
| 62 | Solo-Panzer verhindern | Die Mindestspielerzahl ist direkt editierbar. Der Test der Auswirkung ist von der Einstellung getrennt. |
| 63 | VAC- und Spielsperren prüfen | Zeitfenster und Anzahl erlaubter Sperren erhalten eigene beschriftete Zahlenfelder mit großen Tasten. |
| 64 | Teamkill-Sperre beim Beitritt | Dauer und weitere Grenzwerte lassen sich direkt eingeben oder schrittweise ändern. Einheiten bleiben zusammen. |
| 65 | Namensfilter | Der Hinweis auf den Kick bleibt sichtbar. Ausführliche Erklärungen lassen sich aufklappen, die Vorlagen folgen direkt darunter. |
| 66 | Seeder-VIP-Belohnung | Zeitintervalle lassen sich als Vorgabe auswählen. „Eigener Wert“ öffnet die genaue Eingabe. |
| 67 | VIP-Belohnungen | Alle Regeln stehen mit Status in einer Liste. Das Antippen einer Regel öffnet nur deren Bedingungen. |
| 68 | Match-Statistiken | Die Vorschau bleibt auch bei pausiertem Versand sichtbar. Sprache, Ranglisten und Kategorien werden einzeln bearbeitet. |
| 70 | Gameserver-Verbindung | Die Anzahl paralleler Verbindungen ist direkt beschriftet und lässt sich mit Plus und Minus ändern. |
| 71 | RCON-Einstellungen | Kurzname und Links stehen als lesbare Werte untereinander. Jede Zeile öffnet den passenden Editor. |
| 75 | Steam-API | Der API-Schlüssel bleibt in der Übersicht maskiert. Erst die Zeile öffnet das Eingabefeld. |
| 76 | Abgelaufene VIPs bereinigen | Das Prüfintervall erhält eine feste Minutenangabe und ein großes Eingabefeld mit Schritttasten. |
| 78 | Log-Stream | Puffer und Rückblick sind getrennt beschriftet. Beim Rückblick steht die Einheit neben dem Wert. |
| 79 | Killrate überwachen | Wartezeit, Prüfintervall und Meldepause zeigen ihre Einheiten direkt am Feld. |
| 80 | Autobalancer | Der Einstellungslink öffnet sofort den Betriebsmodus. Die Live-Übersicht bleibt separat unter „Live“. |
| 81 | Administration | Bereich und Suche haben eigene Zeilen. Die Verwaltung öffnet über große Listeneinträge. Bei regulären Berechtigungen wird im jeweiligen Bereich hinzugefügt. |
| 88 | Spielerprotokoll | Protokolle sind nach Tagen gruppiert. Uhrzeit, beteiligte Spieler und Inhalt bleiben direkt lesbar. |
| 93 | Chat-Spiegelung | Konfigurierte Ziele und vorhandene Prüfergebnisse sind getrennt. Diagnose und Test öffnen sich über die Diagnosezeile. |
| 95 | Log-Ereignisse | Die Oberfläche übersetzt die Ereignisnamen. Die Suche versteht auch technische Namen. Das Entfernen nennt den zugehörigen Eintrag. |
| 97 | Spieler-Chatbefehle | Bestehende Befehle öffnen sich einzeln. Hilfebefehle und reguläre Befehle lassen sich mit getrennt beschrifteten Aktionen hinzufügen. |
| 98 | RCON-Chatbefehle | Befehle zeigen ihre Beschreibung in der Liste. Zum Hinzufügen öffnet sich der Editor für die gewählte Befehlsart. |
| 99 | GTX-Servername | Die Übersicht fasst IP und Port zum Ziel zusammen. Tippen öffnet beide Felder zum Bearbeiten. |
