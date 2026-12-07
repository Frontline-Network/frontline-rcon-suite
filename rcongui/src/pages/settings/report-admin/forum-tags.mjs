const aliases = {
  checking: ["Bot prüft", "Bot checking", "Vérification du bot"],
  waiting_player: [
    "Spielerantwort ausstehend",
    "Waiting for player",
    "Réponse du joueur attendue",
  ],
  waiting_admin: ["Admin nötig", "Admin needed", "Admin requis"],
  claimed: ["In Bearbeitung", "In progress", "En cours"],
  closed: ["Abgeschlossen", "Closed", "Terminé"],
  communication: [
    "Sprachkommunikation",
    "Voice communication",
    "Communication vocale",
  ],
  teamkills: ["Teamkills"],
  cheating: ["Cheat-Verdacht", "Suspected cheating", "Soupçon de triche"],
  chat: ["Chat"],
  player_name: ["Spielername", "Player name", "Nom du joueur"],
  other: ["Andere", "Other", "Autres"],
  priority_high: [
    "Priorisierte Admin-Prüfung",
    "Prioritized admin review",
    "Vérification admin prioritaire",
  ],
  priority_normal: ["Normale Priorität", "Normal priority", "Priorité normale"],
  default: ["Allgemein", "General", "Général", "Andere", "Other", "Autres"],
};
const normalize = (value) =>
  value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");

export function suggestedForumTags(tags = []) {
  return Object.fromEntries(
    Object.entries(aliases).flatMap(([key, names]) => {
      const tag = tags.find((tag) =>
        names.some((name) => normalize(name) === normalize(tag.name))
      );
      return tag ? [[key, tag.id]] : [];
    })
  );
}
