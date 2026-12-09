# Spielerakte: vollständiger Funktionsabgleich

Referenz ist die bisherige Ansicht bei deaktivierter Spielerakte auf derselben Releasebasis v0.9.42 (562fe670). Erfasst wurden Profilkopf, Zusammenfassung, sieben Detailansichten, alle Editorfelder, gemeinsame Spieleraktionen und Berechtigungen. Die neue Akte bleibt Grundlage: keine zusätzlichen alten Hauptreiter. Alte URLs bleiben für vorhandene Verweise gültig.

## Einbindung der bisherigen Funktionen

| Bisherige Funktion | Einbindung in die neue Akte | Nachweis |
| --- | --- | --- |
| Name, Clan, Level, Plattform, Land, Online-/Offline-Anzeige | Gemeinsamer Profilkopf bleibt erhalten | Gemeinsame Komponenten; Plattform-/Präsenztests |
| Steam-/EOS-/Plattform-ID getrennt anzeigen und kopieren; Plattformprofil öffnen | Gemeinsame Identifikatoren im Profilkopf | Bestehende Identitäts-Browsertests |
| HLL Records, HeLO, HLLoR | Vorhandenes Links-Menü im Profilkopf | Eigener Browsernachweis aller drei Ziel-URLs |
| Verknüpfte Spielkonten öffnen | Übersicht und Identität | Bestehende Identitätskomponente |
| Kontoname bearbeiten | Kontoeditor unter Identität; auch über Übersicht erreichbar | Kontoformular-Browsertest |
| Discord-ID anzeigen/kopieren/bearbeiten | Kontodaten und vorhandener Editor | Identitäts-/Kontoformular-Browsertest |
| Mitgliedschaft und Land ändern | Vorhandener Kontoeditor | Kontoformular-Browsertest |
| Alle bisherigen ISO-Sprachen | Gemeinsame Spielersprache-Auswahl | Gemeinsame ISO-Auswahl; Sprachtests |
| Deutsch/Englisch zweisprachig | Dieselbe Spielersprache-Auswahl | Bilingualer Browser- und Backendtest |
| Explizite Wahl, erkannte Sprache, englischer Standard | Eine kanonische Präferenzquelle; Herkunft sichtbar | Backendtests |
| Versandprotokoll mit Original, zugestelltem Text und Ergebnis | Sprachabschnitt unter Kontodaten | Bestehende Sprachprofilkomponente bleibt |
| Soldatenname, Level, Plattform, Clan-Tag, EOS ergänzen | Vorhandener Soldateneditor unter Identität/Spieleraktionen | EOS-only-Browsertest; Feldsperren bleiben |
| Daten nach Kontobearbeitung/Soldatenergänzung aktualisieren | Router-Revalidierung zusätzlich zur Query-Invalidierung | Speichern-und-Anzeigen-Browsertests |
| Markierungen anzeigen, hinzufügen und entfernen | Übersicht und Identität über die gemeinsamen Aktionen | Übersicht-/Aktionsvergleich |
| Spielzeit und Besuche | Übersicht und Spielhistorie, getrennt von geladenen Sitzungen | Vorhandene Datentests |
| Erste Erfassung mit Uhrzeit | Spielaktivität auf Übersicht und Erfassungsdaten unter Identität | Übersichtstest |
| Letzte Namenserfassung | Eigener korrekt benannter Wert; keine erfundene Spielsitzung | Bestehende Zeit-/Identitätstests |
| VIP auf aktuellem und anderen Servern, Ablauf/unbefristet | Vollständige VIP-Liste auf Übersicht und unter Identität | Übersichtstest mit zwei Servern |
| Beobachtung aktiv/inaktiv, Grund, Besucherzahl, Admin und Änderung | Vollständige Beobachtungsdaten auf Übersicht/Identität | Übersichtstest |
| Frühere Namen mit letzter Erfassung, Suche | Namenssuche innerhalb Identität | Identitäts-Browsertest |
| Maßnahmen anzeigen; Grund, Admin, Zeitpunkt | Moderationsverlauf, Quelle Maßnahmen | Moderationsfilter-Browsertest |
| Art der Maßnahme filtern | Typfilter innerhalb Moderationsverlauf | Moderationsfilter-Browsertest |
| Nachrichten getrennt von Maßnahmen anzeigen und suchen | Quelle Nachrichten im Moderationsverlauf | Moderationsfilter-Browsertest |
| Notizen anzeigen; Text-, Autor- und Datumsfilter | Quelle Spielernotizen mit den gemeinsamen Filtern | Notiz-/Moderationsfiltertests |
| Spielernotiz anlegen und sofort sehen | Direkt im Moderationsverlauf | Schreiben, API-Lesen, Übersicht aktualisieren |
| Notizen über alte URL aufrufen/speichern | Alte URL bleibt, verwendet echte Notiz-API | Rückwärtskompatibilitätstest |
| Sitzungen: Anzahl nachladen, Start-/Endzeitraum | Filter direkt in der Spielhistorie | Sitzungs-Browsertest |
| Sitzungsbeginn/-ende und Dauer; gefilterte Anzahl/Spielzeit | Spielhistorie mit Auswahlzusammenfassung | Sitzungs-/Zeit-Datentests |
| Fehlendes Sitzungsende/Zeitzone | Weiter ausdrücklich unbekannt, keine erfundene Dauer | Bestehende Zeit-Datentests |
| Protokolle: Ereignistyp, eigener Typ, exakt, Server, Limit, Sortierung, Beginn/Ende, zurücksetzen | Eigener Protokollreiter, bestehende Ansicht | Protokoll-Browsertests |
| Protokolltabelle: Seitengröße, Pagination und Sortierung | Bestehende Tabelle | Gemeinsame Tabellenkomponenten |
| Geladene Protokolle herunterladen | Bestehender Text-/TSV-Download | Download-Browsertest |
| Spieleraktionen aus Protokolleintrag | Dasselbe gemeinsame Aktionsmenü | Bestehender Shared-Menu-Browsertest |
| Alle bisherigen Profil- und Spielserveraktionen | Dasselbe Menü, dieselben Formulare und Payload-Verträge | Vollständiger Alt-/Neu-Menüvergleich online/offline |
| Profil-/Konto-/Soldatenzugänge nach Rechten | Sichtbarkeit und Sperren an vorhandene Rechte gebunden | Nur-Lesen-/Teilrechte-Browsertests |
| Feature deaktiviert oder nicht erlaubt | Bisherige Spieleransicht bleibt erhalten | Bestehende Featureflag-Browsertests |
| Schmale, mittlere und große Ansicht | Alle sieben neuen Bereiche bleiben bedienbar | 320/768/1440px-Browsertests |

Die unveränderte gemeinsame Aktionsliste umfasst Nachricht, sofortiger Wechsel/Wechsel beim Tod, Truppentfernung, Bestrafung, Kick, temporäre/permanente Sperre, Beobachten/Entfernen, VIP hinzufügen/entfernen, Sperrlisteneintrag, Sperren bereinigen, Markierungen hinzufügen/entfernen, Kommentar und Konsolenadmin. Online-Aktionen erscheinen weiterhin nur bei Online-Spielern; Aktionen bleiben an ihre bestehenden Rechte gebunden. Im Vergleichstest werden Menüs verglichen, keine echten Spielserveraktionen gesendet.

## Gefundene Daten-/Bedienfehler

- Die echte Profilantwort enthält keine eingebetteten Kommentare. Übersicht, Verlauf und alte Notiz-URL verwenden jetzt dieselbe berechtigte Notiz-API und denselben Cache.
- Das alte Notizformular erhält einen expliziten Eltern-Aktionspfad; Speichern aktualisiert die Notizquelle.
- Der Soldateneditor blockierte eine reine EOS-Ergänzung, wenn die vier übrigen Felder bereits bekannt waren. Die Speichersperre berücksichtigt nun auch EOS.
- Einzelne Editierzugänge waren trotz fehlender Bearbeitungsrechte sichtbar. Die Daten bleiben lesbar, die Änderungen an die vorhandenen Rechte gebunden.
- Kontosprache und Sprachprofil waren verschiedene Speicherwege. Ausdrückliche Präferenzen sind maßgeblich; vorhandene nichtstandardmäßige Kontosprachen bleiben als Rückfall erhalten. Sprache und Kontometadaten werden atomar gespeichert. Metadaten ohne Sprachänderung setzen keine Sprache zurück.
- Der alte zweistellige Kontosprachenspiegel wird bei Zweisprachigkeit nicht mit einem längeren Wert überschrieben. Die neue Oberfläche liest den gemeinsamen Präferenzspeicher. Der englische alte Datenbankstandard wird nicht nachträglich als bewusste Benutzerwahl ausgegeben.

## Prüfgrenzen

Die neuen Oberflächenprüfungen verwenden klar gekennzeichnete lokale Fake-Daten. Transaktions-, Normalisierungs-, Identitäts- und Rechteverträge werden zusätzlich gegen die echte Python-Implementierung getestet. Produktive Spielerdaten und Spielserveraktionen werden dafür nicht verändert. Diese UI-/Sprachänderungen sind noch nicht auf RCON3 ausgerollt. Die lokalen Ergebnisse sind unten aufgeführt; der produktive Rollout dieser Änderungen steht noch aus.


## Einheitliche Sprache und API-Vertrag

`get_player_language` liefert die Sprache für Übersicht, Identität, Kontoeditor, Direktnachrichten und Report-Bot. `set_player_language` und `edit_player_account` schreiben dieselbe Präferenz. Das neue optionale Feld `language` bedeutet eine ausdrückliche Sprachänderung. Ohne dieses Feld bleibt die Sprache bei Metadatenänderungen erhalten. Das ältere Feld `lang` bleibt als kompatibler Alias erhalten; ein unverändert mitgesendeter Altwert setzt keine neuere Präferenz zurück. Widersprüchliche Sprachfelder und ungültige Sprachen werden vor jeder Kontoänderung abgewiesen. Konto und Sprache werden gemeinsam bestätigt oder zurückgerollt. Es ist keine Datenbankmigration nötig.

## Lokale Validierung am 10.12.2026

- 71 Python-Tests: gemeinsame Sprache, Altwerte, Normalisierung, Länderrückfall, Kontotransaktionen und API-Berechtigungen bestanden.
- 102 Python-Tests: Voice-Report-Abläufe, verifizierte Identitäten, Spielerrückmeldungen und Übersetzungsworker bestanden. Die UTC-basierten Testfixtures liefen in einem isolierten UTC-Prozess; die Windows-Systemzeitzone wurde nicht geändert. Die ersten zusätzlichen Durchläufe mit lokaler Berlin-Zeit scheiterten unverändert auch am Ausgangsstand an der Sitzungssicherheitsprüfung.
- 33 Node-Tests für Profil-, Zeit-, Filter-, Beweistransport- und Kontoformularverträge bestanden.
- Produktionsbuild, initiales Bundle-Budget und Übersetzungsvertrag bestanden. Initiales JavaScript: 493,85 kB gzip.
- 65 relevante Browserszenarien abgedeckt: 64 bestanden im gemeinsamen Lauf; der Alt-/Neu-Menüvergleich wurde anschließend auf das sichtbare Menü synchronisiert und für Online/Offline erfolgreich nachgeprüft. Die zusätzlich verschärfte Sprachprüfung fand einen veralteten Formularwert beim Wiederöffnen; die korrigierte Formularanbindung besteht die gezielte Nachprüfung einschließlich Metadatenänderung ohne Sprachreset und bewusster Rückwahl. Weitere betroffene Sprach-, Nur-Lesen- und Mobilprüfungen bestanden ebenfalls.
- Lokale Übersicht und Identität im internen Browser visuell geprüft; 320/768/1440px ohne Seitenüberlauf getestet. Die GitHub-CI für den erweiterten Commit wird im PR ergänzt. Die Oberfläche bleibt bis zu einem gesonderten Rollout lokal bzw. im Entwurfs-PR.
