# Unbekannte Vietnam-Runden prüfen

Die Aktualisierung ändert keine archivierten Runden automatisch. Im Supervisor des betroffenen HLL-Vietnam-Servers lässt sich der Verlauf mit `python -m rcon.repair_hllv_history` zunächst lesend prüfen. Der Befehl verwendet die konfigurierte Servernummer, PostgreSQL und die Redis-Liste dieser Instanz.

## Sicherung und Probelauf

Nutze für die Sicherung einen neuen Dateinamen in einem geschützten Verzeichnis. Die Datei enthält Rundenmetadaten, die betroffenen Cache-Einträge und Prüfsummen der Spielerstatistiken. Sie kann personenbezogene Daten enthalten. Bewahre sie außerhalb des Containers geschützt auf.

```sh
python -m rcon.repair_hllv_history --backup /tmp/rounds.json
```

Prüfe die Liste mit IDs, Karten und Zeiten. Kopiere die Datei vor der Anwendung aus dem Container. Setze `SHA` auf die ausgegebene SHA-256-Prüfsumme der geprüften Sicherung.

```sh
python -m rcon.repair_hllv_history --backup /tmp/rounds.json --rehearse "$SHA"
python -m rcon.repair_hllv_history --backup /tmp/rounds.json --apply "$SHA"
python -m rcon.repair_hllv_history --backup /tmp/rounds.json --verify "$SHA"
```

Der Probelauf rollt die SQL-Änderungen zurück und lässt Redis unverändert. Die Anwendung prüft die Belege erneut. Nur abgeschlossene Einträge mit dem Kartennamen `unknown` und einer eindeutigen Startmeldung kommen infrage. Eine passende Endmeldung mit identischem Ergebnis kann die Endzeit korrigieren. Beginnt stattdessen genau zum gespeicherten Ende die nächste Runde, bleibt die Endzeit erhalten. Eine fehlende Offensive-Spielzeit wird nur ergänzt, wenn mehrere zeitnahe Runden die Standarddauer bestätigen. Bei widersprüchlichen Daten bleibt der Eintrag unverändert.

Der Befehl ersetzt ausschließlich unveränderte Cache-Einträge hinter der aktuellen Runde. Er legt keine verdrängten Runden neu an. Bei einer Abweichung die Ursache prüfen und bei Bedarf eine neue Vorschau erstellen. Solange die geprüften Zeilen und Cache-Einträge dem neuen Stand entsprechen, macht `python -m rcon.repair_hllv_history --backup /tmp/rounds.json --rollback "$SHA"` die Änderung rückgängig. Bei Verbindungsverlust während der Übernahme zuerst beide Speicher mit der Sicherung vergleichen.
