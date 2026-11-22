---
name: SQL test runtime
description: Why PGlite-backed tests run serially with one database lifecycle per test process.
---

Run the PGlite-backed Node test suite with serial file concurrency and one database lifecycle per test process/file.

**Why:** Node 24's V8/WASM allocator crashed with `jit_page.has_value()` under parallel execution. Serial execution alone later crashed when one file closed a database and opened another. Separating those lifecycles into different test processes passed the full suite without weakening assertions.

**How to apply:** Treat this native runtime failure separately from SQL assertions. Use fixture scopes within one database or separate test files rather than sequential database replacements in one process. Preserve process isolation and serial execution unless a newer runtime is verified to remove the crash.

On NixOS, the downloaded Playwright browser can fail on native shared libraries. For browser regressions against an isolated SQL fixture, point Playwright to the workspace's installed Chromium wrapper instead of weakening isolation or using hosted accounts.

**Why:** The packaged Chromium runs with the correct native library paths, and the same regression can serialize real HTTP responses without touching demo data.

**How to apply:** Use the installed browser executable via the test runner's override. Keep the web app, fixture database, and authenticated browser contexts on the local test path; deny access to real delivery or matching services.

After editing browser tests under the server package, run the API artifact's production build even if the browser test itself passes.

**Why:** The browser runner transpiles the test without checking its types, while Publish type-checks it with Node's configuration. A browser global used in an assertion passed the browser run but blocked Publish.

**How to apply:** Use Playwright's locator and viewport APIs for layout assertions where possible, rather than adding browser globals to the server's type configuration.
