# Geofences für HLL und HLL Vietnam

Unter **Spielbetrieb → Geofences** lässt sich für jeden Server und jede Karte ein eigener Satz von Regeln speichern. Die Regeln gelten auch beim Wechsel des Spielmodus. Der Server stellt den Kartenkatalog für Hell Let Loose oder Hell Let Loose Vietnam bereit.

Das Recht `api.can_manage_geofences` wird mit der Django-Migration `0043_geofence_access` angelegt. Es erlaubt das Lesen und Speichern der Regeln. Das Modul ist anfangs ausgeschaltet und der Testmodus eingeschaltet. Im Testmodus protokolliert der Automod Verstöße, ohne Befehle an Spieler zu senden. Während des Seedings pausiert das Modul und verwirft laufende Fristen.

## Spielmodi

| Spiel | Große Karten | Kleine Karten |
| --- | --- | --- |
| Hell Let Loose | Warfare, Offensive, Conquest | Skirmish sowie die vom Serverprofil erkannten Varianten Phased und Majority |
| Hell Let Loose Vietnam | Warfare, Offensive, Domination, Conquest | Keine im Serverprofil |

Die **Live-Vorschau** zeigt den gemeldeten Modus und Spielstand aus Sicht des gewählten Teams. Sie prüft Karte, Variante und Rundenbeginn gegen die Positionsdaten. Bei fehlendem Spielstand bleiben aktuelle Positionen sichtbar. Die Zonenprüfung pausiert bei ungültigen Werten, unbekanntem Modus, widersprüchlichen Modusangaben oder abgelaufener Runde. Ein Moduswechsel verwirft Bewegungsdaten, Warnfristen und HQ-Kill-Beobachtungen.

- **Warfare** verwendet die fünf bekannten Spielstände und die Zuordnung zum letzten Ziel. Die Simulation im Editor zeigt dieses Szenario.
- **Andere große Modi** verwenden den tatsächlichen Spielstand. So bleibt ein 1:1 in Domination ein 1:1. Eine eingestellte Freigabe bei 3:2 greift genau bei 3:2. Die Sektorbalken zeigen den erlaubten Zugang. Die Live-Vorschau blendet den aus Warfare abgeleiteten Besitz, die Cap-Punkte und die Geschütze aus.
- **Dynamisch geschützte HQs** bleiben außerhalb von Warfare auch bei 4:1 geschützt. Wer dort eine ausdrückliche Freigabe bei 4:1 wünscht, kann für das HQ den dynamischen Schutz ausschalten und den Spielstand als Freigabe wählen. Diese Einstellung gilt dann für alle Modi der Karte.
- **Kleine Karten** verwenden die Regeln von HQ 1 und 2 pro Team an den jeweiligen Spawnpunkten. HQ 3 und die fünf Doppelsektoren pausieren. Fehlen verifizierte Spawnpunkte, gelten nur die selbst gezeichneten Zonen.

Der Editor verwendet für gezeichnete Flächen und Spielerpositionen denselben Weltmaßstab, auch bei einer verkleinerten taktischen Karte. Für 15 kleine HLL-Karten und sieben Offensive-Varianten auf Hürtgen Forest, Kursk, Omaha Beach und Utah Beach enthält `geofence_modes.py` eigene HQ-Koordinaten aus Steam-Build 27246443. Dort ersetzt die jeweilige Standardfläche die gespeicherte HQ-Geometrie für diese Runde. Die Einstellungen für Puffer, Zutritt, Rollenausnahmen und HQ-Kills bleiben erhalten. Die gespeicherten Flächen ändern sich dabei nicht.

Auf den sieben Vietnam-Karten aus Steam-Build 27332835 behalten die großen Modi die HQ-Standorte ihrer Karte. Eigene Layouts für Domination und die beiden Angriffsrichtungen in Offensive können andere Ziele enthalten. Ein Rundenstand von 4:1 belegt dort keine Zuordnung zu einem bestimmten HQ.

## Zonen und Spielstand

1. Karte wählen und **Neue Zone** anklicken. Rasterfelder anklicken oder mit gedrückter Taste überstreichen. Für kleinere Flächen **Rechteck** wählen und aufziehen.
2. Unter **Gesperrt für** das betroffene Team auswählen. Die eigenen Punkte des betroffenen Teams stehen immer links. Bei **Beide Teams** prüft der Server für jede Seite aus ihrer eigenen Sicht.
3. Ein Spielstand wie 3:2 oder 4:1 öffnet die Zone für das führende Team. Bei **Nach Zeit freigeben** genügt entweder ein gewählter Spielstand oder der Ablauf der eingestellten Minuten seit dem protokollierten Rundenstart. Ohne Zeit und Spielstand bleibt die Zone gesperrt. Fehlt der bestätigte Rundenstart, pausieren zeitabhängige Regeln.
4. Unter **Bei Zutritt** kannst du Verstöße protokollieren, Spieler verwarnen oder bestrafen. Bei **Verwarnen, dann bestrafen** beginnt die Frist von 10 bis 300 Sekunden nach erfolgreicher Warnung. **Sofort bestrafen** löst beim ersten bestätigten Verstoß einen Punish ohne Vorwarnung aus. Ein eingestellter HQ-Puffer zählt zur Sperrzone. Für einen durchgehenden Verstoß gibt es höchstens einen Punish-Versuch.
5. Mit **Vorschau** Team und Spielstand wechseln. Bei überlappenden Zonen bleibt jede noch aktive Sperre wirksam. Für den Zutritt gilt die strengste aktive Maßnahme. Ein konfiguriertes eigenes HQ bleibt zugänglich.

Die Schraffur zeigt den Bereich außerhalb der Warfare-Sektoren. Auf Khe Sanh sind A4 bis J7 spielbar. Die anderen Karten verwenden je nach Ausrichtung A3 bis J8 oder C1 bis H10. Hindernisse im Gelände und vorübergehend gesperrte Sektoren sind davon unabhängig.

## Spielernachrichten

Unter **Spielernachrichten** kannst du zwei Optionen unabhängig voneinander für alle Karten eines Servers einschalten. Beide sind anfangs ausgeschaltet. Im Testmodus und beim Seeding bleiben die Nachrichten aus.

- **Regeln beim Beitritt erklären** schickt nach der Teamwahl eine private Übersicht mit Spielstand, zugänglichen Sektoren, aktiven Sperren und den Folgen eines Verstoßes. Ein Respawn löst keine neue Begrüßung aus.
- **Spieler informieren, wenn sich ihr Zugang ändert** schickt nur den betroffenen Spielern eine private Nachricht, wenn sich eine Zone, ein Sektor oder ein HQ für ihr Team und ihre Rolle öffnet oder wieder schließt. Auslöser können die Spielzeit, der Spielstand oder das letzte Ziel in Warfare sein. Ein neuer Spielstand allein löst keine Nachricht aus.

Öffnet zum Beispiel auf Carentan der Sektor G–H für die US-Seite bei 3:2 und schließt bei 2:2 wieder, erhält die US-Seite bei beiden Änderungen eine Nachricht. Betritt jemand den gesperrten Bereich, gilt unabhängig von diesem Schalter die gewählte Zutrittsregel.

Der angezeigte HQ-Puffer gehört zur Zutrittsregel. Ist die HQ-Kill-Regel für ein gesperrtes HQ aktiv, erklärt die Nachricht zusätzlich, dass ein tödlicher Schuss von außerhalb ins HQ bestraft wird. Liegt die Opferposition nur im Puffer, greift diese Kill-Regel nicht.

**Texte und Übersetzungen** öffnet die Vorlagen im Sprachsystem. Das Anzeigen erfordert `api.can_view_message_templates`, das Bearbeiten `api.can_edit_message_templates`. Hier lassen sich auch Warnungen, Strafgründe und der Hinweis zum Schießen ins HQ anpassen. Behalte die Platzhalter der jeweiligen Vorlage bei. So fügt das System etwa bei `{score}` den Spielstand aus Sicht des Empfängers und bei `{rules}` die aktuell geltenden Regeln ein. Bei aktiver Sprachzuordnung gelten die Spracheinstellungen des Spielers. Ohne Sprachzuordnung verwendet das Modul die deutschen Ausgangstexte.

## Stufenweise Freigabe

Über **Stufenweise Freigabe** neben der Kartenwahl lässt sich das Spielfeld in fünf Doppelsektoren aufteilen. Bei horizontalen Karten sind das A–B, C–D, E–F, G–H und I–J, bei vertikalen Karten die Reihen 1–2, 3–4, 5–6, 7–8 und 9–10. Die Startseiten und die spielbare Breite kommen aus dem Kartenkatalog. Khe Sanh umfasst die Reihen 4–7.

Bei 2:2 ist der dritte Punkt neutral. In der Grundeinstellung darf jedes Team seine beiden Startsektoren und den mittleren betreten. Auf Carentan ergibt das A–F für US und E–J für GER. Karte und Balken zeigen denselben Zutritt. Grün bedeutet gemeinsam zugänglich, die Teamfarben kennzeichnen exklusiven Zugang. Die Schraffur markiert die für das jeweilige Team gesperrten Sektoren. Die Zeile **Besitz** zeigt unabhängig davon, wer die Punkte hält.

Bei einer Nord-Süd-Achse stehen die beiden Balken rechts neben der Karte. Sie folgen den Reihen von 1–2 oben bis 9–10 unten, auch wenn ein Team im Süden startet. Beim Zoomen und Verschieben bleiben die Abschnitte auf Höhe der Sektoren. Auf West-Ost-Karten verlaufen die Balken waagerecht von A–B bis I–J.

Mit **Simulation** wechselst du den angezeigten Spielstand. Die Auswahl **Frei bei diesen Spielständen** legt dagegen die Regel fest. Markierst du dort bei Stufe 1 zusätzlich 2:2 und wählst **Spielstand oder Zeit**, können beide Teams auf Carentan schon ab Minute 0 nach C–H. E–F bleibt dabei neutral.

1. **Stufe 1** öffnet den vorletzten gegnerischen Sektor. Voreingestellt sind 3:2 und 4:1 oder Minute 10.
2. **Stufe 2** öffnet den gegnerischen HQ-Sektor. Voreingestellt sind 4:1 oder Minute 20. Separate HQ-, Artillerie- und andere Zonen bleiben wirksam.
3. Wähle **Nur Spielstand**, **Nur Zeit**, **Spielstand oder Zeit** oder **Spielstand und Zeit**. Die Auswahl der Spielstände gilt exakt aus Sicht des jeweiligen Teams. Markiere für Stufe 1 auch alle Spielstände der zweiten Stufe. Die zweite Zeit darf gleich oder später sein. Einstellbar sind 1 bis 180 Minuten ab Rundenbeginn. Ohne gesicherten Rundenbeginn pausiert das zeitabhängige Preset.
4. Ändert sich der Spielstand, prüft der Server die Freigabe erneut. Bei **oder** bleibt ein abgelaufener Timer ausreichend. Bei **und** müssen beide Bedingungen weiter zutreffen. Sobald eine Zone wieder gesperrt ist, gilt die gewählte Maßnahme auch für Spieler, die sich bereits darin befinden.
5. Übernimm das Preset nur für die gewählte Karte oder für alle Karten des aktuellen Spiels. Danach im Editor **Speichern**. Die gleichen Optionen erlauben das Entfernen. Die Anwendung ersetzt nur das Sektor-Preset der gewählten Karten und verändert weder andere Zonen noch die Schalter für Modul und Testmodus. Während des Seedings pausiert das Preset.

## Karten und Cap-Punkte

Der Editor verwendet die Hintergründe der Live-Karte. **Cap-Punkte** zeigt alle möglichen Warfare-Ziele der gewählten Karte mit ihrem jeweiligen Radius. **Namen** blendet die Beschriftung ein oder aus. Im Raster zeigt der Mauszeiger über einem Feld die Namen und Radien der dort zentrierten Ziele. Die Anzeige lässt sich auch in der Vorschau umschalten. Sie verändert weder die gespeicherten Zonen noch die laufende Runde.

Die Positionen und Radien in `capture-points.mjs` stammen aus den installierten Steam-Builds 27246443 (HLL) und 27332835 (Vietnam). Die Namen folgen dem Kartenkatalog und den Warfare-Metadaten. Die Koordinaten sind in Metern relativ zur Kartenmitte angegeben. X wächst nach Osten, Y nach Süden. Bei Kartenänderungen müssen die Daten aktualisiert werden.

Auf 27 Karten gibt es je 15 mögliche Ziele. Auf Khe Sanh gibt es acht verschiedene Warfare-Ziele, weil sich die beiden Reihen an beiden Enden jeweils ein Ziel teilen. Die Kreise sind Orientierungshilfen. Sie erzeugen keine Sperrzonen.

Mit **+** und **−** lässt sich die Karte bis auf 400 % vergrößern. Das Handsymbol schaltet auf Verschieben um. Zum Zeichnen das Handsymbol erneut anklicken. Ein Klick auf die Prozentzahl setzt die Ansicht zurück.

## Artillerie und eigene Zonen

Goldene Rauten markieren die 154 Standorte der Artillerie-Spawner auf den 21 HLL-Warfare-Karten im Steam-Build 27246443. Die Zuordnung in `artillery.mjs` folgt der Startseite des Teams. Die Rauten zeigen mögliche Geschützstandorte. Der Editor kann den aktuellen Zustand eines Geschützes nicht abfragen.

Unter **Artillerieschutz** legt die Schaltfläche für das jeweilige Team eine gegnerische Zutrittssperre mit einem Rechteck pro Geschütz an. Die Vorgabe umfasst 25 m pro Seite ab Geschützmitte und schließt kleine Nachtverschiebungen auf Charkow und Stalingrad ein. Auf Juno Beach und Lake Balaton sind es je neun Positionen pro Seite, auf Smolensk fünf und auf den übrigen Karten je drei. Die Schutzflächen lassen sich wie andere Zonen ändern.

Mit **Artillerie einzeichnen** legst du den Bereich selbst fest. In den sieben Vietnam-Warfare-Karten im Build 27332835 fanden sich keine festen Artillerie- oder Mörser-Spawner. Die entsprechenden Spawner sind in Test- und Übungskarten referenziert. In Vietnam wird deshalb manuell gezeichnet.

Für Straßen, Brücken oder andere Flächen wähle **Neue Zone** und markiere Rasterfelder oder Rechtecke auf der Karte. Bereits gespeicherte Zonen und ihre Regeln bleiben erhalten und lassen sich weiter bearbeiten.

Unter **Ausgenommene Rollen** lassen sich für jede Zone die Rollen des jeweiligen Spiels auswählen. Die Ausnahme gilt für den Zutritt und für den Angreifer bei einer HQ-Kill-Regel. Bei einer fehlenden Rolle löst eine Zone mit Ausnahmen keine Strafe aus. Überlappende Zonen werden separat geprüft.

## HQ-Zutritt zum Node-Abbau in HLL Vietnam

Wähle im HQ oder in der Regelvorlage unter **HQ-Zutritt zum Node-Abbau** die Rollen **Sniper** und **Spotter** einzeln aus. Anfangs ist keine der Rollen ausgewählt. Für eine ausgewählte Rolle ersetzt diese Einstellung eine bestehende vollständige Ausnahme. Bei gesperrtem HQ dürfen diese Spieler den HQ-Kern und seinen Puffer betreten. Andere Zonenregeln gelten weiterhin.

Die Spieler erhalten beim Betreten einen Hinweis. Tötet eine ausgewählte Rolle einen Gegner im geschützten HQ-Kern oder schießt sie aus dem HQ oder dessen Puffer auf einen Gegner und tötet ihn, folgt bei bestätigten Positionen sofort eine Strafe. Das gilt auch bei deaktivierter allgemeiner HQ-Kill-Regel. Ein Opfer im Puffer allein löst diese Regel nicht aus. RCON meldet den tatsächlichen Node-Abbau nicht zuverlässig.

Sichere vor einem Wechsel auf eine ältere Version die Geofence-Einstellungen. Versionen vor v0.9.53 kennen das Feld `node_roles` nicht. Stelle vor dem Wechsel die frühere Konfiguration wieder her oder entferne das Feld aus Zonen und Vorlagen.

## Dynamische HQ-Freigabe in Warfare

**Dynamischer HQ-Schutz** ersetzt die manuellen Freigaben eines HQs. Führt das angreifende Team 4:1, öffnet das HQ am letzten gegnerischen Ziel. Die anderen dynamisch geschützten HQs bleiben gesperrt. Bei 3:2 schließt das HQ wieder. Bei **Verwarnen, dann bestrafen** beginnt die Rückkehrfrist nach einer neuen Warnung. Beim Aktivieren werden mindestens 60 Sekunden vorgeschlagen. Bei **Sofort bestrafen** entfällt diese Frist. Artillerieschutz und eigene Zonen gelten unabhängig davon weiter.

Die Zuordnung in `warfare_objectives.py` verwendet den nächstgelegenen ursprünglichen HQ-Standort. Der Server verwendet eindeutig zuordenbare Zielnamen aus dem für die Runde gespeicherten Layout. Reine Nummern und die Liste der auswählbaren Ziele reichen dafür nicht aus. Auf Khe Sanh gibt es nur ein äußeres Ziel pro Seite.

Ist das letzte Ziel unbekannt oder keinem HQ eindeutig zugeordnet, bleiben auch bei 4:1 und 1:4 alle dynamisch geschützten HQs gesperrt. Die eingestellten Puffer, Rollenausnahmen und HQ-Kill-Regeln gelten weiter. Unter **Vorschau** lässt sich ein Ziel lokal simulieren. Bestätige es nur, wenn du das tatsächliche Ziel kennst. Die Bestätigung gilt sofort für die aktuelle Runde, ändert kein Ziel im Spiel und verfällt beim Rundenwechsel.

## Vorschau und Vorlagen

Über **Regelvorlagen** neben der Kartenwahl führt der Editor in drei Schritten durch die Einrichtung.

1. Wähle eine Vorlage. **Public** warnt mit dynamischem HQ-Schutz und 25 m Puffer. **Competitive** protokolliert ohne Puffer und öffnet bei 4:1. **Community-Event** warnt mit 50 m Puffer für die ersten 15 Minuten. **Dauerhafter HQ-Schutz** sperrt die gegnerischen HQs für die ganze Runde. **Artillerieschutz** verwendet in HLL die Geschützstandorte beider Teams. In Vietnam zeichnest du den Bereich selbst ein.
2. Prüfe die farbigen Flächen aus Sicht beider Teams und passe die Regeln an. **Klassische Frontlinie** öffnet nach Spielstand, **Zeitgesteuerte Frontlinie** nach Minuten. Bei **Anti-Steamroll** müssen beide Bedingungen zutreffen. Bei **Stufenweise Freigabe** genügt eine der beiden. Die genannten Werte sind einstellbare Vorgaben.
3. Übernimm die Regeln für diese Karte oder alle Karten des Spiels. Dein Zeichenwerkzeug bleibt aktiv. Vorlagennamen, Flächen und Sektorbalken bleiben sichtbar. Mit **Vorschau öffnen** kannst du die Regeln simulieren. Erst **Entwurf speichern** schreibt die Regeln auf den Server. Modul und Testmodus bleiben unverändert.

HQ-Vorlagen aktualisieren nach Bestätigung auch vorhandene HQ-Regeln. Standorte und Rollenausnahmen bleiben erhalten. **Angreifer bei HQ-Kill bestrafen** zeigt die Anzahl der geschützten HQs in deiner Auswahl an. Ein Strich im Kästchen bedeutet, dass nur ein Teil geschützt ist. Ohne Änderung bleiben diese Einzelregeln erhalten. Setze oder entferne das Häkchen, um die Regel für alle ausgewählten HQs einheitlich festzulegen. **Nur fehlende Zonen ergänzen** lässt bestehende Regeln unberührt.

Puffer gelten ausschließlich für HQ-Rechtecke. Auch ein Rasterfeld, das du einem HQ hinzufügst, endet an der Feldgrenze. Die HQ-Kill-Prüfung berücksichtigt keinen Puffer.

Mit **Als Vorlage sichern** speicherst du Zonen und Sektoren der aktuellen Karte unter einem Namen. Bis zu 32 Vorlagen je Server sind möglich. Eine eigene Vorlage ersetzt nach Bestätigung das gesamte Layout der gewählten Karten. Standardstandorte für HQs und Geschütze folgen dabei der Zielkarte. Eigene Zeichnungen und verschobene Standorte bleiben an die Ursprungskarte gebunden. Das Löschen einer Vorlage lässt angewendete Regeln bestehen.

**Vorschau** simuliert Spielstand, Rolle, Spielminute und letztes Ziel. Bei ungespeicherten Änderungen kannst du **Entwurf mit Live-Positionen prüfen** einschalten. Dazu brauchst du das Recht `api.can_view_live_map` und eine laufende Kartenerfassung. Rote Punkte zeigen mögliche Verstöße nach dem Entwurf. Die endgültige Prüfung berücksichtigt zusätzlich Bewegung, Fristen und den gespeicherten Serverzustand.

**Live-Karte öffnen** führt zur laufenden Runde. Die Karte zeigt die gespeicherten Regeln für das ausgewählte Team und bietet die Tagesstatistik für Zoneneintritte und HQ-Kills an. Die Statistik umfasst alle Runden dieser Karte seit Mitternacht UTC. Bei einer abweichenden Karte, Runde oder einem abweichenden Spielstand bleibt die Zonenansicht aus, bis die Daten wieder zusammenpassen.

Die Ansicht **Spielfeld** zeigt den spielbaren Bereich mit einem schmalen Rand. **Gesamtkarte** zeigt auch das Gelände außerhalb der Spielgrenzen. Beide Ansichten verwenden dieselben Koordinaten. Beim Wechsel setzt sich der Zoom zurück.

Die Leisten für Sektoren und Spielerzahlen liegen außerhalb des Kartenbilds. Bei West–Ost-Karten stehen sie oben und unten, bei Nord–Süd-Karten links und rechts. Beide Leisten folgen dem Kartenausschnitt beim Zoomen und Verschieben.

Mit aktiver Sektorregel und eingeblendeten **Zonen** zeigen die Farben den Zutritt wie in der Geofence-Vorschau. Grün bedeutet, dass beide Teams den Sektor betreten dürfen. Die Schraffur im Spielfeld zeigt die Sperre für das ausgewählte Team. Den aktuellen Sektorbesitz in Warfare siehst du bei den **Cap-Punkten** und bei ausgeblendeten oder fehlenden Sektorregeln auch an der Sektorleiste.

Die helle Linie markiert die Spielfeldgrenze, der schraffierte Außenbereich ist unbespielbar. **Sektorgrenzen**, **Raster** und **Cap-Namen** lassen sich unabhängig einblenden. Die Namen stehen standardmäßig in der Liste der Cap-Punkte. Auf der Karte erkennst du bekannte Ziele an einem fein schraffierten Ring.

Kreis und Raute bei den Spielerzahlen entsprechen den Teams in der Spielstandsanzeige. Gezählt werden alle Spieler mit einer Position im jeweiligen Sektor, die zu den aktuellen Filtern passen. Auch beim Zoomen beziehen sich die Zahlen auf den gesamten Sektor. Sie sagen nichts über den Fortschritt einer Einnahme aus. Wenn du die Ebene **Spieler** ausblendest, verschwinden auch die Zahlen.

In Warfare zeigt die Liste der Cap-Punkte die Sektoren in der Reihenfolge der Karte. Wähle eine Zeile, um zum bekannten Punkt oder zum ganzen Sektor zu springen. Ein einzelner Standort ist eindeutig. Ein vorgegebenes Rundenlayout wird nur verwendet, wenn alle fünf Namen genau einem Punkt pro Sektor entsprechen. Bestätigte äußere Ziele haben Vorrang. Unbekannte Punkte bleiben offen. **Mögliche Caps** zeigt ihre Kandidaten gestrichelt an. Aus dem Spielstand ergibt sich der Sektorbesitz. Ob ein Team gerade einen Punkt einnimmt, lässt sich daraus nicht ablesen.

Die **Verstoß-Heatmap** zeigt je Rasterfeld die erkannten Eintritte des laufenden UTC-Tags einschließlich Testmodus. Mit **HQ-Kills anzeigen** wechselt sie zu erkannten geschützten HQ-Kills am Ort des Opfers. Die Statistik speichert nur Zähler je Server, Karte, Tag und Feld in Redis. Die Zähler verfallen 24 Stunden nach dem letzten Eintrag. Es findet keine rückwirkende Auswertung früherer Runden statt.

## HQ-Schutz

**Alle HQs anlegen** ergänzt die fehlenden Standorte beider Seiten. Einzelne HQs lassen sich gezielt hinzufügen. Der Vorschlag umfasst 100 × 100 m um den Startpunkt, zugeschnitten auf das Spielfeld. Der Puffer vergrößert jede Seite standardmäßig um 25 m und ist zwischen 0 und 100 m einstellbar. Mit **HQ versetzen** und einem Klick auf die Karte lässt sich die Mitte neu setzen.

Für die sieben Vietnam-Karten stammen die Startpunkte aus den vorhandenen Kartendaten. Für alle 21 HLL-Karten enthält `hll-spawns.mjs` die Positionen der `BaseLineSectorSpawn`-Objekte im Steam-Build 27246443. Die Zuordnung folgt dem Team und der aufsteigenden Gruppe innerhalb des Teams. Die Koordinaten beziehen sich auf den Mittelpunkt des jeweiligen HQs. Einzelne Spieler können in dessen Umgebung erscheinen.

Auf Hürtgen Forest liegt das erste US-HQ nachts rund 43 m weiter südlich. Der Schalter **Tag / Nacht** wechselt die Ansicht. Bei einer aus den Spieldaten angelegten HQ-Fläche verwendet der Server für die Zutrittsregel und die Kill-Prüfung automatisch die passende Position. Spielstände und Puffer bleiben gleich.

Bereits gespeicherte Flächen bleiben unverändert. **Originalposition wiederherstellen** ersetzt die gezeichnete Fläche des ausgewählten HQs durch die Standardfläche aus den Spieldaten und behält alle Regeln und den Puffer bei. Bei Hürtgen Forest stellt die Aktion beide Varianten wieder her.

**Angreifer bei HQ-Kill bestrafen** ist pro HQ separat zuschaltbar und unabhängig von der Zutrittsmaßnahme. Die Regel gilt für gegnerische Kills im geschlossenen HQ-Kern, auch aus der Entfernung. Sie gilt weder für den Puffer noch für Teamkills. Das Modul kann den Zutritt und Schüsse technisch nicht blockieren.

Das Kill-Log enthält keine genaue Opferposition. Der Automod prüft die letzte erfasste Position bis zu drei Sekunden vor dem Ereignis mit fünf Metern Abstand zur Kernkante. Er verlangt passende Spieler-IDs, stabile Teams, einen bestätigten Anstieg des Todeszählers und einen unveränderten Spielstand. Fehlende oder widersprüchliche Daten können dazu führen, dass ein Kill ungeahndet bleibt. Die Zuordnung ist eine Näherung. Die bestehende Automod-Sicherung verhindert die erneute Verarbeitung desselben bestätigten Ereignisses.

Im lokalen Demo-Modus bleiben gespeicherte Entwürfe im jeweiligen Browser-Tab. Die Demo sendet keine Spieleraktionen.
