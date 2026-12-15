# Release highlights / „Was ist neu?“

Release notes remain the technical record. Write new spotlights in German,
English and French when a release includes a change operators should discover.
Do not announce every fix or generate summaries dynamically in the browser.

## Authoring

For localized technical notes, put `<!-- rcon-localized -->` below the version
title. Use `## Deutsch`, `## English` and `## Français` for the three sections
and level-three headings within them. The update channel displays and searches
the active language. Older releases without the marker keep their full text.
See [v0.9.47](releases/v0.9.47.md) for a complete example.

Append exactly one hidden spotlight JSON block to the private GitHub release body.

```markdown
<!-- crcon-highlights
{
  "schema_version": 1,
  "title": { "de": "Dein RCON. Dein Look.", "en": "Your RCON. Your style." },
  "description": {
    "de": "Wähle deinen Farbstil und richte deinen Arbeitsbereich passend ein.",
    "en": "Choose your colours and make the workspace your own."
  },
  "image": "theme-collection",
  "image_alt": { "de": "RCON-Ansichten in sechs Farbstilen.", "en": "RCON dashboards in six colour styles." },
  "action": { "id": "appearance", "label": { "de": "Darstellung öffnen", "en": "Open appearance" } },
  "items": [
    {
      "icon": "shortcuts",
      "title": { "de": "Schneller ans Ziel", "en": "Get there faster" },
      "description": { "de": "Lege deine wichtigsten Aurora-Schnellzugriffe selbst fest.", "en": "Choose your own Aurora shortcuts for frequently used pages." }
    }
  ]
}
-->
```

This is an authoring example, not a claim that these changes belong to an existing
published release. The local Mirage preview uses clearly labelled synthetic copy.
Only add accurate copy for the release being prepared; do not retrofit unrelated
features into older release notes.

- All copy, including image alternatives and button labels, requires both `de`
  and `en`. The same limits apply to `fr`. For older spotlights without French
  text, the French interface uses English. All copy is rendered as plain text.
- Limits: title 100 characters, description 320, action label 60, image alternative
  180. Up to two supporting items, each with title 100 and description 240.
- The optional `image` supports `theme-collection` and `aurora-mobile`. The latter
  selects a bundled `aurora-mobile-{de,en,fr}.jpg` according to the active language.
  Ship new assets with the frontend and register them in both server validation and
  `ReleaseHighlightsDialog.jsx`. Remote URLs are not accepted.
- Optional actions are `appearance`, `documentation`, `overview` and `install-guide`.
  The installation guide stays in the dialog and offers Android and iPhone steps.
  On larger displays it generates a QR code locally for the HTTPS origin and
  `/views/live`. It never encodes query parameters or authentication data.
- Supported icons include `shortcuts`, `book`, `palette`, `overview`, `android` and
  `ios`. The `items` list may be empty.
- Invalid, oversized (>16,000 characters), duplicate or incomplete blocks do not
  produce a spotlight. The technical notes still display without the metadata.

## Build and deployment

The existing `scripts/sync_release_notes.py` workflow copies release bodies into
the backend snapshot. Therefore no browser GitHub access, additional runtime
credential or separate announcement service is required. Include the block before
syncing the release notes for the final image. Backend migration
`0040_user_release_highlight_state` is required with this implementation.

Both frontend and backend must report the same exact published version. The
installed release's spotlight takes priority. A stable hotfix without its own
spotlight inherits the newest published spotlight in the same major/minor line
(for example, v0.9.1 retains v0.9.0). It keeps the original release tag and
per-account acknowledgement/snooze; users who already saw it are not notified
again. Once a newer spotlight exists, older unseen ones are not replayed.
There is no fallback across major/minor lines or from/to historical prereleases.
Drafts, future versions, development versions and incomplete rollouts cannot
trigger a spotlight. Publish and
sync release content through the existing release process. Do not bypass version
verification for a demo or local development build.

## Operator behaviour

The automatic spotlight waits for an idle overview (`/`), a visible document and
no other dialog, menu, focused input or mutation. Other routes never auto-open it.
It is available manually in the account menu and update channel in both themes.

The backend keeps one record per user and normalized release version. An atomic
`claim` marks it seen before opening, preventing duplicate announcements from
concurrent tabs/devices. If that tab closes during loading, automatic presentation
is not retried; the manual entry remains available. Closing or following an action
keeps it seen. `later` clears seen and snoozes for 24 hours. Manual reopening marks
it seen again and cancels a snooze. Changelog read status remains separate.

`GET /api/get_update_channel?frontend_version=…` includes `highlights` in eligible
release entries and `highlight_state` for the selected spotlight (which can be
older than the installed hotfix). The latter contains
`release_version`, `seen`, `snoozed_until`, and `auto_show` (or is null).

`POST /api/set_own_release_highlight_state` takes exactly `frontend_version`,
`release_version`, `action` (`claim`, `seen`, `later`). It only modifies the signed-in
account, requires normal session CSRF protection and returns a private, uncached
response. `show` is true only for a successful eligible claim. Errors: 400 invalid
payload, 401 unauthenticated, 403 failed session CSRF, 405 wrong method, 409 version
or content not eligible. There is no game-server mutation or new permission grant.

The frontend resolves the spotlight from `highlight_state.release_version` in
the verified release list, not from `current`. The account menu and update page
use the same selection. The installed changelog and its unread indicator remain
separate. No migration or bulk reset of existing seen states is needed.

### Rebuilding an existing version after a changelog edit

Review the revised `docs/releases/<tag>.md` on `master` and use the same text
for the GitHub Release. Run `docker-images-manual.yml` from `master` with the
existing tag as its input. For example:

```sh
gh workflow run docker-images-manual.yml --ref master -f tag=v0.9.34
```

The rebuild checks out the tag's application source for both images. It takes
the selected release's Markdown from the commit running the workflow and checks
the bundled GitHub text against that file. The backend records the notes commit
in `io.frontline.release-notes.revision`. Both images retain the tagged
application revision in `org.opencontainers.image.revision`.

The stable workflow verifies the images together before updating `latest`.
Installations using bundled notes show the revision after pulling the rebuilt
image and recreating the backend. Digest-pinned installations need the new
backend digest. The authenticated reader is at `/updates`.

### Verifying a new version before publication

The image workflow sets `CRCON_PREPARE_RELEASE_VERSION` when synchronizing notes.
For a version that is not yet published, the reviewed `docs/releases/<tag>.md`
is stored separately as `prepared_release`, with its preparation time and no
publication date. Draft GitHub releases are still excluded. If the version is
already published, its body must match the reviewed file exactly.

Only an exactly matching installed backend/frontend pair can read its prepared
note. It is never offered to another version or used for automatic highlights;
the UI leaves the unknown publication date blank. Published release history
keeps its existing eligibility rules. No build credential enters the snapshot.
This lets a tag build verify the final images without publishing a release or
moving `latest`. Publishing a release still uses the normal verification gate
before promoting stable images.
