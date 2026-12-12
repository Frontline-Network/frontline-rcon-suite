# HLL Update 22 preparation for v0.9.43

Prepared on 2026-12-12 for Monday, **2026-12-14**. The official
[Lake Balaton developer deep dive](https://www.youtube.com/watch?v=wNEzXRUqpi0)
announces that date and says the full changelog will accompany the update.
The exact layer identifiers below were supplied by the operator. They have not
yet been verified against a production server running Update 22.

## Catalogue

Lake Balaton has thirteen announced layers: Warfare, Soviet Offensive, German
Offensive and Skirmish, each at day/dusk/dawn, plus day Conquest. All eighteen
new IDs, including Conquest on five existing maps, are registered explicitly:

```text
lakebalaton_warfare_day
lakebalaton_warfare_dusk
lakebalaton_warfare_dawn
lakebalaton_offensiverus_day
lakebalaton_offensiverus_dusk
lakebalaton_offensiverus_dawn
lakebalaton_offensiveger_day
lakebalaton_offensiveger_dusk
lakebalaton_offensiveger_dawn
lakebalaton_skirmish_day
lakebalaton_skirmish_dusk
lakebalaton_skirmish_dawn
HIL_L_1944_Conquest_Day
UTA_L_1944_Conquest_Day
smolensk_conquest_day
tobruk_conquest_day
KHA_L_1943_Conquest_Day
lakebalaton_conquest_day
```

Modern IDs resolve case-insensitively while retaining their exact announced
case for commands. Hill 400, Utah Beach, Smolensk, Tobruk and Kharkov reuse their
canonical map metadata, including factions. Lake Balaton uses Soviet Allies
and German Axis; each Offensive layer identifies the correct attacking side.
No additional night/weather variants, time limits or mode capabilities were
invented. Conquest was already supported by the HLL profile and voting logic;
its display label is now localized in German, English and French.

The live server's offered map list still determines selectable maps and command
validation. Adding these metadata does not insert maps into rotations, voting
pools or default configurations. A pre-update server rejects an insertion of
unoffered maps before any mutation. The catalogue cache has a new version and a
five-minute lifetime, replacing the former 24-hour limit so updates can become
visible without restarting RCON. Previously cached inferred metadata is not
reused after the version change.

## Artwork and geometry still required

Official Lake Balaton preview/tactical artwork, the RCON map tag and map
orientation have not been supplied. Until verified:

- Preview/icon requests use the existing `unknown.webp` placeholder, retaining
  the proper Lake Balaton name and layer details. No missing files are requested.
- `orientation` is explicitly `unknown` and the map tag is empty. API clients
  must not interpret an unknown orientation as a horizontal or vertical layout.
- The objective-control page explains why selection is unavailable; its loader
  does not request objective rows for unknown geometry. Existing maps retain
  their objective picker.
- No tactical image, HQ overlay, live projection or coordinate calibration is
  fabricated. The live-map projection resolver returns no automatic calibration.

Once the real metadata/artwork is available, set the verified map tag and
orientation, add the preview/icon assets for each environment and the tactical
map with verified HQ placement. Replace the explicit placeholder rules in
`Layer.image_name` and `map-images.mjs`, then test objectives and live geometry.

## Validation and release boundary

Preparation commit `3fecedc8` was based on the tested player-record candidate
`0a74ba7f` and is integrated into the combined v0.9.43 candidate, alongside the
evidence transport fixes and prepaid storage integration. Production deployment
and live map-configuration changes are separate from publishing this release.

Regression coverage includes all IDs, environments, Offensive sides, JSON output,
canonical metadata, vote messages, exact insertion command IDs, rejection on an
older server, artwork fallback and game-catalogue isolation. Browser fixtures
are checked against backend serialization and are loaded exclusively in fake
mode. Browser coverage includes rotation lookup, pool selection, mobile layout,
translated Conquest labels and safely unavailable objective selection.

Completed local checks on the final source:

- 287 Python tests passed (maps, Update 22 IDs, catalogue consumers, rotation,
  history, insertion safety, votes, live projections and cache helpers).
- 9 Node tests passed (artwork resolution and French map workbench parity).
- 27 Chromium browser tests passed (new layers and existing rotation/vote UI).
- Production frontend build and initial bundle budget passed: 494.03 KB gzip.
- `git diff --check` passed. Combined release CI is required in addition to these
  original preparation checks.

Before final release readiness, after Update 22 is available: read the actual
offered layers and current-map responses from an updated WW2 server, compare all
IDs/factions/environments, examine the final changelog for new protocol fields,
mode/timer/score semantics and confirm round recording, history, rotation and
votes. Test the final integrated backend/frontend image pair and retain the
separate evidence-access fixes from the current pilot. Do not equate catalogue
preparation with a completed live Update 22 compatibility test.
