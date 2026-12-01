# HelioClock contributor instructions

This repository is the independent HelioClock ChatGPT edition. Do not edit the separate original `darethehair/HelioClock` project.

Before adding or modifying controls, read [the standing development specification](docs/DEVELOPMENT_SPEC.md).

**Mandatory:** Every newly introduced user-adjustable checkbox requires an explicit classification as persistent, temporary or optional. Persistent controls must restore both UI state and the underlying renderer/model state after reload. Update `PREF_CHECKBOXES` or the reviewed nonstandard-control inventory in `tests/preference-coverage.test.mjs`; add a browser reload regression. No new preference feature is complete until this contract and its CI test pass.

Preserve existing user settings and backward compatibility with old exported settings. Do not claim a release is deployed until the successful workflow and deployed build have been verified.
