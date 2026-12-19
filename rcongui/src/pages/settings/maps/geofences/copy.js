import i18n from "@/i18n";

const copy = {
  de: {
    discardEmpty:
      "Die Zone „{{name}}“ hat noch keine Fläche. Leere Zone verwerfen und Regelvorlagen öffnen?",
    completeZones:
      "Alle Standorte sind bereits angelegt. Schalte „Nur fehlende Zonen ergänzen“ aus, um bestehende Regeln anzupassen.",
    eventHint:
      "Beide Teams dürfen die gegnerischen HQs ab der gewählten Spielminute betreten.",
    mandatoryScore:
      "Wähle mindestens einen Spielstand oder nutze den dauerhaften HQ-Schutz.",
    settingsBelow: "Zu den Einstellungen ↓",
    goPreview: "Zur Kartenvorschau ↑",
    saveDraft: "Entwurf speichern",
    bufferHint:
      "Nur HQ-Rechtecke haben einen Puffer. Rasterfelder enden an der eingezeichneten Linie.",
    pickStep: "1 von 3 · Vorlage wählen",
    reviewStep: "2 von 3 · Regeln prüfen",
    finishStep: "3 von 3 · Entwurf speichern",
    guideStart:
      "Wähle eine Regelvorlage und prüfe sie auf der Karte. Du kannst auch direkt eigene Zonen zeichnen.",
    guideReview:
      "Prüfe die markierten Bereiche. Speichern übernimmt den Entwurf für den Server.",
    guideOff:
      "Das Modul ist aus. Für einen Probelauf aktiviere es im Testmodus und speichere die Einstellungen.",
    prepareTest: "Testlauf vorbereiten",
    guideDry: "Testmodus aktiv. Verstöße werden nur protokolliert.",
    guideLive: "Modul aktiv. Gespeicherte Regeln wirken im laufenden Spiel.",
    guideEdit: "Regeln anpassen",
    guidePreview: "Vorschau öffnen",
    guideSaved: "Gespeichert",
    chooseGoal: "Was möchtest du regeln?",
    chooseHint:
      "Wähle eine Vorlage, um sie vor der Übernahme auf der Karte zu testen. Du kannst Sektoren, HQs und Artillerie kombinieren.",
    frontline: {
      or: "Stufenweise Freigabe",
      score: "Klassische Frontlinie",
      time: "Zeitgesteuerte Frontlinie",
      and: "Anti-Steamroll",
    },
    orDesc: "Ein passender Spielstand oder die Spielminute reicht aus.",
    timeDesc: "Beide Teams rücken nach 10 und 20 Minuten vor.",
    scoreDesc: "Bei 3:2 öffnet der nächste Sektor, bei 4:1 der letzte.",
    andDesc: "Der Spielstand muss stimmen und die Mindestzeit abgelaufen sein.",
    permanent: "Dauerhafter HQ-Schutz",
    permanentDesc:
      "Sperrt die gegnerischen HQs mit Puffer während der gesamten Runde.",
    guns: "Artillerieschutz",
    gunsDesc: "Schützt die Geschütze beider Teams mit 25 m Abstand je Seite.",
    drawGuns: "Artillerie einzeichnen",
    updatedZones: "{{added}} neu · {{updated}} geändert",
    remain:
      "Andere Zonen, Sektoren, HQ-Positionen und Rollenausnahmen bleiben erhalten.",
    killScope: "HQ-Kill-Schutz für {{active}} von {{total}} ausgewählten HQs",
    resetKills: "Bisherige HQ-Kill-Regeln wiederherstellen",
    onlyMissing: "Nur fehlende Zonen ergänzen",
    overwriteRules:
      "Regeln von {{total}} bestehenden Zonen im Entwurf anpassen?",
    identical:
      "Diese Einstellungen sind bereits übernommen. Du kannst die Werte anpassen oder eine andere Vorlage wählen.",
    ownPresets: "Eigene Vorlagen",
    createTemplate: "Als Vorlage sichern",
    templateHint:
      "Sichere die Zonen und Sektoren dieser Karte unter einem eigenen Namen. Das Modul und der Testmodus bleiben unverändert.",
    templateName: "Vorlagenname",
    templateError: "Wähle einen eindeutigen Namen mit bis zu 50 Zeichen.",
    needRules:
      "Übernimm zuerst eine Vorlage oder zeichne eine Zone, um die Kombination zu sichern.",
    templateLimit: "Bis zu 32 eigene Vorlagen pro Server.",
    templateDelete: "Vorlage löschen",
    deleteConfirm:
      "„{{name}}“ aus den Vorlagen löschen? Bereits angewendete Regeln bleiben bestehen.",
    templateOriginal:
      "Kartenspezifische Flächen lassen sich auf {{name}} wiederherstellen.",
    templateReplace:
      "Diese Vorlage ersetzt alle Zonen und Sektorregeln auf den gewählten Karten im Entwurf.",
    templateConfirm:
      "Alle Zonen und Sektorregeln auf {{total}} Karte(n) im Entwurf ersetzen?",
    currentRules: "Auf dieser Karte",
    delay: "Freigabe ab Minute",
    autoFit: "HQs und Geschütze werden an die jeweilige Karte angepasst.",
    sectorTitle: "Stufenweise Freigabe",
    sectorShort: "Sektoren",
    sectorMode: "Freigabe nach",
    sectorModes: {
      or: "Spielstand oder Zeit",
      and: "Spielstand und Zeit",
      score: "Nur Spielstand",
      time: "Nur Zeit",
    },
    sectorNear: "Vorletzter gegnerischer Sektor",
    sectorFar: "Gegnerischer HQ-Sektor",
    sectorOwn:
      "Die eigenen Punkte stehen links. Wähle alle Spielstände, bei denen die Stufe offen sein soll. Die Regeln gelten spiegelbildlich für beide Teams.",
    sectorTimeOrder: "Stufe 2 darf frühestens mit Stufe 1 öffnen.",
    sectorNeedScore: "Wähle mindestens einen Spielstand je Stufe.",
    sectorScoreOrder: "Wähle die Spielstände von Stufe 2 auch in Stufe 1 aus.",
    sectorAccess: "Sektorzugang",
    sectorControl: "Besitz",
    sectorOnlyTeam: "Nur {{team}}",
    sectorBoth: "Beide",
    sectorEarly:
      "2:2 ist als Freigabe für Stufe {{stage}} ausgewählt. Dadurch öffnet sie für beide Teams schon zum Rundenstart.",
    westEast: "West → Ost",
    northSouth: "Nord → Süd",
    sharedSector: "Für beide Teams offen · {{range}}",
    sectorSim: "Simulation · {{a}} gegen {{b}}",
    neutral: "Neutral",
    sectorHint:
      "Grün zeigt die gemeinsamen Sektoren. HQ-Schutz und eigene Zonen gelten zusätzlich. Während des Seedings pausiert das Preset.",
    sectorAll: "Alle {{total}} Karten dieses Spiels",
    sectorDraft:
      "Die Übernahme ändert nur den Entwurf. Speichern und Aktivieren erfolgen im Editor.",
    sectorRemove: "Entfernen ({{total}})",
    sectorConfirmRemove:
      "Stufenweise Freigabe auf {{total}} Karte(n) aus dem Entwurf entfernen? Andere Zonen bleiben erhalten.",
    sectorConfirmAll:
      "Dabei werden {{total}} bestehende Sektor-Presets im Entwurf ersetzt. Andere Zonen bleiben erhalten. Fortfahren?",
    sectorApply: "Für diese Karte übernehmen",
    sectorApplyAll: "Für alle {{total}} Karten übernehmen",
    cancelPreset: "Abbrechen",
    sectorOnly:
      "Die Sektoren werden über das Preset gesteuert. Weitere Zonen sind optional.",
    sectorSummary: "Sektoren · {{mode}}",
    legend: "Legende",
    capLegend: "Cap-Punkt",
    killHeat: "HQ-Kills anzeigen",
    killHeatHint:
      "Heute (UTC) · {{count}} erkannte HQ-Kills nach Opferposition, inklusive Testmodus.",
    nightGuns:
      "Die Artillerie steht nachts leicht versetzt. Der Schutzbereich umfasst beide Varianten.",
    gunHint:
      "Goldene Rauten markieren die Geschützstandorte. Pro Team werden 25 m je Seite um jedes Geschütz vorausgewählt.",
    noGuns:
      "Keine festen Geschützstandorte für Vietnam-Warfare in den Spieldaten gefunden.",
    special: "Schutzbereiche",
    artillery: "Artillerie",
    drawHint: "Geschützten Bereich einzeichnen und das gesperrte Team wählen.",
    presets: "Regelvorlagen",
    public: "Public",
    competitive: "Competitive",
    event: "Community-Event",
    publicDesc: "Dynamischer HQ-Schutz mit 25 m Puffer und Warnung.",
    competitiveDesc:
      "HQs ohne Puffer. Eintritte nur protokollieren, bei 4:1 freigeben.",
    eventDesc: "HQs mit 50 m Puffer und Warnung für die ersten 15 Minuten.",
    roles: "Ausgenommene Rollen",
    role: "Rolle",
    regular: "Ohne Ausnahme",
    timed: "Nach Zeit freigeben",
    minute: "Spielminute",
    minuteError: "Gib eine ganze Spielminute von 1 bis 180 ein.",
    timeHint:
      "Ab dieser Minute oder bei einem gewählten Spielstand ist der Bereich frei.",
    dynamicHQ: "Dynamischer HQ-Schutz",
    dynamicHint:
      "In Warfare öffnet bei 4:1 nur das HQ am eindeutig bekannten letzten Ziel. Bei unbekanntem Ziel und in anderen Modi bleibt der Schutz bestehen.",
    replaceRelease:
      "Die bisherigen Zeit- und Spielstandfreigaben durch dynamischen HQ-Schutz ersetzen?",
    outer: "Letztes Ziel · Simulation",
    roundPoint: "Letztes Ziel dieser Warfare-Runde",
    actual: "Aktuelles Ziel für {{team}} · {{point}}",
    unknownTarget: "Unbekannt · HQ-Schutz bleibt aktiv",
    unknownPoint:
      "Das letzte Ziel ist unbekannt. Alle dynamisch geschützten HQs bleiben gesperrt. Bestätige das Ziel nur, wenn du es für diese Runde sicher kennst.",
    usePoint: "{{point}} für diese Runde bestätigen",
    confirmPoint:
      "{{point}} sofort für die HQ-Prüfung dieser Runde übernehmen? Die Spielkarte bleibt unverändert.",
    pointSaved: "Rundenziel bestätigt.",
    roundFailed: "Rundendaten nicht verfügbar. Bitte erneut prüfen.",
    draftPreview: "Entwurf mit Live-Positionen prüfen",
    openLiveMap: "Live-Karte öffnen",
    currentMap: "Laufende Karte",
    goToMap: "Zur laufenden Karte · {{map}}",
    heat: "Verstoß-Heatmap",
    demo: "Simulierte Daten",
    needPermission:
      "Für Spielerpositionen ist die Berechtigung der Live-Karte erforderlich.",
    loading: "Lade Rundendaten …",
    noLive:
      "Keine aktuellen Positionsdaten für diese Karte und Runde verfügbar.",
    collectorOff:
      "Die Positionserfassung ist deaktiviert. Aktiviere sie in den Einstellungen der Live-Karte.",
    otherMap:
      "Auf dem Server läuft {{map}}. Wähle diese Karte für die Live-Vorschau.",
    waitingRound:
      "Die aktuelle Runde konnte noch nicht bestätigt werden. Die Vorschau aktualisiert sich automatisch.",
    noScore:
      "{{total}} Spieler sichtbar. Ohne gültigen Spielstand pausiert die Zonenprüfung.",
    fixedProtection:
      "Dynamisch geschützte HQs bleiben in diesem Modus auch bei 4:1 gesperrt. Nur Warfare ordnet das letzte Ziel einem HQ zu.",
    smallMode:
      "Kleine Karte mit zwei HQs je Team. Es gelten die Regeln von HQ 1 und 2 an den hiesigen Spawns. Die fünf Sektorstufen entfallen.",
    noSmallHqs:
      "Für diese kleine Karte fehlen bestätigte HQs. Es gelten nur selbst eingezeichnete Zonen.",
    noData: "Unbekannt",
    seen: "{{total}} Spieler · {{hits}} in Sperrzonen",
    paused: "Seeding aktiv. Die Prüfung pausiert.",
    liveHintMap:
      "Rot markiert mögliche Eintritte des gewählten Teams nach deinem Entwurf. Die Vorschau löst keine Aktionen aus.",
    heatHint:
      "Heute (UTC) · {{count}} erfasste Zoneneintritte einschließlich Testmodus.",
    pan: "Karte verschieben",
    in: "Vergrößern",
    out: "Verkleinern",
    resetZoom: "Zoom zurücksetzen",
    hqs: "HQ-Schutz",
    owner: "Eigenes HQ",
    day: "Tag",
    night: "Nacht",
    nightSpawn:
      "US-HQ 1 liegt nachts rund 43 m weiter südlich. Der Server wählt die Position automatisch.",
    restoreHQ: "Originalposition wiederherstellen",
    confirmRestore:
      "Diese HQ-Fläche durch die Originalposition aus den Spieldaten ersetzen? Puffer und Regeln bleiben erhalten.",
    buffer: "Puffer je Seite · {{meters}} m",
    protectKills: "Angreifer bei HQ-Kill bestrafen",
    nodeAccess: "HQ-Zutritt zum Node-Abbau",
    nodeOnly: "Nur Node-Abbau",
    sniper: "Sniper",
    spotter: "Spotter",
    nodeHint: "Ausgewählte Rollen dürfen das gesperrte HQ und den Puffer betreten. Kills im HQ oder aus dem HQ oder Puffer heraus werden unabhängig vom Schalter oben sofort bestraft. Der tatsächliche Abbau lässt sich nicht prüfen. Andere Zonenregeln gelten weiterhin.",
    nodeException: "Die Auswahl ersetzt für diese Rolle eine bestehende vollständige Ausnahme.",
    killHint:
      "Die gewählte Zutrittsregel gilt auch im Puffer. Für einen HQ-Kill muss das Opfer kurz vor dem Kill im gesperrten HQ-Kern erfasst worden sein. Das gilt auch bei Schüssen von außerhalb.",
    addAll: "Alle HQs anlegen",
    reposition: "HQ versetzen",
    moveHint:
      "Neue HQ-Mitte anklicken. Die bisherige Fläche wird durch ein Quadrat von 100 × 100 m ersetzt.",
    hqAuto:
      "HQ auswählen, um eine anpassbare Fläche um den Startpunkt zu setzen. Das eigene Team hat immer Zugang.",
    hqTarget:
      "Nur für {{team}} gesperrt. Die Freigabe richtet sich nach deren Spielstand.",
    title: "Geofences",
    subtitle:
      "Sperrzonen für alle Spielmodi festlegen. Während des Seedings pausiert das Modul.",
    save: "Speichern",
    saved: "Geofences gespeichert",
    failed: "Speichern fehlgeschlagen. Dein Entwurf bleibt erhalten.",
    dirty: "Ungespeichert",
    discard: "Verwerfen",
    confirm: "Alle ungespeicherten Änderungen verwerfen?",
    enabled: "Modul aktiv",
    dry: "Testmodus",
    messages: "Spielernachrichten",
    messageTemplates: "Texte und Übersetzungen",
    notifyJoin: "Regeln beim Beitritt erklären",
    notifyJoinHint:
      "Nach der Teamwahl erhält jeder Spieler seine Zonenregeln als private Nachricht. Beim Respawn wird sie nicht wiederholt.",
    notifyChange: "Spieler informieren, wenn sich ihr Zugang ändert",
    notifyChangeHint:
      "Nur betroffene Spieler erhalten eine private Nachricht, wenn sich eine Zone, ein Sektor oder ein HQ für sie öffnet oder wieder schließt. Auslöser können Spielzeit, Spielstand oder das letzte Ziel sein.",
    notifyChangeExample:
      "Öffnet ein Sektor bei 3:2 und schließt bei 2:2, gibt es je eine Meldung. Verwarnungen bei Zutritt regelst du separat.",
    messageHint:
      "Gilt für alle Karten dieses Servers. Im Testmodus und beim Seeding werden keine Nachrichten gesendet.",
    dryHint: "Nur protokollieren",
    liveHint: "Spieleraktionen aktiv",
    confirmLive:
      "Mit diesen Regeln können Spieler im laufenden Spiel Nachrichten, Verwarnungen oder Strafen erhalten. Änderungen übernehmen?",
    map: "Karte",
    zone: "Zone",
    zones: "Zonen",
    new: "Neue Zone",
    start:
      "Erstelle eine Zone und markiere den gesperrten Bereich auf der Karte.",
    duplicate: "Duplizieren",
    mirror: "Für Gegenseite spiegeln",
    mirrorHint:
      "Kopiert die Fläche gespiegelt entlang der Spielrichtung und tauscht die Teamzuordnung. Prüfe die HQ-Lage.",
    remove: "Zone löschen",
    confirmRemove: "Zone „{{name}}“ löschen?",
    name: "Zonenname",
    nameError: "Jede Zone braucht einen eindeutigen Namen.",
    team: "Gesperrt für",
    both: "Beide Teams",
    west: "Westen",
    east: "Osten",
    north: "Norden",
    south: "Süden",
    scores: "Frei bei diesen Spielständen",
    relative: "Die Punkte des gesperrten Teams stehen links.",
    always: "Dauerhaft gesperrt",
    free: "Frei",
    blocked: "Gesperrt",
    exempt: "Anderes Team",
    action: "Bei Zutritt",
    observe: "Nur protokollieren",
    warn: "Verwarnen",
    punish: "Verwarnen, dann bestrafen",
    immediate: "Sofort bestrafen",
    immediateHint:
      "Im Livebetrieb folgt die Strafe beim ersten bestätigten Verstoß ohne Warnung oder Rückkehrfrist. Das gilt auch, wenn die Zone wieder gesperrt wird.",
    immediateBuffer: "Der HQ-Puffer von {{meters}} m zählt zur Sperrzone.",
    grace: "Rückkehrfrist (Sekunden)",
    graceError: "Die Rückkehrfrist muss 10 bis 300 ganze Sekunden betragen.",
    empty: "Markiere mindestens ein Feld oder ein Rechteck pro Zone.",
    grid: "Raster",
    caps: "Cap-Punkte ({{total}})",
    capNames: "Namen",
    rect: "Rechteck",
    undo: "Letztes Rechteck entfernen",
    clear: "Fläche leeren",
    edit: "Bearbeiten",
    preview: "Vorschau",
    pov: "Sicht",
    score: "Spielstand · eigene Punkte zuerst",
    count: "Felder {{cells}} · Rechtecke {{rects}}",
    gridHint: "Klicken oder ziehen, um Felder zu markieren oder zu entfernen.",
    rectHint: "Rechteck direkt auf der Karte aufziehen, z. B. um ein HQ.",
    missing: "Kartenbild nicht verfügbar",
    active: "Ausgewählte Zone",
    outside: "Außerhalb des Spielfelds",
    other: "Weitere Zonen",
    previewHint: "Bei Überschneidungen gilt jede verbleibende Sperre.",
    zoneLimit: "Maximal 32 Zonen pro Karte",
    rectLimit: "Maximal 32 Rechtecke pro Zone",
    unconfigured: "Keine Zonen auf dieser Karte",
  },
  en: {
    discardEmpty:
      "“{{name}}” has no area yet. Discard this empty zone and open rule presets?",
    completeZones:
      "All locations are already configured. Turn off “Only add missing zones” to edit the existing rules.",
    eventHint: "Both teams can enter enemy HQs from the selected minute.",
    mandatoryScore:
      "Select at least one score or choose permanent HQ protection.",
    settingsBelow: "Go to settings ↓",
    goPreview: "Back to map preview ↑",
    saveDraft: "Save draft",
    bufferHint:
      "Only HQ rectangles have a buffer. Grid cells end at the drawn line.",
    pickStep: "1 of 3 · Choose a preset",
    reviewStep: "2 of 3 · Review rules",
    finishStep: "3 of 3 · Save draft",
    guideStart:
      "Choose a preset and check it on the map. You can also draw your own zones.",
    guideReview:
      "Check the highlighted areas. Saving applies the draft to the server.",
    guideOff:
      "The module is off. To test, enable the module with dry run on and save.",
    prepareTest: "Prepare dry run",
    guideDry: "Dry run is on. Violations are logged only.",
    guideLive: "Module enabled. Saved rules apply to the live game.",
    guideEdit: "Edit rules",
    guidePreview: "Open preview",
    guideSaved: "Saved",
    chooseGoal: "What would you like to control?",
    chooseHint:
      "Choose a preset to try it on the map before applying. You can combine sectors, HQs and artillery.",
    frontline: {
      or: "Staged sector access",
      score: "Classic frontline",
      time: "Timed frontline",
      and: "Anti-steamroll",
    },
    orDesc: "Either the score or the time unlocks each stage.",
    timeDesc: "Both teams advance after 10 and 20 minutes.",
    scoreDesc: "At 3:2 the next sector opens, at 4:1 the last one.",
    andDesc: "Both the score and minimum time must be met.",
    permanent: "Permanent HQ protection",
    permanentDesc: "Keep enemy HQs and their buffer restricted all round.",
    guns: "Artillery protection",
    gunsDesc: "Protect both teams’ guns with 25 m on each side.",
    drawGuns: "Draw artillery area",
    updatedZones: "{{added}} new · {{updated}} changed",
    remain:
      "Other zones, sectors, HQ locations and role exceptions are preserved.",
    killScope: "Kill protection for {{active}} of {{total}} selected HQs",
    resetKills: "Restore previous HQ kill rules",
    onlyMissing: "Only add missing zones",
    overwriteRules: "Update rules for {{total}} existing zones in the draft?",
    identical:
      "These settings are already applied. Adjust them or choose another preset.",
    ownPresets: "Custom presets",
    createTemplate: "Save as preset",
    templateHint:
      "Save the zones and sectors of this map under a new name. Module and dry run settings are unchanged.",
    templateName: "Preset name",
    templateError: "Choose a unique name up to 50 characters long.",
    needRules: "Apply a preset or draw a zone first to save your layout.",
    templateLimit: "Up to 32 custom presets per server.",
    templateDelete: "Delete preset",
    deleteConfirm: "Delete “{{name}}” from presets? Applied rules are kept.",
    templateOriginal: "Map-specific areas can be restored on {{name}}.",
    templateReplace:
      "This preset replaces all zones and sector rules on the selected maps in the draft.",
    templateConfirm:
      "Replace all zones and sector rules on {{total}} map(s) in the draft?",
    currentRules: "On this map",
    delay: "Open from minute",
    autoFit: "HQs and guns follow each map’s own locations.",
    sectorTitle: "Staged sector access",
    sectorShort: "Sectors",
    sectorMode: "Unlock by",
    sectorModes: {
      or: "Score or time",
      and: "Score and time",
      score: "Score only",
      time: "Time only",
    },
    sectorNear: "Second-to-last enemy sector",
    sectorFar: "Enemy HQ sector",
    sectorOwn:
      "Your score comes first. Select every score that opens the stage. Both teams follow the same rules from their side.",
    sectorTimeOrder: "Stage 2 cannot open before stage 1.",
    sectorNeedScore: "Select at least one score per stage.",
    sectorScoreOrder: "Select all stage 2 scores in stage 1 as well.",
    sectorAccess: "Sector access",
    sectorControl: "Control",
    sectorOnlyTeam: "{{team}} only",
    sectorBoth: "Both",
    sectorEarly:
      "2:2 is selected as an unlock score for stage {{stage}}. Both teams gain access at round start.",
    westEast: "West → East",
    northSouth: "North → South",
    sharedSector: "Open to both teams · {{range}}",
    sectorSim: "Simulation · {{a}} vs {{b}}",
    neutral: "Neutral",
    sectorHint:
      "Green shows shared sectors. HQ protection and custom zones still apply. The preset pauses during seeding.",
    sectorAll: "All {{total}} maps for this game",
    sectorDraft: "Apply to the draft, then save and enable in the editor.",
    sectorRemove: "Remove ({{total}})",
    sectorConfirmRemove:
      "Remove staged access from {{total}} map(s) in the draft? Other zones are preserved.",
    sectorConfirmAll:
      "Replace {{total}} existing sector presets in the draft? Other zones are preserved.",
    sectorApply: "Apply to this map",
    sectorApplyAll: "Apply to all {{total}} maps",
    cancelPreset: "Cancel",
    sectorOnly: "The preset controls sector access. Other zones are optional.",
    sectorSummary: "Sectors · {{mode}}",
    legend: "Legend",
    capLegend: "Capture point",
    killHeat: "Show HQ kills",
    killHeatHint:
      "Today (UTC) · {{count}} detected HQ kills by victim location, including dry runs.",
    nightGuns: "Guns shift slightly at night. The preset covers both variants.",
    gunHint:
      "Gold diamonds mark artillery positions. Team presets extend 25 m on each side of each gun.",
    noGuns: "No fixed gun positions found in the Vietnam Warfare data.",
    special: "Protection zones",
    artillery: "Artillery",
    drawHint: "Draw the area and choose the restricted team.",
    presets: "Rule presets",
    public: "Public",
    competitive: "Competitive",
    event: "Community event",
    publicDesc: "Dynamic HQ protection with a 25 m buffer and a warning.",
    competitiveDesc: "Log HQ entries without a buffer. Open at 4:1.",
    eventDesc: "Protect HQs with a 50 m buffer and warnings for 15 minutes.",
    roles: "Exempt roles",
    role: "Role",
    regular: "No exemption",
    timed: "Open after a delay",
    minute: "Match minute",
    minuteError: "Enter a whole match minute from 1 to 180.",
    timeHint: "Opens at this minute or at any selected score.",
    dynamicHQ: "Dynamic HQ protection",
    dynamicHint:
      "In Warfare at 4:1, only the HQ nearest the confirmed final objective opens. Protection stays active if the objective is unknown or the mode is different.",
    replaceRelease:
      "Replace the current release rules with dynamic HQ protection?",
    outer: "Final objective · simulation",
    roundPoint: "Final objective for this Warfare round",
    actual: "Current objective for {{team}} · {{point}}",
    unknownTarget: "Unknown · HQ protection stays active",
    unknownPoint:
      "The final objective is unknown. All dynamically protected HQs remain restricted. Only confirm the objective if you know it for this round.",
    usePoint: "Confirm {{point}} for this round",
    confirmPoint:
      "Immediately use {{point}} for this round’s HQ checks? The game map stays unchanged.",
    pointSaved: "Round objective confirmed.",
    roundFailed: "Round data unavailable. Please check again.",
    draftPreview: "Test draft with live positions",
    openLiveMap: "Open live map",
    currentMap: "Current map",
    goToMap: "Go to current map · {{map}}",
    heat: "Violation heatmap",
    demo: "Simulated data",
    needPermission: "Player positions require live map access.",
    loading: "Loading round data…",
    noLive: "No recent positions available for this map and round.",
    collectorOff:
      "Position collection is disabled. Enable it in the live map settings.",
    otherMap:
      "The server is running {{map}}. Select that map for the live preview.",
    waitingRound:
      "The current round is not yet confirmed. The preview refreshes automatically.",
    noScore:
      "{{total}} players visible. Zone checks pause until a valid score is available.",
    fixedProtection:
      "Dynamic HQs stay protected even at 4:1 in this mode. Only Warfare links a final objective to an HQ.",
    smallMode:
      "Small map with two HQs per team. HQ 1 and 2 rules follow the local spawns. Five-sector presets are inactive.",
    noSmallHqs:
      "No confirmed HQs for this small map. Only manually drawn zones apply.",
    noData: "Unknown",
    seen: "{{total}} players · {{hits}} inside restricted zones",
    paused: "Seeding active. Checks are paused.",
    liveHintMap:
      "Red marks possible entries for the selected team under your draft. Preview sends no commands.",
    heatHint: "Today (UTC) · {{count}} zone entries including dry runs.",
    pan: "Pan map",
    in: "Zoom in",
    out: "Zoom out",
    resetZoom: "Reset zoom",
    hqs: "HQ protection",
    owner: "Own HQ",
    day: "Day",
    night: "Night",
    nightSpawn:
      "US HQ 1 shifts about 43 m south at night. The server selects the position automatically.",
    restoreHQ: "Restore original position",
    confirmRestore:
      "Replace this HQ area with the original spawn from the game? The buffer and rules will stay the same.",
    buffer: "Buffer per side · {{meters}} m",
    protectKills: "Punish attackers for HQ kills",
    nodeAccess: "HQ access to dismantle nodes",
    nodeOnly: "Node dismantling only",
    sniper: "Sniper",
    spotter: "Spotter",
    nodeHint: "Selected roles may enter the restricted HQ and its buffer. Kills inside the HQ or from the HQ or buffer are punished immediately, regardless of the switch above. Actual dismantling cannot be verified. Other zone rules still apply.",
    nodeException: "Selecting a role replaces its existing full exemption.",
    killHint:
      "The selected entry rule also applies in the buffer. For an HQ kill, the victim must have been seen inside the closed HQ core just before the kill. Shots from outside also count.",
    addAll: "Add all HQs",
    reposition: "Move HQ",
    moveHint:
      "Click the new HQ centre. This replaces the existing area with a 100 × 100 m square.",
    hqAuto:
      "Select an HQ to add an editable area around the spawn. The home team always has access.",
    hqTarget:
      "Restricted only for {{team}}. Unlock scores are relative to that team.",
    title: "Geofences",
    subtitle:
      "Set restricted areas for all game modes. The module pauses during seeding.",
    save: "Save changes",
    saved: "Geofences saved",
    failed: "Could not save. Your draft is still available.",
    dirty: "Unsaved",
    discard: "Discard",
    confirm: "Discard all unsaved changes?",
    enabled: "Enable module",
    dry: "Dry run",
    messages: "Player messages",
    messageTemplates: "Messages and translations",
    notifyJoin: "Explain rules on join",
    notifyJoinHint:
      "Each player receives a private summary of their zone rules after choosing a team. Respawning does not repeat the message.",
    notifyChange: "Notify players when their access changes",
    notifyChangeHint:
      "Only affected players get a private message when a zone, sector or HQ opens or closes for them. This can depend on elapsed time, the score or the final objective.",
    notifyChangeExample:
      "If a sector opens at 3:2 and closes at 2:2, players get one message each time. Entry warnings are configured separately.",
    messageHint:
      "Applies to all maps on this server. No messages are sent during dry run or seeding.",
    dryHint: "Log only",
    liveHint: "Player actions enabled",
    confirmLive:
      "Players may receive messages, warnings or punishments during live play. Apply changes?",
    map: "Map",
    zone: "Zone",
    zones: "Zones",
    new: "New zone",
    start: "Add a zone and mark the restricted area on the map.",
    duplicate: "Duplicate",
    mirror: "Mirror for opposite side",
    mirrorHint: "Copy across the map and swap teams. Check the HQ positions.",
    remove: "Delete zone",
    confirmRemove: "Delete zone “{{name}}”?",
    name: "Zone name",
    nameError: "Give every zone a unique name.",
    team: "Restricted team",
    both: "Both teams",
    west: "West",
    east: "East",
    north: "North",
    south: "South",
    scores: "Open at these scores",
    relative: "The restricted team’s score comes first.",
    always: "Always closed",
    free: "Open",
    blocked: "Closed",
    exempt: "Other team",
    action: "On entry",
    observe: "Log only",
    warn: "Warn",
    punish: "Warn, then punish",
    immediate: "Punish immediately",
    immediateHint:
      "In live mode, the first confirmed violation triggers a punishment without a warning or grace period. This also applies when the zone closes again.",
    immediateBuffer:
      "The {{meters}} m HQ buffer is part of the restricted area.",
    grace: "Time to leave (seconds)",
    graceError: "Enter 10 to 300 whole seconds.",
    empty: "Mark at least one cell or rectangle per zone.",
    grid: "Grid",
    caps: "Capture points ({{total}})",
    capNames: "Names",
    rect: "Rectangle",
    undo: "Remove last rectangle",
    clear: "Clear area",
    edit: "Edit",
    preview: "Preview",
    pov: "Perspective",
    score: "Score · own team first",
    count: "Cells {{cells}} · Rectangles {{rects}}",
    gridHint: "Click or drag to select or clear cells.",
    rectHint: "Drag a rectangle on the map, for example around an HQ.",
    missing: "Map image unavailable",
    active: "Selected zone",
    outside: "Outside the battlefield",
    other: "Other zones",
    previewHint: "If zones overlap, any remaining restriction still applies.",
    zoneLimit: "Up to 32 zones per map",
    rectLimit: "Up to 32 rectangles per zone",
    unconfigured: "No zones on this map",
  },
  fr: {
    discardEmpty:
      "« {{name}} » ne contient aucune surface. Abandonner cette zone vide et ouvrir les modèles ?",
    completeZones:
      "Tous les emplacements sont configurés. Désactivez « Ajouter uniquement les zones manquantes » pour modifier les règles existantes.",
    eventHint:
      "Chaque équipe peut entrer dans les QG adverses à partir de la minute choisie.",
    mandatoryScore:
      "Choisissez au moins un score ou la protection permanente des QG.",
    settingsBelow: "Accéder aux réglages ↓",
    goPreview: "Revenir à la carte ↑",
    saveDraft: "Enregistrer le brouillon",
    bufferHint:
      "La marge s’applique uniquement aux rectangles des QG. Les cases s’arrêtent au trait.",
    pickStep: "1 sur 3 · Choisir un modèle",
    reviewStep: "2 sur 3 · Vérifier les règles",
    finishStep: "3 sur 3 · Enregistrer le brouillon",
    guideStart:
      "Choisissez un modèle et vérifiez-le sur la carte. Vous pouvez aussi tracer vos propres zones.",
    guideReview:
      "Vérifiez les zones indiquées. Enregistrez pour appliquer le brouillon au serveur.",
    guideOff:
      "Le module est désactivé. Pour tester, activez le module en mode simulation puis enregistrez.",
    prepareTest: "Préparer une simulation",
    guideDry:
      "Simulation active. Les infractions sont uniquement journalisées.",
    guideLive: "Module actif. Les règles enregistrées s’appliquent en jeu.",
    guideEdit: "Modifier les règles",
    guidePreview: "Ouvrir l’aperçu",
    guideSaved: "Enregistré",
    chooseGoal: "Que souhaitez-vous gérer ?",
    chooseHint:
      "Choisissez un modèle à tester sur la carte. Vous pouvez combiner secteurs, QG et artillerie.",
    frontline: {
      or: "Ouverture progressive",
      score: "Front classique",
      time: "Front chronométré",
      and: "Anti-déferlement",
    },
    orDesc: "Le score ou le temps suffit pour ouvrir chaque secteur.",
    timeDesc: "Les deux équipes avancent après 10 et 20 minutes.",
    scoreDesc: "À 3:2 le secteur suivant s’ouvre, à 4:1 le dernier.",
    andDesc: "Le score et le temps minimum doivent être atteints.",
    permanent: "Protection permanente des QG",
    permanentDesc:
      "Protège les QG ennemis et leur marge pendant toute la partie.",
    guns: "Protection de l’artillerie",
    gunsDesc: "Protège les canons des deux équipes avec 25 m de chaque côté.",
    drawGuns: "Tracer la zone d’artillerie",
    updatedZones: "{{added}} ajoutées · {{updated}} modifiées",
    remain:
      "Les autres zones et secteurs, les positions des QG et les exceptions de rôle restent inchangés.",
    killScope:
      "Protection contre les éliminations pour {{active}} QG sur {{total}} sélectionnés",
    resetKills: "Rétablir les règles précédentes des QG",
    onlyMissing: "Ajouter uniquement les zones manquantes",
    overwriteRules:
      "Modifier les règles de {{total}} zones existantes dans le brouillon ?",
    identical:
      "Ces réglages sont déjà appliqués. Modifiez-les ou choisissez un autre modèle.",
    ownPresets: "Modèles personnalisés",
    createTemplate: "Créer un modèle",
    templateHint:
      "Enregistrez les zones et secteurs de cette carte sous un nom. Le module et la simulation restent inchangés.",
    templateName: "Nom du modèle",
    templateError: "Choisissez un nom unique de 50 caractères au maximum.",
    needRules:
      "Appliquez un modèle ou tracez une zone pour enregistrer votre configuration.",
    templateLimit: "32 modèles personnalisés maximum par serveur.",
    templateDelete: "Supprimer le modèle",
    deleteConfirm:
      "Supprimer « {{name}} » des modèles ? Les règles appliquées seront conservées.",
    templateOriginal:
      "Les zones propres à la carte peuvent être restaurées sur {{name}}.",
    templateReplace:
      "Ce modèle remplace toutes les zones et règles de secteur des cartes choisies dans le brouillon.",
    templateConfirm:
      "Remplacer toutes les zones et règles de secteur de {{total}} carte(s) dans le brouillon ?",
    currentRules: "Sur cette carte",
    delay: "Ouverture à la minute",
    autoFit: "Les QG et les canons s’adaptent à chaque carte.",
    sectorTitle: "Ouverture progressive",
    sectorShort: "Secteurs",
    sectorMode: "Condition d’ouverture",
    sectorModes: {
      or: "Score ou temps",
      and: "Score et temps",
      score: "Score uniquement",
      time: "Temps uniquement",
    },
    sectorNear: "Avant-dernier secteur adverse",
    sectorFar: "Secteur du QG adverse",
    sectorOwn:
      "Les points de votre équipe figurent à gauche. Sélectionnez chaque score ouvrant l’étape. Les règles sont symétriques.",
    sectorTimeOrder: "L’étape 2 ne peut pas commencer avant l’étape 1.",
    sectorNeedScore: "Choisissez au moins un score par étape.",
    sectorScoreOrder:
      "Sélectionnez aussi les scores de l’étape 2 dans l’étape 1.",
    sectorAccess: "Accès aux secteurs",
    sectorControl: "Contrôle",
    sectorOnlyTeam: "{{team}} seul",
    sectorBoth: "Deux",
    sectorEarly:
      "Le score 2:2 ouvre l’étape {{stage}}. Les deux équipes y ont donc accès dès le début de la manche.",
    westEast: "Ouest → Est",
    northSouth: "Nord → Sud",
    sharedSector: "Ouvert aux deux camps · {{range}}",
    sectorSim: "Simulation · {{a}} contre {{b}}",
    neutral: "Neutre",
    sectorHint:
      "Le vert indique les secteurs partagés. Les QG et les autres zones conservent leurs règles. Le modèle est suspendu pendant le seeding.",
    sectorAll: "Les {{total}} cartes de ce jeu",
    sectorDraft:
      "Appliquez au brouillon, puis enregistrez et activez dans l’éditeur.",
    sectorRemove: "Retirer ({{total}})",
    sectorConfirmRemove:
      "Retirer l’ouverture progressive de {{total}} carte(s) du brouillon ? Les autres zones restent intactes.",
    sectorConfirmAll:
      "Remplacer {{total}} réglages de secteurs du brouillon ? Les autres zones restent intactes.",
    sectorApply: "Appliquer à cette carte",
    sectorApplyAll: "Appliquer aux {{total}} cartes",
    cancelPreset: "Annuler",
    sectorOnly:
      "Le préréglage gère les secteurs. Les autres zones sont facultatives.",
    sectorSummary: "Secteurs · {{mode}}",
    legend: "Légende",
    capLegend: "Point de capture",
    killHeat: "Éliminations au QG",
    killHeatHint:
      "Aujourd’hui (UTC) · {{count}} éliminations au QG par position de victime, tests inclus.",
    nightGuns:
      "Les canons se décalent légèrement la nuit. La zone couvre les deux variantes.",
    gunHint:
      "Les losanges dorés marquent les positions. La zone s’étend de 25 m de chaque côté de chaque canon.",
    noGuns:
      "Aucun emplacement fixe trouvé dans les données du mode Warfare de Vietnam.",
    special: "Zones de protection",
    artillery: "Artillerie",
    drawHint: "Dessinez la zone et choisissez l’équipe concernée.",
    presets: "Modèles de règles",
    public: "Public",
    competitive: "Compétition",
    event: "Événement communautaire",
    publicDesc:
      "Protection dynamique des QG avec une marge de 25 m et un avertissement.",
    competitiveDesc: "Journaliser les entrées sans marge. Ouvrir à 4:1.",
    eventDesc:
      "Protéger les QG avec une marge de 50 m et un avertissement pendant 15 minutes.",
    roles: "Rôles exemptés",
    role: "Rôle",
    regular: "Sans exemption",
    timed: "Ouverture après un délai",
    minute: "Minute de jeu",
    minuteError: "Saisissez une minute entière de 1 à 180.",
    timeHint: "Ouverture à cette minute ou à l’un des scores choisis.",
    dynamicHQ: "Protection dynamique du QG",
    dynamicHint:
      "En mode Warfare, à 4:1, seul le QG le plus proche du dernier objectif confirmé ouvre. La protection reste active si l’objectif est inconnu ou dans les autres modes.",
    replaceRelease:
      "Remplacer les règles d’ouverture par la protection dynamique du QG ?",
    outer: "Dernier objectif · simulation",
    roundPoint: "Dernier objectif de cette manche Warfare",
    actual: "Objectif actuel pour {{team}} · {{point}}",
    unknownTarget: "Inconnu · protection des QG active",
    unknownPoint:
      "Le dernier objectif est inconnu. Tous les QG à protection dynamique restent protégés. Ne confirmez l’objectif que si vous le connaissez pour cette manche.",
    usePoint: "Confirmer {{point}} pour cette manche",
    confirmPoint:
      "Utiliser immédiatement {{point}} pour les contrôles de cette manche ? La carte reste inchangée.",
    pointSaved: "Objectif confirmé.",
    roundFailed: "Données de manche indisponibles. Vérifiez à nouveau.",
    draftPreview: "Tester le brouillon avec les positions en direct",
    openLiveMap: "Ouvrir la carte en direct",
    currentMap: "Carte en cours",
    goToMap: "Voir la carte en cours · {{map}}",
    heat: "Carte des infractions",
    demo: "Données simulées",
    needPermission:
      "L’accès à la carte en direct est requis pour voir les positions.",
    loading: "Chargement de la manche…",
    noLive: "Aucune position récente pour cette carte et cette manche.",
    collectorOff:
      "La collecte des positions est désactivée. Activez-la dans les paramètres de la carte en direct.",
    otherMap:
      "La carte en cours est {{map}}. Sélectionnez-la pour l’aperçu en direct.",
    waitingRound:
      "La manche en cours reste à confirmer. L’aperçu s’actualise automatiquement.",
    noScore:
      "{{total}} joueurs visibles. Le contrôle des zones attend un score valide.",
    fixedProtection:
      "Les QG dynamiques restent protégés même à 4:1 dans ce mode. Seul Warfare associe le dernier objectif à un QG.",
    smallMode:
      "Petite carte avec deux QG par équipe. Les règles des QG 1 et 2 suivent les points de déploiement locaux. Les cinq secteurs sont désactivés.",
    noSmallHqs:
      "Aucun QG confirmé sur cette petite carte. Seules les zones dessinées manuellement sont prises en compte.",
    noData: "Inconnu",
    seen: "{{total}} joueurs · {{hits}} en zone interdite",
    paused: "Remplissage en cours. Contrôles suspendus.",
    liveHintMap:
      "Le rouge indique les entrées potentielles selon votre brouillon. L’aperçu ne lance aucune action.",
    heatHint: "Aujourd’hui (UTC) · {{count}} entrées, tests inclus.",
    pan: "Déplacer la carte",
    in: "Agrandir",
    out: "Réduire",
    resetZoom: "Réinitialiser le zoom",
    hqs: "Protection des QG",
    owner: "QG allié",
    day: "Jour",
    night: "Nuit",
    nightSpawn:
      "Le QG américain 1 se déplace d’environ 43 m vers le sud la nuit. Le serveur choisit automatiquement la position.",
    restoreHQ: "Rétablir la position d’origine",
    confirmRestore:
      "Rétablir la position de ce QG à partir des données du jeu ? La marge et les règles seront conservées.",
    buffer: "Marge de chaque côté · {{meters}} m",
    protectKills: "Sanctionner les éliminations au QG",
    nodeAccess: "Accès au QG pour démanteler les nœuds",
    nodeOnly: "Démantèlement uniquement",
    sniper: "Tireur d’élite",
    spotter: "Observateur",
    nodeHint: "Les rôles sélectionnés peuvent entrer dans le QG interdit et sa marge. Toute élimination dans le QG ou depuis le QG ou sa marge entraîne une sanction immédiate, même si l’option ci-dessus est désactivée. Le démantèlement ne peut pas être vérifié. Les autres restrictions restent en vigueur.",
    nodeException: "La sélection d’un rôle remplace son exemption totale.",
    killHint:
      "La règle d’accès choisie s’applique aussi dans la marge. Pour une élimination au QG, la victime doit avoir été détectée au cœur du QG interdit juste avant sa mort. Les tirs depuis l’extérieur comptent aussi.",
    addAll: "Ajouter tous les QG",
    reposition: "Déplacer le QG",
    moveHint:
      "Cliquez sur le nouveau centre. Un carré de 100 × 100 m remplacera la zone.",
    hqAuto:
      "Sélectionnez un QG pour ajouter une zone modifiable autour du point de départ. Son équipe conserve toujours l’accès.",
    hqTarget:
      "Restriction pour {{team}} uniquement. Les scores sont ceux de cette équipe.",
    title: "Zones de jeu",
    subtitle:
      "Définissez les zones interdites pour tous les modes. Le module se met en pause pendant le remplissage.",
    save: "Enregistrer",
    saved: "Zones enregistrées",
    failed: "Échec de l’enregistrement. Votre brouillon est conservé.",
    dirty: "Non enregistré",
    discard: "Annuler",
    confirm: "Annuler toutes les modifications non enregistrées ?",
    enabled: "Activer le module",
    dry: "Mode test",
    messages: "Messages aux joueurs",
    messageTemplates: "Textes et traductions",
    notifyJoin: "Expliquer les règles à l’arrivée",
    notifyJoinHint:
      "Chaque joueur reçoit ses règles de zone par message privé après le choix de son équipe. Le message ne se répète pas à la réapparition.",
    notifyChange: "Prévenir les joueurs quand leur accès change",
    notifyChangeHint:
      "Seuls les joueurs concernés reçoivent un message privé lorsqu’une zone, un secteur ou un QG leur est ouvert ou de nouveau interdit. Cela peut dépendre du temps écoulé, du score ou du dernier objectif.",
    notifyChangeExample:
      "Si un secteur ouvre à 3:2 et ferme à 2:2, les joueurs reçoivent un message à chaque fois. Les avertissements à l’entrée se règlent séparément.",
    messageHint:
      "Ces réglages s’appliquent à toutes les cartes du serveur. Aucun envoi en mode test ou pendant le seeding.",
    dryHint: "Journal seulement",
    liveHint: "Actions actives",
    confirmLive:
      "Les joueurs peuvent recevoir des messages, des avertissements ou des sanctions en partie. Appliquer les changements ?",
    map: "Carte",
    zone: "Zone",
    zones: "Zones",
    new: "Ajouter",
    start: "Ajoutez une zone et indiquez la surface interdite sur la carte.",
    duplicate: "Dupliquer",
    mirror: "Refléter pour l’autre camp",
    mirrorHint:
      "Copie la surface en miroir et inverse les équipes. Vérifiez la position des QG.",
    remove: "Supprimer la zone",
    confirmRemove: "Supprimer la zone « {{name}} » ?",
    name: "Nom de zone",
    nameError: "Chaque zone doit avoir un nom unique.",
    team: "Interdit à",
    both: "Les deux équipes",
    west: "Ouest",
    east: "Est",
    north: "Nord",
    south: "Sud",
    scores: "Accès autorisé à ces scores",
    relative: "Le score de l’équipe concernée est indiqué en premier.",
    always: "Toujours interdite",
    free: "Libre",
    blocked: "Interdite",
    exempt: "Autre équipe",
    action: "En cas d’entrée",
    observe: "Journal seulement",
    warn: "Avertir",
    punish: "Avertir, puis sanctionner",
    immediate: "Sanctionner immédiatement",
    immediateHint:
      "En mode actif, la première infraction confirmée entraîne une sanction sans avertissement ni délai de sortie. Cela vaut aussi quand la zone se referme.",
    immediateBuffer:
      "La marge de {{meters}} m du QG fait partie de la zone interdite.",
    grace: "Délai de sortie (secondes)",
    graceError: "Entrez un nombre entier de 10 à 300 secondes.",
    empty: "Sélectionnez au moins une case ou un rectangle par zone.",
    grid: "Grille",
    caps: "Points de capture ({{total}})",
    capNames: "Noms",
    rect: "Rectangle",
    undo: "Retirer le dernier rectangle",
    clear: "Effacer la surface",
    edit: "Modifier",
    preview: "Aperçu",
    pov: "Équipe",
    score: "Score · votre équipe en premier",
    count: "Cases {{cells}} · Rectangles {{rects}}",
    gridHint: "Cliquez ou glissez pour ajouter ou retirer des cases.",
    rectHint: "Tracez un rectangle sur la carte, par exemple autour d’un QG.",
    missing: "Image de carte indisponible",
    active: "Zone sélectionnée",
    outside: "Hors du terrain de jeu",
    other: "Autres zones",
    previewHint:
      "En cas de chevauchement, toute interdiction restante s’applique.",
    zoneLimit: "32 zones maximum par carte",
    rectLimit: "32 rectangles maximum par zone",
    unconfigured: "Aucune zone sur cette carte",
  },
};

for (const [lng, geofences] of Object.entries(copy)) {
  i18n.addResourceBundle(lng, "translation", { geofences }, true, true);
}
