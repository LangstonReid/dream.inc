---
name: SQL test runtime
description: Why PGlite-backed tests run serially with one database lifecycle per test process.
---

Run the PGlite-backed Node test suite with serial file concurrency and one database lifecycle per test process/file.

**Why:** Node 24's V8/WASM allocator crashed with `jit_page.has_value()` under parallel execution. Serial execution alone later crashed when one file closed a database and opened another. Separating those lifecycles into different test processes passed the full suite without weakening assertions.

**How to apply:** Treat this native runtime failure separately from SQL assertions. Use fixture scopes within one database or separate test files rather than sequential database replacements in one process. Preserve process isolation and serial execution unless a newer runtime is verified to remove the crash.
