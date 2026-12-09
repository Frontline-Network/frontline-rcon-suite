# Design QA · Live-Balance-Assistent – Option 1

## Prüfgrundlage

- Source Visual Truth: `C:\Users\chris\.codex\generated_images\01a0052a-7e8d-7411-8b78-1a415453783b\exec-f1cc3e48-5a7c-446d-b2b8-cbf90e0e39e2.png` (1517 × 1061 px).
- Browsergerenderte Implementierung: `.tmp/product-audit/autobalancer/06-live-balance-implementation.png` (1280 × 720 px, CSS-Viewport 1280 × 720, Browser-Dichte 1).
- Gemeinsamer Vergleichseingang: `.tmp/product-audit/autobalancer/08-design-qa-comparison.png`. Beide Ansichten wurden proportional auf maximal 1280 × 895 px normalisiert und im selben Bild verglichen.
- Fokusbeleg für die vorgeschlagenen Spieler: `.tmp/product-audit/autobalancer/07-live-balance-roster-highlights.png` (1280 × 720 px).
- Inline-Prüfung in der Teamansicht: `.tmp/product-audit/autobalancer/09-inline-live-review.png` (2353 × 1272 px).
- Zustand: dunkles Frontline-Theme, deutsche Sprache, Demo-Server 2, 49:49 Spieler, Achsenmächte mit höherer geschätzter Teamstärke, belastbarer 1:1-Tauschvorschlag.

## Full-View-Vergleich

Die Implementierung übernimmt die gewählte kompakte Einsatzleiste direkt zwischen Gefechtszusammenfassung und Teamlisten. Spielerzahl, Teamstärke, Datenqualität, Handlung, vorgeschlagene Spieler und Prognose liegen wie im Mockup in einer horizontalen Entscheidungszeile. Darunter vergleichen zwei Teamstärkebalken den Zustand vor und nach dem vorgeschlagenen 1:1-Tausch. Der schmalere Browser-Viewport zeigt die Teamlisten erst unterhalb des ersten Sichtbereichs; das ist eine erwartete Höhenabweichung zum 1517 × 1061 px großen Mockup und kein Layoutverlust.

## Fokusvergleich

Nach dem Öffnen beider Trupps werden `FLN_Wolf` und `FLN_Falcon` in ihren tatsächlichen Teamzeilen mit Zielteamfarbe, Einzugslinie und Richtungspfeil markiert. Der Fokusbeleg bestätigt, dass die Empfehlung nicht nur in der Einsatzleiste genannt wird, sondern in der bestehenden Teamliste wiederauffindbar bleibt. Andere Spielerzeilen, Rollen, Werte und Moderationsaktionen bleiben unverändert.

## Findings

- Keine offenen P0-, P1- oder P2-Abweichungen.
- [P3] Das Mockup zeigt die Bezeichnung „Kompakte Einsatzleiste“, während die Implementierung die kürzere produktive Bezeichnung „Live-Balance“ verwendet. Die Informationshierarchie bleibt identisch; die kürzere Copy passt in die vorhandene Teamansicht und ist auf kleineren Viewports stabiler.

## Pflichtflächen

- Fonts und Typografie: vorhandene Frontline-Schriftfamilie, Versalien, Gewichte, Zeilenhöhen und tabellarische Zahlen bleiben erhalten. Überschrift, Status, Kennzahlen und Handlungsbuttons entsprechen der bestehenden optischen Hierarchie.
- Spacing und Layout: eckige 0-px-Geometrie, feine Trenner, sechs Entscheidungszellen und eine getrennte Prognosezeile. Bei 1280 × 720 besteht kein horizontaler Dokumentüberlauf; die Einsatzleiste bleibt vollständig sichtbar.
- Farben und Tokens: Frontline-Gold, semantisches Rot/Grün und die vorhandenen Teamfarben werden aus Theme beziehungsweise etablierten Teamwerten abgeleitet. Status wird zusätzlich durch Text, Icons und Richtungspfeile vermittelt.
- Bild- und Assetqualität: Es sind keine neuen Rasterbilder oder Platzhalter erforderlich. Für UI-Symbole werden ausschließlich vorhandene MUI-Icons verwendet; die Teamstärkebalken sind echte Datenvisualisierungen.
- Copy und Inhalt: Spielerzahl und Teamstärke werden ausdrücklich getrennt bewertet. Die Oberfläche erklärt, dass ein 1:1-Tausch nur eine Moderator-Empfehlung ist und niemals automatisch ausgeführt wird.
- Datenquelle: Spielerzahl, Level und Leistungswerte stammen ausschließlich aus dem aktuellen `get_team_view`-Snapshot. Die Teamstärke ist sofort verfügbar und benötigt weder historische Runden noch eine vorgelagerte Lern- oder Sammelphase.

## Interaktionen und technische Evidenz

- „Warum?“ öffnet die fachliche Erklärung; „Beobachten“ reduziert die Einsatzleiste; „Öffnen“ stellt sie wieder her.
- „Tausch prüfen“ öffnet eine Inline-Prüfung mit Kandidaten, Alternativen, Vorher-/Nachher-Prognose und Datenquelle. Die URL bleibt dabei auf `/views/team`.
- „Beide Teams wechseln“ übergibt die zwei geprüften Spieler an die vorhandene Teamwechsel-Aktion. Deren Berechtigungsprüfung und zweistufige Sicherheitsbestätigung bleiben vollständig erhalten; im QA-Lauf wurde vor der Ausführung abgebrochen.
- Beide vorgeschlagenen Spieler wurden nach Öffnen der Trupps sichtbar und korrekt nach Zielteam eingefärbt.
- Browserkonsole: keine Warnungen oder Fehler im Abschlusslauf.
- Live-Balance-Vertragsprüfung: sofortiger Level-Fallback ohne Historie, Führungsrollenausschluss und Live-Teamwechselvorschlag bestanden.
- Vite-Produktionsbuild: bestanden; nur die bekannte Chunk-Größenwarnung bleibt bestehen.
- Designfundament, Seitensemantik und Adminaktionsvertrag: bestanden. `git diff --check`: bestanden.

## Vergleichshistorie

1. Der erste gemeinsame Source-/Implementierungsvergleich zeigte keine umsetzungsbedingten P0-, P1- oder P2-Abweichungen.
2. Die bewusst kleinere Browserhöhe wurde mit einem separaten Fokusbeleg der geöffneten Teamlisten ergänzt; Kandidatenmarkierung und Richtung sind dort vollständig sichtbar.
3. Die Detailnavigation wurde durch den Inline-Review ersetzt. Nach Dialog-, Aktions-, URL- und Konsolenprüfung blieben keine blockierenden oder mittleren Findings offen.

## Implementation Checklist

- [x] Spielerzahl und Teamstärke getrennt bewertet.
- [x] Review-only 1:1-Tausch ohne automatische Ausführung ergänzt.
- [x] Führungsrollen und Spezialtrupps aus der Stärkeempfehlung ausgeschlossen.
- [x] Kandidaten in der Teamliste hervorgehoben.
- [x] Erklärung, Ein-/Ausklappen, Inline-Review und direkte Moderationsaktion geprüft.
- [x] Sofortberechnung ausschließlich aus dem aktuellen Live-Snapshot geprüft.
- [x] Source und Implementierung in einem gemeinsamen Vergleichseingang beurteilt.

final result: passed


---

# Design QA · Phase 5 – Systemdiagnose, Protokolle und Spielarchiv

## Prüfgrundlage

- Source Visual Truth: `.codex/audits/full-rcon-concept/screenshots/desktop/games.png` sowie die bereits freigegebenen Arbeitsflächen für Dienste, Gameserver, CRCON, Steam, Log-Stream, Killrate, Spielprotokolle und Audit-Protokolle. Maßgeblich sind außerdem die Seitenziele 66–75 in `docs/product-design/rcon-product-concept.md`.
- Implementierung: `.codex/phase5-after/desktop-games-1280x720.png`, `.codex/phase5-after/mobile-games-390x844.png`, `.codex/phase5-after/desktop-games-saved-views-dialog-1280x720.png`, `.codex/phase5-after/mobile-games-saved-views-dialog-390x844.png` und `.codex/phase5-after/desktop-games-light-deuteranopia-1280x720.png`.
- Same-State-Vergleich: `.codex/phase5-after/compare-desktop-games.png`; Ausgangszustand und finale Implementierung liegen dort ohne Skalierung nebeneinander.
- Viewports: Desktop 1280 × 720, Mobile 390 × 844, jeweils Browser-Dichte 1. Primärzustand: dunkles Frontline-Theme, deutsche Sprache und lokaler Fake-Server. Zusätzlich wurde Hell plus Deuteranopie geprüft und anschließend wieder auf Dunkel plus Standard zurückgestellt.

## Ergebnis

Die zehn Abschlussrouten behalten ihre bereits freigegebenen Diagnose-, Protokoll- und Detailstrukturen. Im Spielearchiv ergänzt eine neue, zurückhaltende „Ansichten“-Aktion die bestehenden Filter. Nutzer können Suchbegriff, Zeitraum, Umgebung und Spielmodus als benannte Ansicht sichern, wieder anwenden und löschen. Die Ansichten bleiben absichtlich browserlokal: Es gibt keine Servermutation, keine neue API und keine Änderung des bestehenden Archivvertrags.

Auf Mobilgeräten öffnet sich die Ansichtenverwaltung als vollständige Arbeitsfläche. Auf Desktop bleibt sie ein kompakter Dialog. Aktive Ansichten werden am Auslöser und in der Liste zusätzlich als Text beziehungsweise `aria-pressed` ausgewiesen; Zustand wird nicht nur über Farbe vermittelt.

## Findings

- Keine offenen P0-, P1- oder P2-Abweichungen.
- [behoben] [P1] Das Spielearchiv verwendete im hellen Theme noch fest codierte dunkle Flächen und Rahmen. Dadurch stand dunkler Text auf einem zu dunklen Hintergrund. Archiv, Gruppenzeilen, Hover und Fokus verwenden jetzt die Theme-Tokens `background.paper`, `divider`, `action.hover` und `action.selected`.
- [behoben] [P2] Das Spielarchiv besaß zwar Filter, aber keine wiederverwendbaren Arbeitsansichten. Bis zu zwölf normalisierte Filteransichten können nun lokal gespeichert werden; beschädigte oder veraltete Browserdaten fallen sicher auf eine leere Liste zurück.
- [P3] Die lokale Entwicklungsumgebung protokolliert ausschließlich die bekannte React-Router-v7-Future-Flag-Warnung. Es traten keine Console-Errors und kein Runtime-Fehleroverlay auf.

## Responsivität, Semantik und Interaktion

- Alle zehn Routen wurden bei 1280 × 720 und 390 × 844 geprüft: `/settings/services`, `/settings/others/game-server`, `/settings/others/crcon`, `/settings/others/steam`, `/settings/others/log-stream`, `/settings/others/watch-kill-rate`, `/records/game-logs`, `/records/audit-logs`, `/stats/games` und `/stats/games/fln-demo-1`.
- Jede Route besitzt genau eine `h1`, geladenen Hauptinhalt, keinen horizontalen Dokument- oder Hauptinhaltsüberlauf und keine Browser-Laufzeitfehler. Die vollständige Matrix umfasst 20 bestandene Browserprüfungen.
- Eine gefüllte mobile Ansichtenverwaltung mit „Letzte Nacht“ wurde zusätzlich auf Speichern, sichtbare Listendarstellung, Löschen und horizontalen Überlauf geprüft. Nach dem Test blieb keine Testansicht zurück.
- Namen sind auf 120 Zeichen begrenzt, doppelte Namen werden ohne zusätzliche Listenzeile aktualisiert und die Anzahl ist auf zwölf Ansichten begrenzt. Zeitraum, Umgebung, Modus und Suche werden vor Speicherung normalisiert.
- Dialog, Eingabe, Anwenden- und Löschen-Aktionen besitzen zugängliche Namen. Mobile nutzt den vollständigen 390 × 844 Viewport ohne Überlauf; Desktop und Mobile bleiben in der eckigen Frontline-Formensprache.

## Automatisierte Evidenz

- Produktionsbuild mit `REACT_APP_API_URL=/api/`: bestanden; 14.146 Module transformiert.
- Zehn Vertragsprüfungen bestanden: Designfundament, Seitensemantik, Aktionsfeedback, Operator-Copy, Navigation, Configuration Workbench, Konfigurationskompatibilität, Adminaktionen, Communication Workbench und History Workbench.
- Browsermatrix: 20/20 Abschlussrouten bestanden; zusätzlicher gefüllter Mobile-Dialog bestanden.
- Initial Entry: 400,82 kB raw / 121,48 kB gzip; initiales JavaScript: 1.498,98 kB raw / 480,25 kB gzip. Das neue Spielearchiv bleibt lazy geladen (`games`: 18,73 kB raw / 6,36 kB gzip).

final result: passed

---

# Design QA · Phase 4.3 – Kommunikation und Integrationen

## Prüfgrundlage

- Source Visual Truth: `.codex/audits/full-rcon-concept/screenshots/desktop/welcome-message.png`, `.codex/audits/full-rcon-concept/screenshots/mobile/welcome-message.png`, `.codex/audits/full-rcon-concept/screenshots/desktop/integrations.png`, `.codex/audits/full-rcon-concept/screenshots/mobile-390/integrations.png`, `.codex/audits/full-rcon-concept/screenshots/desktop/integration-audit.png` sowie die freigegebenen Seitenziele 37–39 und 54–65 in `docs/product-design/rcon-product-concept.md`.
- Bereits vorhandene Zielstruktur: Willkommensnachricht mit Editor, Vorlagen und Ingame-Vorschau; Kampagnen mit Inhalt, Zielgruppe, Ausspielung, Test und Zustellaktivität; Integrationshub mit elf kompatiblen Modulen und gemeinsamem Connector-Editor.
- Aktuelle Teiländerung: mobile Integrationsfilter als vollständig sichtbares 2×2-Raster sowie geführte, rekursive Schlüssel-/Wert-Felder anstelle eines JSON-Texteditors für dynamische Konfigurationsobjekte. Schema-definierte Felder bleiben als beschriftete, validierte Controls erhalten und können nicht versehentlich als dynamischer Eintrag gelöscht werden; nur unbekannte Bestandsfelder erscheinen getrennt als „Weitere Einträge (Kompatibilität)“.

## Prüfzustand und Vergleichseingänge

- Implementierung: `.codex/phase43-after/desktop-integrations-1280x720.png`, `.codex/phase43-after/desktop-integration-audit-1280x720.png`, `.codex/phase43-after/mobile-integrations-390x844.png`, `.codex/phase43-after/mobile-integration-audit-390x844.png` und `.codex/phase43-after/mobile-rcon-chat-commands-form-390x844.png`.
- Gemeinsame Same-State-Vergleiche: `.codex/phase43-after/compare-desktop-audit.png` und `.codex/phase43-after/compare-mobile-integrations.png`. Source und Implementierung liegen dort ohne Skalierung nebeneinander.
- Theme- und Farbseh-Evidenz: `.codex/phase43-after/desktop-appearance-light-deuteranopia-dialog-1280x720.png` und `.codex/phase43-after/desktop-integration-audit-light-deuteranopia-1280x720.png`.
- Viewports: Desktop 1280 × 720 CSS- und Bildpixel, Mobile 390 × 844 CSS- und Bildpixel, jeweils Browser-Dichte 1. Der primäre Zustand verwendet Frontline Gold, dunkles Theme, Standard-Farbsehen, deutsche Sprache, Demo-Server 2 und HLL mit 98/100 Spielern.

## Full-View- und Fokusvergleich

Desktop behält die freigegebene tabellarische Integrationsübersicht mit kompaktem Konfigurationsbereich bei. Der Same-State-Vergleich zeigt keine unbeabsichtigte Verschiebung von Header, Spalten, Modulzeile oder Ziel-Editor. Mobile ersetzt dagegen gezielt die zuvor abgeschnittene horizontale Filterleiste durch ein vollständig sichtbares 2×2-Raster. Dadurch sind alle vier Kategorien ohne seitliches Scrollen erreichbar, während die Modulliste und die feste Bottom-Navigation ihren Rhythmus behalten.

Im Fokusvergleich wurden der sensible Audit-Webhook und die tief verschachtelte RCON-Chatbefehls-Konfiguration geprüft. Der Webhook bleibt maskiert und besitzt eine beschriftete Einblenden-Aktion. RCON-Befehle, Bedingungen, Zahlenbereiche, boolesche Zustände, Listen und verschachtelte Objekte erscheinen als geführte Eingaben; Endanwender sehen keinen JSON-Editor und müssen keine JSON-Syntax beherrschen.

## Findings

- Keine verbleibenden P0-, P1- oder P2-Abweichungen.
- [behoben] [P1] Die vier mobilen Integrationsfilter lagen in einer horizontal scrollenden Zeile und konnten abgeschnitten erscheinen. Sie verwenden jetzt zwei vollständig sichtbare Spalten auf 390 Pixeln und vier Spalten ab dem nächsten Breakpoint.
- [behoben] [P1] Dynamische Objekte fielen auf einen JSON-Texteditor zurück. Sie werden jetzt als benannte Einstellungen, primitive Werte, Listen und rekursive Untereinstellungen bearbeitet.
- [behoben] [P1] Schema-definierte Felder und zusätzliche Bestandsfelder wurden bei Objekten mit `additionalProperties` gemeinsam als löschbare Schlüssel-/Wert-Zeilen behandelt. Feste Schemafelder bleiben nun in ihren geführten Controls; nur unbekannte Zusatzfelder erscheinen getrennt unter „Weitere Einträge (Kompatibilität)“.
- [P3] Die lokale Entwicklungsumgebung protokolliert ausschließlich die bereits bekannte React-Router-v7-Future-Flag-Warnung. Es traten keine Console-Errors und kein sichtbares Runtime-Fehleroverlay auf.

## Pflichtflächen und Accessibility

- Typografie, eckige Formensprache, Abstände, Rahmen, Primärfarbe und Statusfarben verwenden unverändert das Frontline-Designsystem. Hell plus Deuteranopie wurde live geprüft und anschließend wieder auf Dunkel plus Standard zurückgestellt.
- Mobile Hub, Audit-Detail und RCON-Konfiguration bleiben innerhalb von 390 Pixeln ohne horizontalen Dokumentüberlauf. Desktop bleibt bei 1280 Pixeln ebenfalls überlauffrei und besitzt genau eine `h1`.
- Alle elf Module sind native Buttons mit `aria-expanded`; Suche und Filter besitzen zugängliche Namen und Gruppensemantik. Entfernen-, Einblenden-, Hinzufügen-, Zurücksetzen- und Speichern-Aktionen sind beschriftet. Die sichtbaren Formularfelder werden über native MUI-Labels oder Gruppennamen zugeordnet; das zusätzliche MUI-Mess-Textarea ist korrekt `aria-hidden` und nicht fokussierbar.
- Status wird nicht ausschließlich über Farbe vermittelt. Text, Icons, Rahmen und `aria-pressed` ergänzen Aktiv-, Konfiguriert-, Auswahl- und Warnzustände.

## Fachliche und funktionale Prüfung

- Filter „Befehle“ und Suche nach „RCON“ reduzieren die Modulliste korrekt; Zurücksetzen stellt alle Module wieder her.
- Audit öffnet ohne Laufzeitfehler, zeigt das vorhandene Ziel maskiert und enthält keinen erweiterten JSON-Schalter oder JSON-Textarea.
- RCON-Chatbefehle rendern bestehende Listen, verschachtelte Bedingungen, Zahlen und boolesche Werte rekursiv. Neue dynamische Schlüssel lassen sich nur mit eindeutigem Namen ergänzen; doppelte oder leere Schlüssel werden verhindert.
- Unbekannte Bestandsfelder bleiben durch `mergeConfigWithSchema` erhalten. Kein API-, RCON-, Discord- oder Gameserververtrag wurde verändert; während der QA wurde keine mutierende Aktion außerhalb des lokalen Fake-Backends ausgelöst.
- Theme und Farbsehmodus wurden über die reale Benutzeroberfläche auf Hell plus Deuteranopie umgestellt, auf der Audit-Konfiguration geprüft und anschließend auf Dunkel plus Standard zurückgesetzt.

## Automatisierte Evidenz

- Produktionsbuild mit `REACT_APP_API_URL=/api/`: bestanden.
- Kommunikations-Workbench, Konfigurationskompatibilität, Designfundament, Seitensemantik, Aktionsfeedback, Operator-Copy, Navigation, Configuration Workbench, Adminaktionen und initiales Bundle-Budget: bestanden.
- Initial Entry: 400,98 kB raw / 121,50 kB gzip; initiales JavaScript: 1.498,11 kB raw / 480,37 kB gzip.
- Browsergerenderte Implementierung, Primärinteraktionen, Semantik, Theme/Farbsehmodus, Konsolenprüfung, Mobile-Overflow und visueller Same-State-Vergleich: bestanden.

final result: passed

---

# Design QA · Phase 4.2 – Sektorsteuerung und Kartenabstimmung

## Prüfgrundlage

- Source Visual Truth: die unveränderten Ausgangszustände unter `.codex/phase42-baseline/` sowie das freigegebene Produktkonzept in `docs/product-design/rcon-product-concept.md` für die Routen `/settings/maps/objectives`, `/settings/maps/votemap`, `/settings/maps/votemap/whitelist` und `/settings/maps/votemap/settings`.
- Implementierung: `.codex/phase42-after/desktop-objectives.png`, `.codex/phase42-after/desktop-votemap-status.png`, `.codex/phase42-after/desktop-votemap-pool.png`, `.codex/phase42-after/desktop-votemap-settings.png`, die vier gleichnamigen Mobile-Aufnahmen sowie `.codex/phase42-after/mobile-objectives-selection.png`.
- Gemeinsame Vergleichseingänge: `.codex/phase42-after/compare-desktop-objectives.png`, `.codex/phase42-after/compare-mobile-objectives.png`, `.codex/phase42-after/compare-mobile-votemap-status.png`, `.codex/phase42-after/compare-mobile-votemap-pool.png` und `.codex/phase42-after/compare-mobile-votemap-settings.png`.
- Theme- und Farbseh-Evidenz: `.codex/phase42-after/desktop-objectives-light-deuteranopia.png`.
- Viewports und Normalisierung: Desktop 1440 × 900 CSS- und Bildpixel, Mobile 390 × 844 CSS- und Bildpixel, Browser-Dichte 1. Die Screenshots enthalten ausschließlich den App-Viewport.
- Zustand: Frontline Gold, dunkles Theme, deutsche Sprache, Demo-Server 2, HLL, 98/100 Spieler. Die Theme-Prüfung verwendete Hell plus Deuteranopie und wurde anschließend ohne Speicherung verworfen.

## Full-View-Vergleich

Die Sektorsteuerung ersetzt das defekte, abstrakte Raster durch die echte taktische Karte und eine native 5×5-Zielauswahl. Karte, Reihenfortschritt, Zufallskriterien und die unmittelbare Neustartwirkung bilden nun einen zusammenhängenden Arbeitsablauf. Mobile trennt die Aufgaben bewusst in „Taktische Karte“ und „Sektorfolge“, anstatt beide dichten Bereiche gleichzeitig zu stapeln. Die Kartenabstimmung bleibt fachlich in Live-Betrieb, Kartenpool und Einstellungen gegliedert, zeigt diese drei Aufgaben aber auf 390 Pixeln vollständig, ohne horizontales Dokumentscrollen oder verdeckte Abschlussaktionen.

## Fokusvergleich

- Sektoren: ein gültiges Ziel wurde direkt auf der taktischen Karte gewählt; der Fortschritt wechselte von null auf eine festgelegte Reihe und die mobile Auswahlansicht blieb innerhalb von 390 Pixeln.
- Neustartbestätigung: der Dialog zeigte Zielserver `[GER] Frontline Network | #2`, aktuelle Karte Foy, betroffene 98 Spieler und alle fünf Reihen. Zufällige Reihen werden lokalisiert als „Zufällig“ bezeichnet. Abbrechen schloss den Dialog ohne API- oder Gameserveraktion.
- Kartenpool: Kursk wurde dem lokalen Entwurf hinzugefügt, der Dirty-Zustand und drei Poolkarten wurden sichtbar; anschließend wurde der Entwurf zurückgesetzt, ohne zu speichern.
- Einstellungen: eine Auswahlregel wurde geändert, der Dirty-Zustand erschien und Zurücksetzen stellte den Serverstand wieder her.

## Findings

- Keine verbleibenden P0-, P1- oder P2-Abweichungen.
- [P3] Die bestehende In-App-Browser-Bindung verlor nach den vollständigen Desktop-/Mobile- und Theme-Aufnahmen ihre lokale Vorschauverbindung. Daher wurden Browserkonsolen-Ereignisse und die Enter-Aktivierung der nativen Sektorbuttons nach der letzten reinen Copy-Kürzung nicht erneut aufgezeichnet. Die Controls sind echte `button`-Elemente mit zugänglichem Namen, `aria-pressed` und Fokusdarstellung; Produktionsbuild und Semantikvertrag prüfen den finalen Codezustand.

## Pflichtflächen

- Fonts und Typografie: gemeinsamer `PageHeader`, vorhandene Frontline-Schriftfamilie, kondensierte Versalien und klar getrennte Status-, Anweisungs- und Wirkungstexte. Die letzten mobilen Tab- und Erinnerungslabels wurden bewusst auf „Live“ und „Letzte Erinnerung“ verkürzt.
- Spacing und Layout: Desktop als taktische Karte plus Sektorfolge, Mobile als expliziter Aufgabenwechsel. Für alle vier Mobile-Routen gilt in der geprüften Endstruktur `main.scrollWidth === main.clientWidth === 380`; Abschlussleisten verdecken keinen Formularinhalt.
- Farben und Tokens: ausschließlich vorhandene Theme-, Rahmen-, Auswahl-, Warn-, Erfolgs- und Gefahrentokens. Hell plus Deuteranopie wurde live geprüft; Auswahl und Wirkung werden zusätzlich über Text, Icon, Nummer und Rahmen vermittelt.
- Bilder und Assets: die vorhandene echte taktische Karte wird über die Karten-ID beziehungsweise als kompatibler Fallback über den Kartennamen geladen. Etablierte MUI-Icons bleiben erhalten; keine Platzhalter, CSS-Zeichnungen, Emojis oder handgebauten SVGs.
- Copy und Inhalt: aktuelle Karte, Anzahl festgelegter Reihen, Zufallskriterien, Neustartwirkung, Zielserver und betroffene Spieler werden vor der Ausführung erklärt. Die Kartenabstimmung beschreibt Live-Zustand, Poolentwurf und Auswahlregeln getrennt.
- Icons und Zustände: Ziel gewählt, Zufall, Poolentwurf, gespeichert, geändert, zurücksetzen und unmittelbarer Neustart verwenden dieselbe Iconfamilie. Kein Status ist ausschließlich farbcodiert.
- Responsivität und Accessibility: native Buttons je taktischem Ziel, `aria-pressed`, individuelle zugängliche Namen, semantische Tabs, beschriftete Auswahlfelder, sichtbare Fokusdarstellung und mobile Aufgabenflächen ohne horizontalen Überlauf.

## Fachliche und funktionale Prüfung

- Bestehende Verträge bleiben erhalten: `changeObjectives({ objectives, random_constraints })`, Kartenpool- und Kartenabstimmungs-Konfiguration sowie Loader- und Query-Verhalten wurden nicht erweitert oder umbenannt.
- Die Zielauswahl bleibt auf exakt fünf Reihen begrenzt. Nicht gültige Außenfelder bleiben gesperrt; explizite Ziele und zufällige Reihen können weiterhin kombiniert werden.
- Der Bestätigungsdialog fasst den tatsächlich aktuellen Entwurf zusammen und führt erst über die vorhandene Admin-Aktion zum unmittelbaren Kartenneustart. Während der QA wurde keine mutierende API-, RCON- oder Gameserveraktion ausgelöst.
- Der Kartenpool behält verfügbare Karten und gespeicherten Pool als getrennte Entwurfsflächen. Die mobile Abschlussleiste ist statisch und überlagert weder Filter noch Karten.
- Das numerische MUI-Maß `width: 1` im unsichtbaren Live-Bereich wurde zu `1px` korrigiert. Dadurch erzeugt die Statusseite keinen unbeabsichtigten 100-Prozent-Zusatzblock mehr.
- Produktionsbuild sowie Design-, Semantik-, Aktions-, Operator-Copy-, Navigations-, Konfigurations-, Kompatibilitäts- und Admin-Vertragsprüfungen bestanden.
- Bundle-Budget: 400,98 kB Entry-JavaScript bei 121,50 kB gzip und 1.498,11 kB initiales JavaScript bei 480,36 kB gzip; alle Grenzwerte eingehalten. Die neuen Workbench-Texte bleiben im lazy geladenen Kartenpaket.

## Vergleichshistorie

1. Ausgangsvergleich: [P1] Die taktische Karte war im Demo-/Fallbackzustand defekt, weil ausschließlich `map.id` verwendet wurde. Die Bildauflösung nutzt nun kompatibel `map.id ?? map.name`.
2. Erste Mobile-Prüfung: [P1] scrollbare Tabs und Seitenbreiten-Hacks schnitten Aufgaben ab und erzeugten horizontalen Überlauf. Mobile verteilt alle drei Kartenabstimmungsaufgaben gleichmäßig; die Wurzelbreite bleibt 100 Prozent.
3. Statusprüfung: [P1] der visuell versteckte Live-Bereich nutzte bei MUI `width: 1` und wurde dadurch 100 Prozent breit. Explizite `1px` beseitigen den Zusatzüberlauf.
4. Kartenpool-Prüfung: [P1] die klebende mobile Abschlussleiste überdeckte Karten und Filter. Der Pool verwendet nun die statische mobile Abschlussleiste.
5. Finaler Copy- und Dichtevergleich: [P2] lange Live- und Erinnerungslabels waren auf 390 Pixeln zu dominant. Die Labels wurden gekürzt, ohne ihre Bedeutung oder zugänglichen Seitentitel zu verlieren.
6. Finale gemeinsame Vorher-/Nachher-Vergleiche bei identischen Viewports: keine offenen P0-, P1- oder P2-Findings.

## Implementation Checklist

- [x] Alle vier Routen vor und nach der Änderung auf Desktop und 390 × 844 Mobile geprüft.
- [x] Fünf gemeinsame Vorher-/Nachher-Vergleiche bei identischem Zustand visuell beurteilt.
- [x] Taktisches Ziel, mobile Aufgabenansicht, Neustartdialog, Poolentwurf, Einstellungsentwurf und Zurücksetzen geprüft.
- [x] Theme, Deuteranopie, Semantik und Mobile-Overflow geprüft.
- [x] Bestehende API-, Payload-, Persistenz- und Gameserververträge unverändert erhalten.
- [x] Produktionsbuild, Bundle-Budget und neun statische Vertragsprüfungen bestanden.

final result: passed

---

# Design QA · Phase 4.1 – Kartenbetrieb und Rotation

## Prüfgrundlage

- Source Visual Truth: die unveränderten Ausgangszustände unter `.codex/phase41-baseline/` sowie das freigegebene Produktkonzept in `docs/product-design/rcon-product-concept.md` für die Routen `/settings/maps/change`, `/settings/maps/rotation`, `/settings/maps/rotation/sequence` und `/settings/maps/rotation/settings`.
- Implementierung: `.codex/phase41-after/desktop-change.png`, `.codex/phase41-after/desktop-rotation.png`, `.codex/phase41-after/desktop-sequence.png`, `.codex/phase41-after/desktop-settings.png`, `.codex/phase41-after/mobile-change.png`, `.codex/phase41-after/mobile-rotation.png`, `.codex/phase41-after/mobile-rotation-draft.png`, `.codex/phase41-after/mobile-sequence.png` und `.codex/phase41-after/mobile-settings.png`.
- Gemeinsame Vergleichseingänge: `.codex/phase41-after/compare-desktop-change.png`, `.codex/phase41-after/compare-desktop-rotation.png` und `.codex/phase41-after/compare-mobile-rotation.png`.
- Theme- und Farbseh-Evidenz: `.codex/phase41-after/desktop-light-deuteranopia.png`.
- Viewports und Normalisierung: Desktop 1440 × 900 CSS- und Bildpixel, Mobile 390 × 844 CSS- und Bildpixel, Browser-Dichte 1. Die Screenshots enthalten ausschließlich den App-Viewport.
- Zustand: Frontline Gold, dunkles Theme, deutsche Sprache, Demo-Server 2, HLL, 98/100 Spieler, drei veröffentlichte Karten. Theme-Prüfung in Hell plus Deuteranopie und anschließend ohne Speicherung verworfen.

## Full-View-Vergleich

Der Kartenwechsel ersetzt den generischen Kartenblock durch eine klar benannte Sofortaktion mit aktuellem und nächstem Kartenstatus, gezieltem Katalog und einer einzigen Bestätigung mit Spielerwirkung, Zielserver und Vorlauf. Der Rotationseditor trennt Katalog und unveröffentlichten Entwurf, macht den Serverstand sichtbar und veröffentlicht Änderungen erst über eine eindeutige Abschlussaktion. Die feste Kartenfolge verwendet dieselbe Arbeitslogik, während die Ausspielungseinstellungen ausschließlich die tatsächlich unterstützte Mischoption zeigen. Alle Flächen bleiben eckig, themenfähig und innerhalb der bestehenden Frontline-Hierarchie.

## Fokusvergleich

- Kartenwechsel: der Bestätigungsdialog wurde mit 98/100 betroffenen Spielern, 60 Sekunden Vorlauf und „Frontline #2“ geprüft; Abbrechen schloss ihn ohne API-Aktion.
- Rotation: eine zweite Carentan-Variante erzeugte den Dirty-Zustand, aktivierte „Rotation veröffentlichen“ und blieb als bewusste Gewichtung sichtbar. Zurücksetzen stellte den gespeicherten Serverstand wieder her.
- Mobile Entwurfsansicht: Wechsel zwischen „Katalog“ und „Entwurf“, sichtbare Pfeilaktionen und vollständige drei Aufgabentabs bei 390 Pixeln geprüft.
- Ausspielung: Vorschau der ersten fünf beziehungsweise vorhandenen drei Karten, Entwurfsumschalter sowie statische mobile Abschlussleiste geprüft.

## Findings

- Keine verbleibenden P0-, P1- oder P2-Abweichungen.
- [P3] Lange Kartennamen werden auf 390 Pixeln gezielt gekürzt, damit Verschiebe- und Entfernen-Aktionen als 44-Pixel-Ziele erreichbar bleiben. Vollständige Namen bleiben über den Kartenkontext und zugängliche Aktionsnamen erhalten.

## Pflichtflächen

- Fonts und Typografie: gemeinsamer `PageHeader`, bestehende Frontline-Schriftfamilie, kondensierte Versalien, Gewichte und Laufweiten. Feldlabels, Statuszeile und Entwurfszustand besitzen eine klare Hierarchie ohne problematische Umbrüche.
- Spacing und Layout: Desktop als geteilte Arbeitsfläche, Mobile als bewusster Katalog-/Entwurfwechsel. Nach dem Grid-Fix gilt bei 390 × 844 `main.scrollWidth === main.clientWidth === 380`; die mobile Abschlussleiste verdeckt keinen Inhalt.
- Farben und Tokens: ausschließlich vorhandene Theme-, Rahmen-, Auswahl-, Warn-, Erfolgs- und Gefahrentokens. Hell plus Deuteranopie wurde live geprüft; Zustände bleiben zusätzlich über Text, Icon und Rahmen erkennbar.
- Bilder und Assets: vorhandene echte Kartenbilder und etablierte MUI-Icons werden wiederverwendet; keine Platzhalter, CSS-Zeichnungen, Emojis oder handgebauten SVGs.
- Copy und Inhalt: deutsche und englische Kartenwerkstatt-Texte werden erst beim Betreten des Kartenbereichs als i18n-Ressource geladen. Dadurch bleibt die neue Führung verständlich, ohne das anfängliche JavaScript-Budget zu vergrößern.
- Icons und Zustände: Karte hinzufügen, verschieben, entfernen, kopieren, zurücksetzen und speichern verwenden dieselbe Iconfamilie. Gespeichert, geändert, leer, doppelt und Sofortaktion sind nicht allein farbcodiert.
- Responsivität und Accessibility: sichtbare Feldlabels, semantische Tabs und Buttons, zugängliche Namen je Karte, Tastaturpfeile zusätzlich zu Drag-and-drop, mobile 44-Pixel-Aktionen und kein horizontaler Überlauf.

## Fachliche und funktionale Prüfung

- Bestehende Verträge bleiben erhalten: `SET_MAP({ map_name })`, `SET_MAP_ROTATION({ map_names })`, `SET_MAP_SEQUENCE({ map_names })` und die vorhandene Shuffle-Einstellung. Keine neue API, kein neues Datenfeld und keine automatische Serveraktion.
- Suche berücksichtigt Kartenname und interne Karten-ID; Spielmodus und Umgebung bleiben kombinierbar. Filter zurücksetzen und Ergebniszahl wurden geprüft.
- Drag-and-drop bleibt erhalten; Enter auf einer Verschiebeaktion änderte die Reihenfolge, Zurücksetzen stellte den gespeicherten Zustand wieder her. Doppelte Einträge bleiben bewusst möglich.
- Leere Entwürfe werden deutlich gewarnt, aber nicht fachlich blockiert, weil der bestehende Serververtrag das vollständige Leeren weiterhin zulässt.
- Ein mutierendes `maps.sort(...)` wurde durch `[...maps].sort(...)` ersetzt. Dadurch verändert die Ansicht nicht mehr das geteilte Demo-/Loader-Array und erzeugt keinen falschen Dirty-Zustand.
- Browserkonsole: null Errors. Produktionsbuild und alle Design-, Semantik-, Aktions-, Navigations-, Konfigurations- und Admin-Vertragsprüfungen bestanden.
- Bundle-Budget: 400,91 kB Entry-JavaScript und 1.498,06 kB initiales JavaScript bei 480,35 kB gzip; alle Grenzwerte eingehalten. Die kartenspezifischen Übersetzungen liegen im lazy geladenen Kartenpaket.

## Vergleichshistorie

1. Erster Vergleich: [P2] Der Entwurf war nach dem Laden fälschlich geändert. Ursache war das mutierende Sortieren eines geteilten Arrays; die Sortierung arbeitet nun auf einer Kopie.
2. Erste Mobile-Prüfung: [P2] Das zweispaltige MUI-Grid erzeugte negative Breite und horizontalen Überlauf; die Arbeitsfläche verwendet nun ein begrenztes CSS-Grid und eine statische mobile Abschlussleiste.
3. Zweite Mobile-Prüfung: [P2] Der dritte Aufgabentab war bei 390 Pixeln nicht vollständig erreichbar. Mobile blendet dekorative Tab-Icons aus und verteilt alle drei Aufgaben gleichmäßig.
4. Finale Vergleichseingänge bei identischen Viewports: Kartenwechsel, Rotation und Mobile besitzen keine offenen P0-, P1- oder P2-Findings.

## Implementation Checklist

- [x] Alle vier Routen vor und nach der Änderung auf Desktop und 390 × 844 Mobile geprüft.
- [x] Gemeinsame Vorher-/Nachher-Vergleiche bei identischem Zustand visuell beurteilt.
- [x] Karte auswählen, Bestätigung abbrechen, Filter, Entwurf, Duplikat, Tastaturreihenfolge, Zurücksetzen und Einstellungsentwurf geprüft.
- [x] Theme, Deuteranopie, Semantik, Browserkonsole und Mobile-Overflow geprüft.
- [x] Bestehende API-, Payload-, Persistenz- und Serververträge unverändert erhalten.
- [x] Produktionsbuild, Bundle-Budget und neun statische Vertragsprüfungen bestanden.

final result: passed

---

# Kartenabstimmungs-Einstellungen – Design QA

## Vergleichsgrundlage

- Gewählte visuelle Richtung: Option 2 „Regelwerk-Matrix“.
- Source visual truth: `C:\Users\chris\.codex\generated_images\01a0052a-7e8d-7411-8b78-1a415453783b\exec-51d781dc-d5d7-4954-af99-e90d525b712f.png`
- Implementierte Route: `http://127.0.0.1:3005/settings/maps/votemap/settings`
- Desktop-Screenshot: `C:\Users\chris\OneDrive\Dokumente\Autobalancer\hll_rcon_tool-steam-enrichment\.tmp\votemap-settings-option2-desktop.png`
- Kombinierter Vergleich: `C:\Users\chris\OneDrive\Dokumente\Autobalancer\hll_rcon_tool-steam-enrichment\.tmp\votemap-settings-option2-comparison.png`
- Mobile Evidenz: `C:\Users\chris\OneDrive\Dokumente\Autobalancer\hll_rcon_tool-steam-enrichment\.tmp\votemap-settings-option2-mobile-390.png` und `C:\Users\chris\OneDrive\Dokumente\Autobalancer\hll_rcon_tool-steam-enrichment\.tmp\votemap-settings-option2-mobile-320.png`
- Source und Desktop-Implementierung: jeweils 1487 × 1058 px, Geräteskalierung 1.
- Zustand: dunkles Frontline-Theme, deutsche Sprache, Demo-Server, Einstellungen gespeichert, Detailbereiche geschlossen.

## Visuelles Ergebnis

Keine offenen P0-, P1- oder P2-Abweichungen.

- Informationsarchitektur: Die Effekt-Zusammenfassung, die zweispaltige Matrix aus Modusanzahl und Auswahlregeln sowie die drei nachgelagerten Detailbereiche entsprechen der gewählten Richtung.
- Designlinie: eckige Konturen, dunkle grün-schwarze Flächen, goldene Akzente, kompakte Typografie und bestehende Theme-Tokens bleiben erhalten.
- Datenmodell: Die im Mockup angedeutete Gewichtung je Spielmodus wurde bewusst nicht übernommen, da sie im Servermodell nicht existiert. Vorhandene globale VIP- und Markierungsgewichte bleiben vollständig konfigurierbar.
- Dichte: Zeilen, Schalter und Abstände wurden nach dem ersten Vergleich verdichtet, ohne Touch-Ziele oder Lesbarkeit zu verlieren.
- Mobile: Hauptbereiche stapeln sich, die Effektwerte laufen einspaltig, die Seite erzeugt bei 390 px und 320 px keinen horizontalen Dokument-Overflow. Die Aktionsleiste liegt mobil nicht mehr über dem Formular.

## Vergleichsverlauf

1. Der erste gemeinsame Vergleich zeigte als P2, dass die beiden Hauptbereiche erst bei einer zu großen Viewport-Breite nebeneinander standen. Der Breakpoint wurde von `xl` auf `lg` verschoben.
2. Der zweite Vergleich zeigte als P2 eine zu große vertikale Dichte in den Auswahlregeln. Zeilenhöhen, Innenabstände und Trenner wurden kompakter abgestimmt.
3. Die mobile Prüfung zeigte als P1, dass die klebende Aktionsleiste auf 320 px den Formularinhalt weitgehend überdeckte. `ConfigActionBar` unterstützt nun eine separat abschaltbare mobile Klebeposition; diese Seite verwendet den statischen mobilen Modus.
4. Die mobile Prüfung zeigte außerdem als P1 eine abgeschnittene Effekt-Zusammenfassung. Die Seitenbreite wird am Viewport begrenzt und die vier Kennzahlen wechseln auf kleinen Displays in eine einspaltige Anordnung.
5. Post-Fix-Evidenz: 390 px und 320 px haben jeweils `scrollWidth === clientWidth`; die Desktop-Matrix bleibt zweispaltig.

## Funktions- und Qualitätsprüfung

- Modus-Stepper getestet: Warfare `4 → 5`, Gesamtsumme `7 → 8`, Dirty-Zustand und Save-Aktivierung; Zurücksetzen stellte `7` und den sauberen Zustand wieder her.
- Detailbereich Nachrichten getestet: öffnen, Textentwurf ändern, schließen, erneut öffnen; der Entwurf blieb erhalten.
- Pflichtplatzhalter getestet: Fehlt `{map_selection}`, erscheint die Fehlermeldung und Speichern bleibt gesperrt.
- Zahlenvalidierung, Null-Untergrenze und deaktivierte Minus-Schaltflächen bei `0` sind sichtbar und funktionsfähig.
- Unbekannte künftige Serverfelder werden beim Speichern erhalten; der extern änderbare Runtime-Schalter `enabled` wird weiterhin separat zusammengeführt.
- Browserkonsole: keine Laufzeitfehler; ausschließlich die bereits bestehende React-Router-Future-Flag-Warnung.
- Produktionsbuild: bestanden; nur die bestehende Warnung für große Chunks.
- Vertragsprüfungen: Config-Kompatibilität, Polling-Budget und Admin-Aktionsvertrag bestanden.

## Fokusvergleich

Ein zusätzlicher Ausschnitt war nicht notwendig. Der kombinierte 2990 × 1058-px-Vergleich zeigt Source und Umsetzung vollständig nebeneinander; die relevanten Hauptbereiche, Zusammenfassung, Matrix und Aktionsleiste sind gleichzeitig beurteilbar.

final result: passed

---

# Design QA · Phase 3.3 – Vertrauensabhängige Sperrregeln prüfen

## Prüfgrundlage

- Source Visual Truth: die unveränderten Workbench-Ausgangszustände in `.codex/phase33-baseline/vac-bans-baseline-desktop-1440x900.png`, `.codex/phase33-baseline/vac-bans-baseline-mobile-390x844.png`, `.codex/phase33-baseline/tk-bans-baseline-desktop-1440x900.png` und `.codex/phase33-baseline/tk-bans-baseline-mobile-390x844.png`; fachliche Zielwahrheit zusätzlich aus `rcon/hooks.py`, `rcon/workers.py`, `rcon/automods/tk_autoban.py`, `rcon/user_config/vac_game_bans.py` und `rcon/user_config/ban_tk_on_connect.py`.
- Implementierung: `.codex/phase33-baseline/vac-bans-after-desktop-1440x900.png`, `.codex/phase33-baseline/vac-bans-after-mobile-390x844.png`, `.codex/phase33-baseline/tk-bans-after-desktop-1440x900.png` und `.codex/phase33-baseline/tk-bans-after-mobile-390x844.png`.
- Fokuszustände: `.codex/phase33-baseline/vac-bans-test-desktop-1440x900.png`, `.codex/phase33-baseline/vac-bans-test-mobile-390x844.png`, `.codex/phase33-baseline/tk-bans-test-desktop-1440x900.png` und `.codex/phase33-baseline/tk-bans-test-mobile-390x844.png`.
- Theme-Evidenz: `.codex/phase33-baseline/tk-bans-theme-deuteranopia-1440x900.png`.
- Viewports und Normalisierung: Desktop jeweils 1440 × 900 CSS- und Bildpixel, Mobile jeweils 390 × 844 CSS- und Bildpixel, Browser-Dichte 1. Die Screenshots enthalten ausschließlich den App-Viewport.
- Primärzustand: Frontline Gold, dunkler Modus, Standard-Farbsehen. Theme-Prüfung in Hell plus Deuteranopie und anschließend ohne Speicherung verworfen.

## Full-View-Vergleich

Ausgangs- und Nachher-Aufnahmen beider Routen wurden bei identischen Viewports und identischem gespeichertem Regelzustand gemeinsam geöffnet. Informationsarchitektur, eckige Workbench-Flächen, Abschnittsnavigation, Formularfelder, Zusammenfassung und Abschlussleiste bleiben unverändert. Neu ist ausschließlich die klare Aktion „Auswirkung testen“: Desktop neben dem Regelkopf und zusätzlich in der Abschlussleiste, Mobile einmal direkt unter dem Modus beziehungsweise Regelkopf. Der zusätzliche Einstieg verschiebt Mobile Inhalt nach unten, priorisiert aber bewusst die sicherheitskritische Vorschau vor den editierbaren Details und erzeugt keinen horizontalen Überlauf.

## Fokusvergleich

Die VAC- und TK-Drawer-Aufnahmen wurden gemeinsam beurteilt. Beide verwenden dieselbe eckige Testoberfläche, unterscheiden aber ihre Datengüte und Ausnahmen fachgerecht. VAC zeigt gespeicherten Steam-Datenzustand, Sperrhistorie, Hintergrundaktualisierung und Folgeprüfung. TK zeigt Profil-/VIP-Verfügbarkeit, Logfenster, Toleranz, Sperrmaßnahme und nachgelagerten Auditstatus. Nach dem Ausführen springt der lange Drawer automatisch so weit, dass die erwartete Entscheidung und ihre nummerierte Ablaufkette sichtbar sind. Desktop und Mobile bleiben vertikal scrollbar; bei 390 × 844 gilt `scrollWidth === clientWidth`.

## Findings

- Keine verbleibenden P0-, P1- oder P2-Abweichungen.
- [P3] Die aktuelle In-App-Browser-Bindung stellt auf diesem Host keine Console- oder CDP-Ereignisfähigkeit bereit. Es erschien kein Fehler-Overlay und alle Browserpfade sowie Vertragsprüfungen bestanden; ein separater Konsolen-Eventnachweis bleibt für einen späteren Lauf mit verfügbarer Capability offen.

## Pflichtflächen

- Fonts und Typografie: bestehende Frontline-Schriftfamilie, Gewichte, Versalien, Zeilenhöhen und Feldlabels werden wiederverwendet. Lange Vertrauenshinweise und Ergebnisbegründungen umbrechen auf 390 Pixeln lesbar; Stufen bleiben als kompakte, nummerierte Textbausteine scannbar.
- Spacing und Layout: eckige 0-Pixel-Radien, 44-Pixel-Primäraktionen, vorhandene Abschnittsabstände und das 480-Pixel-Desktop-Seitenpanel bleiben konsistent. Mobile belegt exakt 390 × 844 und besitzt keinen horizontalen Dokumentüberlauf.
- Farben und Tokens: ausschließlich bestehende Theme-, Rahmen-, Info-, Warn-, Fehler- und Erfolgsfarben. Hell plus Deuteranopie wurde live geprüft; Entscheidung und Risiko bleiben zusätzlich über Überschrift, Text, Icon, Rahmen und Ablaufstufe erkennbar.
- Bild- und Assetqualität: keine neuen Bildassets erforderlich. Frontline-Logo und etablierte MUI-Icons bleiben erhalten; keine Platzhalter, CSS-Zeichnungen, Emojis oder handgebauten SVGs.
- Copy und Inhalt: Die Texte unterscheiden fehlende, ungültige, unbekannt alte und veraltete Steam-Daten; sie erklären explizit die erste gespeicherte Prüfung und die spätere Hintergrundprüfung. Bei TK werden unsichere Profil-Ausnahmen, N-plus-eins-Toleranz, ein ignoriertes Jahresfeld und ein möglicherweise erst nach der Sperre fehlschlagender Discord-Platzhalter transparent benannt.
- Icons und Zustände: Simulation, Information, Entscheidung und Warnung verwenden dieselbe Iconfamilie. Aus, keine Aktion, Ausnahme, nicht belastbar, Konfigurationsfehler und Sperrmaßnahme sind nicht allein farbcodiert.
- Responsivität und Accessibility: beschriftete Comboboxen und Number Inputs, semantische Buttons, zugänglicher Schließen-Button, modaler Fokuskontext und `aria-live`-Ergebnis. Light-/Farbsehmodus besitzt weiterhin Text- und Symbolredundanz.

## Fachliche und funktionale Prüfung

- VAC: Aus, fehlender/ungültiger Datensatz, unbekanntes Alter, veraltete Daten, Markierungsausnahme, kein belastbarer Sperrzeitpunkt, Zeitraumüberschreitung, Schwelle, ungültiger Grundplatzhalter und Sperrmaßnahme werden deterministisch abgebildet.
- VAC: Die Oberfläche sagt korrekt, dass gespeicherte Daten zuerst synchron geprüft werden und die Hintergrundaktualisierung danach eine zweite Prüfung auslösen kann. Es wird keine Aktualität vorgetäuscht, wenn `updated` fehlt.
- TK: deaktivierte Regel, fehlendes Profil, nicht verfügbare VIP-Liste, VIP-/Sitzungs-/Markierungsausnahme, fehlender Beitritt, ausgenommene Waffe, Zeitfenster, eigene Kills/Tode und Teamkilltoleranz werden abgebildet.
- TK: `teamkill_tolerance_count = 2` löst erst beim dritten Teamkill aus. Die Laufzeit zeigt die explizit konfigurierte Einheit „24 Stunden“ statt der rechnerisch gleichen, aber inkonsistenten Form „1 Tag“.
- TK: Die bestehende Demokonfiguration mit `{player_name}` wird nicht stillschweigend umgeschrieben; die Vorschau warnt, dass der Backendvertrag nur `{player}` formatiert und die Benachrichtigung nach einer bereits ausgeführten Sperre fehlschlagen kann.
- Bei fehlendem Spielerprofil läuft die bestehende TK-Prüfung weiter und kennzeichnet VIP-, Sitzungs- und Markierungsausnahmen als unsicher. Ein verfügbarer VIP beendet die Prüfung vor der Maßnahme.
- Der Wirkungstest liest nur den aktuellen Formularentwurf, speichert nichts und sendet keine API-, RCON-, Steam- oder Gameserveraktion.

## Vergleichshistorie

1. Ausgangsvergleich: Beide Workbenches waren visuell konsistent, besaßen aber keine sichere Vorschau für daten- und vertrauensabhängige Entscheidungen.
2. Erste Umsetzung: [P2] Eine Laufzeit von 24 Stunden wurde im Testergebnis als „1 Tage“ dargestellt, obwohl die Workbench „24 Stunden“ zeigte. Die Simulation bewahrt nun die explizit konfigurierten Dauerkomponenten und lokalisiert Singular und Plural korrekt.
3. Erste Interaktionsprüfung: [P1] Das Ergebnis der langen TK-Simulation entstand unterhalb des sichtbaren Drawer-Bereichs. Die gemeinsame Testoberfläche scrollt neue Ergebnisse jetzt ohne Animation in den nächstgelegenen sichtbaren Bereich; die Post-Fix-Messung zeigt das Ergebnis Mobile von y = 392 bis y = 844.
4. Post-Fix-Vergleich bei identischen Viewports: Dauer, Entscheidung, Risikohinweis und Ablaufstufen sind sichtbar; keine offenen P0-, P1- oder P2-Findings.

## Implementation Checklist

- [x] Vorher und Nachher je Route und Viewport gemeinsam verglichen.
- [x] VAC- und TK-Fokuszustände auf Desktop und 390 × 844 Mobile geprüft.
- [x] 23 deterministische Vertrauens- und Fail-safe-Fälle gegen die Backend-Reihenfolge geprüft.
- [x] Fehlende Daten, veraltete Daten, unsichere Ausnahmen und nachgelagerte Auditfehler sichtbar gemacht.
- [x] Theme, Deuteranopie, Semantik und Mobile-Overflow geprüft.
- [x] Keine API-, Payload-, Persistenz-, Steam- oder Gameserveraktion ergänzt.

final result: passed

---

# Design QA · Phase 3.2 – Automod-Eskalation testen

## Prüfgrundlage

- Source Visual Truth: die unveränderten Workbench-Ausgangszustände in `.codex/phase32-baseline/no-leader-baseline-desktop-1440x900.png`, `.codex/phase32-baseline/no-leader-baseline-mobile-390x844.png`, `.codex/phase32-baseline/no-solo-tank-baseline-desktop-1440x900.png` und `.codex/phase32-baseline/no-solo-tank-baseline-mobile-390x844.png`; fachliche Zielwahrheit zusätzlich aus `rcon/automods/no_leader.py`, `rcon/automods/no_solotank.py`, `rcon/user_config/auto_mod_no_leader.py` und `rcon/user_config/auto_mod_solo_tank.py`.
- Implementierung: `.codex/phase32-baseline/no-leader-after-desktop-1440x900.png`, `.codex/phase32-baseline/no-leader-after-mobile-390x844.png`, `.codex/phase32-baseline/no-solo-tank-after-desktop-1440x900.png` und `.codex/phase32-baseline/no-solo-tank-after-mobile-390x844.png`.
- Fokuszustände: `.codex/phase32-baseline/no-leader-test-desktop-1440x900.png`, `.codex/phase32-baseline/no-leader-test-mobile-390x844.png`, `.codex/phase32-baseline/no-solo-tank-test-desktop-1440x900.png` und `.codex/phase32-baseline/no-solo-tank-test-mobile-390x844.png`.
- Theme-Evidenz: `.codex/phase32-baseline/no-solo-tank-theme-deuteranopia-1440x900.png`.
- Viewports und Normalisierung: Desktop jeweils 1440 × 900 CSS-Pixel und Bildpixel, Mobile jeweils 390 × 844 CSS-Pixel und Bildpixel, Browser-Dichte 1. Screenshots enthalten ausschließlich den App-Viewport.
- Primärzustand: Frontline Gold, dunkler Modus, Standard-Farbsehen; „Ohne Truppführer“ im Modus Beobachten, „Kein Solo-Panzer“ im Modus Aktiv. Theme-Prüfung im hellen Modus plus Deuteranopie und anschließend ohne Speicherung verworfen.

## Full-View-Vergleich

Die Ausgangs- und Nachher-Aufnahmen beider Routen wurden bei identischem Viewport und identischem gespeicherten Regelzustand im selben Vergleichseingang geöffnet. Informationsarchitektur, eckige Oberflächen, Typografie, Abschnittsnavigation und vorhandene Konfigurationsfelder bleiben unverändert. Neu ist ausschließlich die klar beschriftete Aktion „Auswirkung testen“: Desktop steht sie neben der Modussteuerung und zusätzlich in der Abschlussleiste, Mobile einmal kompakt direkt unter dem Modus. Dadurch bleibt die vertraute Workbench-Dichte erhalten und der Test ist vor dem Speichern erreichbar.

## Fokusvergleich

Die vier Drawer-Aufnahmen wurden gemeinsam verglichen. Beide Regeln verwenden dieselbe eckige Testoberfläche, reduzieren die Eingaben aber auf den jeweiligen Fachkontext: Truppzustand und Rolle bei fehlender Führung, Trupptyp und Besatzungsgröße beim Solo-Panzer. Ergebnis, Erläuterung und Stufenfolge bleiben am Desktop und auf 390-Pixel-Mobile lesbar; Mobile scrollt vertikal und erzeugt keinen horizontalen Dokumentüberlauf.

## Findings

- Keine verbleibenden P0-, P1- oder P2-Abweichungen.
- Keine offenen P3-Polish-Punkte im Umfang dieses Pakets.

## Pflichtflächen

- Fonts und Typografie: vorhandene Frontline-Schriftfamilie, Gewichte, Versalien und Zeilenhöhen werden wiederverwendet. Titel, Hinweis, Felder, Ergebnis und nummerierte Stufen besitzen eine klare Hierarchie ohne problematische Umbrüche.
- Spacing und Layout: Desktop-Drawer mit bestehender Seitenpanelbreite, Mobile vollflächig und scrollbar; 44-Pixel-Aktionen, eckige Eingabeflächen und der vertikale Rhythmus entsprechen der Workbench. Bei 390 × 844 gilt `scrollWidth === clientWidth`.
- Farben und Tokens: ausschließlich bestehende Theme-, Rahmen-, Info-, Warn-, Fehler- und Erfolgsfarben. Heller Modus plus Deuteranopie wurde live geprüft; Text, Icon, Überschrift und Rahmen kennzeichnen Zustände zusätzlich zur Farbe.
- Bild- und Assetqualität: keine neuen Bildassets erforderlich. Vorhandenes Frontline-Logo und etablierte MUI-Icons bleiben erhalten; keine Platzhalter, CSS-Zeichnungen oder handgebauten SVGs.
- Copy und Inhalt: Deutsche und englische Texte erklären Beispielzustand, Wirkung, Schwellen und die Nicht-Invasivität des Tests. Die Oberfläche sagt ausdrücklich, dass nichts gespeichert und keine Gameserveraktion gesendet wird.
- Icons und Zustände: vorhandene Beaker-, Info- und Statusicons aus derselben Bibliothek. Aus, Beobachten und Aktiv sowie erlaubt, ausgenommen, wartend, pausiert und eskalierend werden nicht allein farbcodiert.
- Responsivität und Accessibility: beschriftete Comboboxen, Number Inputs, optionales Flagfeld, zugänglicher Schließen-Button und modaler Fokuskontext. Primäraktionen sind semantische Buttons; bei 390 × 844 kein horizontaler Überlauf.

## Fachliche und funktionale Prüfung

- Die Simulation spiegelt die bestehende Backend-Reihenfolge: globale Mindestzahl, Erkennung, Flag-/Level-/Rollen-Ausnahmen, Bestätigungen, Warnungen, Bestrafungen, Kick sowie Server- und Truppschwellen.
- `-1` bleibt eine unbegrenzte und terminale Warn- beziehungsweise Bestrafungsstufe. `0` deaktiviert eine Stufe, ohne eine nicht erreichbare Folgeaktion vorzutäuschen.
- Ohne Truppführer: vollständige Wirkungskette im Beobachtungsmodus, vorhandener Truppführer und globale Mindestzahl im Browser geprüft.
- Kein Solo-Panzer: vollständige aktive Wirkungskette sowie besetzter Panzertrupp mit zwei Mitgliedern im Browser geprüft.
- Schließen und erneutes Öffnen verwirft das alte Ergebnis. Ein Wechsel zwischen den beiden Profilarten setzt die Beispieldaten auf passende Standardwerte zurück.
- Browserkonsole: null Errors; ausschließlich die bekannte React-Router-v7-Future-Flag-Warnung im Entwicklungsmodus.

## Vergleichshistorie

1. Ausgangsvergleich: Beide Workbenches waren visuell bereits konsistent, besaßen aber keine sichere Vorschau ihrer vierstufigen Wirkungskette.
2. Umsetzung: gemeinsamer, lazy geladener Test-Drawer plus reine, datenvertragsneutrale Simulationslogik ergänzt. Der erste Vertragstest zeigte, dass ein „nur erkannt“-Beispiel wegen des realen Levelschutzes korrekt als Ausnahme galt; der Testdatensatz wurde auf Level 100 korrigiert, nicht die Fachlogik.
3. Finale Browser- und Bildprüfung bei identischen Viewports: keine offenen P0-, P1- oder P2-Findings.

## Implementation Checklist

- [x] Vorher und Nachher je Route und Viewport gemeinsam verglichen.
- [x] Drawer-Fokuszustände auf Desktop und Mobile gemeinsam geprüft.
- [x] Zwölf deterministische Eskalationsfälle gegen die Backend-Reihenfolge geprüft.
- [x] Theme, Deuteranopie, Semantik und Mobile-Overflow geprüft.
- [x] Keine API-, Payload-, Persistenz- oder Gameserveraktion ergänzt.

final result: passed

---

# Design QA · Phase 3.1 Konfigurations-Workbench und Level-Wirkungstest

## Prüfgrundlage

- Source Visual Truth: `.codex/phase3-foundation/level-baseline-mobile-390x844.png` für die bestehende Level-Regelstruktur sowie `.codex/phase3-foundation/seeding-baseline-desktop-1440x900.png` für die freigegebene eckige Konfigurations-Workbench, Modussteuerung und Änderungsleiste.
- Implementierung: `.codex/phase3-foundation/level-final-desktop-1440x900.png`, `.codex/phase3-foundation/level-final-mobile-390x844.png`, `.codex/phase3-foundation/level-test-final-desktop-1440x900.png` und `.codex/phase3-foundation/level-test-final-mobile-390x844.png`.
- Viewports und Normalisierung: Mobile jeweils 390 × 844 CSS-Pixel bei Browser-Dichte 1 und 390 × 844 Bildpixeln; Desktop jeweils 1440 × 900 CSS-Pixel bei Browser-Dichte 1 und 1440 × 900 Bildpixeln. Die Aufnahmen enthalten ausschließlich den App-Viewport ohne Browser-Chrome.
- Zustände: Frontline Gold, dunkler Modus, Standard-Farbsehen; Level-Regel im Modus „Aus“ sowie Wirkungstest vor und nach einer lokalen Simulation. Heller Modus plus Deuteranopie wurde zusätzlich live geprüft und ohne Speicherung verworfen.

## Full-View-Vergleich

Ausgangs- und Implementierungsaufnahmen wurden im selben Vergleichseingang geöffnet. Die Level-Seite bewahrt Navigation, Zusammenfassung, Abschnittsreihenfolge und sämtliche Formfelder, ergänzt aber die bereits freigegebene dreistufige Modussteuerung um einen klaren, lokal arbeitenden Einstieg „Auswirkung testen“. Die gemeinsame Änderungsleiste zeigt nun Geltungsbereich und Validierungszustand, ohne den bestehenden Speicher- und Wiederherstellungsfluss zu verändern. Mobile bleibt die erste Aufgabe im Viewport sichtbar; Desktop nutzt die vorhandene horizontale Arbeitsfläche ohne neue Karten- oder Radius-Sprache.

## Fokusvergleich

Der Wirkungstest wurde als eigener Fokusvergleich in Desktop- und Mobile-Aufnahmen geprüft. Desktop öffnet ein 480-Pixel-Seitenpanel, Mobile einen exakt 390 × 844 Pixel großen Vollbild-Drawer. Überschrift, Sicherheitsinformation, Beispielwerte, Rollenwahl, optionale Markierung und primäre Simulationsaktion sind vollständig lesbar. Es wurden ausschließlich vorhandene MUI-Icons und Theme-Tokens verwendet; keine Platzhalter, CSS-Zeichnungen oder neu erfundenen Bildassets.

## Findings

- Keine verbleibenden P0-, P1- oder P2-Abweichungen.
- [P3] Der erste Fokus liegt beim Öffnen auf dem semantischen Drawer-Abschnitt und nicht direkt auf dem Schließen-Button. Alle interaktiven Elemente liegen in korrekter Tab-Reihenfolge, besitzen zugängliche Namen und bleiben innerhalb des modalen Fokuskontexts.

## Pflichtflächen

- Fonts und Typografie: bestehende Frontline-Schriftfamilie, kondensierte Versalien, Gewichte, Zeilenhöhen und Laufweiten bleiben unverändert. Der neue Testtitel, Feldlabels, Statusstufen und Footer-Metadaten bilden eine klare Hierarchie ohne problematische Umbrüche.
- Spacing und Layout: eckige 0-Pixel-Radien, kompakte Rahmen, bestehende Abschnittsabstände und 44-Pixel-Aktionen bleiben konsistent. Level, Seeding und Ohne Truppführer besitzen bei 390 × 844 keinen horizontalen Dokumentüberlauf; der mobile Drawer belegt exakt den Viewport.
- Farben und Tokens: Akzent, Information, Erfolg, Warnung und deaktivierte Zustände verwenden vorhandene Theme-Tokens. Heller Modus plus Deuteranopie wurde live geprüft; Status bleibt zusätzlich über Text, Symbol und Umrandung erkennbar.
- Bild- und Assetqualität: vorhandenes Frontline-Logo und die etablierte MUI-Iconbibliothek werden wiederverwendet. Es wurden keine neuen Rasterbilder, handgebauten SVGs, Emoji- oder CSS-Assets eingeführt.
- Copy und Inhalt: „Auswirkung testen“ und „Simulation ausführen“ unterscheiden Entwurfstest und Persistenz eindeutig. Der Hinweis erklärt ausdrücklich, dass weder gespeichert noch eine Nachricht an den Gameserver gesendet wird. Rollenbezeichnungen sind lokalisiert.
- Icons und Zustände: Modus, Simulation, Information und Ergebnis verwenden dieselbe Iconfamilie. Aus, Beobachten, Aktiv, bereit, ungültig und Simulationsergebnis werden nicht allein farbcodiert.
- Responsivität und Accessibility: Desktop 1440 × 900 und Mobile 390 × 844 geprüft; genau eine H1, beschriftete Eingaben, zugänglicher Schließen-Button, `aria-live`-Ergebnis und praktische Touch-Ziele vorhanden.

## Interaktionen und Datenverträge

- Gemeinsame Modussteuerung auf Level, Seeding und Ohne Truppführer geprüft; Wechsel erzeugt den bestehenden Dirty-Zustand, Wiederherstellen setzt gespeicherte Werte zurück.
- Acht deterministische Level-Szenarien prüfen Aus, Wartezustand, Ausnahmen, globale Grenzen, rollenbezogene Eskalation, erkannte Verstöße ohne aktive Maßnahme und erlaubte Spieler.
- Der Wirkungstest liest ausschließlich sichtbare Formularwerte, speichert nichts und ruft keine API auf. Loader, Actions, Feldnamen, Merge-Verhalten, Payloads und unbekannte Konfigurationswerte bleiben unverändert.
- Browserkonsole im Abschlusslauf: null Errors.

## Vergleichshistorie

1. Ausgangsvergleich: [P2] Modussteuerung war zwischen geführten Formularen und Seeding doppelt implementiert; [P2] die neue Simulation zeigte nach Schließen und erneutem Öffnen noch das vorherige Ergebnis; [P2] eine direkte Einbindung hätte den gemeinsamen Konfigurationschunk unnötig vergrößert.
2. Umsetzung: gemeinsame `ConfigOperationModeControl`, wiederverwendbare Änderungsmetadaten und lazy-geladener Level-Test ergänzt. Der Ergebniszustand wird beim Schließen zurückgesetzt.
3. Finale Desktop-/Mobile-Aufnahmen bei identischen Viewports und erneute Browserprüfung: keine offenen P0-, P1- oder P2-Findings. Das initiale Bundle-Budget bleibt mit exakt 1.500,00 kB Rohgröße innerhalb des Vertrags.

## Implementation Checklist

- [x] Source und Implementierung im selben Vergleichseingang geprüft.
- [x] Level, Seeding und Ohne Truppführer funktional gegen den gemeinsamen Modusvertrag geprüft.
- [x] Wirkungstest vor und nach Simulation sowie nach erneutem Öffnen geprüft.
- [x] Desktop, Mobile, Theme, Deuteranopie, Semantik und Browserkonsole geprüft.
- [x] Produktionsbuild, Bundle-Budget und alle relevanten Vertragschecks bestanden.
- [x] Keine API-, Persistenz- oder Konfigurationsmigration eingeführt.

final result: passed

---

# Design QA · Phase 2.5 Dienste, Spiel- und Audit-Protokolle

## Prüfgrundlage

- Source Visual Truth: bestehende funktionsfähige Ansichten in `.codex/phase25-baseline/services-desktop-1440x900.png`, `.codex/phase25-baseline/services-mobile-390x844.png`, `.codex/phase25-baseline/game-logs-desktop-1440x900.png`, `.codex/phase25-baseline/game-logs-mobile-390x844.png`, `.codex/phase25-baseline/audit-logs-desktop-1440x900.png` und `.codex/phase25-baseline/audit-logs-mobile-390x844.png`; Zielhierarchie zusätzlich aus dem freigegebenen Product-Design-Konzept für `/settings/services`, `/records/game-logs` und `/records/audit-logs`.
- Implementierung: `.codex/phase25-baseline/services-after-desktop-1440x900.png`, `.codex/phase25-baseline/services-after-mobile-390x844.png`, `.codex/phase25-baseline/game-logs-after-desktop-1440x900.png`, `.codex/phase25-baseline/game-logs-after-mobile-390x844.png`, `.codex/phase25-baseline/audit-logs-after-desktop-1440x900.png` und `.codex/phase25-baseline/audit-logs-after-mobile-390x844.png`.
- Viewports und Normalisierung: Mobile jeweils 390 × 844 CSS-Pixel bei Browser-Dichte 1 und 390 × 844 Bildpixeln; Desktop jeweils 1440 × 900 CSS-Pixel bei Browser-Dichte 1 und 1440 × 900 Bildpixeln. Die Aufnahmen enthalten nur den App-Viewport ohne Browser-Chrome.
- Zustände: Frontline Gold, dunkler Modus, Standard-Farbsehen; Dienste mit simulierten Laufzeitdaten, Spiel- und Audit-Protokolle mit realistischen Mirage-Demodaten. Helles Theme plus Deuteranopie wurde separat live geprüft und anschließend ohne Speicherung verworfen.

## Full-View-Vergleich

Die Vorher- und Nachher-Aufnahmen wurden je Route bei identischem Viewport gemeinsam beurteilt. Die Diensteansicht führt jetzt von Betriebsbereitschaft und Fehlerlage über die Abhängigkeitskette RCON → Worker → Scheduler zu den einzelnen Steuerungen. Desktop bleibt kompakt, während Mobile die Kette vertikal und bereits im ersten Viewport verständlich zeigt. Spiel- und Audit-Protokolle bewahren ihre dichten Desktop-Arbeitsflächen, reduzieren Mobile aber die zuvor hohen Filterblöcke auf Suche, klaren Filtereinstieg und wenige aktive Kategorien. Dadurch erscheinen die ersten relevanten Ereignisse beziehungsweise Auditzeilen bereits im ersten mobilen Viewport.

## Fokusvergleich

Ein zusätzlicher Bildausschnitt war nicht erforderlich. Statuszusammenfassung, Dienstekette, Dienststeuerung, mobile Such-/Filterleiste sowie erste Protokollzeilen sind in den vollständigen Desktop- und Mobile-Aufnahmen lesbar. Die Filter-Drawer und der Audit-Detail-Drawer wurden zusätzlich interaktiv im Browser geprüft, weil ihre Zustände nicht gleichzeitig mit der Listenansicht sichtbar sein können.

## Findings

- Keine verbleibenden P0-, P1- oder P2-Abweichungen.
- [P3] Im Entwicklungsmodus protokolliert React Router weiterhin die bekannte Future-Flag-Warnung zu `v7_startTransition`. Es gibt keine route-spezifischen Runtime-Fehler und kein sichtbares Fehlverhalten.

## Pflichtflächen

- Fonts und Typografie: bestehende Frontline-Schriftfamilie, kondensierte Versalien, Gewichte und Zeilenhöhen bleiben erhalten. Kennzahlen, Dienstzustände, Ereignistypen, Zeitangaben und Filterbeschriftungen besitzen eine klare, scanbare Hierarchie ohne problematische Überlagerung.
- Spacing und Layout: Dienste nutzen eine eckige, eng geführte Betriebskette. Mobile Filter reduzieren den ersten Viewport auf die primäre Suchaufgabe und öffnen Detailfelder in einem Vollhöhen-Drawer. Bei 390 × 844 und 1440 × 900 entsteht kein horizontaler Dokumentüberlauf.
- Farben und Tokens: Flächen, Rahmen, Status und Auswahl verwenden ausschließlich vorhandene Theme- und Semantik-Tokens. Heller Modus plus Deuteranopie wurde live geprüft; Zustand bleibt zusätzlich über Text, Icon und Umrandung verständlich.
- Bild- und Assetqualität: Die datengetriebenen Ansichten benötigen keine neuen Bilder. Frontline-Branding und etablierte MUI-Icons werden wiederverwendet; keine Platzhalter, CSS-Zeichnungen, Emojis oder handgebauten SVG-Ersatzassets wurden eingeführt.
- Copy und Inhalt: Betriebsbereitschaft, Fehlerlage, Abhängigkeit, Betriebswirkung sowie die mobilen Filteraktionen sind auf Deutsch und Englisch knapp benannt. Es werden keine Zustände oder Betriebszusagen erfunden.
- Icons und Zustände: RCON, Worker, Scheduler, Start, Stopp, Filter, Export und Detailansicht verwenden eine gemeinsame Iconfamilie und zugängliche Beschriftungen. Aktiv, Fehler, ausgewählt und deaktiviert werden nicht allein über Farbe vermittelt.
- Responsivität und Accessibility: je Route genau eine H1; 390 × 844 und 1440 × 900 ohne horizontalen Überlauf; beschriftete Filter-Drawer, 44-Pixel-Aktionen, semantische Formfelder und bestehende Tastatur-Fokusdarstellung geprüft.

## Interaktionen und Datenverträge

- Audit-Suche mit `Wotan` abgesendet; die bestehende Query `parameters=Wotan&time_sort=desc&page_size=50&page=1` blieb vollständig erhalten und reduzierte die Liste auf einen Treffer.
- Auditzeile geöffnet; der bestehende Detail-Drawer zeigte Akteur, Ziel, ID, Server, lokale und UTC-Zeit, übermittelte Werte und Ergebnis.
- Spielprotokoll-Suche mit `FLN_Wolf` abgesendet; die bestehende Query bewahrte `limit=500`, `time_sort=desc`, `exact_player=false`, `exact_action=false` und `player_name=FLN_Wolf`.
- Die mobilen Drawer führen weiterhin sämtliche bisherigen Zeit-, Server-, Aktions-, Exakt-, Sortier- und Seitengrößenfelder. Versteckte Formfelder sichern beim Portal-Rendering die vorhandenen GET-Verträge.
- Dienst-Loader, Dead-Letter-, Diagnose- und Health-Verträge sowie die POST-Felder `service_name` und `action` (`start`/`stop`) bleiben unverändert. Für die QA wurde keine laufende Dienstaktion ausgelöst.

## Vergleichshistorie

1. Ausgangsvergleich: [P2] Mobile Dienste erklärten Abhängigkeiten nicht zusammenhängend; [P2] Spiel- und Audit-Filter verdrängten den eigentlichen Protokollinhalt aus dem ersten Viewport; [P1] die mobile Spielprotokollzeile überlagerte Zeit- und Ereignisspalten.
2. Umsetzung: Betriebskette und kompakte Dienststeuerungen ergänzt; mobile Primärfilter mit Detail-Drawern eingeführt; mobile Timeline-Metadaten in eine eigene, nicht überlagernde Zeile verschoben.
3. Erste Nachher-Prüfung: Die „Alle Filter entfernen“-Beschriftung beanspruchte auf Mobile unnötig Breite. Der mobile Zustand wurde auf eine zugänglich beschriftete Iconaktion verdichtet.
4. Finale Vorher-/Nachher-Vergleiche bei identischen Viewports: keine offenen P0-, P1- oder P2-Findings.

## Technische Validierung

- Produktionsbuild bestanden; ausschließlich die bekannte Warnung für bestehende Chunks über 500 kB bleibt.
- Design Foundation, Seitensemantik, Action Feedback, Konfigurationskompatibilität, Admin-Aktionsvertrag, Operator-Copy und Navigation Shell bestanden.
- Initiales Bundle-Budget bestanden: 1.499,96 kB raw / 483,01 kB gzip; Entry 401,44 kB raw / 121,64 kB gzip.
- Browserkonsole: keine Errors; zwei Instanzen der bekannten React-Router-v7-Future-Flag-Warnung im Entwicklungsmodus.

## Implementation Checklist

- [x] Source und Umsetzung je Route im selben Vergleichseingang geprüft.
- [x] Desktop und 390 × 844 ohne horizontalen Dokumentüberlauf geprüft.
- [x] Spiel- und Auditfilter sowie Audit-Detail funktional geprüft.
- [x] Theme, Deuteranopie, Semantik und sichtbare Fokusdarstellung geprüft.
- [x] Loader-, GET-, POST-, Export- und Konfigurationsverträge beibehalten.
- [x] Keine offenen P0-, P1- oder P2-Findings.

final result: passed

---

# Design QA · Phase 2.3 Teams und Autobalancer

## Vergleichsziel

- Source Visual Truth: `.codex/phase23b-baseline/team-mobile-390x844.png`, `.codex/phase23b-baseline/team-desktop-1440x900.png`, `.codex/phase23b-baseline/autobalancer-mobile-390x844.png` sowie die Routenanforderungen für Teams und Autobalancer in `docs/product-design/rcon-product-concept.md`.
- Implementierung: `.codex/phase23b-baseline/team-after-mobile-viewport.png`, `.codex/phase23b-baseline/team-after-desktop-viewport.png`, `.codex/phase23b-baseline/autobalancer-final-mobile-390x844.png` und `.codex/phase23b-baseline/autobalancer-final-desktop-1440x900.png`.
- Primärer Vergleichszustand: Frontline Gold, dunkler Modus, Standard-Farbsehen, simulierte Live-Daten; Teamübersicht mit Gefechtsstatus und Autobalancer-Liveübersicht.

## Normalisierung

- Mobile Source und Implementierung: 390 × 844 CSS-Pixel bei Browser-Dichte 1.
- Desktop Source und Implementierung: 1440 × 900 CSS-Pixel bei Browser-Dichte 1.
- Browser-Chrome wurde nicht erfasst. Die vollständigen Viewports enthalten alle für diesen Vergleich relevanten Kopf-, Status-, Filter- und Arbeitsbereiche.

## Full-View- und Fokusvergleich

Die Teamansicht behält auf Desktop ihre dichte Führungsstruktur. Mobile wurde der zuvor hohe, vertikal gestapelte Gefechtsstatus zu einer dreispaltigen Team-/Spielstand-/Team-Zeile mit direkt anschließender dreispaltiger Problemlage verdichtet. Dadurch sind Autobalancer-Hinweis und alle Teamfilter bereits im ersten 390 × 844-Viewport erreichbar. Der Fokusvergleich umfasste Gefechtsstatus, Problemlage, Teamfilter und Kapazitätszustände.

Der Autobalancer ersetzt auf Mobile die abgeschnittene horizontale Tabnavigation durch ein beschriftetes Bereichs-Select. Desktop behält die schnelle Tabreihe. Eine fünfstufige operative Zeitleiste ordnet Live-Zustand, Balance-Delta, geplante Verschiebung, letzten Eingriff und Cooldown. Der Fokusvergleich umfasste den Bereichswechsel, den nächsten empfohlenen Schritt und die vollständige Zeitleiste; zusätzliche Ausschnitte waren nicht erforderlich, da alle Beschriftungen in den Full-View-Aufnahmen lesbar sind.

## Findings und Iterationen

1. Ausgangsvergleich: Der mobile Teamstatus beanspruchte zu viel Höhe; die Autobalancer-Tabs wurden horizontal abgeschnitten.
2. Erste Umsetzung: Teamstatus, Problemindikatoren, Statusfilter und mobile Bereichsauswahl wurden verdichtet beziehungsweise neu geordnet. Dabei blieben in der deutschen Autobalancer-Ansicht die Backend-Standardbezeichnungen „Allies“ und „Axis“ sichtbar; dies wurde als P2-Copy-Inkonsistenz bewertet.
3. Korrektur: Die beiden englischen Standardwerte werden in diesem deutschen Dashboard als „Alliierte“ und „Achsenmächte“ normalisiert. Andere, vom Backend gelieferte Teambezeichnungen bleiben unverändert erhalten. Der erneute Vergleich zeigte keine offenen P0-, P1- oder P2-Befunde.

Verbleibende Datenlücken:

- **P3:** Der aktuelle Teamvertrag liefert keinen Zustand für gesperrte Rollen. Der entsprechende Filter wird deshalb nicht vorgetäuscht und bleibt eine spätere, explizite Vertragserweiterung.
- **P3:** Der Autobalancer-Status liefert keinen verlässlichen letzten tatsächlich ausgeführten Eingriff. Die Zeitleiste kennzeichnet diesen Zustand transparent, statt einen Zeitpunkt zu erfinden.

## Pflichtflächen und Interaktionen

- Typografie und Layout: bestehende Frontline-Hierarchie, eckige Flächen, kompakte Karten und konsistente Abstände; bei 390 × 844 gilt `scrollWidth === clientWidth === 390` auf beiden Routen.
- Farben und Tokens: ausschließlich bestehende Theme- und Semantik-Tokens. Status bleibt zusätzlich über Text, Icons und Rahmen erkennbar. Helles Theme plus Deuteranopie wurde geprüft und ohne Speicherung verworfen.
- Assets: vorhandenes Frontline-Branding und die etablierte MUI-Iconbibliothek; keine Platzhalter, CSS-Zeichnungen oder neu erfundenen Bildassets.
- Copy: kurze deutsche Operator-Texte; keine nicht belegten Zusagen oder erfundenen Zustände.
- Tastatur: Autobalancer-Bereichsselect sowie Team-Statusselect mit Enter geöffnet und ausgewählt; „Vorschläge prüfen“ und „Überbelegt“ wurden korrekt aktiviert.
- Semantik: beide Routen besitzen genau eine H1; Autobalancer ist in Breadcrumb und Navigation unter „Live-Betrieb“ eingeordnet.
- Browserkonsole: null Errors in den sauberen Abschlussläufen.

final result: passed

---

# Design QA · Phase 2.2 Mobile Live-Einsatz

## Vergleichsziel

- Source Visual Truth: `.codex/phase23-baseline/live-desktop-1440x900.png`, `.codex/phase23-baseline/live-mobile-390x844.png` und die bestätigte Zielbeschreibung in `docs/product-design/rcon-product-concept.md` für `/views/live`.
- Implementierung: `.codex/phase23-baseline/live-final-desktop-1440x900.png`, `.codex/phase23-baseline/live-final-mobile-390x844.png` sowie die zusätzliche schmale Evidenz `.codex/phase23-baseline/live-after-mobile-320x720.png`.
- Zustand: Frontline Gold, dunkler Modus, Standard-Farbsehen, Einsatz-Tab aktiv, sechs Demo-Spieler, zwei Commander-Warnungen, VIP-/Watchlist-Kontext und unveränderte Live-Protokolldaten.

## Normalisierung

- Desktop: Source und Implementierung jeweils 1440 × 900 Pixel bei 1440 × 900 CSS-Pixeln und Dichte 1.
- Mobile: Source und Implementierung jeweils 390 × 844 Pixel bei 390 × 844 CSS-Pixeln und Dichte 1.
- Zusätzlicher Responsive-Check: 320 × 720 Pixel bei Dichte 1.
- Alle Vergleiche zeigen dieselbe Route, Sprache, Theme-Familie und denselben primären Einsatz-Zustand ohne Browser-Chrome.

## Full-View-Vergleich

Desktop bleibt bewusst unverändert: Split View, Lagekarten, Spieleroperationen und Live-Protokoll behalten ihre Proportionen und Informationsdichte. Mobile ersetzt die zwei verpflichtenden horizontalen Suchwege durch eine klare Priorität: Commander-Warnungen liegen vollständig untereinander, mittlere und informative Zustände bilden ein kompaktes Zweispaltenraster, und die Spieler-Schnellfilter werden als sichtbar beschriftetes Select bedient. Die Einsatz/Protokoll-Tabs und die Reihenfolge Serverstatus – Lage – Serveraktionen – Spieler bleiben erhalten.

## Fokusvergleich

Ein separater Bildausschnitt war nicht erforderlich. Die entscheidenden Oberflächen – Warnkarten, Kontextkarten, Einsatz/Protokoll-Tabs, Suchfeld und Spielerzeilen – sind im 1:1-Mobile-Vergleich lesbar. Das unterhalb des ersten Viewports liegende Select wurde zusätzlich im echten Browser per Tastatur geöffnet und von „Alle · 6“ auf „Achsenmächte · 3“ gestellt; die sichtbare Liste reduzierte sich auf drei Spieler. Der Spieler-Detailbereich wurde geöffnet und mit Escape geschlossen.

## Findings

- Keine verbleibenden P0-, P1- oder P2-Abweichungen.
- [P3] Bei 320 Pixeln kürzt der globale Statuskopf Kartenname und Restzeit früher als bei 390 Pixeln. Das ist die bestehende, beabsichtigte Shell-Priorisierung; alle Werte behalten zugängliche Namen und die Live-Arbeitsfläche selbst bleibt ohne seitlichen Überlauf.

## Pflichtflächen

- Fonts und Typografie: bestehende Bahnschrift-/Arial-Narrow-Hierarchie bleibt erhalten. Mobile Spielernamen und K/D-Werte verwenden nun wie die Desktop-Spielertabelle die dezente Stärke 300; Teamzugehörigkeit bleibt im Kontexttext und über Fraktionssymbole erkennbar.
- Spacing und Layout: Warnungen erhalten auf Mobile die volle Breite, Sekundärinformationen ein belastbares Zweispaltenraster. Rahmen, Abstände, 44-Pixel-Bedienelemente und eckige Formensprache bleiben konsistent. 390 × 844 und 320 × 720 zeigen keinen sichtbaren Dokumentüberlauf.
- Farben und Tokens: ausschließlich vorhandene Theme-, Status- und Transparenz-Tokens werden verwendet. Helles Theme plus Deuteranopie wurde in der echten Darstellungsoberfläche geprüft und anschließend ohne Speicherung verworfen.
- Bild- und Assetqualität: vorhandene MUI-Icons und Frontline-Assets bleiben unverändert; keine Platzhalter, CSS-Zeichnungen, Emojis oder neuen Bildassets.
- Copy und Inhalt: „Jetzt prüfen“, Prioritäten, Spielstand, nächste Karte und „Spieler-Schnellfilter“ bleiben verständlich. Der mobile Spielstand verwendet die kurze Beschriftung, während Desktop den Teamkontext vollständig behält.
- Zustände und Interaktionen: Lagekarten-Filter, beschriftetes Mobile-Select, Einsatz/Protokoll-Wechsel, Player-Detail-Sheet und Escape-Schließen geprüft. Die vorhandenen API-, Tabellen- und Aktionsverträge bleiben unverändert.
- Browserfehler: im sauberen Abschlusslauf null Console-Errors.

## Vergleichshistorie

1. Ausgangsvergleich: Mobile Lagekarten und Spieler-Schnellfilter erforderten horizontales Scrollen; wichtige Zustände und Filter lagen außerhalb des ersten sichtbaren Bereichs. Als P1-Nutzungsproblem aufgenommen.
2. Erste Korrektur: Warnungen vertikal priorisiert, Sekundärzustände gerastert und Schnellfilter durch ein beschriftetes Select ersetzt. Der direkte Vergleich zeigte noch eine gekürzte Spielstandsbeschriftung und einen unnötig einzeiligen Kartenwert als P2.
3. Zweite Korrektur: kurze Mobile-Beschriftung für den Spielstand ergänzt und Kontextwerte auf bis zu zwei Zeilen freigegeben. Erneuter 390- und 320-Pixel-Vergleich ohne offene P0/P1/P2-Findings.

## Implementation Checklist

- [x] Desktop-Split-Ansicht ohne visuelle oder funktionale Regression bewahrt.
- [x] Mobile Lagekarten ohne horizontale Pflichtnavigation priorisiert.
- [x] Spieler-Schnellfilter vollständig beschriftet und tastaturbedienbar umgesetzt.
- [x] Mobile Spielerzeilen auf neutrale, dezente Tabellen-Typografie vereinheitlicht.
- [x] Desktop, 390 × 844, 320 × 720, Tastatur, Dark/Light und Deuteranopie geprüft.
- [x] Build, Design-, Semantik-, Feedback-, Polling-, Konfigurations-, Admin-Aktions-, Operator-Copy- und Navigation-Verträge bestanden.

final result: passed

---

# Design QA · Phase 2.1 Meldungsleitstelle

## Vergleichsziel

- Source Visual Truth: `.codex/phase2-baseline/incidents-desktop.png` (1440 × 900) und `.codex/phase2-baseline/incidents-mobile.png` (390 × 844), ergänzt um die Leitstellenanforderungen in `docs/product-design/rcon-product-concept.md`.
- Implementierung: `.codex/phase2-baseline/incidents-after-desktop-final.png`, `.codex/phase2-baseline/incidents-after-mobile.png` und der fokussierte mobile Bearbeitungszustand `.codex/phase2-baseline/incidents-detail-mobile-final-viewport.png`.
- Primärer Zustand: Frontline Gold, dunkler Modus, Standard-Farbsehen, neue Meldung ausgewählt; realistische Mirage-Demodaten mit drei Statuszuständen.

## Normalisierung

- Desktop-Source und Desktop-Implementierung: jeweils 1440 × 900 Pixel bei 1440 × 900 CSS-Pixeln, Browser-Dichte 1.
- Mobile-Source und Mobile-Implementierung: jeweils 390 × 844 Pixel bei 390 × 844 CSS-Pixeln, Browser-Dichte 1.
- Die Vorher-/Nachher-Paare wurden jeweils gemeinsam in einem Vergleichsinput geöffnet. Browser-Chrome und externe Canvas-Flächen sind nicht Bestandteil der Screenshots.

## Full-View-Vergleich

Die globale Frontline-Shell, die kondensierte Typografie, die eckigen Flächen, feinen Trenner und die Gold-/Grün-Dunkel-Tonalität bleiben unverändert. Die frühere einspaltige Desktop-Liste wurde innerhalb dieser vorhandenen Sprache zu einer Leitstellenansicht erweitert: kompakte Lagekennzahlen, Einsatzwarteschlange und dauerhaft sichtbarer Vorgangskontext bilden nun eine klare Beobachten–Entscheiden–Handeln-Hierarchie. Auf Mobile ersetzt eine vollständig beschriftete Statusauswahl die zuvor rechts abgeschnittene Tabreihe. Dadurch bleibt die Filteraufgabe bei 390 Pixeln vollständig bedienbar, ohne horizontales Scrollen oder verborgene Ziele.

## Fokusvergleich

Der mobile Bearbeitungsdialog wurde separat bei 390 × 844 geprüft. Titel, Status, Server, Alter, Quelle, Meldungsgrund, Zuständigkeit, Zeitpunkte, Originalmeldung, nächster Schritt und alle zulässigen Aktionen sind innerhalb eines einzigen vertikalen Vorgangs lesbar. Die Aktionsflächen besitzen mindestens 44 Pixel Höhe, bleiben eckig und nutzen ausschließlich die vorhandene MUI-Iconfamilie. Für den früheren mobilen Detaildialog lag kein belastbares Source-Capture vor; deshalb wurde dieser Fokuszustand gegen die vorhandenen Frontline-Dialog-, Button-, Typografie- und Tokenmuster geprüft.

## Findings

- Keine verbleibenden P0-, P1- oder P2-Abweichungen.
- [P3] Der Auto-Update-Chip ist bewusst kompakt und vermittelt seinen Zustand zusätzlich über den Text „Live · 15 s“; das kleine Statussymbol ist im dunklen Theme optisch zurückhaltend. Eine stärkere Hervorhebung ist nicht erforderlich, solange die Aktualisierung normal arbeitet.

## Pflichtflächen

- Fonts und Typografie: vorhandene Bahnschrift-/Arial-Narrow-Hierarchie, Gewichte, Großbuchstaben, Laufweiten und Body-Schrift bleiben erhalten. Seitentitel, Warteschlange, Vorgangstitel, Metadaten und Aktionen sind eindeutig abgestuft.
- Spacing und Layout: 4er-Kennzahlenraster, 0,9/1,1-Desktop-Split, 16-Pixel-Arbeitsabstände, eckige Rahmen und 44-Pixel-Touchziele erzeugen eine dichte, aber scanbare Leitstellenoberfläche. Mobile besitzt bei 390 × 844 einen Dokument-`scrollWidth` von 390 Pixeln bei 390 Pixeln `clientWidth`.
- Farben und Tokens: ausschließlich vorhandene Theme-, Divider-, Action- und semantische Statusfarben. Helles Theme sowie Deuteranopie wurden über die echte Darstellungsoberfläche angewendet; Text, Symbol und Umrandung bleiben redundante Zustandsträger. Anschließend wurde der Frontline-Standard wiederhergestellt.
- Bild- und Assetqualität: Für diesen datengetriebenen Arbeitsbereich sind keine Produktbilder vorgesehen. Frontline-Logo und etablierte MUI-Icons werden unverändert wiederverwendet; keine CSS-Zeichnungen, Platzhalter oder nachgebauten SVGs.
- Copy und Inhalt: „Einsatzwarteschlange“, „Aktiver Vorgang“ und „Nächster Schritt“ erklären Aufgabe und Arbeitsrichtung. Quelle, Eingang, Aktualisierung und Originalmeldung bleiben nachvollziehbar; Deutsch und Englisch wurden ergänzt.
- Zustände und Interaktionen: Laden, Leer, Fehler, Auswahl, Live-Aktualisierung, Statusfilter, Übernehmen, Ablehnen mit Bestätigung, Abschließen und geschlossener Verlauf bleiben erhalten. „Übernehmen“ wurde gegen den unveränderten API-Vertrag erfolgreich ausgeführt.
- Accessibility: genau eine H1; Warteschlange und Detailbereich besitzen beschriftete Regionen; Filter-Select, Dialog und Aktionen haben zugängliche Namen. Escape schließt den mobilen Dialog. Status wird nicht allein über Farbe vermittelt.
- Browserfehler: null Console-Errors. Es bleibt ausschließlich die bekannte React-Router-v7-Future-Flag-Warnung im Entwicklungsmodus.

## Vergleichshistorie

1. Erster Desktop-Vergleich: [P2] „Übernommen 1“ brach im fünffach geteilten Statusfilter zweizeilig um und störte den horizontalen Rhythmus.
2. Fix: Tab-Inhalte auf eine Zeile begrenzt und horizontales Innenpadding verdichtet, ohne Zielgröße oder Beschriftung zu verkleinern.
3. Zweiter Desktop-Vergleich bei identischen 1440 × 900: alle fünf Statusziele stehen einzeilig und gleichmäßig; keine offenen P0/P1/P2-Befunde.
4. Mobile Vorher-/Nachher-Vergleich bei identischen 390 × 844: die abgeschnittene Tabnavigation ist durch eine vollständige, beschriftete Auswahl ersetzt; kein horizontaler Überlauf.

## Implementation Checklist

- [x] Source und Umsetzung bei identischen Desktop- und Mobile-Viewports verglichen.
- [x] Desktop-Warteschlange und permanenter Vorgangskontext geprüft.
- [x] Mobile Statusauswahl und Vollbildbearbeitung geprüft.
- [x] Statusmutation, Escape, Theme und Farbsehmodus geprüft.
- [x] Production Build erfolgreich; keine neuen Console-Errors.
- [x] Keine offenen P0-, P1- oder P2-Findings.

final result: passed

---

# Design QA: Konsolen-Admins, Option 1 „Berechtigungsregister“

## Prüfgrundlage

- Gewählte visuelle Richtung: Option 1 „Berechtigungsregister“.
- Source visual truth: `C:\Users\chris\.codex\generated_images\01a0052a-7e8d-7411-8b78-1a415453783b\exec-a5416038-aef0-4b7d-bee3-e0bda743fa61.png`
- Implementierte Route: `http://127.0.0.1:3005/settings/console-admins`
- Implementierung: `.codex/design-qa/console-admins-option-1/implementation.png`
- Gesamtvergleich: `.codex/design-qa/console-admins-option-1/comparison-full.png`
- Fokusvergleich: `.codex/design-qa/console-admins-option-1/comparison-focus.png`
- Mobile Evidenz: `.codex/design-qa/console-admins-option-1/mobile.png`
- Source und Desktop-Implementierung: jeweils 1487 × 1058 px, dunkles Frontline-Theme, deutsche Sprache und derselbe vorgemerkte Änderungszustand.

## Ergebnis

- Die Seite folgt der gewählten Register-Struktur: kompakter Seitenkopf mit Rollenübersicht, feste Erfassungsspalte, vollbreite Admin-Tabelle und gemeinsame Aktionsleiste.
- Die eckige Frontline-Designlinie, dunkle grün-schwarze Flächen, goldene Akzente, feine Trenner und die bestehende Typografie wurden konsequent beibehalten.
- Hinzufügen, Rollenwechsel und Entfernen sind als getrennte, farblich codierte Änderungszustände sichtbar. Keine dieser Änderungen wird vor dem abschließenden Speichern an den Server übertragen.
- Mehrfachauswahl, Namens- und Steam64-Suche, Rollenfilter sowie Import und Export sind im Tabellenkopf zusammengeführt.
- Der vom Nutzer gemeldete Höhenversatz wurde behoben: Die Mehrfachaktion lautet kompakt „3 entfernen“, bleibt einzeilig und ist nun exakt auf „Import / Export“ ausgerichtet.
- Mobil wird die Erfassung eingeklappt, die Tabelle wechselt in lesbare Einzelkarten und die Aktionsleiste bleibt nur bei tatsächlich ungespeicherten Änderungen klebend.

## Vergleichsverlauf

1. Der erste Vergleich zeigte als P1, dass das Suchfeld in der mobilen Spaltenanordnung wegen seiner Desktop-Flexbasis unnötig viel Höhe belegte. Die Flexbasis wird nun breakpointabhängig gesetzt.
2. Die mobile Prüfung zeigte als P1, dass die immer klebende Aktionsleiste Karten verdecken konnte. Im sauberen Zustand ist sie mobil statisch; bei Änderungen bleibt sie erreichbar.
3. Die Rollenreihenfolge wurde an die gewählte Richtung angepasst: Senior, Junior, Spectator. Der sichere Standard für neue Einträge bleibt bewusst Spectator.
4. Markierte Tabellenzeilen verwenden jetzt dezente, statusbezogene Flächen statt einer starken einheitlichen Auswahlfarbe.
5. Der abschließende Fokusvergleich zeigte keine offenen P0-, P1- oder P2-Abweichungen.

## Funktions- und Qualitätsprüfung

- Neuer Admin mit Name, Steam64-ID und Rolle vorgemerkt; Status „Neu“ und Änderungszähler geprüft.
- Bestehende Rolle Senior → Junior geändert; Inline-Auswahl und Status „Rolle geändert“ geprüft.
- Bestehenden Admin zum Entfernen vorgemerkt und Rückgängig-Aktion sichtbar geprüft.
- Namenssuche, Zurücksetzen der Suche sowie Einzel- und Mehrfachauswahl geprüft.
- Speicherbestätigung bei vorgemerkter Entfernung geöffnet und ohne Servermutation abgebrochen.
- Datei-Upload-Komponente korrigiert: `accept` und `onChange` liegen jetzt auf dem echten Dateifeld; der Upload-Button bleibt per Tastatur erreichbar.
- Produktionsbuild und Prettier-Prüfung bestanden; nur die bereits bestehende Chunk-Größenwarnung.
- Browserkonsole: keine Laufzeitfehler; ausschließlich die bereits bestehende React-Router-Future-Flag-Warnung.

final result: passed
---

# Design QA: Spielerakten-Karten, Richtung 1

## Prüfgrundlage

- Referenz: `.codex/audits/player-card-2026-08-30/01-current-player-cards.png`
- Umsetzung: `.codex/design-qa/player-card-direction-1/implementation.png`
- Gesamtvergleich: `.codex/design-qa/player-card-direction-1/comparison-full.png`
- Detailvergleich: `.codex/design-qa/player-card-direction-1/comparison-focus.png`
- Viewport: 2353 × 1272 Pixel, dunkles Theme, Kartenansicht mit Testdaten

## Ergebnis

- Die Karten sind deutlich kompakter und bilden weiterhin eine klar erkennbare, eckige Einheit.
- Die vier Statusaktionen sind beschriftet, semantisch gruppiert und per `aria-pressed` als Zustand erkennbar.
- Aktivität und Maßnahmen sind in zwei ruhige horizontale Informationsreihen verdichtet.
- Karten mit Markierungen zeigen bestehende Markierungen weiterhin; das Hinzufügen bleibt im Aktionsmenü verfügbar.
- Drei Spalten werden erst bei sehr breiten Ansichten verwendet. Bei mittleren Desktopbreiten werden zwei Karten pro Zeile gezeigt; mobil bleibt die etablierte Listenansicht erhalten.
- Auswahl-Checkbox, Kartenaktionen, deutsch/englische Beschriftungen und Produktions-Build wurden geprüft.

## Vergleichshistorie

1. Ausgangslage: hohe Karten, unbeschriftete Statussymbole und 2 × 2 Maßnahmenraster.
2. Umsetzung: kompakte Statusleiste, reduzierte Rahmenhierarchie und einzeilige Maßnahmenübersicht.
3. Endkontrolle: keine offenen P0-, P1- oder P2-Abweichungen; keine Funktionsregression im geprüften Karten- und Auswahlfluss.

final result: passed

---

# Design QA: Desktop-Navigation – Präzisionsindex mit Theme-Verlauf

## Prüfgrundlage

- Gewählte visuelle Richtung: verfeinerte Option 1 „Präzisionsindex“.
- Source visual truth: `C:\Users\chris\.codex\generated_images\01a0052a-7e8d-7411-8b78-1a415453783b\exec-84d33f44-fabe-4685-87f9-264aa3be6c94.png`.
- Farb- und Oberflächenreferenz: der bestehende themeabhängige Verlauf der produktiven Navigation.
- Implementierte Route und Zustand: `http://127.0.0.1:3005/`, Arbeitsbereich „Live“ geöffnet, Serverauswahl geschlossen.
- Finale Browseraufnahme: `.tmp/nav-audit/07-final-square-navigation.png`.
- Gemeinsamer Gesamtvergleich: `.tmp/nav-audit/08-design-qa-final-comparison.png`.
- Fokusvergleich der Navigation: `.tmp/nav-audit/08-design-qa-final-navigation-crop.png`.
- Source und Umsetzung wurden bei 1586 × 992 px und Geräteskalierung 1 verglichen.

## Ergebnis

- Das dauerhafte 64-px-Kommando-Rail und der kompakte 244-px-Präzisionsindex ersetzen die frühere breite Navigationsleiste.
- Die Navigationssuche, die doppelte Serverkarte, die zusätzliche Markenwiederholung und der Versionsblock wurden aus dem Desktop-Kontextpanel entfernt.
- Der Serverwechsel sitzt als dauerhaft erreichbares `S2`-Kommando direkt unter dem Logo. Die Auswahl erhält echte Links, Servernummer, Spielkennung und einen textlich ergänzten Status.
- Der vom Nutzer gewünschte bestehende Theme-Verlauf bleibt auf Rail und Kontextpanel erhalten und reagiert weiterhin auf das gewählte Farbschema.
- Navigationseinträge, aktive Zustände, Server-Schalter, Server-Menüeinträge, Popover und Tooltips verwenden konsequent 0 px Radius. Computed-Style-Prüfung: Kontextnavigation `0px`, Rail `0px`, Server-Schalter `0px`, Server-Menü `0px`.
- Der Bereichstitel, die Abschnittsüberschriften, feinen Trenner und die kompakte Statuszeile folgen der eckigen Frontline-Designlinie.

## Verhalten und Accessibility

- Arbeitsbereiche lassen sich weiterhin über das Rail öffnen und schließen; Ziele bleiben semantische Links.
- Der Serverwechsler öffnet per Tastatur, schließt mit `Escape` und gibt den Fokus an den Auslöser zurück.
- Status wird zusätzlich zu Farbe durch zugängliche Namen und Textlabels vermittelt.
- Bei 1024 px bleibt die Navigation ohne horizontalen Dokument-Overflow (`scrollWidth === viewportWidth`) als Overlay bedienbar.
- Die mobile Navigation wurde im nachfolgenden QA-Schritt auf dieselbe Rail-/Präzisionsindex-Logik umgestellt.

## Technische Verifikation

- Produktionsbuild erfolgreich; nur die bereits bekannte Warnung für große Chunks bleibt bestehen.
- Pfad-, Query- und Hash-Erhalt beim Serverwechsel sowie Sortierung/Deduplizierung der Serveroptionen wurden geprüft.
- Browserinteraktionen für Arbeitsbereich, Servermenü und `Escape` ohne sichtbares Fehler-Overlay geprüft.
- Keine offenen P0-, P1- oder P2-Befunde.

final result: passed

---

# Design QA: Mobile Navigation – Präzisionsindex

## Prüfgrundlage

- Responsive Designziel: die gewählte Desktop-Richtung „Präzisionsindex“, übertragen auf einen vollflächigen mobilen Drawer.
- Ausgangszustand: `.tmp/nav-mobile-audit/02-current-mobile-drawer.png`.
- Finale Browseraufnahme bei 390 × 844 px: `.tmp/nav-mobile-audit/03-new-mobile-navigation.png`.
- Gemeinsamer Vorher-/Nachher-Vergleich: `.tmp/nav-mobile-audit/04-mobile-before-after.png`.
- Zusätzlich geprüft: 320 × 700 px, Arbeitsbereich „Spielbetrieb“ und geöffnete Serverauswahl.

## Ergebnis

- Die alte mobile Akkordeon-Navigation wurde durch dasselbe 64-px-Kommando-Rail und einen kontextabhängigen Präzisionsindex wie am Desktop ersetzt.
- Navigationssuche, breite Serverkarte, CPU-/RAM-/SSD-Block und Versionszeile entfallen aus dem mobilen Hauptfluss.
- Der Serverwechsel sitzt als eckiges `S2`-Kommando direkt unter dem Logo; das Servermenü bleibt selbst bei 320 px innerhalb des Viewports.
- Arbeitsbereiche wechseln ohne Seitenreload. Ein Navigationsziel schließt den Drawer nach dem Routenwechsel automatisch.
- Sprache und Benutzeraktionen bleiben im unteren Rail erreichbar. Alle Navigations-, Server-, Sprach- und Schließen-Schaltflächen folgen der eckigen 0-px-Radius-Designlinie.
- Der vorhandene themeabhängige Verlauf bleibt auf Rail und Kontextpanel erhalten.

## Responsivität und Accessibility

- 390 × 844 px: Rail 64 px, Kontextpanel 326 px, kein horizontaler Dokument-Overflow.
- 320 × 700 px: Rail 64 px, Kontextpanel 256 px, Servermenü 248 px breit und vollständig sichtbar.
- Zugängliche Namen für Arbeitsbereiche, Serverauswahl, Sprache, Benutzeraktionen und Schließen sind vorhanden.
- Touch-Ziele sind mindestens 44 px hoch beziehungsweise breit; aktive Navigation wird zusätzlich durch Linie, Fläche und `aria-current` vermittelt.
- Die Kerninteraktion Moderation → Spieler sowie Spielbetrieb → Karte wechseln wurde im lokalen In-App-Browser geprüft.

## Technische Verifikation

- Vite-Produktionsbuild erfolgreich; nur die bereits bekannte Chunk-Größenwarnung bleibt bestehen.
- `git diff --check` ohne Fehler.
- Keine offenen P0-, P1- oder P2-Befunde.

final result: passed

---

# Design QA: Frontline Command Rail, Option 1

## Prüfgrundlage

- Designziel: `C:\Users\chris\.codex\generated_images\01a0052a-7e8d-7411-8b78-1a415453783b\exec-c4dbe56a-f770-44a3-a78a-302baa69a3dc.png`
- Browser-Umsetzung: `.tmp/navigation-design-qa/command-rail-implementation-1440.png`
- Direkter Vergleich: `.tmp/navigation-design-qa/command-rail-comparison.png`
- Referenzgröße: 1487 × 1058 px
- Browser-Viewport: 1440 × 1024 px
- Geprüfter Zustand: dunkles Frontline-Theme, `/settings/console-admins`, Arbeitsbereich „Moderation“ geöffnet

## Vergleich und Iterationen

1. Der erste Browser-Abgleich zeigte ein doppeltes Logo, ein zu schmales 228-px-Kontextpanel und dadurch unnötige Umbrüche bei langen Bereichsnamen und im Suchfeld.
2. Das Kontextpanel wurde auf 276 px verbreitert, die Marke im Panel auf die Textvariante reduziert und die Arbeitsbereiche auf klare Kurzbezeichnungen umgestellt.
3. Der finale Vergleich zeigt dieselbe Hierarchie wie das Designziel: dauerhaftes Icon-Rail, kontextabhängiges Navigationspanel, sichtbarer Serverkontext, globale Suche und ein klar markierter aktiver Eintrag.

## Fidelity-Prüfung

- **Layout und Abstände:** Rail und Kontextpanel bilden eine eigenständige Navigationszone. Die eckigen Flächen, feinen Trennlinien und kompakten Abstände entsprechen der bestehenden Frontline-Designlinie. Das produktive Konsolen-Admin-Formular bleibt breiter und informationsreicher als das vereinfachte Mockup, ohne die Navigationshierarchie zu beeinträchtigen.
- **Typografie:** Bestehende Frontline-Schriften, Versalien, Gewichtungen und Laufweiten werden weiterverwendet. Arbeitsbereich, Seitentitel und Navigationseinträge besitzen eine klare Abstufung; im finalen 276-px-Panel entstehen keine problematischen Umbrüche.
- **Farben:** Grün-dunkle Flächen, warmer Frontline-Akzent, cyanfarbene Funktionshinweise und semantische Statusfarben werden aus den vorhandenen Tokens übernommen. Der aktive Bereich bleibt deutlich, ohne den Seiteninhalt zu überstrahlen.
- **Formen und Oberflächen:** Keine generischen runden Karten wurden eingeführt. Rail, Panel, Suchfeld, Serverwähler und Navigationseinträge folgen der eckigen Produktoberfläche.
- **Icons:** Ausschließlich vorhandene MUI-Icons aus derselben Stilfamilie; Größen, Ausrichtung, aktive und inaktive Zustände wurden im Browser geprüft.
- **Bilder und Assets:** Das vorhandene Frontline-Logo wird wiederverwendet. Es wurden keine Platzhalter, CSS-Zeichnungen oder nachgebauten SVG-Assets ergänzt.
- **Copy:** Kurze, verständliche Arbeitsbereichsnamen in Deutsch und Englisch. Die Suche besitzt einen verständlichen Leerzustand.

## Verhalten und Responsivität

- Desktop ab 1280 px: Rail und Kontextpanel bleiben stabil sichtbar; das Panel kann reduziert werden, das Rail bleibt erreichbar.
- Tablet 900–1279 px: Das Kontextpanel öffnet als Overlay. `Escape` schließt es und setzt den Fokus auf den auslösenden Arbeitsbereich zurück.
- Mobile unter 900 px: Die bestehende mobile Kopfzeile, der Vollbild-Drawer und die Bottom-Navigation bleiben aktiv; das Desktop-Rail ist ausgeblendet.
- `Ctrl+K` öffnet das Kontextpanel aus dem reduzierten Zustand und fokussiert die globale Navigationssuche.
- Die Suche filtert berechtigte und sichtbare Ziele über alle Arbeitsbereiche. Gesperrte Ziele bleiben erkennbar und semantisch deaktiviert.
- Geprüft bei 1440 × 1024, 1024 × 900 und 390 × 844: kein horizontaler Dokument-Overflow, keine überlappenden Navigationselemente.

## Accessibility

- Semantische Buttons und Links mit zugänglichen Namen, `aria-expanded`, `aria-controls` und sichtbaren Fokuszuständen.
- Tastaturzugriff für Rail, Suche und Navigationsziele; Fokus-Rückgabe nach `Escape` geprüft.
- Praktische Touch-Ziele in der mobilen Navigation bleiben erhalten.
- Status wird nicht allein über Farbe vermittelt; Text und Icons ergänzen die semantischen Zustände.

## Technische Verifikation

- Workspace-Zuordnung und Pfadnormalisierung: 4/4 Node-Tests bestanden.
- Vite-Produktionsbuild erfolgreich; nur die bereits bekannte Chunk-Größenwarnung bleibt bestehen.
- Browserprüfung ohne sichtbares Runtime-Fehler-Overlay.

## Verbleibende Abweichungen

- **P3:** Das Designziel nutzt eine vereinfachte Beispieltabelle. Die Umsetzung behält bewusst das produktive Konsolen-Admin-Formular und seine höhere Informationsdichte bei.
- **P3:** Die Serverbezeichnung wird im kompakten Panel bei sehr langen Namen visuell gekürzt; der Serverwähler selbst bleibt vollständig bedienbar.

Keine offenen P0-, P1- oder P2-Befunde.

final result: passed

---

# Design QA · Phase 1 Navigation und mobile Shell

## Vergleichsziel

- Source Visual Truth: `C:\Users\chris\AppData\Local\Temp\codex-clipboard-efcfcd70-49e7-438a-87b0-e8fc0c201459.png` sowie die anschließend bestätigten Abweichungen in `docs/product-design/rcon-product-concept.md` (Navigationssuche entfernen, Serverwechsel in die globale Serverleiste verlagern, Gradient und eckige Frontline-Formensprache bewahren).
- Implementierung: `.codex/qa/phase1-mobile-game-operations-338x884.png`, `.codex/qa/phase1-mobile-home-390x844.png` und `.codex/qa/phase1-desktop-home-1440x900.png`.
- Gemeinsamer Direktvergleich: `.codex/qa/phase1-mobile-game-operations-comparison.png`.
- Primärer Vergleichszustand: Frontline Gold, dunkler Modus, Standard-Farbsehen, mobile Mehr-Navigation im Workspace „Karten & Spielbetrieb“.

## Normalisierung

- Source: 338 × 884 Pixel.
- Implementierung: 338 × 884 Pixel bei 338 × 884 CSS-Pixeln und Browser-Dichte 1.
- Vergleichsbild: 676 × 914 Pixel; beide 338 × 884-Ansichten wurden ohne Skalierung nebeneinander angeordnet, darüber liegt lediglich eine 30-Pixel-Beschriftungszeile.
- Zusätzliche Responsive-Evidenz: 390 × 844 Mobile und 1440 × 900 Desktop, jeweils ohne Browser-Chrome.

## Full-View-Vergleich

Der direkte Vergleich zeigt dieselbe Frontline-Grundstruktur: 64-Pixel-Kommandoleiste, eckige aktive Zustände, identische Gold-/Grün-Dunkel-Tonalität, dieselbe Iconfamilie, klare Workspace-Hierarchie und dieselbe Reihenfolge der sechs Spielbetriebsziele. Die im Source noch vorhandene Suche und Serverkarte fehlen in der Implementierung absichtlich; der Serverwechsel wurde gemäß freigegebenem Konzept in den globalen Serverstatus verschoben. Dadurch gewinnt das Kontextpanel vertikalen Raum, ohne die gewählte Designrichtung zu verlassen.

## Fokusvergleich

Ein zusätzlicher Ausschnitt war nicht erforderlich: Das Ziel ist selbst eine vollständige 338-Pixel-Navigationsoberfläche, und Beschriftungen, Icons, Abstände, Rahmen und Fokusflächen sind im 1:1-Vergleich lesbar. Der globale Serverstatus wurde separat in 390 × 844 und 1440 × 900 geprüft, einschließlich geöffnetem Menü und wiederhergestelltem Tastaturfokus.

## Findings

- Keine verbleibenden P0-, P1- oder P2-Abweichungen.
- [P3] Die Implementierung verwendet im mobilen Kontextkopf nur das Frontline-Signet statt Signet plus ausgeschriebenem Markennamen. Das ist eine bewusste Platzentscheidung: Der Workspace-Titel bleibt bei 338 Pixeln vollständig lesbar und die Marke ist weiterhin eindeutig.

## Pflichtflächen

- Fonts und Typografie: Bahnschrift-/Arial-Narrow-Hierarchie, kondensierte Großbuchstaben, Gewichte, Zeilenhöhe und Buchstabenabstand bleiben konsistent. Keine ungewollte Umbruch- oder Trunkierungsstelle im primären Vergleich.
- Spacing und Layout: Rail-Breite, Kontextpanel, 44-Pixel-Touchziele, eckige Rahmen, Trenner und vertikaler Rhythmus sind konsistent. Bei 390 × 844 und 1440 × 900 trat kein horizontaler Dokumentüberlauf auf.
- Farben und Tokens: Frontline Gold und der bestehende themenfähige Gradient bleiben erhalten. Tactical Blue plus Deuteranopie wurde als Live-Vorschau geprüft und anschließend ohne Speicherung zurückgesetzt.
- Bild- und Assetqualität: Das vorhandene Frontline-Logo und die etablierte MUI-Iconbibliothek werden wiederverwendet; keine Platzhalter, CSS-Zeichnungen oder neu erfundenen Assets.
- Copy und Inhalt: „Betrieb“, „Live-Betrieb“, „Karten & Spielbetrieb“, Servernummer und Statusbezeichnungen sind verständlich und konsistent. Die mobile Zurück-Aktion lautet „Zurück: Spiele“.
- Zustände und Interaktionen: Mobile Startseite, Bottom-Navigation, Mehr-Drawer, Workspace-Wechsel, Servermenü, Escape/Fokuswiederherstellung und Detail-Zurücklink geprüft.
- Browserfehler: Im sauberen Abschlusslauf ohne HMR- oder Viewportwechsel keine Console-Errors; lediglich die bekannte React-Router-v7-Future-Flag-Warnung im Entwicklungsmodus.

## Vergleichshistorie

1. Erster Vergleich: Implementierung versehentlich im Workspace „Live-Betrieb“ und mit sichtbarem Tooltip erfasst; dadurch war der Zustand nicht sourcegleich. Keine Produktänderung erforderlich.
2. Korrektur: Workspace „Karten & Spielbetrieb“ geöffnet, Maus aus dem Rail bewegt und bei identischem 338 × 884-Zustand neu erfasst.
3. Zweiter Vergleich: keine P0/P1/P2-Findings. Suche und Serverkarte sind dokumentierte, beabsichtigte Konzeptänderungen; Gradient, Informationsarchitektur, Icons und Formensprache stimmen mit der gewählten Richtung überein.

## Implementation Checklist

- [x] Source und Implementierung bei identischer Größe und identischem Workspace verglichen.
- [x] Mobile Startseite bleibt auf `/` und zeigt die Betriebsübersicht.
- [x] Serverwechsel ist global erreichbar und nicht im Mehr-Drawer dupliziert.
- [x] Bottom-Navigation und mobile Detail-Zurücknavigation geprüft.
- [x] Desktop, Mobile, Tastatur, Theme und Farbsehmodus geprüft.
- [x] Keine blockierenden visuellen oder funktionalen Abweichungen.

final result: passed

---

# Design QA · Phase 2.4 Spielerakten und Sperrlistenverwaltung

## Prüfgrundlage

- Source Visual Truth: bestehende, funktionsfähige Ansichten in `.codex/phase24-baseline/players-mobile-390x844.png`, `.codex/phase24-baseline/player-profile-mobile-390x844.png`, `.codex/phase24-baseline/blacklists-manage-desktop-1440x900.png` und `.codex/phase24-baseline/blacklists-manage-mobile-390x844.png`; Zielhierarchie zusätzlich aus dem freigegebenen Product-Design-Konzept für `/records/players`, `/records/players/:playerId` und `/records/blacklists/manage`.
- Implementierung: `.codex/phase24-baseline/players-after-mobile-qa2-390x844.png`, `.codex/phase24-baseline/player-profile-after-mobile-qa2-390x844.png`, `.codex/phase24-baseline/blacklists-manage-after-desktop-1440x900.png` und `.codex/phase24-baseline/blacklists-manage-after-mobile-390x844.png`.
- Theme-Evidenz: `.codex/phase24-baseline/blacklists-manage-theme-light-deuteranopia-1440x900.png`.
- Viewports und Normalisierung: Mobile jeweils 390 × 844 CSS-Pixel bei Browser-Dichte 1 und 390 × 844 Bildpixeln; Desktop jeweils 1440 × 900 CSS-Pixel bei Browser-Dichte 1 und 1440 × 900 Bildpixeln. Screenshots enthalten nur den App-Viewport ohne Browser-Chrome.
- Zustände: Frontline Gold, dunkler Modus, Standard-Farbsehen; Spielerakten ohne Auswahl, Spielerprofil im Tab „Profil“, Sperrlistenverwaltung mit ausgewählter Liste. Der Theme-Test verwendet hellen Modus plus Deuteranopie und wurde anschließend ohne Speicherung verworfen.

## Full-View-Vergleich

Die Vorher- und Nachher-Aufnahmen wurden je Route im selben Vergleichseingang geöffnet und bei identischem Viewport beurteilt. Die Spielerakten behalten die kompakte mobile Aktenliste, ersetzen aber die dauerhaft sichtbare Symbolleiste und den hohen Filterblock durch einen klaren Suche-/Filter-Einstieg. Das Profil bringt die aufgabenbezogenen Tabs und den editierbaren Akteninhalt vor die lange Zusammenfassung. Die Sperrlistenverwaltung wechselt von einer weit verteilten Pseudotabelle zu einer eckigen Master-Detail-Arbeitsfläche mit Reichweite, Synchronisationswirkung und klaren Listenaktionen; Mobile wird keine Spalte mehr abgeschnitten.

## Fokusvergleich

Ein zusätzlicher Ausschnitt war nicht erforderlich. Suche, Filterauslöser, Auswahlleiste, Profilstatus, Listenkarte, Detailpanel und Formularaktionen sind in den 390-Pixel- und 1440-Pixel-Aufnahmen vollständig lesbar. Die Formulare wurden zusätzlich interaktiv im Browser geprüft, einschließlich bestehender Werte, Serverauswahl und Vollbilddarstellung auf Mobile.

## Findings

- Keine verbleibenden P0-, P1- oder P2-Abweichungen.
- [P3] Beim Öffnen der globalen Benutzeraktionen und unmittelbaren Wechsel in den Darstellungsdialog protokolliert der bestehende Shell-Tooltip einmalig eine MUI-`anchorEl`-Warnung. Sie betrifft nicht die Spieler- oder Sperrlistenabläufe, erzeugt kein sichtbares Fehlverhalten und wird in einem globalen Shell-Paket separat bereinigt.

## Pflichtflächen

- Fonts und Typografie: Bestehende Frontline-Schriftfamilie, kondensierte Versalien, Gewichte und Zeilenhöhen bleiben erhalten. Überschriften, Metadaten, Risikostatus und Formlabels besitzen eine klarere Hierarchie ohne problematische Umbrüche.
- Spacing und Layout: Mobile Filter reduzieren den ersten Viewport, Auswahlaktionen erscheinen nur bei tatsächlicher Auswahl, und das Spielerprofil priorisiert den Arbeitsbereich. Die Sperrlistenverwaltung verwendet ein eckiges, rhythmisches Master-Detail-Raster; bei 390 × 844 und 1440 × 900 gilt `scrollWidth === clientWidth`.
- Farben und Tokens: Flächen, Rahmen, Auswahl, Erfolg, Gefahr und Information verwenden ausschließlich die vorhandenen Theme-Tokens. Heller Modus plus Deuteranopie wurde live geprüft; Zustand bleibt zusätzlich über Text, Symbol und Umrandung erkennbar.
- Bild- und Assetqualität: Vorhandene Avatare, Frontline-Logo und MUI-Icons werden unverändert wiederverwendet. Es wurden keine Platzhalter, CSS-Zeichnungen, handgebauten SVGs oder neuen Bildassets eingeführt.
- Copy und Inhalt: Filter, Aktenstatus, Reichweite, Serveranzahl und Synchronisationswirkung werden auf Deutsch und Englisch verständlich benannt. Unbekannte Synchronisationswerte werden transparent angezeigt und beim Bearbeiten bewahrt.
- Icons und Zustände: Statussymbole besitzen sichtbare Textlabels; Auswahl- und Listenaktionen haben zugängliche Namen. Aktiv, ausgewählt, deaktiviert und destruktiv sind nicht allein farbcodiert.
- Responsivität und Accessibility: 390 × 844 und 1440 × 900 ohne horizontalen Dokumentüberlauf; mobiler Filter als Vollhöhen-Drawer, Sperrlistenformular als Vollbilddialog, Tabs scrollbar, Listenkarte per Enter auswählbar und 44-Pixel-Aktionen geprüft.

## Interaktionen und Datenverträge

- Mobile Filter geöffnet, Spieler-ID eingetragen und mit „Ergebnisse anzeigen“ abgesendet; die bestehende Query `player_id=76561198000000001` wurde korrekt in der URL beibehalten.
- Spieler ausgewählt; die zentrale Aktionsregion erschien nur dann, alle sieben Aktionen besaßen zugängliche Namen, und „Auswahl aufheben“ entfernte die Region wieder.
- Spielerprofil-Tab „Sitzungen“ aktiviert; Status und Inhalt wechselten ohne Routen- oder Datenvertragänderung.
- Zweite Sperrliste per Enter ausgewählt; Detailpanel aktualisiert. Bearbeitungsdialog bewahrte Name, Synchronisation und Serverauswahl. Mobiles Erstellformular belegte exakt den 390 × 844-Viewport.
- Loader, Actions, API-Kommandos, Payloads und gespeicherte Konfigurationen blieben unverändert.

## Vergleichshistorie

1. Ausgangsvergleich: [P2] Mobile Spielerfilter und eine ständig sichtbare Symbolleiste verbrauchten unnötig Höhe; [P2] die lange Aktenzusammenfassung verdrängte die eigentliche Profilaufgabe; [P1] Sperrlistenverwaltung war Mobile als abgeschnittene Pseudotabelle nicht zuverlässig lesbar und Desktop zu weit verteilt.
2. Umsetzung: Mobile Filter-Drawer, bedingte Auswahlaktionsleiste, aufgabenorientierte Profilreihenfolge sowie eckige Master-Detail-Verwaltung mit responsivem Formular ergänzt. Datenverträge blieben unverändert.
3. Erste Nachher-Aufnahme: Inhalt war korrekt, aber Statuskopf und Avatare wurden vor vollständigem Laden erfasst. Die Aufnahme war nicht zustandsgleich und wurde nicht zur Freigabe verwendet.
4. Finale Vergleichsaufnahme nach vollständigem Laden bei identischen Viewports: keine offenen P0-, P1- oder P2-Findings.

## Implementation Checklist

- [x] Ausgangszustände und Implementierung je Route im selben Vergleichseingang geprüft.
- [x] Desktop und 390 × 844 ohne horizontalen Dokumentüberlauf geprüft.
- [x] Filter, Auswahlaktionen, Profil-Tabs, Listenwahl und Dialoge funktional geprüft.
- [x] Tastatur, Theme, Deuteranopie und semantische Beschriftungen geprüft.
- [x] Bestehende API-, Query-, Payload- und Konfigurationsverträge beibehalten.
- [x] Keine offenen P0-, P1- oder P2-Findings.

final result: passed

## 2026-10-03: Zusätzliches Wardogs-Theme

Die seitenweise Prüfung und die Änderungen am auswählbaren Wardogs-Theme sind in [wardogs-theme-qa.md](wardogs-theme-qa.md) dokumentiert. Die bisherigen Projektprüfungen oben bleiben erhalten.


## 2026-10-04: Bilingual release spotlight (selected concept 1)

**Scope:** Integrated, account-bound release highlights in Aurora and Vanguard.
The user selected concept 1, then requested stronger visual presence and removal
of a hard gradient edge. This section supersedes the initial spotlight styling.

### Reference and evidence

- Selected source: `C:/Users/chris/.codex/generated_images/01a10157-e40d-7a91-a6d2-cb4a07aa8e95/exec-7127b789-e49e-40ee-a3e3-cf4f649505d2.png`, 1487 × 1058.
- Comparison state: centered modal over the existing RCON overview, Aurora amber,
  dark mode, German. Both source and final screenshot inspected together at
  1487 × 1058. The production shell keeps the current navigation preference.
- Final screenshot: `C:/Users/chris/OneDrive/Dokumente/Autobalancer/output/wardogs-theme/admin/71-release-spotlight-final.png`, 1487 × 1058.
- Additional captures in the same local evidence directory:
  `65-release-spotlight-en-desktop.png`, `66-release-spotlight-de-desktop.png`
  (1487 × 1058); `67-release-spotlight-de-mobile.png`,
  `68-release-spotlight-en-mobile.png` (390 × 844);
  `69-release-spotlight-vanguard-en.png`,
  `70-release-spotlight-vanguard-light.png` (1487 × 1058).
- Generated, language-neutral illustration: `assets/rcongui/updates/theme-collection.png`,
  1840 × 855 RGBA. Real transparency, complete uncropped panel fan. Loaded only
  with the lazy dialog. All headings, icons and controls remain native components.

### Fidelity review

1. **Typography:** Enlarged white hero heading, readable supporting copy, clear
   eyebrow/version and two subordinate benefit headings. Uses existing theme
   fonts; language switch changes all spotlight content and the app language.
2. **Spacing/layout:** Centered 760 px dialog, consistent 32 px desktop / 20 px
   mobile content inset, large illustration, two separated benefit rows and
   fixed action footer. At 390 × 844 all actions remain inside the viewport;
   content scrolls at shorter heights and has no horizontal overflow.
3. **Colors:** Solid theme-accent primary action replaces Aurora's neutral
   contained-button styling. Warm light sits on the whole dialog surface, avoiding
   clipping beneath the heading. Secondary action, borders and text retain clear
   hierarchy. Vanguard light mode was visually checked as well.
4. **Assets:** Six complete overlapping dashboard panels, slightly brighter and
   more saturated than the first implementation. Decorative color dots are not
   fake interactive controls; customization opens the real appearance dialog.
5. **Copy and controls:** Both DE/EN versions reviewed. The preview is visibly
   labelled as sample content and makes no claim of a real rollout. Curated text
   explains benefits, the Aurora-only shortcut feature is labelled accordingly.
   MUI grid/book icons, accessible dialog names, image alternatives and controls.

### Comparison history

1. Initial implementation: [P2] neutral primary action and small heading/icons
   made the spotlight noticeably paler than the chosen reference.
2. Increased heading scale, filled theme-accent action, icon tiles, illustration
   brightness, color-dot presence and a static warm light. User identified [P2]
   a hard edge where the local illustration glow began under the heading.
3. Moved the radial background to the entire paper surface; removed the local
   pseudo-element. Final full-size comparison confirms a continuous transition
   with no horizontal cut. No open spotlight P0/P1/P2 visual issues remain.

### Behaviour and checks

- DE/EN switched in the open dialog on desktop and mobile.
- Reopened from Update channel and account menu; Open appearance opened the
  existing customization dialog; All changes navigated internally to
  `/updates?release=v0.8.8`. No private repository link.
- Later closed the dialog; navigation/reload to the overview did not immediately
  reopen it. Backend clock tests cover the 24-hour boundary and manual reopening.
- Escape closed the dialog and restored focus to the What's new trigger.
- Aurora amber/dark and German restored after testing Vanguard dark/light.
- 22 release/parser/build-contract tests plus 13 subtests passed; 15 Django API
  and documentation tests passed; 19 frontend localization/reference tests passed.
- Production build passed. i18n, CSRF, polling, page semantics and navigation shell
  checks passed. Atomic claim, account/device isolation, snooze, independent
  release records, rollback, missing translations, invalid assets/actions,
  uninstalled/mismatched versions and missing authentication/CSRF are covered.
- Automatic first-presentation scheduling uses the quiet overview guard; other
  routes, hidden documents, active menus/dialogs/inputs and mutations cannot
  trigger it. Production rollout remains gated by the existing exact-version
  backend checks; the browser preview is synthetic, not a real deployment test.
- Console: existing Emotion `:first-child` SSR warning and React Router future
  warning remain; no new spotlight runtime error observed.
- Existing repository limits remain: initial JS budget already exceeded before
  this change (1603.96 kB / 510.55 kB gzip). Current build approximately 1609 kB /
  513 kB; limits remain unchanged at 1525 / 500. General migration drift remains
  in `UserAppearancePreference` (id/default); the new highlight model/migration
  agrees with Django's model state and applies successfully in the test database.

**final result: passed** for spotlight design and functionality. The unrelated
bundle budget and existing appearance migration drift are recorded above, not
reported as passing checks. Release authors must add bilingual metadata to the
actual release and ship migration 0040; see `docs/release-highlights.md`.

---

# VIP rewards form — local design QA, 2026-11-11

## Scope and visual evidence

- Source visual truth: `C:/Users/chris/.codex/generated_images/01a08815-0f20-7ce3-9976-01cd3b51c96b/exec-47264051-af0d-432a-b1d9-c16a23facfa4.png` (selected variant 3).
- Implementation: `http://127.0.0.1:3062/settings/others/vip-rewards`, local Mirage demo only.
- Evidence directory: `C:/Users/chris/OneDrive/Dokumente/Autobalancer/outputs/vip-design-polish-20261111/`.
- Final desktop screenshots: `after-desktop.png`, `after-desktop-round.png`, `after-desktop-general.png`.
- Final mobile screenshots: `after-mobile-top.png`, `after-mobile.png` (scrolled detail view).
- Source image: 1487 × 1058 pixels; generated desktop mock, no declared CSS viewport or device density.
- Desktop implementation: 1440 × 1024 CSS pixels and screenshot pixels, 1:1 capture.
- Mobile implementation: 390 × 844 CSS pixels and screenshot pixels, 1:1 capture. Temporary viewport overrides were reset after inspection.
- State: German, dark theme, preview mode, weekly support enabled in the unsaved demo form. Additional states: round reward enabled, general settings, disabled rule, journal. No production settings changed.

The source and final desktop implementation were opened together in the same comparison input. This is a composition and usability comparison, not a pixel-identical clone: the real application's navigation, breadcrumb, server selector and local-demo notice remain in place. The generated source uses a different shell and a 1-day example reward; the real demo keeps its existing 6-hour reward. No density-induced discrepancies are classified as defects.

All control text is readable in the desktop captures. The scrolled mobile capture provides a focused check of slider labels, scale markings, helper text, summary and save actions. No separate raster crops were needed.

## Findings and iteration history

1. **[P2, resolved] Navigation dominates the mobile form.** The previous full rule list pushed the editable rule far below the page header (`before-mobile.png`). Replaced it below the desktop breakpoint with a labelled rule select. The desktop retains the rule navigator. Verified in `after-mobile-top.png` and the mobile interaction test.
2. **[P2, resolved] Desktop header and rule navigator consume too much space.** Reduced page/header spacing, moved status badges beside the title, narrowed the rule column from 280 to 240 px and put each rule's status on its row. Aligned the detail heading and activation switch. Final evidence: `after-desktop.png`.
3. **[P2, resolved] Related desktop controls form an unnecessarily long single column.** Round, weekly and balance prerequisites, repeatable rewards and milestone controls now use two columns on wide screens. They stack on narrower screens. Final evidence: `after-desktop-round.png`; all round controls and period selection fit above the save bar at the tested desktop viewport.
4. **[P2, resolved] Slider values and labels align inconsistently.** Replaced float-based value placement with a shared flex heading and stable numeric badge. Minutes and percentages include units. Helper text is block-level. Final evidence: desktop round and mobile detail screenshots.
5. **[P2, resolved] Slider scale labels overlap helper text on mobile.** An intermediate mobile inspection caught the collision after the first spacing pass. Added explicit space below marked sliders and aligned the final scale label inside the track boundary. Recaptured and checked `after-mobile.png`: no overlap remains.
6. **[P2, resolved] Save actions wrap awkwardly on mobile.** Introduced a deliberate two-row mobile footer with the status above the actions, compact button text and retained accessible names. Desktop keeps a single row. The journal has no unrelated save footer. Verified visually and by the new mobile navigation/save test.

The final comparison found no remaining actionable P0/P1/P2 issue in the inspected scope. The original desktop-before capture was taken during a viewport transition and is not used for precise geometry comparisons.

## Required fidelity surfaces

- **Fonts and typography:** Existing application font retained. Page title 28 px desktop / 24 px mobile, rule headings 20 px, section headings 15 px, labels 14 px, helper text 12 px; consistent weights and line heights. Numeric values use tabular figures. Long rule names wrap without overlapping their status. The compact scale is an intentional adjustment to the original mock, not a substitute font asset.
- **Spacing and layout rhythm:** Left navigation/right details from variant 3 preserved. Consistent 24 px control gaps, aligned title/switch, thin section dividers and a maximum form width. Desktop paired controls reduce unnecessary scrolling; mobile dropdown and stacked controls preserve usable widths.
- **Colors and tokens:** Existing theme tokens retained for backgrounds, dividers, selected rule, primary actions, text and information notices. The source's rose accent is represented by the application's primary color; no independent palette or global theme override introduced.
- **Image quality and assets:** Existing application logo and component-library icons retained. No generated image inserted into the product, no custom replacements for branded assets. Source-only illustrative shell details are intentionally outside this form change.
- **Copy and content:** User-requested headings `Voraussetzungen` and `Belohnung` retained. Period helper text is placed with its dropdown; duration summary handles singular/plural consistently. Preview notice is shorter. Labels, underlying numeric values and award semantics are preserved.

## Verification and limits

- Seven local Playwright tests passed after the final layout changes (45.2 seconds).
- Covered saving/discarding, mobile overflow, conditional fields, weapon selection and validation, weekly points/custom command, period/minimum sliders, player exclusion/timezone search, mobile rule switching with unsaved values, and journal navigation.
- Production frontend build passed. Existing chunk-size advisory remains outside this form change.
- Browser error-log inspection returned no errors in the inspected preview tab.
- Git whitespace validation passed.
- No backend changes, production deployment, real VIP grants or player notifications.
- This is visual and interaction QA, not a full accessibility certification or a complete audit of every application theme.

## Implementation checklist

- [x] Preserve selected master/detail design and prerequisite/reward headings.
- [x] Improve desktop density and related-control alignment.
- [x] Verify mobile navigation, slider spacing and persistent actions.
- [x] Preserve entered values while changing tabs/rules.
- [x] Run browser tests and frontend build.
- [x] Keep work local and commit the UI changes.

final result: passed

---

# Spielerakte – Übersicht, Variante 2 (2026-12-08)

## Prüfgrundlage und Umfang

Gewählte Source Visual Truth: `C:/Users/chris/.codex/generated_images/01a256fe-46a2-7271-92d0-fd35944ced07/exec-82adc891-7127-49c3-9282-30d6c463e03e.png` (zweites Bild des zuletzt gezeigten Dreiersets, 1632 × 960 px; Entwurfsmaß 1088 × 640).

Implementierung: `http://127.0.0.1:5176/records/players/f0a11e0d000000000000000000000001` und `http://127.0.0.1:5176/records/players/76561198000000001`, ausschließlich lokale Mirage-Demodaten. Nur der Inhalt des Tabs Übersicht wurde in diesem Schritt neu angeordnet; Profilkopf, Tabs, äußere Box und App-Theme bleiben bestehen.

Evidenzverzeichnis: `C:/Users/chris/.codex/visualizations/2026/12/08/01a256fe-46a2-7271-92d0-fd35944ced07/`.

- Gerenderte Desktop-Ansicht mit Vorfall: `player-overview-v2-verified.jpg`.
- Gerenderte Desktop-Ansicht ohne Vorfall: `player-overview-v2-normal-final.jpg`.
- Finale Aktenbox ohne App-Chrome: `player-overview-v2-panel-verified.png`.
- Gemeinsamer vollständiger Vergleich: `player-overview-v2-comparison-verified.png`.
- Gemeinsamer Fokusvergleich von Fakten und Sitzungen: `player-overview-v2-focus-verified.png`.
- Mobile Belege: `player-overview-v2-mobile-top.jpg` und `player-overview-v2-mobile-content.jpg`.

Desktop: 1440 × 1024 CSS- und Screenshot-Pixel, Dichte 1. Aktenbox 1082 CSS-px breit; normaler Zustand etwa 658,45 CSS-px hoch. Der gerundete Bildausschnitt ist 1082 × 659 px. Die Source wurde proportional auf 1082 × 636 px normalisiert; die Implementierung wurde nicht gestreckt. Beide Bilder liegen im selben 2164 × 699 px großen Vergleichseingang. Fokusvergleich: 1200 × 380 px, zwei unvergrößerte Ausschnitte bei gleicher normalisierter Breite.

Zustand: Deutsch, bestehendes dunkles Frontline-Theme, Demo-Server 2. Source und finale Vergleichsansicht zeigen jeweils keinen dokumentierten Vorfall, aber unterschiedliche Demonstrationsprofile; Spielzeit, Besuchszahl, VIP und Datumswerte unterscheiden sich deshalb bewusst. Zusätzlich wurde der ursprüngliche Beispielspieler mit denselben Hauptwerten wie im Mock und einem vorhandenen Vorfall geprüft. Tatsächliche Einträge werden für den Bildvergleich nicht verborgen.

## Vergleich und Pflichtflächen

- **Typografie:** Bestehende Theme-Schriftfamilie beibehalten; lokal 22-px-Bereichsüberschriften, 26-px-Hauptwerte und 15-px-Fließtext/Datumswerte. Die erste Erfassung bleibt nachgeordnet, aber lesbar. Die ruhigere Schriftform des generierten Bilds wird wegen der ausdrücklichen Beibehaltung des aktuellen Designs nicht global übernommen.
- **Abstände und Layout:** Linke Aktivitätsspalte mit 2×2-Fakten und Sitzungen, rechts schmalere Community-Spalte, vertikaler Trenner. Überschriften auf gemeinsamer Grundlinie; 24/32-px-Gruppierung statt zusätzlicher Karten. Administration bildet einen zusammenhängenden unteren Abschluss; ohne Einträge bleibt nur die sachliche Statuszeile. Der etwas höhere reale Rahmen ergibt sich aus dem beibehaltenen Card-/Tab-Padding und dynamischen Daten.
- **Farben und Tokens:** Bestehende Hintergrund-, Text-, Divider- und Primärfarben. Keine neue globale Palette und kein Eingriff in Navigation oder Profilkopf. Fehlende Vorfälle erhalten kein grünes Gütesiegel.
- **Bild- und Assetqualität:** Keine neuen Rasterassets in der Produktoberfläche. Bestehende Kontochips und MUI-Icons werden weiterverwendet; kein Logo oder Bild durch CSS-/SVG-Nachzeichnungen ersetzt. Die Kontoverknüpfung hat lokal nachgewiesen 28 px Höhe.
- **Copy und Daten:** „Erste Erfassung“ beschreibt `profile.created` präziser als „Erstmals hier“. Kontosprache wird nicht als sicher ermittelte Kommunikationssprache behauptet. Zeitangaben mit Offset/Event-Mikrosekunden sind echte Instants; Legacy-Walltime bleibt unverändert und ausdrücklich ohne bekannte Zeitzone. Fehlendes Ende erzeugt keine Online- oder Dauerbehauptung. Backend-Sperrlistenstatus hat Vorrang; ein Fallback berücksichtigt den ausgewählten Server.

## Findings und Vergleichshistorie

1. **[P2, behoben] Falscher responsiver Bezug der Sitzungszeilen.** Die drei Sitzungsspalten orientierten sich zunächst an der gesamten Übersicht statt an der linken Spalte. Eigener benannter Container `overview-activity`; drei Spalten erst ab 520 px dieser Spalte. Codeprüfung und schmale Browseransichten anschließend ohne Überlauf.
2. **[P2, behoben] Kontoinformationen wiederholen das aktuelle Konto.** Source zeigt nur die Verknüpfung. Optionales `showCurrent` am bestehenden Baustein ergänzt; Standard bleibt true, ausschließlich diese Übersicht nutzt false. Verknüpfungsnavigation in beide Richtungen im Browser bestätigt.
3. **[P2, behoben] Datumswerte und Kontolink zu klein.** Im ersten gemeinsamen Vergleich waren Datumswerte 14 px und der Chip trotz nomineller Höhe durch das Theme auf 20 px begrenzt. Werte lokal auf 15 px, Chip inklusive Maximalhöhe auf 28 px gesetzt und nachgemessen. Finale gemeinsame Gesamt- und Fokusbilder erneut geöffnet und durch den visuellen Agent geprüft: keine offenen P1/P2.
4. **[P1/P2, behoben] Uneindeutige Legacy-Zeitangaben und Datenbezeichnungen.** Keine pauschale UTC-Annahme für alte Sitzungen; separater getesteter Datenhelper. Erste Erfassung, Kontosprache sowie serverbezogene Sperrlistenbeurteilung korrigiert. Unabhängige abschließende Datenprüfung: keine offenen P1/P2.
5. **Akzeptierte Unterschiede:** Demo-Datensätze unterscheiden sich; reale Fälle verlängern den Administrationsbereich. Bestehende Tab-Geometrie und Schriftfamilie bleiben absichtlich erhalten. Diese Unterschiede wurden nicht als pixelgenaue Clone-Fehler gewertet.

## Interaktionen, Checks und Grenzen

- Spielhistorie und Identität über die Übersicht geöffnet, korrekte Zielbereiche sichtbar, anschließend zur Übersicht zurück navigiert.
- Kontoverknüpfungen in beide Richtungen geprüft.
- Desktop-Zustände mit und ohne Vorfall geprüft.
- Bei 320 und 390 CSS-px Breite kein horizontaler Dokumentüberlauf und keine überstehenden Elemente innerhalb der Übersicht; Mobilreihenfolge Fakten → Sitzungen → Community → Administration.
- Browserkonsole im abschließenden Lauf: keine Fehler.
- 28 relevante Node-Tests bestanden: Sitzungszeit-/Legacy-/DST-Verhalten, Identitäts- und Auswahlregressionen sowie vorhandene Evidence-Helfer.
- Frontend-Build bestanden. Bestehende Warnung zu großen Chunks bleibt bestehen.
- Git-Whitespace-Prüfung bestanden.
- Keine neue Backend- oder Produktionsintegration, keine Live-Moderationsaktion oder Veröffentlichung in diesem Gestaltungsschritt.
- Keine vollständige Barrierefreiheitszertifizierung und kein vollständiger Test aller Themes/Zoomstufen. Der bestehende Profilnormalisierer kann unbekannte Zähler bereits vor dieser Ansicht zu 0 machen; diese Prüfung behauptet deshalb keine generelle Unterscheidbarkeit fehlender und echter Nullwerte.

## Implementation Checklist

- [x] Gewählte Variante 2 innerhalb der bestehenden Box umgesetzt.
- [x] Neutralen Spielerüberblick und bedingte Administration erhalten.
- [x] Responsive Eigenbreite der Inhaltsgruppen und Lesbarkeit geprüft.
- [x] Vorhandene Kontokomponente ohne Verhaltensänderung anderer Aufrufer ergänzt.
- [x] Gesamt- und Fokusvergleich in gemeinsamen Bilddateien beurteilt.
- [x] Gefundene P1/P2 behoben, danach erneut visuell und anhand der Datenlogik geprüft.
- [x] Browsernavigation, relevante Tests und Build erfolgreich geprüft.

final result: passed

---

# Spielerübersicht – Typografie- und Abstandsabgleich (2026-12-08)

## Anlass und Umfang

Nach Nutzerfeedback wurde der vorherige Größenabgleich korrigiert: Die Übersicht war gegenüber der gewählten Variante 2 weiterhin zu kleinteilig. In diesem Pass wurde ausschließlich `rcongui/src/features/player-evidence/PlayerOverview.jsx` gestalterisch angepasst. Datenlogik, äußere Profilbox, Navigation, Header, Tabs und globale Theme-Dateien wurden nicht geändert. Die bereits aktive Aurora-Darstellung wurde beibehalten.

## Quelle und gemeinsame Vergleichseingänge

Source Visual Truth bleibt `C:/Users/chris/.codex/generated_images/01a256fe-46a2-7271-92d0-fd35944ced07/exec-82adc891-7127-49c3-9282-30d6c463e03e.png` (1632 × 960 px).

Evidenzverzeichnis: `C:/Users/chris/.codex/visualizations/2026/12/08/01a256fe-46a2-7271-92d0-fd35944ced07/`.

- Vollständige gerenderte Implementierung: `player-overview-v2-type-after.jpg`, 1440 × 1200 px, Dichte 1, gleicher CSS-Viewport.
- Source und Implementation gemeinsam: `player-overview-v2-type-source-comparison.png` (2004 × 787 px). Quelle proportional auf 1002 × 589 px normalisiert; aktueller 1002 × 747 px großer Card-Ausschnitt unvergrößert daneben. Die größere dynamische Höhe enthält den tatsächlich vorhandenen Vorfall; Quelle und aktives Theme unterscheiden sich absichtlich in Farben/Schriftfamilie.
- Fokusvergleich vor/nach Anpassung: `player-overview-v2-type-before-after.png` (1836 × 470 px), zwei gleich große 918 × 430 px große, unvergrößerte Inhaltsausschnitte. Der Vorher-Viewport war 1440 × 1024, danach 1440 × 1200 für die vollständige Karte; die geprüfte Region besitzt in beiden Aufnahmen dieselbe absolute Position und Breite.
- Aktueller Panel-Ausschnitt: `player-overview-v2-type-panel.png`.
- Mobilnachweis: `player-overview-v2-type-mobile.jpg`, 390 × 844 CSS-/Screenshot-Pixel; zusätzlich 320 × 844 im Browser geprüft.

## Änderungen und erneute Prüfung der Pflichtflächen

- **Typografie:** Hauptzahlen 26 → 32 px, Datumswerte 15 → 20 px, Überschriften 22 → 24 px, Labels/Fließtext/Links 15 → 17 px. Hauptzahlen Gewicht 700; Datums- und zentrale Community-Werte 600. Die vorhandene Schriftfamilie bleibt erhalten. Bei schmalen Inhaltsflächen werden Hauptzahlen auf 28 px reduziert.
- **Abstände:** Label–Wert 6 → 4 px, Faktenzeilen 24 → 20 px, Sitzungs-Innenabstände vertikal 12 → 10 px, Community-Zeilenabstände 16 → 12 px. Breite und Teilung der Desktop-Spalten bleiben erhalten. Die Dauer-Spalte nutzt den verfügbaren Raum besser, um unnötige Umbrüche zu vermeiden.
- **Farben/Tokens:** Unverändert aus der aktiven Aurora-Darstellung; keine neuen Farbwerte oder globale Typografieregeln.
- **Bild-/Assetqualität:** Keine neuen Assets. Vorhandener Kontochip lokal 32 px hoch, Beschriftung 16 px. Auf Mobil wird der Kontolink bei Bedarf unter dem Label über die volle Inhaltsbreite gezeigt, um künstliche Kürzungen zu vermeiden.
- **Copy/Inhalt:** Keine inhaltlichen oder Datenänderungen in diesem Pass; vorhandene Demo-Einträge blieben bestehen.

Außengeometrie bei gleicher Desktop-Navigationsstellung vor/nach: x = 382,078 px, y = 346,266 px, Breite = 1001,844 px, Radius = 12 px, Card-Padding = 18 px. Die natürliche Inhaltshöhe darf mit der Schriftgröße variieren. Die während des Mobiltests eingeklappte Navigation wurde für den Abschlussvergleich wieder in ihren ursprünglichen geöffneten Zustand versetzt.

## Findings und Verlauf

1. **[P2, behoben] Größenwirkung gegenüber der Vorlage zu schwach.** Werte, Beschriftungen, Links und Chiptext wie oben angehoben; danach Source-/Implementierungs- und Vorher-/Nachher-Bilder im selben Vergleichseingang geöffnet.
2. **[P2, behoben] Größere Labels überlappen bei 320 px.** Der Browser zeigte „Gesamtspielzeit“ mit 122 px Text in einer 92-px-Zelle. Bei weniger als 260 px Inhaltsbreite fließen die Fakten jetzt einspaltig. Abschließend keine überbreiten DT-/DD-Inhalte und kein Dokumentüberlauf bei 320/390 px.
3. **[P2, behoben] Schmale Sitzungsdauer zerlegt Wörter und Kontolink wird gekürzt.** Sehr schmale Sitzungen erhalten einen klaren vertikalen Aufbau; der Kontolink nutzt auf Mobil eine volle Zeile. Nachprüfung zeigt lesbare Wörter und vollständigen Beispielnamen.

## Checks und Grenzen

- Frontend-Build bestanden; bestehende Chunk-Größenwarnung unverändert.
- Browserprüfung bei 1440 px Desktopbreite sowie 320/390 px Mobilbreite; kein horizontaler Überlauf, abschließende Browserkonsole ohne Fehler.
- Keine neuen Tests für rein reversible Styleänderungen; die zuletzt bestandenen Daten- und Identitätstests bleiben unverändert.
- Keine Aussage über pixelidentische Farben oder Schriftfamilie: Der Nutzer verlangt ausdrücklich, das übrige aktuelle Design zu erhalten. Keine vollständige Barrierefreiheitszertifizierung.

final result: passed

### Abschließender Post-Fix-Vergleich

Ein letzter visueller P2-Befund betraf die umgebrochene Beschriftung „Verknüpftes Konto“. Auf breiten Inhaltsflächen bemisst sich die Community-Beschriftungsspalte jetzt mit `max-content`; mobile Umbrüche bleiben erhalten. Browser und aktualisierter gemeinsamer Source-Vergleich bestätigen die einzeilige Beschriftung und den vollständig sichtbaren Beispiel-Kontolink (`scrollWidth === clientWidth`, 141 px). Die unabhängige erneute Bildprüfung fand keine offenen P1/P2. Abschließender Build bestanden.

final result: passed

---

# Übrige Spielerakten-Tabs – gestalterische Fortführung (2026-12-08)

## Umfang und visuelle Referenz

Nutzerauftrag: die fünf übrigen Tabs passend zur freigegebenen Übersicht überarbeiten. Referenz ist die zuletzt freigegebene Variante 2 einschließlich ihres Typografie-/Abstandsabgleichs. Die aktive Aurora-Darstellung, Profilkopf, Tabnavigation und äußere Box bleiben erhalten; `PlayerOverview.jsx` wurde in diesem Pass nicht bearbeitet. Es wurde kein neuer Entwurf für die gesamte Anwendung eingeführt.

Die drei zuvor beauftragten Agents übernahmen getrennt Vorfälle, Identität sowie Spielhistorie/Moderationsverlauf. Anschließend erfolgten gegenseitige Codeprüfung, Browserprüfung und gemeinsamer Bildabgleich.

Evidenzverzeichnis: `C:/Users/chris/.codex/visualizations/2026/12/08/01a256fe-46a2-7271-92d0-fd35944ced07/`.

- Ausgangsansichten: `player-tabs-before-{overview,cases,evidence,activity,history,identity}.jpg`.
- Aktuelle Desktopansichten: `player-tabs-after-{overview,cases,evidence,activity,history,identity}.jpg`, jeweils 1440 × 1200 px.
- Gemeinsamer Source-/Kandidatenvergleich: `player-tabs-source-comparison.png`, 2040 × 1300 px. Er enthält die unveränderte freigegebene Übersicht sowie alle fünf neuen Tabs im gleichen Maßstab. Desktopkarten wurden aus den tatsächlich gerenderten Bildern ausgeschnitten und proportional auf 668 px Breite reduziert. Unterschiedliche Scrollpositionen wurden beim Ausschnitt berücksichtigt. Längere Tabs werden hier nur ausschnittsweise gezeigt; ihre Daten werden nicht im Produkt gekürzt.
- Mobile Nachweise bei 320 × 900: `player-tabs-mobile-{cases,history,identity,activity,viewer}.jpg`. Zusätzlich `player-tabs-mobile-activity-390.jpg`, 390 × 900 px.
- Belegdialog Desktop: `player-tabs-after-viewer.jpg`. Die mobile Belegdialogaufnahme entstand vor der abschließenden Reduktion des langen Dialogtitels auf 18 px.
- Die vom Browser als „full“ angeforderten Aufnahmen blieben technisch 1440 × 1200 px und werden ausdrücklich nicht als vollständige Dokumentaufnahmen gewertet.

## Implementierung und überprüfte Pflichtflächen

- **Layout/Abstände:** gemeinsame lokale Inhaltsregeln, 24-px-Abschnittsabstände und klare Trennlinien; Filter, Fakten und Tabellen reagieren auf die tatsächliche Containerbreite. Übersicht und Shell erhalten diese Regeln nicht. Vorfälle zeigen einen klaren Fallkopf, getrennte Metadaten, Belege und vollständige Tageschronik. Die Fallauswahl bleibt bei schmaler Inhaltsbreite als Dropdown erreichbar.
- **Typografie:** reguläre Inhalte 17 px, Abschnittstitel 24 px, Tabseitentitel 28 px, nachrangige Belegmetadaten 14 px, Controls 16 px. Soldat/Konto wurden anhand berechneter Browserstile auf 24 px und Listen auf 17 px geprüft. Schmale Inhaltsflächen reduzieren lange Seitentitel und ordnen Kennzahlen untereinander an.
- **Farben/Tokens:** ausschließlich bestehendes Theme für Akzent, Hintergrund, Text, Rahmen und Zustandsfarben. Keine globale Typografie-, Shell- oder Themeänderung.
- **Bilder/Assets:** vorhandene Medien bleiben erhalten. Screenshots behalten 16:9-Vorschauen; Protokolle zeigen einen tatsächlichen Textauszug. Zwei gut lesbare Belegspalten bei üblicher Desktopbreite; die Galerie fließt auf Mobil in eine Spalte. Externe YouTube-Inhalte laden weiterhin erst nach bewusstem Klick.
- **Copy/Inhalt:** technische Ereignisnamen im Verlauf durch verständliche Bezeichnungen ersetzt; Aktionen, Nachrichten, Spielernotizen und Fallchronik bleiben erkennbar getrennte Quellen. Automatische Kampagnen-/VIP-Informationen sind keine Maßnahmen. Eine Maßnahmenverknüpfung erzeugt keine zweite Ausführung. Spielhistorie benennt den geladenen Teilbestand statt ihn als vollständige Sitzungsliste auszugeben.
- **Identität:** Soldat/Konto, verbundene Spielkonten/Sprachprofil, VIP/Markierungen sowie Erfassung/Namen sind als zusammengehörige Bereiche angeordnet. Bestehende Bearbeitungsdialoge, Kopieren, Flag-, VIP- und Watchlist-Komponenten bleiben funktional erhalten.

## Findings und Behebung

1. **[P2, behoben] Lange Belegtitel zu schmal:** Titel und Typchip stehen getrennt; Galerie-Mindestbreite 320 px statt 280 px. Auf sehr schmalen Karten werden Titel auf 16 px reduziert und dürfen umbrechen.
2. **[P2, behoben] Mobile Kennzahlen überlappen:** Browsernachweis bei 320 px zeigte „Gesamtspielzeit“ neben „Besuche“. Fakten fließen unter 340 px Inhaltsbreite einspaltig; erneute Prüfung: History-Container 208 px, `scrollWidth === clientWidth`, keine überbreiten Nachfahren.
3. **[P2, behoben] Notizen nur im Demoprofil vorhanden:** Moderationsverlauf lädt jetzt die echte `GET_PLAYER_COMMENTS`-Quelle für Spieler und Server mit dem vorhandenen Leserecht. Lade-/Fehlerzustand und erneutes Laden bleiben sichtbar. Fehlendes Recht blendet auch eingebettete/gecachte Notizen aus. Im Browser erschien die Notiz nach Abschluss dieser Abfrage.
4. **[P2, behoben] Datumsfilter wichen von angezeigten Kalendertagen ab:** lokale Mitternacht bis nächste lokale Kalendermitternacht; echte Tests für exakte Grenzen sowie 23-/25-Stunden-Tage bestanden.
5. **[P2, behoben] Naive Namenszeit wurde als UTC interpretiert:** gespeicherte Wandzeiten werden unverändert mit „Zeitzone unbekannt“ dargestellt. Nur bekannte Offsets/UTC werden als Zeitpunkt umgerechnet. Tests decken mehrere Anzeigezeitzonen und DST-Lücken/-Mehrdeutigkeit ab.
6. **[P2, behoben] Protokollauszug ohne zusätzliches Logrecht angeboten:** Menüpunkt erfordert zusätzlich `can_view_historical_logs` oder Superuser-Recht.
7. **[P2, behoben] Dynamische Autorennamen könnten den Verlauf verbreitern:** Autor-/Titelzeilen besitzen lokale Umbruchregeln und `minWidth: 0`.

## Prüfung und Grenzen

- Frontend-Build nach allen Codeänderungen bestanden. Bekannte Chunk-Größenwarnung bleibt vorhanden.
- 41 relevante Node-Tests bestanden: Aktivitätsquellen/Deduplizierung, Namenszeiten, Sitzungszeiten, Belegfilter, Plattformidentität und Spielerauswahl.
- Git-Diffprüfung bestanden; nur bekannter LF-/CRLF-Hinweis für dieses Prüfprotokoll.
- Browser: Desktop 1440 px; Mobil 320/390 px. Inhalte, Such-/Quellenfilter, leere Trefferliste, Belegvorschau, Fall-/Link-/Notizaktionen, bestehender Soldateneditor sowie auf-/zuklappbares Sprachprofil geprüft. Dialoge wurden ohne Datenänderung wieder geschlossen. Keine realen Dateien hochgeladen, YouTube geladen oder Originalbelege gelöscht.
- Mobil nach Direktaufruf: Dokumentbreite 320 px; History, Identity und Activity ohne horizontalen Inhaltsüberlauf. Die vorhandene horizontal scrollbare Tabnavigation darf außerhalb ihres sichtbaren Ausschnitts liegen. Beim künstlichen Wechsel von Desktop nach Mobil blieb einmal die unsichtbare Shell-Drawer-Ebene aktiv; ein Direktaufruf der mobilen Seite beseitigte den bestehenden Shellzustand. Die Shell wurde entsprechend dem Auftrag nicht geändert.
- Abschließend Desktop-Navigation wieder ausgeklappt und temporären Viewport zurückgesetzt; lokale Vorschau auf „Vorfälle“ bereitgestellt.
- Während laufender paralleler Dateibearbeitung protokollierte Vite vorübergehend fehlende Imports; der finale Build und alle Ansichten laden erfolgreich. Bestehende Emotion-SSR-/`helperText`-Warnungen aus dem unveränderten Soldateneditor sind kein Nachweis einer fehlerfreien Gesamtkonsole.
- Kein Live-Deployment und kein produktiver Drive-/Upload-End-to-End-Test in diesem UI-Pass. Die letzte Adminnotiz der unveränderten Übersicht wurde nicht auf die neue dedizierte Notizabfrage umgestellt. Keine vollständige Barrierefreiheitszertifizierung.

## Implementation Checklist

- [x] Alle fünf angefragten Tabs gestalterisch fortgeführt.
- [x] Freigegebene Übersicht und äußere Gestaltung erhalten.
- [x] Quelle und Kandidaten im selben Bildvergleich beurteilt.
- [x] Layout, Typografie, Farben, Assets und Inhalte geprüft.
- [x] Daten-/Rechtebefunde behoben und relevante Tests erneut ausgeführt.
- [x] Desktop- und Mobilansichten sowie vorhandene Aktionen geprüft.

Zwei unabhängige Agents haben den gemeinsamen Source-/Kandidatenvergleich und die genannten Mobilaufnahmen abschließend geprüft: keine neuen P1-/P2-Befunde in den gezeigten Zuständen. Die Einschränkungen der Ausschnitte und des älteren mobilen Viewer-Screenshots bleiben wie oben dokumentiert.

final result: passed

---

# Kritische Nachprüfung „Vorfälle“ auf Nutzeransicht (2026-12-08)

Auf ausdrückliche Nachfrage erneut die tatsächlich geöffnete VN-Spielerakte geprüft, ohne Daten oder Implementierung zu ändern. Aktueller Viewport 2326 × 1253 px, Aurora, ausgeklappte Navigation; ein offener Vorfall „Cheat“ ohne Belege. Diese breite Ansicht aktiviert die seitliche Fallliste und war im vorherigen 1440-px-Abgleich nicht abgedeckt. Das damalige gestalterische Gesamturteil war deshalb zu weitgehend.

Frische und nach dem Speichern visuell geprüfte Evidenz im bisherigen Evidenzverzeichnis:

1. `critique-cases-01.jpg`: Vorfälle, vollständig sichtbare Fallauswahl, Kopf, leerer Belegbereich und Chronik. Lesbar, aber räumlich schlecht gewichtet.
2. `critique-cases-02-overview.jpg`: freigegebene Übersicht derselben Akte im selben Viewport. Klarere Inhaltsgruppen und erkennbare Spaltenaufgaben.
3. `critique-cases-comparison.png`: beschriftete Originalausschnitte beider Ansichten für den direkten Vergleich, keine neue Designvariante.

Befunde:

- **P2:** Titel und zugehöriger Status liegen über 1300 px auseinander. Ereigniszeit, Zuständigkeit und Aktualisierung sind über fast die ganze Detailbreite verteilt; zusammengehörige Angaben lassen sich unnötig schwer erfassen.
- **P2:** Die feste linke Fallliste beansprucht bei einem einzigen Vorfall dauerhaft eine Spalte mit großem leerem Bereich. Die Anordnung hängt stärker von der Bildschirmbreite als von der Zahl der Fälle ab.
- **P2:** Leerer Belegbereich und minimale Chronik erzeugen lange volle Zeilen ohne entsprechende Informationsmenge. Schrift und Farben passen zur Übersicht, die räumliche Gewichtung der Inhalte noch nicht ausreichend.
- **P3:** Allgemeines Speicherkontingent steht weit rechts auf Höhe der Belegüberschrift und erhält dort unnötig viel Aufmerksamkeit.

Empfehlung: kompakter Kopf mit Status beim Titel; Fallauswahl bedarfsgerecht; bewusst begrenzte Inhaltsgruppen für Beschreibung/Belege sowie Zuständigkeit/Zeiten/Chronik innerhalb der bestehenden Box. Das verlangt eine strukturelle Anordnungskorrektur über reine Schrift-/Abstandsänderungen hinaus.

Sichtbare Beschriftungen sind lesbar. Die großen räumlichen Distanzen sind ein Risiko für Vergrößerung und das Erfassen zusammengehöriger Informationen; aus diesen Screenshots folgt keine Aussage über Tastaturbedienung oder vollständige Barrierefreiheit. Dieser Pass prüft nur den gezeigten Zustand, nicht mehrere gefüllte Fälle oder Mobilansichten.

final result: needs revision

---

# Vorfälle – korrigierte Inhaltsanordnung (2026-12-08)

## Auftrag und Umfang

Die kritisch bewertete Anordnung wurde entsprechend dem bestätigten Vorschlag korrigiert. Geändert wurden ausschließlich `CaseWorkspace.jsx` und die optionale kompakte Galerie-Konfiguration in `Workbench.jsx`. Die äußere Profilbox, ihre Navigation und die neue Übersicht wurden nicht bearbeitet. Die Standardgalerie des Beweise-Tabs bleibt unverändert.

## Änderungen

- Falltitel, Status und vorhandenes Aktionsmenü bilden einen kompakten Kopf. Beschreibung und Kategorie/Server bleiben beim Fall.
- Links stehen Beschreibung und Belege; rechts sind Zuständigkeit, Ereigniszeit, Aktualisierung und vollständige Fallchronik gebündelt. Die Aufteilung folgt der freigegebenen Übersicht mit 1,6:1-Spalten und einer ruhigen Trennlinie, sobald mindestens 900 px Inhaltsbreite verfügbar sind. Darunter fließen die Bereiche in einer Spalte.
- Die feste linke Fallliste entfällt. Bei genau einem Vorfall ist keine Auswahl nötig. Ab zwei Vorfällen erscheint eine durchsuchbare Auswahl; sie durchsucht Titel und Beschreibung und erhält Tastaturauswahl, eindeutige Fall-IDs und verständlichen Leerzustand.
- „Beleg hinzufügen“ steht direkt bei den Belegen, „Notiz hinzufügen“ bei der Chronik. Bestehende Rechte, Logrecht, Bearbeitungs-/Statusaktionen und Exporte bleiben erhalten.
- Speicherkontingent steht nachrangig unter den Belegen. Leere Belege erzeugen keinen zusätzlichen großen Platzhalterbereich.
- Die Galerie nutzt nur im Vorfall die verfügbare Hauptspalte besser: zwei lesbare Karten bei 1440 px, eine Karte auf Mobil; ein einzelner Beleg wird maximal 440 px breit. Typografie, Farben und Assets stammen unverändert aus den vorhandenen Komponenten.

## Visueller Source-/Kandidatenvergleich

Evidenzverzeichnis weiterhin `C:/Users/chris/.codex/visualizations/2026/12/08/01a256fe-46a2-7271-92d0-fd35944ced07/`.

- `cases-refined-source-comparison.png`: freigegebene Übersicht, kritisierter Vorfalltab und neue Anordnung gemeinsam. Gleiche breite Nutzeransicht 2326 × 1253 px, gleiche VN-Akte mit einem Vorfall ohne Belege. Die Bildausschnitte wurden proportional auf 888 px Breite reduziert. Keine neu generierten oder nachgebauten Screenshots.
- `cases-refined-wide-empty.jpg`: neue breite Nutzeransicht, vollständiger sichtbarer Fallinhalt und Chronik.
- `cases-refined-wide-filled.jpg`: 2326 px, zwei Vorfälle und vorhandene Screenshot-/Protokollbelege.
- `cases-refined-desktop-filled.jpg`: 1440 × 1200 px, zwei Belegspalten im Hauptbereich. Gemessen: 916 px Inhaltsbreite, 543,9/340 px Spalten mit 32 px Zwischenraum, kein horizontaler Inhaltsüberlauf.
- `cases-refined-mobile-320.jpg` und `cases-refined-mobile-context.jpg`: 320 × 900 px, kompakte Auswahl und untereinander angeordnete Fallinformationen/Chronik.
- `cases-refined-mobile-390.jpg`: 390 × 900 px, Fallkopf und Beschreibung mit zwei auswählbaren Vorfällen. Gemessen: 278 px Inhalt, `scrollWidth === clientWidth`; Dokumentbreite 390 px.

Alle genannten Aufnahmen wurden beim Erfassen visuell geprüft; der gemeinsame Vergleich wurde zusätzlich als gespeicherte Bilddatei geöffnet. Die vorherigen P2 zur weit entfernten Statusanzeige, unnötigen seitlichen Fallliste und gestreckten Metadaten sind in den geprüften Zuständen behoben. Layout, Typografie, Abstände, Themefarben, bestehende Medien und Inhalte wurden erneut gegeneinander geprüft. Keine offenen P1/P2 innerhalb der überarbeiteten Vorfallansicht festgestellt.

## Nachweis unveränderter Übersicht und Box

- `PlayerOverview.jsx` besitzt vor/nach unverändert SHA-256 `206A142930CFDB391EE93C29091404A1B8F4980AA32A4AFC892D0AE10759F789`.
- Der decodierte Kartenausschnitt der Übersicht (1774 × 762 px, x480/y277) aus `critique-cases-02-overview.jpg` und `cases-refined-overview-unchanged.jpg` ist pixelidentisch. SHA-256 der jeweiligen RGB-Pixel: `8E0B099D1D2DEF8FB73FC2DAAB84BE21F0B019FB11C39529C6C410453F473843`.
- Geometrie der Übersicht unverändert: äußere Karte x480/y276,89, 1774 px breit, 762,38 px hoch. Der kürzere Inhalt im Vorfall darf die natürliche Kartenhöhe ändern. Auftauchen/Entfallen der vorhandenen Seiten-Scrollbar kann dort die verfügbare Breite um 10 px ändern; es wurde keine globale Scrollbar- oder Boxregel geändert.

## Interaktion und technische Prüfung

- Frontend-Build bestanden, bestehende Chunk-Größenwarnung bleibt vorhanden.
- 41 relevante bestehende Tests erneut bestanden. Keine spiegelnden Tests für CSS ergänzt.
- Im getrennten Steam-Demotab einen zweiten ausdrücklich benannten Demo-Vorfall angelegt. Suche nach Titel, Wechsel zwischen beiden Fällen per Tastatur, korrekter `case`-URL-Parameter und Suchleerzustand geprüft. Die ursprüngliche VN-Akte wurde nicht verändert.
- Notizdialog nach Verlagerung geöffnet und abgebrochen, bestehendes Fallaktionsmenü geprüft. Auf Mobil Fallwechsel und Notizdialog per Tastatur geprüft. Die im vorherigen Abschnitt dokumentierte bestehende Shell-Drawer-Ebene beim künstlichen Desktop-/Mobilwechsel blieb außerhalb dieses Änderungsumfangs.
- Alle Audit-Einträge und Payload-Details bleiben vollständig verfügbar. Keine echten Uploads, Löschungen, Statusentscheidungen oder Exporte ausgeführt; keine produktive Drive-Prüfung und kein Deployment.
- Temporäre Viewports zurückgesetzt und Desktopnavigation wieder geöffnet. Bestehende VN-Vorschau auf „Vorfälle“ belassen.
- Git-Diffprüfung bestanden; nur bestehender LF-/CRLF-Hinweis des Prüfprotokolls. Keine Aussage über vollständige Barrierefreiheitskonformität.

final result: passed

---

# Beweise – überarbeitete Sammlung passend zur Übersicht (2026-12-08)

## Auftrag und Ausgangsbefund

Der Tab „Beweise“ wurde kritisch geprüft und innerhalb der bestehenden Spielerakte überarbeitet. Vorher standen fünf Filter dauerhaft vor dem Inhalt, auch bei leerer Sammlung. Vorfallnamen wurden pro Karte wiederholt, während Screenshot und Protokoll unterschiedlich hohe und unterschiedlich strukturierte Karten bildeten. Diese P2-Befunde erschwerten das Erfassen zusammengehöriger Belege und passten räumlich nicht zur freigegebenen Übersicht.

Geändert wurden die Sammlung in `Workbench.jsx` sowie die neuen Dateien `EvidenceCollection.jsx`, `collection-data.mjs` und `collection-data.test.mjs`. Kartenänderungen sind über die optionale `collection`-Konfiguration ausschließlich für diesen Tab aktiv. Die kompakte Vorfallgalerie bleibt unverändert. Keine globalen Theme-, Box- oder Navigationsregeln wurden geändert.

## Umsetzung und Korrekturschleifen

- Belege stehen nach exakter Vorfall-ID in Gruppen, mit Titel, Anzahl und direktem „Vorfall öffnen“. Innerhalb der Gruppen und zwischen Gruppen steht der neueste Eintrag zuerst. Gleiche Titel führen nicht zu einer Vermischung verschiedener Fälle; ausstehende und gelöschte Einträge bleiben erhalten.
- Suche und Dateityp sind sofort sichtbar. Einreicher und Hinzugefügt-Zeitraum lassen sich unter „Weitere Filter“ öffnen. Aktive Zusatzfilter bleiben auch zugeklappt sichtbar und einzeln entfernbar. Widersprüchliche Datumsgrenzen zeigen eine verständliche Fehlermeldung. Ergebnisanzahl und Zurücksetzen unterscheiden leere Sammlung und leeres Suchergebnis.
- Karten haben eine gemeinsame Vorschau-/Metadatenstruktur und gleiche Höhe innerhalb einer Zeile. Screenshots werden vollständig mit `contain` angezeigt, Protokolle mit echtem Textausschnitt, Links mit tatsächlicher URL. „Hinzugefügt von/am“ beschreibt den Datensatz korrekt, ohne Uploadabschluss oder Beweisqualität zu behaupten. Bestehende Detailansicht, Rechte, Zustände, Fortsetzen und Entfernen bleiben erhalten.
- Die leere Sammlung zeigt eine kurze Erklärung und „Vorfälle öffnen“, ohne nutzlose Filter. Das Speicherkontingent steht nachrangig unter dem Inhalt.
- In den visuellen Iterationen wurden zunächst übergroße Protokollvorschauen, anschließend ein durch intrinsische Bildmaße schrumpfender Vorschaubereich korrigiert. Der finale Bildinhalt liegt absolut im auf 200 px begrenzten Vorschaucontainer; gemessen bei 1440 px: Bild und Container jeweils 443,92 × 200 px, kein Beschnitt. Eine auf 320 px abgeschnittene Suchbeschriftung wurde auf „Belege suchen“ verkürzt. Ergebnisgrammatik und Datumsbeschriftungen wurden präzisiert.

## Visueller Source-/Kandidatenvergleich

Evidenzverzeichnis: `C:/Users/chris/.codex/visualizations/2026/12/08/01a256fe-46a2-7271-92d0-fd35944ced07/`.

- `evidence-refine-source-comparison.png`: freigegebene Übersicht, alter und neuer Beweise-Tab gemeinsam; echte Browseraufnahmen bei 2326 × 1253 px, proportional auf 888 px breite Ausschnitte reduziert. Vorher/nachher zeigen dieselbe Steam-Demo mit zwei Belegen in einem Fall. Die Übersicht dient als Gestaltungsreferenz und zeigt die andere VN-Demoakte. Durch Neuladen generierte Demo-Zeitstempel und IDs sind verschieden; dies ist kein Pixelidentitätsnachweis.
- `evidence-refine-filter-focus.png`: Filterbereiche vorher/nachher in Originalgröße; die Fallgruppe ist nach der Korrektur früher erreichbar.
- `evidence-refine-after-wide.jpg`, `evidence-refine-after-desktop.jpg` und `evidence-refine-after-empty.jpg`: endgültige breite Sammlung, 1440-px-Sammlung und leerer Zustand. Der Bild-/Containerabgleich wurde nach der letzten CSS-Korrektur erneut geprüft.
- `evidence-refine-mobile-320.jpg` und `evidence-refine-mobile-390-card.jpg`: mobile Filter-/Kartenansichten mit vorübergehendem Drei-Einträge-Testbestand. Sie stammen vor der abschließenden absoluten Bildpositionierung; auf diesen schmalen Breiten greift die 200-px-Begrenzung nicht. Der endgültige Desktopzustand wurde separat geprüft.
- `evidence-refine-invalid-range.jpg`: tatsächlich eingegebener widersprüchlicher Zeitraum mit Warnung und sichtbaren aktiven Filtern.

Aufnahmen wurden beim Erfassen visuell geprüft; der gemeinsame Vergleich und der Filtervergleich wurden zusätzlich als gespeicherte Bilder geöffnet. Alle fünf Fidelity-Flächen wurden geprüft: vorhandene Typografiehierarchie (24 px Gruppenüberschrift, 18 px Kartentitel, 17 px Text, 14 px Metadaten), ruhige Abstände und begrenzte Inhaltsgruppen, bestehende dunkle Themefarben/Akzentfarbe, unveränderte vorhandene Medien und Icons sowie konkrete deutsche Beschriftungen. Keine offenen P1/P2 innerhalb der geprüften Sammlung festgestellt.

## Schutz bestehender Ansichten

Vorher/nachher unveränderte SHA-256:

- `PlayerOverview.jsx`: `206A142930CFDB391EE93C29091404A1B8F4980AA32A4AFC892D0AE10759F789`.
- `CaseWorkspace.jsx`: `D04537BC19359081BC3320D612FE0FAF1854196A274AA4D492F4C0FADE21BD60`.
- Äußere Profilseite `pages/records/players/[playerId]/index.jsx`: `DF72DFB000903AAD9B4536D4825EA278E2AD3EAFFC6721CE578AD9D9462B6185`.

Die äußere Box und neue Übersicht wurden in diesem Pass nicht bearbeitet. Natürliche Inhaltshöhe und die vorhandene 10-px-Seiten-Scrollbar können je Zustand die Geometrie beeinflussen. Es wird keine Pixelidentität der neu geladenen Demodaten behauptet.

## Funktionale und technische Prüfung

- 44 relevante Node-Tests bestanden: drei neue Gruppierungsprüfungen und 41 bestehende Tests für Aktivität, Identität, Übersicht, Filter-/Zeit-Hilfen und Spielerauswahl. Geprüft sind unter anderem exakte Fall-IDs trotz identischem Titel, UTC-/Offset-/SQL-Zeiten, stabile Sortierung, fehlende/Null-ID versus ID 0, ungültige Zeiten, unveränderte Eingabedaten und Erhalt ausstehender/gelöschter Einträge.
- Finaler Frontend-Build nach der letzten CSS-Korrektur bestanden. Bestehender Hinweis zur Bundle-Chunkgröße bleibt bestehen; keine Aussage über ein Performancebudget.
- Browserprüfung bei 2326 × 1253, 1440 × 1200, 390 × 900 und 320 × 900 px. Bei 320 px ist die Sammlung 208 px breit und hat ebenfalls 208 px Scrollbreite, ohne überlaufende Nachfahren. Breite Sammlung: 1662 px Inhalt und Scrollbreite, zwei Karten je 536 × 537 px.
- Suche einschließlich Vorfalltitel, Dateityp mit Anzahl, Suchleerzustand, Zurücksetzen, Einreicherfilter, zugeklappt sichtbare Filter und Entfernen per Rücktaste geprüft. Datumseingaben wurden über native Datumssegmente eingegeben; ein widersprüchlicher Zeitraum bleibt auch nach Zuklappen verständlich sichtbar.
- Protokolldetail mit vollständigem Originaltext und Metadaten geöffnet/geschlossen. Ein ausdrücklich benannter Demo-Link in einem zweiten Fall prüfte mehrere Gruppen, korrekte Fall-IDs und vorhandenen Linkhinweis, ohne die externe Seite zu laden. Anschließend wurde dieser Testbestand durch Neuladen auf die ursprünglichen zwei Seed-Belege zurückgesetzt.
- Keine echten Uploads, Löschungen, Statusentscheidungen, Exporte, produktiven Drive-Zugriffe oder Deployments. Zustände ausstehend/gelöscht sind durch Datentests abgedeckt, nicht durch reale Uploads. Keine vollständige Barrierefreiheitsprüfung. Die bereits dokumentierte Shell-Drawer-Ebene beim künstlichen Desktop-/Mobilwechsel blieb außerhalb dieses Änderungsumfangs.
- Beim lokalen Demo-Neuladen wurde auch der VN-Demozustand zurückgesetzt. Der zuvor vorhandene Demo-Vorfall „Cheat“ wurde mit Kategorie „Cheating-Verdacht“, Beschreibung „Cheat“, Status Offen und ohne Zuständigkeit/Ereigniszeit wieder angelegt. Seine neue Demo-ID lautet `283d79dc-0dc0-470b-a805-28f66001c5d1`, Erstellzeit 08.12.2026 23:46 statt zuvor 21:39. Dies stellt den sichtbaren Inhalt wieder her, nicht die ursprüngliche unveränderliche ID/Zeit. Keine produktiven Daten betroffen.
- Viewportüberschreibungen zurückgesetzt, Navigation wieder geöffnet. VN-Demo auf „Beweise“ mit leerer Sammlung belassen; gefüllte Steam-Demo als zweite Vorschau verfügbar.

final result: passed

---

# Moderationsverlauf – Anordnung passend zur freigegebenen Übersicht (2026-12-08)

## Audit: Umfang, Schritte und Befunde

Auftrag: Moderationsverlauf kritisch prüfen und überarbeiten; äußere Box und Übersicht unverändert lassen. Product Design Audit und Design QA wurden angewendet. Die Python-Preflight konnte mangels installierter Python-Laufzeit nicht ausgeführt werden; die direkte Prüfung des vorgesehenen Kontextpfads ergab keine gespeicherte Product-Design-Kontextdatei. Referenz sind die freigegebene Übersicht und der bestehende lokale Projektstand.

1. **Bestehenden Verlauf öffnen:** `activity-before.jpg`, 2326 × 1253 px, Steam-Demoakte mit drei gespeicherten Einträgen. Positiv: Quellen klar bezeichnet, chronologische Sortierung, unterscheidbare Vorgänge, genaue Fallverknüpfung. **P2:** Drei große Quellenzugriffe und eine über die ganze Box gestreckte Filterzeile beanspruchen viel Platz vor dem Verlauf. **P2:** Datum und Vorgang liegen bei dieser Breite etwa 420 px auseinander; der Falltitel wird als Inhalt und Link wiederholt. Dadurch sind zusammengehörige Angaben unnötig verteilt. **P3:** Allgemeine Quellen-/Neutralitätshinweise beanspruchen mehr Fläche als die konkrete Einordnung der Einträge.
2. **Freigegebene Übersicht vergleichen:** `activity-overview-source.jpg`, dieselbe Akte, Breite, Navigation und Theme. Ihre 1,6:1-Aufteilung, 32-px-Abstände, schlichte Trennlinien und klare Schriftgewichtung bilden die Referenz. Es wird keine neue globale Designsprache eingeführt.
3. **Überarbeiteten Verlauf bedienen und prüfen:** Suche einschließlich Falltitel, Quellenfilter, Filterleerzustand, Rücksetzen per Tastatur, Maßnahmenansicht und genauer Falllink geprüft. Desktop- und mobile Darstellung geprüft; Details unten. Die anfänglichen P2-Befunde sind im geprüften Zustand behoben.

Die langen räumlichen Distanzen waren ein sichtbares Risiko für das Erfassen zusammengehöriger Informationen. Aus den Screenshots allein folgt keine vollständige Barrierefreiheitsbewertung; Tastaturprüfungen decken nur die genannten Bedienwege ab.

## Umsetzung

Nur `rcongui/src/features/player-evidence/PlayerActivity.jsx` wurde in diesem Pass als Produktcode geändert.

- Links stehen Suche, Quellenfilter und chronologischer Verlauf. Rechts bündelt „Quellen“ die Zahl der geladenen Einträge und den Zugriff auf Maßnahmen, Nachrichten, berechtigte Spielernotizen und Fallchronik. Die Zahlen beziehen sich ausdrücklich auf alle geladenen Einträge, unabhängig vom Filter. Unvollständig geladene Quellen werden nicht als vollständig oder leer ausgegeben.
- Ab 900 px Inhaltsbreite greift die vorhandene 1,6:1-Sprache der Übersicht mit 32 px Abstand und einer schlichten Trennlinie. Darunter folgt der Quellenbereich unter dem Verlauf. Innerhalb der Hauptspalte fließen Suchfeld und Auswahl bei weniger als 600 px untereinander.
- Zeitpunkt und Quellenart stehen direkt über dem Vorgang; Inhalt, genauer Fallzugriff und Autor folgen im selben Block. Entspricht der Inhalt exakt dem verlinkten Falltitel, erscheint der Titel einmal als Link. Andere gespeicherte Texte bleiben vollständig und mit Zeilenumbrüchen sichtbar.
- Automatische Informationsnachrichten bleiben als solche bezeichnet. Es wird keine Verstoßbewertung, Risikozahl oder abgeleitete Sanktion ergänzt. Der vorhandene neutrale Hinweis ist kürzer und nachrangig.
- Aktive Suche/Quelle bieten eine eindeutige Trefferzahl und „Filter zurücksetzen“. Filterleerzustand, vollständig leerer Verlauf sowie fehlende/fehlerhafte Quellen bleiben unterscheidbar. Filter sind bei vollständig leerem geladenem Verlauf ausgeblendet. Fehlende Zeiten stehen weiterhin am Ende; ein entsprechender Hinweis erscheint nur bei tatsächlich fehlenden Zeitangaben.
- Vorhandene Datenabfragen, Notizberechtigungen einschließlich Verlust bereits gecachter Berechtigungen, Fehler-/Ladehinweise, Retry und die Anzeige weiterer 25 Einträge bleiben erhalten. Datennormalisierung und Sortierung wurden nicht geändert.

## Visueller Vergleich und Iteration

Alle Artefakte liegen unter `C:/Users/chris/.codex/visualizations/2026/12/08/01a256fe-46a2-7271-92d0-fd35944ced07/`.

- `activity-source-comparison.png`: freigegebene Übersicht, bisheriger Verlauf und endgültiger Verlauf gemeinsam. Die echten Aufnahmen haben jeweils 2326 × 1253 Pixel; CSS-Viewport 2326 × 1253, 1:1-Dichte. Gleiche Akte, drei Einträge, Such-/Quellenfilter leer und geschlossene Seitennavigation. Einheitliche Ausschnitte x136/y281, 2108 × 962 px sind proportional auf 888 × 405 px verkleinert. Die kürzere Übersicht füllt naturgemäß nicht die ganze Ausschnitthöhe. Der Demo-Notizendpoint erzeugt beim Abruf einen aktuellen Zeitstempel (vorher 23:52, nachher 23:58); keine Behauptung identischer dynamischer Inhalte des Verlaufs.
- `activity-entry-focus.png`: Fallereignis vorher/nachher, zwei echte 1120 × 150-px-Ausschnitte ohne Skalierung. Zeigt die beseitigte Distanz zwischen Datum/Vorgang und den einmaligen Falltitel. Der gemeinsame Gesamtvergleich und dieser Fokusvergleich wurden als gespeicherte Bilddateien geöffnet und beurteilt.
- `activity-first-pass.jpg`: erste neue Anordnung. In der anschließenden Bedienprüfung fiel die Grammatik „1 von 3 Einträge“ auf; korrigiert zu „1 von 3 Einträgen“ und im Browser erneut bestätigt. Die Überschrift bei unvollständig geladenem leerem Verlauf wurde außerdem auf „Noch keine Einträge verfügbar“ präzisiert. Kein weiterer struktureller P1/P2 aus dem visuellen Vergleich.
- `activity-after-wide.jpg`: finale Sammlung, 2326 × 1253 px. Gemessene Inhalts- und Scrollbreite jeweils 2006 px, keine überlaufenden sichtbaren Nachfahren. Vorgangstitel 18 px, Quellenüberschrift 24 px.
- `activity-desktop-1440-collapsed.jpg` und `activity-desktop-1440-expanded.jpg`: 1440 × 1200 px mit beiden Navigationsbreiten; 1188 bzw. 916 px Inhalts-/Scrollbreite. Suche und Auswahl fließen bei geöffneter Navigation innerhalb der Hauptspalte untereinander. Diese Aufnahmen stammen vor der abschließenden Grammatik-/Leerzustandskorrektur; ihr ungefilterter gefüllter Zustand ist davon nicht betroffen.
- `activity-mobile-320-controls.jpg`, `activity-mobile-320-entries.jpg`, `activity-mobile-320-sources.jpg`: 320 × 900 px, übereinander angeordnete Filter, Vorgänge und Quellen. Inhaltsbreite und Scrollbreite jeweils 208 px. Der absichtlich eingeklappte MUI-Legendentext hat keine sichtbare Breite; die Sammlung selbst läuft nicht über. Sämtliche Quellenzugriffe sichtbar und ohne Überdeckung. Aufnahmen vor der finalen Copy-Korrektur, ohne Auswirkungen auf den gezeigten ungefilterten Zustand.

Die fünf Fidelity-Flächen wurden explizit geprüft:

- **Typografie:** vorhandene Schriftfamilie beibehalten, 24 px für Quellenüberschrift, 18 px/600 für Vorgänge, 17 px Fließtext, 14 px für Datum/Quelle/Autor. Kein Abschneiden in den geprüften Desktop-/Mobilzuständen.
- **Abstände/Layout:** identische äußere Fläche, 1,6:1-Inhaltsaufteilung, 32 px zwischen Inhaltsgruppen, 20 px vertikale Eintragspolsterung und ruhige Trennlinien. Datum und Vorgang bilden nun einen lokalen Block.
- **Farben/Tokens:** vorhandene Themefarben, Divider und Linkakzente. Keine neue Statusfarbe oder dekorative Kartenfläche.
- **Assets:** keine zusätzlichen Rasterbilder/Illustrationen nötig; vorhandene Shell-Assets unverändert. Keine nachgebauten Logos oder Ersatzgrafiken.
- **Copy/Inhalt:** konkrete deutsche Suche/Quellenbeschriftungen, korrekte Einzahl/Mehrzahl, erkennbare Autoren und Quellen. Originaltext bleibt verfügbar; gleiche Falltitel werden nicht redundant dargestellt.

## Nachweis unveränderter Box, Übersicht und anderer Tabs

Vorher/nachher unveränderte SHA-256:

- `PlayerOverview.jsx`: `206A142930CFDB391EE93C29091404A1B8F4980AA32A4AFC892D0AE10759F789`.
- Äußere Profilseite `pages/records/players/[playerId]/index.jsx`: `DF72DFB000903AAD9B4536D4825EA278E2AD3EAFFC6721CE578AD9D9462B6185`.
- `Workbench.jsx`: `AD0AF630D09CAD946BB1608CFFEDFA004EBE4DED9434B3CA458D00D02B2348A8`.
- `layout.js`: `62B74DC03CF19BBC5C2D0CF573543F7574A20F7C4621D0E260A19055448DB8D5`.
- `CaseWorkspace.jsx`: `D04537BC19359081BC3320D612FE0FAF1854196A274AA4D492F4C0FADE21BD60`.

Zusätzlich sind die decodierten Übersichts-Ausschnitte x136/y282, 2108 × 730 px aus `activity-overview-source.jpg` und `activity-overview-after.jpg` pixelidentisch. Die identischen PNG-Encodings dieser Ausschnitte haben SHA-256 `CD3B521EF74DAD335BD31576811440E49E38798CF2B3FBD456697ED7D462ED84`. Die Referenz-/Nachherbilder wurden im Browser visuell geprüft. Die natürliche Höhe der Box im geänderten Tab darf sich mit dessen Inhalt ändern.

## Funktion, Technik und Grenzen

- Vorhandene 44 relevante Tests für Aktivität, Beleggruppierung, Identität, Übersicht, Filter-/Zeitlogik und Spielerauswahl bestanden; keine spiegelnden CSS-Tests ergänzt.
- Finaler Frontend-Build nach der letzten Codeänderung bestanden (2,62 s). Bestehende Chunk-Größenwarnung bleibt vorhanden; kein Performancebudget-Nachweis.
- Suche nach „Auffälliger“ liefert genau den Fallvorgang, eine nicht vorhandene Zeichenfolge den Filterleerzustand. Quellenfilter „Nachrichten“ liefert im vorhandenen Datenbestand null Treffer, während die Quellenzahlen vollständig sichtbar bleiben. Zurücksetzen stellt alle drei Einträge wieder her, auch per Enter.
- Maßnahmenlink öffnet die existierende Einzelansicht mit dem vorhandenen Teamkill-Eintrag. Der Falllink öffnet die richtige `cases?case=eab0408e-ea62-44fd-9538-28924f957913`-Ansicht. Der native AX-Zustand kann unmittelbar nach React-Navigation noch die vorige Route melden; das tatsächliche URL-/Screenshot-Ergebnis wurde in einem folgenden Aufruf geprüft. Keine Navigationsfehler in den abgefragten Browserlogs.
- Keine neuen Fälle, Notizen, Nachrichten oder Maßnahmen erzeugt; keine Produktions- oder Providerdaten verändert. In diesem Pass kein erneutes Zurücksetzen der lokalen Demo vorgenommen. Der dynamisch beim Notizabruf erzeugte Demo-Zeitstempel erklärt die im Verlauf wechselnde Uhrzeit.
- Getestet wurden der vorhandene kleine gefüllte Verlauf und gefilterte Leerzustände. Vollständig leere, fehlgeschlagene, berechtigungsreduzierte und mehr als 25 Einträge umfassende Browserfixtures wurden nicht zusätzlich erzeugt. Bestehende Lade-/Fehler-/Berechtigungslogik blieb erhalten; ihre Zustände sind nicht durch diese visuelle Prüfung vollständig abgedeckt. Keine vollständige Barrierefreiheits- oder Zoomprüfung.
- Temporäre Viewportüberschreibungen aufgehoben; ursprüngliche geschlossene Seitennavigation wiederhergestellt. Vorschau auf dem überarbeiteten Moderationsverlauf belassen. Kein Deployment.

final result: passed

---

# Spielhistorie – überarbeitete Sitzungsanordnung (2026-12-09)

## Audit: Schritte und Befunde

Auftrag: Spielhistorie kritisch prüfen und an die freigegebene Übersicht anpassen; äußere Box und Übersicht unverändert lassen. Product Design Audit und interne Design QA wurden angewendet. Die vorhandene Übersicht und der bestehende Projektstand bilden das visuelle Ziel; keine neue Designsprache oder zusätzliche globale Fläche.

1. **Bestehende Spielhistorie:** `history-before.jpg`, 2326 × 1253 px, vorhandene Steam-Demoakte mit zwei geladenen Sitzungen, insgesamt vier Besuchen und acht Stunden Gesamtspielzeit. Positiv: bekannte und fehlende Zeitdaten sind unterscheidbar, keine abgeleitete Onlineanzeige. **P2:** Die drei Kennzahlen und die Sitzungszeilen strecken sich über die ganze Box; Datum, Zeitraum und Dauer liegen unnötig weit auseinander. **P2:** Fehlendes Sitzungsende steht räumlich bei der Dauer, weit vom aufgezeichneten Start entfernt. **P3:** Die Sitzungssuche steht unterhalb statt unmittelbar bei der Liste, während der allgemeine Datenhinweis vor allen Zeilen viel Raum einnimmt.
2. **Übersicht als Gestaltungsreferenz:** `history-overview-source.jpg`, dieselbe Akte, Breite, Navigation und Theme. Ihre 1,6:1-Spalten, ruhigen Trennlinien, 24-px-Bereichsüberschriften und klaren Aktivitätswerte dienen als Referenz.
3. **Neue Spielhistorie und Zugriffe:** endgültigen Sitzungsbereich auf Desktop/Mobil geprüft; vorhandene Sitzungssuche geöffnet und zurückgekehrt, Protokollansicht per Enter geöffnet und zurückgekehrt. Die ursprünglichen P2-Befunde sind im geprüften Zustand behoben. Die Prüfung umfasst diesen Tab und seine bestehenden Zugriffe, keine Neugestaltung der Such-/Protokollseiten.

Die ursprünglichen räumlichen Distanzen waren ein sichtbares Risiko für das Zuordnen zusammengehöriger Daten. Screenshots allein erlauben keine Aussage über vollständige Barrierefreiheitskonformität.

## Umsetzung

Nur `rcongui/src/features/player-evidence/PlayerHistory.jsx` wurde in diesem Pass als Produktcode geändert.

- Links stehen Sitzungen mit Profil-Aufzeichnungszahl, korrekter Reihenfolgeangabe und „Sitzungen durchsuchen“. Rechts bündelt „Spielaktivität“ Gesamtspielzeit, Besuche, letzte aufgezeichnete bzw. zuletzt erfasste Sitzung, Datenumfang und Protokollzugriff. Die Liste mit zwei Einträgen wird nicht mit den vier Besuchen gleichgesetzt.
- Ab 900 px Inhaltsbreite gilt die 1,6:1-Spaltenaufteilung mit 32 px Abstand und einer schlichten Trennlinie. Darunter folgen die Gesamtwerte nach der Liste. Keine zusätzlichen Boxen, Farben oder dekorativen Elemente.
- Innerhalb der Sitzungsliste erscheinen ab 680 px die Beschriftungen Datum, Zeitraum und Dauer. Unterhalb werden Datum/Zeitraum und Dauer zusammengehalten; unter 400 px fließt jede Sitzung vollständig untereinander. Die native geordnete Liste bleibt erhalten.
- Ein fehlendes Ende steht beim Start als „Ende nicht aufgezeichnet“; die Dauer bleibt ausdrücklich nicht bestimmbar. Unbekannte Zeitzonen und die beibehaltene Erfassungsreihenfolge werden weiterhin benannt. Die gemeinsame Zeitnormalisierung, Sortierung, fehlenden Daten und Kalender-/DST-Logik wurden nicht geändert; Übersicht und andere Tabs benutzen unverändert dieselben Helfer.
- Der Leerzustand bezeichnet fehlende lesbare Sitzungen im geladenen Profil und verweist zur vorhandenen Suche. Fehlende Gesamtwerte bleiben „Nicht aufgezeichnet“ und werden nachrangig statt als große Zahl dargestellt. Keine geschätzten Zeitwerte, zusätzliche Statistiken oder Onlineannahmen ergänzt.

## Visueller Vergleich und Korrekturschleifen

Artefaktverzeichnis: `C:/Users/chris/.codex/visualizations/2026/12/08/01a256fe-46a2-7271-92d0-fd35944ced07/`. Der bestehende Verzeichnisname vom 8. Dezember wurde weiterbenutzt; dieser Pass fand am 9. Dezember statt.

- `history-source-comparison.png`: freigegebene Übersicht, bisherige und endgültige Spielhistorie gemeinsam. Echte Browserbilder mit 2326 × 1253 Pixeln bei entsprechendem CSS-Viewport und 1:1-Dichte; gleiche Akte, zwei Sitzungen, geschlossene Navigation, unveränderte Sitzungsdaten. Einheitliche Ausschnitte x136/y281, 2118 × 762 px, proportional auf 888 × 319 px reduziert. Unterschiedliche natürliche Kartenhöhen sind beabsichtigt und keine Änderung der äußeren Boxregeln.
- `history-row-focus.png`: echte 1250 × 150-px-Ausschnitte von Datum und Zeitraum vorher/nachher, ohne Skalierung. Der neue Ausschnitt enthält auch die näher liegende Dauer vollständig; die alte Dauer liegt außerhalb desselben Ausschnitts. Der gemeinsame Gesamtvergleich und dieser Fokusvergleich wurden als gespeicherte Bilddateien geöffnet und beurteilt.
- `history-first-pass.jpg`: erste neue Anordnung. **P2 Typografiedrift:** Links waren mit 14 px kleiner als die 17-px-Verweise der Übersicht. Mit `body2` korrigiert und im Browser gemessen: beide Links 17 px. Der ursprünglich richtungsabhängige Hinweis „Links stehen …“ wurde für mobile Anordnung zu „Die Liste zeigt …“ geändert.
- `history-desktop-expanded-first-pass.jpg`: bei 1440 px und geöffneter Navigation standen die beiden Gesamtwerte zunächst unnötig untereinander. Der interne Kennzahlen-Breakpoint wurde auf 300 px gesenkt. `history-after-desktop-expanded.jpg` belegt die Korrektur: zwei lesbare, etwa 143,4 px breite Kennzahlspalten ohne Überlauf. Unterhalb dieses Platzangebots bleiben sie einspaltig.
- `history-after-wide.jpg`: endgültige breite Ansicht. Inhalts-/Scrollbreite je 2016 px, keine überlaufenden sichtbaren Nachfahren. Nur der Inhalt der bestehenden Profilbox wurde angeordnet.
- `history-after-desktop.jpg`: 1440 × 1200 px, geschlossene Navigation, 1198 px Inhalts-/Scrollbreite; vollständige Zeilen und zwei Gesamtwerte nebeneinander. Diese Aufnahme stammt vor der abschließenden Senkung des Kennzahlen-Breakpoints, die in diesem breiten Zustand nichts verändert.
- `history-after-mobile-320.jpg` und `history-after-mobile-facts.jpg`: endgültige mobile Sitzungen und Gesamtwerte, 320 × 900 px, Inhalts-/Scrollbreite je 208 px, keine überlaufenden sichtbaren Nachfahren. Die bestehende horizontale Tabnavigation gehört zur unveränderten äußeren Box; ihre Scrollposition beim künstlichen Größenwechsel wurde nicht neu gestaltet.

Die fünf Fidelity-Flächen wurden geprüft:

- **Typografie:** vorhandene Schriftfamilie unverändert; Bereichsüberschriften 24 px, Aktivitätswerte 32 px, Sitzungsdaten und Links 17 px, ergänzende Hinweise 14 px. Kein Abschneiden in den geprüften Inhaltszuständen.
- **Abstände/Layout:** 1,6:1-Aufteilung und 32-px-Zwischenraum passend zur Übersicht, 16 px vertikale Zeilenpolsterung, schlichte Divider; zugehörige Zeitangaben bilden einen gemeinsamen Sitzungsblock.
- **Farben/Tokens:** vorhandenes dunkles Theme, primäre/sekundäre Textfarben und Linkakzent. Keine neue semantische Farbwertung von Spielern oder fehlenden Daten.
- **Assets:** keine zusätzlichen Rasterbilder oder Illustrationen erforderlich; bestehende Shell-Assets unverändert, keine Ersatzgrafiken.
- **Copy/Inhalt:** Profil-Aufzeichnungen und Gesamtwerte klar unterschieden, vorhandene Zeitangaben beibehalten, fehlendes Ende direkt benannt; unbekannte Dauer und Zeitzone bleiben ehrlich gekennzeichnet. Der Datenhinweis funktioniert bei beiden Anordnungen.

## Schutz der Übersicht und äußeren Box

Vorher/nachher unveränderte SHA-256:

- `PlayerOverview.jsx`: `206A142930CFDB391EE93C29091404A1B8F4980AA32A4AFC892D0AE10759F789`.
- Äußere Profilseite `pages/records/players/[playerId]/index.jsx`: `DF72DFB000903AAD9B4536D4825EA278E2AD3EAFFC6721CE578AD9D9462B6185`.
- `Workbench.jsx`: `AD0AF630D09CAD946BB1608CFFEDFA004EBE4DED9434B3CA458D00D02B2348A8`.
- `layout.js`: `62B74DC03CF19BBC5C2D0CF573543F7574A20F7C4621D0E260A19055448DB8D5`.

Zusätzlich sind die decodierten Übersichts-Ausschnitte x136/y282, 2108 × 730 px aus `history-overview-source.jpg` und `history-overview-after.jpg` pixelidentisch. Identische PNG-Encodings dieser Ausschnitte: SHA-256 `CD3B521EF74DAD335BD31576811440E49E38798CF2B3FBD456697ED7D462ED84`. Beide Übersichtsaufnahmen wurden im Browser visuell geprüft.

## Funktion, Technik und Grenzen

- 44 bestehende relevante Tests bestanden. Darin neun direkte Prüfungen der Sitzungsnormalisierung: absolute/SQL-/Mikrosekundenzeiten, fehlende Enden, ungültige Daten, rückwärts laufende Zeiten, unbekannte Zeitzone, API-Reihenfolge bei gemischten Daten, Tageswechsel und DST. Keine spiegelnden CSS-Tests ergänzt.
- Finaler Frontend-Build nach der letzten Codeänderung bestanden (2,10 s). Bestehende Chunk-Größenwarnung bleibt vorhanden; kein Performancebudget-Nachweis.
- Bestehende Sitzungssuche öffnet die erwarteten Filter und die beiden Sitzungen. Protokollzugriff per Enter öffnet die vorhandene Tabelle zum selben Spieler. Keine Suchabfrage, Exporte, neuen Sitzungen, Maßnahmen oder sonstigen Datenänderungen ausgeführt. Lokale Demo nicht zurückgesetzt, keine produktiven Zugriffe und kein Deployment.
- Browserlogs geprüft: beim Öffnen der unveränderten Protokollseite meldet React das bereits dort verwendete nichtboolesche `item`-Attribut an einem Grid (`PlayerLogs`). Diese Warnung liegt außerhalb des umgestalteten Tabs; keine diesbezügliche Änderung an der Protokollseite vorgenommen. Kein beobachteter Laufzeitabbruch der neuen Spielhistorie.
- Visuell geprüft wurden die vorhandene beendete und die Sitzung ohne Ende. Leere Profile, unbekannte Zeitzonen, Tageswechsel und umfangreiche Listen wurden nicht zusätzlich als Browserfixtures erzeugt; ihre Zeitlogik ist durch bestehende Tests abgedeckt, ihr vollständiger visueller Zustand durch diesen Pass nicht. Keine vollständige Barrierefreiheits-/Zoomprüfung.
- Temporäre Viewports aufgehoben, ursprüngliche geschlossene Seitennavigation wiederhergestellt. Vorschau auf der überarbeiteten Spielhistorie belassen.

final result: passed

---

# Identität – gegliederte Konten- und Namensansicht (2026-12-09)

## Audit: Schritte und Befunde

Auftrag: Identität kritisch prüfen und passend zur freigegebenen Übersicht überarbeiten. Äußere Box und Übersicht unverändert lassen. Product Design Audit und interne Design QA wurden angewendet; bestehende Übersicht und vorhandene Komponenten sind die visuelle Referenz.

1. **Bestehende Identität öffnen:** `identity-before-top.jpg` und `identity-before-bottom.jpg`, 2326 × 1253 px, vorhandene Steam-Demoakte. Positiv: Soldat und Verwaltungskonto sind getrennt, ursprüngliche Editorzugriffe und Kontoverknüpfungen vorhanden. **P2:** Vier gleich gewichtete Reihen verteilen verknüpfte Konten, Namen und Verwaltungsangaben über den gesamten Tab. **P2:** Beschriftung und Wert liegen sehr weit auseinander; Kopiersymbole vor den Namen versetzen diese zusätzlich. Die wichtige Namenshistorie steht ganz unten. **P2 Inhalt:** Fehlende Mitgliedschaft wird als rotes Kreuz dargestellt und ist damit nicht von gespeichertem `false` unterscheidbar. **P3:** Aktivitätsangaben wiederholen die Spielhistorie und beanspruchen dauerhaft Fläche.
2. **Übersicht als Referenz:** `identity-overview-source.jpg`, dieselbe Akte, Breite, Navigation und Theme. Die 1,6:1-Spalten, ruhigen Trennlinien und 24-px-Bereichsüberschriften bilden das Gestaltungsziel.
3. **Neue Anordnung bedienen:** Erfassungsdaten und Sprachprofil per Enter geöffnet/geschlossen; Konto- und Soldatendialog sowie Markierungsdialog geöffnet und ohne Speichern abgebrochen. Spieler-ID in Zwischenablage geprüft, vollständige Namensansicht geöffnet, responsive Darstellung geprüft. Die ursprünglichen P2-Befunde sind im geprüften Zustand behoben.

Die ursprünglichen räumlichen Distanzen waren ein sichtbares Risiko für die Zuordnung von Label und Wert. Aus den Screenshots allein folgt keine vollständige Barrierefreiheitsbewertung.

## Umsetzung und Umfang

Produktcode: `PlayerIdentity.jsx` und die wiederverwendeten Karten in `pages/records/players/[playerId]/[detail]/profile-details.jsx`. Letztere sind jetzt einzeln exportiert; alle dortigen Darstellungsänderungen sind über `record = false` optional und nur im Identitätstab aktiviert. Die ursprüngliche Standardansicht behält ihre Zweikartenanordnung, Kopierposition und Mitgliedschaftsdarstellung.

- Links stehen Soldatendaten, die exakte kopierbare Spieler-ID, weitere verbundene Spielkonten und Namenshistorie. Das aktuelle Konto wird in den Verknüpfungen nicht doppelt gezeigt; Warnungen zu verknüpften Konten bleiben erhalten. IDs und Ziele werden unverändert aus den vorhandenen Daten übernommen, keine Plattform oder zusätzliche Verbindung abgeleitet.
- Rechts stehen Kontodaten, das bei Bedarf geladene Sprachprofil, VIP-Angaben, Markierungen und vorhandene Beobachtungsdaten. Konto-/Soldateneditoren, Rechte und Aktionskomponenten bleiben die bestehenden Implementierungen.
- Die bisherigen vier Aktivitäts-/Erfassungswerte bleiben unter „Erfassungsdaten“ erreichbar. Die Beschriftungen „Profil angelegt“ und „Letzte Namenserfassung“ benennen die tatsächlich benutzten Felder genauer. Die Namenserfassung wird ausdrücklich nicht als Spielsitzung ausgegeben; ein direkter Link führt zur Spielhistorie.
- Namen und ursprüngliche Beobachtungszeiten bleiben vollständig erhalten, einschließlich der vorhandenen Zeitzonenkennzeichnung. Namenseinträge sind kopierbar, ihre Gesamtansicht über „Alle Namen öffnen“ erreichbar. Kein neues Sortieren oder Zusammenführen historischer Datensätze.
- Ab 900 px Inhaltsbreite gilt die 1,6:1-Aufteilung mit 32 px Abstand und schlichter Trennlinie. Mobil folgen die Bereiche untereinander. Labels nutzen zunächst 160 px, in schmaleren Karten proportionale Spalten und erst unter 300 px eine einspaltige Anordnung.
- Fehlende Sprache/Clan-Angabe werden im Tab lesbar bezeichnet. Mitgliedschaft unterscheidet gespeichertes `true`, gespeichertes `false` und fehlende Werte ohne rotes Fehlersymbol für unbekannte Daten. Kein Profilwert wurde dafür geändert.

## Visueller Vergleich und Iterationen

Artefaktverzeichnis: `C:/Users/chris/.codex/visualizations/2026/12/08/01a256fe-46a2-7271-92d0-fd35944ced07/` (bestehendes Verzeichnis weiterbenutzt).

- `identity-source-comparison.png`: freigegebene Übersicht, bisherige und endgültige Identität gemeinsam. Browseraufnahmen jeweils 2326 × 1253 Pixel, gleicher CSS-Viewport, 1:1-Dichte, identische Akte und Daten, geschlossene Seitennavigation und geschlossene Detailbereiche. Einheitliche Ausschnitte x136/y281, 2108 × 972 px, proportional auf 888 × 409 px reduziert. Der obere Ausschnitt zeigt nicht den gesamten alten Tab; `identity-before-bottom.jpg` dokumentiert zusätzlich dessen unteren Bereich. Unterschiedliche natürliche Inhaltshöhen sind beabsichtigt.
- `identity-fields-focus.png`: echte 950 × 220-px-Ausschnitte ohne Skalierung von Name, Clan, Level und Plattform. Zeigt die kürzeren Label-/Wertdistanzen, ausgerichtete Namen und größeren Kopiersymbole. Die unten angeschnittene neue ID ist nur in der Gesamt-/Mobilaufnahme zu beurteilen. Gesamtvergleich und Fokusvergleich wurden als gespeicherte Bilddateien geöffnet und bewertet.
- `identity-first-pass.jpg`: erste neue Anordnung. **P2:** Kopiersymbole vor den Namenswerten versetzten die Werte; nun optional rechts angeordnet. Symbole waren etwa 8,5 px klein; im Tab auf 18 px vergrößert, Bedienfläche weiterhin 44 × 44 px.
- Die globalen Papierregeln setzten zunächst trotz lokaler Accordion-Stile wieder Rahmen und Hintergrund. Im Tab begrenzte Overrides entfernen diese Flächen; im Browser abschließend `border: 0px` und transparenter Hintergrund gemessen. Keine Änderung der globalen Theme-Regeln.
- `identity-mobile-first-pass.jpg`: die 17-stellige Spieler-ID passte mit Kopierbutton knapp nicht in eine Zeile. Die ID-Zeile nutzt nun 16 px und einen explizit umbrechbaren Textbereich neben dem festen Button. `identity-after-mobile-id.jpg` belegt die vollständige ID samt Button in einer Zeile bei 208 px Inhalt. Längere IDs bleiben vollständig umbrechbar; kein Abschneiden vorgesehen.
- `identity-desktop-expanded-first-pass.jpg`: Kontofelder stapelten schon bei schmalen Desktopkarten und erzeugten unnötige Höhe. Breakpoint auf proportionale Label-/Wertspalten und erst unter 300 px vollständiges Stapeln korrigiert. `identity-after-desktop-expanded.jpg` belegt die Korrektur bei 1440 × 1200 px mit offener Navigation; Inhalts-/Scrollbreite je 916 px, keine sichtbaren Überläufe.
- `identity-after-wide.jpg`: endgültiger breiter Zustand, Inhalts-/Scrollbreite je 2006 px, keine sichtbaren überlaufenden Nachfahren.
- `identity-after-desktop.jpg`: 1440 × 1200 px, geschlossene Navigation, Inhalts-/Scrollbreite je 1188 px; diese Aufnahme ist vor der letzten Korrektur des Kontofeldumbruchs, daher für die endgültige Kontoanordnung die Expanded-/Wide-Aufnahme verwenden.
- `identity-after-mobile-id.jpg`, `identity-after-mobile-names.jpg`, `identity-after-mobile-community.jpg`: 320 × 900 px, Inhalte jeweils 208 px breit und Scrollbreite ebenfalls 208 px. ID, Verknüpfung, Namen, aufklappbare Bereiche, Konto und Communityangaben ohne horizontalen Überlauf. Die abschließende Desktop-Breakpointkorrektur ändert den hier gezeigten Bereich unter 300 px nicht.

Alle fünf Fidelity-Flächen wurden geprüft:

- **Typografie:** vorhandene Schriftfamilie, 24-px-Bereichsüberschriften bzw. vorhandene 20-px-Anpassung auf schmalen Flächen, 17-px-Inhalte/Links, 16-px-ID und 14-px-Hinweise. Keine abgeschnittenen Inhalte in den geprüften Zuständen.
- **Layout/Abstände:** dieselbe 1,6:1-Sprache wie Übersicht und andere überarbeitete Tabs, 32-px-Zwischenraum, inhaltliche Divider, begrenzte Labelspalten. Kein neuer äußerer Container.
- **Farben/Tokens:** vorhandenes dunkles Theme und Linkakzent. Unbekannte Mitgliedschaft als neutraler Text. Detailbereiche transparent statt zusätzlicher Kartenflächen.
- **Assets:** vorhandene Plattform-, Level-, Länder- und sonstige Bibliotheksicons wiederverwendet. Kopiericons bleiben bestehende MUI-Icons; keine Ersatzgrafiken oder nachgebauten Assets.
- **Copy/Inhalt:** eindeutige Spieler-ID, Namenshistorie, Zuletzt-erfasst-Zeiten, vollständige Namenansicht, klar unterscheidbare fehlende Daten. Erfassungs- und Spielzeitangaben werden nicht miteinander verwechselt.

## Schutz von Box und Übersicht

Vorher/nachher unveränderte SHA-256:

- `PlayerOverview.jsx`: `206A142930CFDB391EE93C29091404A1B8F4980AA32A4AFC892D0AE10759F789`.
- Äußere Profilseite `pages/records/players/[playerId]/index.jsx`: `DF72DFB000903AAD9B4536D4825EA278E2AD3EAFFC6721CE578AD9D9462B6185`.
- `Workbench.jsx`: `AD0AF630D09CAD946BB1608CFFEDFA004EBE4DED9434B3CA458D00D02B2348A8`.
- `layout.js`: `62B74DC03CF19BBC5C2D0CF573543F7574A20F7C4621D0E260A19055448DB8D5`.

Die decodierten Übersichts-Ausschnitte x136/y282, 2108 × 730 px aus `identity-overview-source.jpg` und `identity-overview-after.jpg` sind pixelidentisch. Identische PNG-Encodings der Ausschnitte: SHA-256 `CD3B521EF74DAD335BD31576811440E49E38798CF2B3FBD456697ED7D462ED84`. Beide Übersichtsaufnahmen wurden im Browser visuell geprüft. Natürliche Inhaltshöhen und die vorhandene Seiten-Scrollbar dürfen je Tabzustand variieren.

## Funktion, Technik und Grenzen

- 44 bestehende relevante Tests bestanden, darunter Plattform-/ID-Zuordnung und Beobachtungszeitformatierung einschließlich unbekannter Zeitzonen. Keine spiegelnden CSS-Tests ergänzt. Die letzten Anpassungen nach diesem Testlauf betrafen ausschließlich die ID-Zeilendarstellung und responsive CSS-Regeln.
- Finaler Frontend-Build nach der letzten Codeänderung bestanden (2,30 s). Bestehende Chunk-Größenwarnung bleibt vorhanden; kein Performancebudget-Nachweis.
- Kopierbutton schreibt exakt `76561198000000001` in die Zwischenablage; Bestätigung und Clipboardinhalt geprüft. Namenslink per Enter öffnet die vollständige Namenansicht desselben Spielers. Verknüpftes Kontoziel behält die exakte vorhandene HLLV-ID; keine plattformübergreifende Datenänderung durchgeführt.
- Erfassungsdaten und Sprachprofil per Enter bedient; tatsächliches Sprachprofil geladen, ohne zu speichern. Konto-/Soldatendialoge sowie Markierungsdialog geöffnet und abgebrochen. Keine Kontodaten, Sprachen, Markierungen, VIPs, Beobachtungen oder sonstigen Daten geändert; keine produktiven Zugriffe, kein Deployment und kein Demo-Reset.
- Browserlogs geprüft: beim unveränderten Soldateneditor erscheint eine React-Warnung zu `helperText` aus `ControlledSelect`. Der Formularkern wurde nicht verändert; kein beobachteter Laufzeitabbruch der neuen Identitätsansicht. Die Warnung ist nicht als behoben ausgegeben.
- Visuell geprüft ist die vorhandene Steam-Demo mit einem weiteren Spielkonto, einem Namenseintrag, VIP und ohne Markierungen. Leere/umfangreiche Namenslisten, lange GUIDs als eigene Browserfixture, fehlende Soldat-/Kontobjekte, gesperrte verknüpfte Konten und Beobachtungszustände wurden nicht zusätzlich erzeugt. Bestehende Komponenten dafür weiterverwendet; keine vollständige Barrierefreiheits-/Zoomprüfung.
- Temporäre Viewports aufgehoben und ursprüngliche geschlossene Seitennavigation wiederhergestellt. Vorschau auf „Identität“ mit geschlossenen Detailbereichen belassen. Keine offenen P1/P2 in den geprüften Inhaltszuständen.

final result: passed
