---
name: Consent success responses
description: Why tracked actions need a serialized acknowledgement and independent refresh.
---

Keep HTTP acknowledgement of a committed consent separate from refreshing the latest match view. Represent a void success explicitly as null within the response envelope.

**Why:** PostgreSQL committed both yes votes, but JavaScript discarded undefined on the wire, so an in-process HTTP test passed while both browsers displayed a save error.

**How to apply:** Exercise actual JSON serialization in API tests and verify the response with both attendee sessions in a browser. Update the local consent from the write acknowledgement while retaining the gated read as the source of truth for unlocked contact. A failed reread should retry without telling the attendee that their vote failed.
