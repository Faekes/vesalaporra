create or replace function public.vesalaporra_sync_ratings_window_from_result_v1()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_started_at timestamptz;
  v_kickoff_at timestamptz;
  v_ratings_close_at timestamptz;
begin
  select
    coalesce(matches.ratings_started_at, new.finalized_at, now()),
    matches.scheduled_kickoff_at
  into v_started_at, v_kickoff_at
  from public.vesalaporra_matches as matches
  where matches.id = new.match_id
  for update;

  if v_started_at is null then
    return new;
  end if;

  v_ratings_close_at := v_started_at + interval '24 hours';

  update public.vesalaporra_matches
  set
    ratings_started_at = v_started_at,
    ratings_open_at = v_started_at,
    ratings_close_at = v_ratings_close_at,
    updated_at = now()
  where id = new.match_id;

  if v_ratings_close_at > now() then
    -- Els ajornaments poden canviar l'ordre del calendari.
    -- En actualitzar l'obertura, el trigger recalcula el tancament a -105 min.
    update public.vesalaporra_matches as next_match
    set
      predictions_open_at = v_ratings_close_at,
      updated_at = now()
    where next_match.id = (
      select candidate.id
      from public.vesalaporra_matches as candidate
      where candidate.scheduled_kickoff_at > v_kickoff_at
        and candidate.lifecycle_status = 'scheduled'
        and least(
          candidate.predictions_close_at,
          candidate.scheduled_kickoff_at - interval '105 minutes'
        ) > v_ratings_close_at
      order by candidate.scheduled_kickoff_at, candidate.sequence_no, candidate.id
      limit 1
      for update
    )
      and next_match.predictions_open_at is distinct from v_ratings_close_at;
  end if;

  return new;
end;
$function$;
