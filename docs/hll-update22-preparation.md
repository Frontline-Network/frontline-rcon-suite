# HLL Update 22 maps

The layer catalogue shipped with v0.9.43. On 14 December 2026 the following
18 IDs matched both the updated WW2 server's offered map list and the Steam
client's `DT_GameMaps` table (build 27246443). Preserve their case when
issuing commands. The server's own offered list still controls availability.

## Catalogue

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

## Images and layout

The Suite uses the client asset prefix `BLT` as its Lake Balaton voting
shortcut. The server command uses the full layer ID. The client browser
identifier `DEV_R` is separate. The German UI uses “Skirmish”.

The 13 Lake Balaton previews follow `DT_ServerBrowserInfo.ThumbnailTexture`.
In the source names, Morning corresponds to dawn and Night to dusk. The two
Offensive sides have distinct images. Conquest has one day layer. The five
additional Conquest maps reuse their existing tactical maps. Smolensk and
Tobruk have dedicated Conquest thumbnails. Hill 400, Utah Beach and Kharkov
use the Conquest loading art because their server browser thumbnails are
generic daytime images.

Previews and icons are WebP files at 960 × 540 and 64 × 36. The objectives
and live views share the full-resolution tactical images. HQ markers are
separate SVGs in world coordinates. Each marker uses the root location of a
`BaseLineSectorSpawn` actor and its team and group. The marker shows a base
location, independent of the current availability of a spawn.

| Layout | Tactical texture | World XY bounds | Sectors | HQs |
| --- | --- | --- | --- | --- |
| Warfare, both Offensives, Conquest | TacMap_BLT_L_1945, 4340 × 4340 | ±100000 | 3 × 5 at 40000 | 3 per team |
| Skirmish | TacMap_BLT_S_1945, 4096 × 4096 | ±69632 | 5 × 5 at 27852.8 | 2 per team |

Both layouts use `AlliesOrientation = BottomToTop`. In the large layout,
the playable vertical strip occupies the middle three columns of the
square texture. The objective picker excludes the two outer columns.
Skirmish retains the game's restriction on changing objectives.

`BLT_L_1945_GP` supplies the Warfare and Offensive bases. The separate
Conquest level has the same six XY locations. `BLT_L_1945_GP_Skirmish` has
four different bases and turn-back volumes at X = ±69632. Both axes map
to the image as `0.5 + coordinate / width`. Positive Y points down.

## Coordinate checks

The server-side review covered 6,740 stored Warfare frames across dawn,
day and dusk. All 425,533 valid position observations fell inside the
square image. The side masks are distinct from the image boundary. There
were 36 observations outside the central strip. Each of the six bases had
at least one same-team observation within 1,000 world units in the combined
sample. The check used aggregates only. There was no Skirmish recording
in the reviewed window. Its placement was checked against the level data.

These checks establish plausibility. Independent stationary reference
measurements would be needed for metric verification. The built-in
projections remain display-only and do not produce movement or distance
evidence. Explicit operator calibration takes precedence. Large and small
layouts have separate keys, `hll:lakebalaton` and `hll:lakebalaton-skirmish`.

Regression tests cover layer serialization, icon and image resolution,
world bounds, HQ placement, capture and calibration isolation. Browser
tests exercise rotation, voting, objectives and both live views with
synthetic players. No change to a production rotation is required.
