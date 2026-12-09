# Khe Sanh artwork

The release candidate uses the assets prepared in the chat
“Extrahiere Khe-Sanh-Karte und HQ-Grafik” (exported 2026-12-07/08).

* `assets/images/maps/wdev_g-day.webp`: original 960 × 540 preview from
  `HLLVietnam/Content/_WFL/UI/UI_Images/t_khesanh.uasset`, losslessly encoded
  as WebP. Source PNG SHA-256:
  `452c0e9cd05ac2582c90dbaaa9ca53dc99106aa73fd23bd86459878dfbf5eee7`.
* `assets/images/maps/icons/wdev_g-day.webp`: matching 64 × 36 list icon.
* `assets/images/tac-maps/wdev_g.webp`: unchanged prepared
  `khe-sanh-tactical-v5-4340-hq.webp`, 4340 × 4340, SHA-256
  `dbc5517ed02d7b2fd25cafbb883adb749bbd72eedebe6af42e1011f36246ef3e`.

The tactical image already includes two US and two NVA HQ labels. Do not add a
second HQ overlay. Both the objective view and the live view use this image.
The lossless prepared export is retained so fine cartographic details and HQ
labels are unchanged; it is approximately 12.8 MB and is loaded by tactical
views, not by the dashboard or map lists.

The original tactical raster is
`HLLVietnam/Content/_WFL/Maps/KHE_L_1968/Temp/KHE_L_1968_TempTacMap.uasset`.
The v5 illustration preserves the source-derived building footprints and
native tactical-road geometry; tree artwork and small ground features are
illustrative. HQ spawn locations were extracted from
`KHE_L_1968_WP/_Generated_/96WGM9D22JNFK9J6XOHBJTIY3.umap` and projected onto
the unchanged 4340-pixel raster. Team assignments were cross-checked against
Đăk Tô spawn data. Label numbers run north to south within each team.

HQ placement and player-to-map alignment have not been independently measured
in the running Khe Sanh map. This artwork change does not add a display
projection or verified calibration. Existing operator-supplied calibration
continues to take precedence; without it the map and HQs can be displayed but
unprojected player markers stay hidden.

The catalogue sector axis is horizontal: `KHE_L_LayoutMeta` declares five
columns along X and two rows along Y, matching the US HQs on the western edge
and NVA HQs on the eastern edge. This corrects the earlier provisional vertical
entry; it does not establish a measured player-position calibration.
