---
name: Bundled server entrypoints
description: Keep background-worker launch behavior out of modules imported into the bundled API.
---

Keep CLI startup in a separate entrypoint from reusable worker exports.

**Why:** Bundling into the API makes module-level `import.meta.url` checks refer to the final server bundle. A conventional "am I the main module" guard can therefore start a worker merely because the API imports its exports.

**How to apply:** Import reusable worker functions without side effects. Launch them explicitly from the host application or a dedicated CLI file. Verify startup logs after changing the bundle graph.
