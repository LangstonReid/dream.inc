-- Raw match rows contain unredacted introduction prose. Before mutual consent,
-- attendees must use the service's consent-safe projections, not table reads.
drop policy if exists matches_read on public.matches;
create policy matches_read on public.matches for select to authenticated using(
  public.manages_scope(scope_id)
  or (unlocked_at is not null and public.belongs_to_scope(scope_id)
    and public.current_person_id() in(person_a,person_b)
    and anonymized_at is null and blocked_by is null
    and declined_by_a_at is null and declined_by_b_at is null)
);
notify pgrst,'reload schema';
