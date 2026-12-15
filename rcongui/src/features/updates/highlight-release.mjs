// The backend chooses the eligible spotlight and owns its original release key.
// The current changelog entry stays separate: a hotfix is not the feature release.
export function highlightReleaseForChannel(channel) {
  if (channel?.status !== "ready" || !Array.isArray(channel.releases))
    return null;
  const key = channel.highlight_state?.release_version;
  if (typeof key !== "string" || !key) return null;
  return (
    channel.releases.find(
      (release) =>
        release.highlights &&
        typeof release.tag_name === "string" &&
        release.tag_name.replace(/^v/, "") === key.replace(/^v/, "")
    ) ?? null
  );
}

// Only opt-in releases use language sections. Older notes stay intact.
export function localizedReleaseNotes(body, language) {
  const marker = "<!-- rcon-localized -->";
  if (!body?.includes(marker)) return body;
  const [, ...parts] = body.split(/^## (Deutsch|English|Français)\s*$/gm);
  const index = { de: "Deutsch", en: "English", fr: "Français" };
  const sections = new Map();
  for (let i = 0; i < parts.length; i += 2) {
    sections.set(parts[i], parts[i + 1].trim());
  }
  const key = index[language?.split("-")[0]] || index.en;
  return sections.get(key) || sections.get(index.en) || body.replace(marker, "");
}
