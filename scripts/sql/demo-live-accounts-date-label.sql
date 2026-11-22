-- Authorized data-only change. This updates the existing JSON field and does
-- not depend on, or install, the event logo migration.
with prior as materialized (
  select id,presentation from public.events
    where token='real-pod-pizza-dinner' and name='Demo: Live Accounts'
      and archived_at is null and presentation->>'dateLabel'='Date to be announced'
    for update
), changed as (
  update public.events e set presentation=jsonb_set(e.presentation,'{dateLabel}','"Sample event"')
    from prior p where e.id=p.id
    returning e.token,p.presentation->>'dateLabel' previous_label,e.presentation->>'dateLabel' saved_label,
      (e.presentation-'dateLabel')=(p.presentation-'dateLabel') other_presentation_unchanged
)
select * from changed;
