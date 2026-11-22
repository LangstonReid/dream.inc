-- Archived rooms should not produce fresh digests or new matching jobs even
-- when the currently published app is still running an older server build.
update public.events set active=false,updated_at=now()
where archived_at is not null and active;
update public.scopes s set active=false,matching_paused=true
from public.events e where e.id=s.event_id and e.archived_at is not null;

alter table public.events add constraint archived_event_inactive
  check(archived_at is null or not active);
