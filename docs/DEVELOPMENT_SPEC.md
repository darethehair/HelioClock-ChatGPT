# HelioClock development specification: settings persistence

This document is a standing engineering requirement for changes to the independent `HelioClock-ChatGPT` PWA. Apply it to every new user-adjustable feature, even when the feature itself works without storing preferences.

## Persistence contract

**Every user-adjustable control MUST have an explicit persistence classification before its feature is considered finished.** A newly added checkbox cannot silently inherit its HTML `checked` default on every reload.

| Classification | Behaviour | Examples |
| --- | --- | --- |
| Persistent preference | Save changes to browser-local preferences; restore the rendered control **and the state used by the renderer** across reloads, service-worker updates, and fullscreen transitions | ISS tracking on Earth and Sky, Moon overlays, map/eclipse layers, solar/planet trail mode and visibility, panel visibility, display modes |
| Temporary session state | Intentionally reset on reload; do not store automatically | Active playback, open searches, active map-pick mode, transient tooltips and dialogs |
| Optional persistence | Persist only if the user opts in, or when a dedicated option says so | View camera positions, zoom and pan; long motion-trail breadcrumb history (not stored currently) |
| Derived/runtime data | Recompute or refresh, never persist as a display preference | Calculated celestial positions, live ISS orbital-element freshness, live weather/aurora readings, sky geometry |

The default policy for **new visualization controls is persistent**. A temporary exception needs a documented reason. All user-facing times remain local and in 24-hour notation; UTC may appear only as additional clearly labelled information.

## Implementation rules

1. For each new checkbox, either add its ID to `PREF_CHECKBOXES` in `app.js`, or register it in the explicit nonstandard control inventory in `tests/preference-coverage.test.mjs` with its classification. No unclassified checkbox may be merged.
2. Non-ID mirrored controls (e.g. `data-solar-trail-enabled`) and model-backed trail settings require dedicated capture/restore code. Both copies must remain synchronized.
3. Capture only user settings; not the simulated date, play/pause state, or ephemeris data. When saving a control, also restore any corresponding internal `state` field or map renderer setting. Updating a checkbox without updating the renderer is insufficient.
4. Preserve old settings files: missing newly introduced properties use safe defaults, but malformed provided properties should be rejected. Never overwrite a valid user's saved preferences with defaults before they are read.
5. Preferences must survive ordinary reloads, service-worker updates and fullscreen navigation. A **Reset settings** action must still clear them deliberately.
6. Add a browser regression test that changes each new preference away from its default, reloads, then verifies the control and the actual displayed effect (when observable). Include a representative test for importing an older settings export when the schema expands.
7. Run the automated inventory gate in `tests/preference-coverage.test.mjs` as part of CI. It inventories all HTML checkbox controls and fails if a new one is missing a persistence classification. A passing inventory gate **does not replace** the reload/renderer regression test.

## Review checklist

Before closing a feature, explicitly answer: **Should this setting survive a reload?** If yes, where is it captured, where is it restored, and has the underlying renderer/model been synchronized? If no, where is its temporary-state decision documented? Confirm that settings export/import and Reset still work and check the results of CI before claiming a release is deployed.
