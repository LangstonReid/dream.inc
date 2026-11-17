-- Owner-authorized extension of ONE existing pass. Defaults, other passes,
-- original start/baseline, closed state and the organization cap are unchanged.
alter table public.qa_paid_passes drop constraint qa_paid_passes_cap_cents_check;
alter table public.qa_paid_passes add constraint qa_paid_passes_cap_cents_check check (
 cap_cents>0 and (
  cap_cents<=40 or (
   cap_cents<=60 and id='38efb545-d95c-4159-b6ee-d58bbc577ada'::uuid
   and scope_id='6a46bae6-f99c-4ae2-a6c2-3fece8e824d9'::uuid
   and campaign='mvp-a-2026-11-17' and pass_number=1
  )
 )
);
do $$
begin
 if exists(select 1 from public.qa_paid_passes where id='38efb545-d95c-4159-b6ee-d58bbc577ada'
  and (scope_id<>'6a46bae6-f99c-4ae2-a6c2-3fece8e824d9' or campaign<>'mvp-a-2026-11-17' or pass_number<>1)) then
  raise exception 'Authorized pass identity mismatch';
 end if;
 update public.qa_paid_passes set cap_cents=60
 where id='38efb545-d95c-4159-b6ee-d58bbc577ada'
  and scope_id='6a46bae6-f99c-4ae2-a6c2-3fece8e824d9'
  and campaign='mvp-a-2026-11-17' and pass_number=1;
end $$;
