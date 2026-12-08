CREATE OR REPLACE FUNCTION public.vesalaporra_admin_finalize_match(p_match_id uuid, p_barcelona_goals integer, p_opponent_goals integer, p_player_stats jsonb, p_audit_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_starter_count integer;
  v_assigned_goals integer;
  v_invalid_player_count integer;
  v_version integer;
  v_scored integer;
begin
  perform public.vesalaporra_assert_current_admin();

  if p_match_id is null or not exists (
    select 1 from public.vesalaporra_matches m where m.id = p_match_id
  ) then
    raise exception 'El partit no existeix.' using errcode = 'P0002';
  end if;

  if p_barcelona_goals is null or p_opponent_goals is null
     or p_barcelona_goals not between 0 and 30
     or p_opponent_goals not between 0 and 30 then
    raise exception 'El resultat ha d’estar entre 0 i 30.' using errcode = '22023';
  end if;

  if jsonb_typeof(coalesce(p_player_stats, '{}'::jsonb)) <> 'object' then
    raise exception 'player_stats ha de ser un objecte JSON.' using errcode = '22023';
  end if;

  if nullif(trim(coalesce(p_audit_id, '')), '') is null then
    raise exception 'audit_id és obligatori.' using errcode = '22023';
  end if;

  select count(*)
  into v_starter_count
  from jsonb_each(coalesce(p_player_stats, '{}'::jsonb)) e
  where e.value ->> 'role' = 'T';

  if v_starter_count <> 11 then
    raise exception 'Cal marcar exactament 11 titulars. Ara n’hi ha %.', v_starter_count;
  end if;

  select coalesce(sum(greatest(0, coalesce((e.value ->> 'goals')::integer, 0))), 0)
  into v_assigned_goals
  from jsonb_each(coalesce(p_player_stats, '{}'::jsonb)) e;

  if v_assigned_goals > p_barcelona_goals then
    raise exception 'Els gols assignats (%) no coincideixen amb els gols del Barça (%).',
      v_assigned_goals, p_barcelona_goals;
  end if;

  select count(*)
  into v_invalid_player_count
  from jsonb_each(coalesce(p_player_stats, '{}'::jsonb)) e
  left join public.vesalaporra_match_players mp
    on mp.match_id = p_match_id
   and mp.player_id = e.key::uuid
  where mp.player_id is null
     or (
       coalesce(e.value ->> 'role', '') not in ('', 'T', 'S')
     )
     or (
       coalesce((e.value ->> 'goals')::integer, 0) < 0
       or coalesce((e.value ->> 'assists')::integer, 0) < 0
     )
     or (
       coalesce(e.value ->> 'role', '') = ''
       and (
         coalesce((e.value ->> 'goals')::integer, 0) > 0
         or coalesce((e.value ->> 'assists')::integer, 0) > 0
       )
     );

  if v_invalid_player_count > 0 then
    raise exception 'Hi ha jugadors o esdeveniments no vàlids al resultat oficial.';
  end if;

  -- El desament del resultat activa el relleu i ja ha de veure l’estat puntuat.
  update public.vesalaporra_matches
  set
    lifecycle_status = 'scored',
    actual_kickoff_at = coalesce(actual_kickoff_at, scheduled_kickoff_at),
    updated_at = now()
  where id = p_match_id;

  insert into public.vesalaporra_match_results (
    match_id,
    barcelona_goals,
    opponent_goals,
    player_stats,
    version,
    finalized_at,
    finalized_by,
    audit_id,
    updated_at
  ) values (
    p_match_id,
    p_barcelona_goals,
    p_opponent_goals,
    coalesce(p_player_stats, '{}'::jsonb),
    1,
    now(),
    v_user_id,
    trim(p_audit_id),
    now()
  )
  on conflict (match_id) do update
  set
    barcelona_goals = excluded.barcelona_goals,
    opponent_goals = excluded.opponent_goals,
    player_stats = excluded.player_stats,
    version = public.vesalaporra_match_results.version + 1,
    finalized_at = now(),
    finalized_by = v_user_id,
    audit_id = excluded.audit_id,
    updated_at = now()
  returning version into v_version;

  insert into public.vesalaporra_prediction_scores (
    match_id,
    user_id,
    prediction_id,
    result_points,
    xi_hits,
    xi_points,
    protagonist_hit,
    protagonist_points,
    total_points,
    scored_at,
    scoring_version
  )
  select
    p.match_id,
    p.user_id,
    p.id,
    calc.result_points,
    calc.xi_hits,
    calc.xi_points,
    calc.protagonist_hit,
    calc.protagonist_points,
    calc.result_points + calc.xi_points + calc.protagonist_points,
    now(),
    v_version
  from public.vesalaporra_predictions p
  cross join lateral (
    select
      case
        when p.predicted_barcelona_goals = p_barcelona_goals
         and p.predicted_opponent_goals = p_opponent_goals
          then 50
        else
          (case
             when public.vesalaporra_result_sign(
               p.predicted_barcelona_goals,
               p.predicted_opponent_goals
             ) = public.vesalaporra_result_sign(
               p_barcelona_goals,
               p_opponent_goals
             ) then 10 else 0 end)
          + (case when p.predicted_barcelona_goals = p_barcelona_goals then 15 else 0 end)
          + (case when p.predicted_opponent_goals = p_opponent_goals then 10 else 0 end)
      end as result_points,
      case
        when cardinality(p.lineup_player_ids) = 11 then (
          select count(*)::integer
          from unnest(p.lineup_player_ids) selected_player_id
          where selected_player_id::text in (
            select e.key
            from jsonb_each(coalesce(p_player_stats, '{}'::jsonb)) e
            where e.value ->> 'role' = 'T'
          )
        )
        else null
      end as xi_hits,
      case
        when cardinality(p.lineup_player_ids) = 11 then public.vesalaporra_xi_points((
          select count(*)::integer
          from unnest(p.lineup_player_ids) selected_player_id
          where selected_player_id::text in (
            select e.key
            from jsonb_each(coalesce(p_player_stats, '{}'::jsonb)) e
            where e.value ->> 'role' = 'T'
          )
        ))
        else 0
      end as xi_points,
      case
        when p.protagonist_player_id is null then null
        else (
          coalesce((p_player_stats -> (p.protagonist_player_id::text) ->> 'goals')::integer, 0) > 0
          or coalesce((p_player_stats -> (p.protagonist_player_id::text) ->> 'assists')::integer, 0) > 0
        )
      end as protagonist_hit,
      case
        when p.protagonist_player_id is null then 0
        else (
          select case
            when (
              coalesce((p_player_stats -> (p.protagonist_player_id::text) ->> 'goals')::integer, 0) > 0
              or coalesce((p_player_stats -> (p.protagonist_player_id::text) ->> 'assists')::integer, 0) > 0
            )
            then public.vesalaporra_group_hit_points(
              public.vesalaporra_group_key_from_note(mp.admin_note)
            )
            else public.vesalaporra_group_miss_points(
              public.vesalaporra_group_key_from_note(mp.admin_note)
            )
          end
          from public.vesalaporra_match_players mp
          where mp.match_id = p.match_id
            and mp.player_id = p.protagonist_player_id
          limit 1
        )
      end as protagonist_points
  ) calc
  where p.match_id = p_match_id
  on conflict (match_id, user_id) do update
  set
    prediction_id = excluded.prediction_id,
    result_points = excluded.result_points,
    xi_hits = excluded.xi_hits,
    xi_points = excluded.xi_points,
    protagonist_hit = excluded.protagonist_hit,
    protagonist_points = excluded.protagonist_points,
    total_points = excluded.total_points,
    scored_at = now(),
    scoring_version = excluded.scoring_version;

  get diagnostics v_scored = row_count;

  return jsonb_build_object(
    'status', 'MATCH_FINALIZED_AND_SCORED',
    'match_id', p_match_id,
    'result_version', v_version,
    'predictions_scored', v_scored,
    'audit_id', p_audit_id
  );
end;
$function$;
