-- Combine the live phase with copies earned in the final Apertura standings.
-- Championship medals already come from the live list, once per title.
create or replace function public.vesalaporra_public_general_achievement_multipliers(
  p_user_ids uuid[]
)
returns table(user_id uuid, achievement_key text, multiplier bigint)
language sql
stable
security invoker
set search_path = pg_catalog, public, pg_temp
as $function$
  with competition as (
    select public.vesalaporra_public_competition_state() as state
  ),
  apertura_medals as (
    select participant.user_id, medal.key as achievement_key, medal.value::bigint as multiplier
    from competition
    cross join lateral jsonb_to_recordset(public.vesalaporra_public_competition_archives())
      as archive(season_key text, phase text, standings jsonb)
    cross join lateral jsonb_to_recordset(archive.standings)
      as participant(user_id uuid, achievement_keys text[], achievement_multipliers jsonb)
    cross join lateral jsonb_each_text(coalesce(
      participant.achievement_multipliers,
      (select jsonb_object_agg(award.key, 1)
       from unnest(participant.achievement_keys) as award(key)),
      '{}'::jsonb
    )) as medal(key, value)
    where competition.state->>'phase' = 'clausura'
      and competition.state->>'season_key' = 'TEMPORADA_2026_27'
      and archive.season_key = competition.state->>'season_key'
      and archive.phase = 'apertura'
      and participant.user_id = any(p_user_ids)
      and medal.key in (
        'winner', 'nostradamus', 'flick-reader', 'yoyalodije',
        'candidat', 'kamikaze', 'xop-xop-salinas'
      )
  ),
  earned as (
    select current_medal.user_id, current_medal.achievement_key, current_medal.multiplier
    from public.vesalaporra_public_achievement_multipliers(p_user_ids) current_medal
    union all
    select apertura_medals.* from apertura_medals
  )
  select earned.user_id, earned.achievement_key, sum(earned.multiplier)::bigint
  from earned
  where earned.multiplier > 0
  group by earned.user_id, earned.achievement_key;
$function$;

revoke all on function public.vesalaporra_public_general_achievement_multipliers(uuid[]) from public;
grant execute on function public.vesalaporra_public_general_achievement_multipliers(uuid[]) to anon, authenticated;

CREATE OR REPLACE FUNCTION public.vesalaporra_public_full_ranking(p_scope text DEFAULT 'general'::text, p_match_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 500)
 RETURNS TABLE(ranking_position bigint, user_id uuid, display_name text, avatar_url text, provider text, x_handle text, joined_year integer, result_points bigint, xi_points bigint, protagonist_points bigint, total_points bigint, achievement_keys text[], previous_position bigint, movement bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with
  active_season as (
    select s.id
    from public.vesalaporra_seasons s
    where s.status = 'active'
    order by s.updated_at desc, s.created_at desc, s.id
    limit 1
  ),
  parameters as (
    select case
      when lower(trim(coalesce(p_scope, 'general'))) = 'jornada' then 'jornada'
      else 'general'
    end as scope
  ),
  selected_match as (
    select coalesce(
      p_match_id,
      (
        select r.match_id
        from public.vesalaporra_match_results r
        join public.vesalaporra_matches m on m.id = r.match_id
        join active_season s on s.id = m.season_id
        where r.finalized_at is not null
        order by r.finalized_at desc, r.match_id
        limit 1
      )
    ) as match_id
  ),
  latest_five_finalized as (
    select m.id as match_id
    from public.vesalaporra_matches m
    join active_season s on s.id = m.season_id
    join public.vesalaporra_match_results r on r.match_id = m.id
    where r.finalized_at is not null
    order by r.finalized_at desc, m.id desc
    limit 5
  ),
  finalized_count as (
    select count(*)::integer as amount from latest_five_finalized
  ),
  legacy_rows as (
    select *
    from public.vesalaporra_public_ranking_legacy_20260922(
      (select scope from parameters),
      (select match_id from selected_match),
      1000
    )
  ),
  eligible_rows as (
    select
      legacy_rows.*,
      coalesce(
        (
          select max(revisions.revised_at)
          from public.vesalaporra_prediction_revisions revisions
          join selected_match on selected_match.match_id = revisions.match_id
          where revisions.user_id = legacy_rows.user_id
        ),
        (
          select predictions.confirmed_at
          from public.vesalaporra_predictions predictions
          join selected_match on selected_match.match_id = predictions.match_id
          where predictions.user_id = legacy_rows.user_id
          limit 1
        )
      ) as selected_last_action_at,
      auth_users.created_at as registered_at,
      (
        select count(distinct predictions.match_id)::bigint
        from public.vesalaporra_predictions predictions
        join public.vesalaporra_matches matches on matches.id = predictions.match_id
        join active_season on active_season.id = matches.season_id
        where predictions.user_id = legacy_rows.user_id
      ) as participation_count,
      (
        select count(distinct winners.match_id)::bigint
        from public.vesalaporra_single_match_winners winners
        join public.vesalaporra_matches matches on matches.id = winners.match_id
        join active_season on active_season.id = matches.season_id
        join public.vesalaporra_match_results results
          on results.match_id = winners.match_id
         and results.version = winners.scoring_version
        where winners.user_id = legacy_rows.user_id
      ) as jornada_wins
    from legacy_rows
    join auth.users auth_users on auth_users.id = legacy_rows.user_id
    cross join parameters
    cross join selected_match
    cross join finalized_count
    where (
      parameters.scope = 'general'
      and exists (
        select 1
        from public.vesalaporra_predictions predictions
        join public.vesalaporra_matches matches on matches.id = predictions.match_id
        join active_season on active_season.id = matches.season_id
        where predictions.user_id = legacy_rows.user_id
      )
      and not (
        finalized_count.amount = 5
        and not exists (
          select 1
          from public.vesalaporra_predictions predictions
          join latest_five_finalized recent on recent.match_id = predictions.match_id
          where predictions.user_id = legacy_rows.user_id
        )
        and not exists (
          select 1
          from public.vesalaporra_predictions predictions
          join public.vesalaporra_matches matches on matches.id = predictions.match_id
          join active_season on active_season.id = matches.season_id
          where predictions.user_id = legacy_rows.user_id
            and not exists (
              select 1
              from public.vesalaporra_match_results results
              where results.match_id = matches.id
                and results.finalized_at is not null
            )
        )
      )
    ) or (
      parameters.scope = 'jornada'
      and exists (
        select 1
        from public.vesalaporra_predictions predictions
        where predictions.match_id = selected_match.match_id
          and predictions.user_id = legacy_rows.user_id
      )
    )
  ),
  multiplier_rows as materialized (
    select multiplier.*
    from public.vesalaporra_public_general_achievement_multipliers(
      coalesce((select array_agg(user_id) from eligible_rows), array[]::uuid[])
    ) as multiplier
    where (select scope from parameters) = 'general'
  ),
  medal_stats as (
    select
      user_id,
      array_agg(achievement_key order by achievement_key) as achievement_keys,
      coalesce(sum(multiplier), 0)::bigint as medal_total,
      coalesce(sum(multiplier) filter (where achievement_key like 'season_champion_%'), 0)::bigint as season_champion,
      coalesce(sum(multiplier) filter (where achievement_key in ('winter_champion_2026', 'clausura_champion_2026_27')), 0)::bigint as winter_champion,
      coalesce(sum(multiplier) filter (where achievement_key = 'preseason_champion_2026'), 0)::bigint as preseason_champion,
      coalesce(sum(multiplier) filter (where achievement_key = 'winner'), 0)::bigint as winner,
      coalesce(sum(multiplier) filter (where achievement_key = 'nostradamus'), 0)::bigint as nostradamus,
      coalesce(sum(multiplier) filter (where achievement_key = 'flick-reader'), 0)::bigint as flick_reader,
      coalesce(sum(multiplier) filter (where achievement_key = 'yoyalodije'), 0)::bigint as yoyalodije,
      coalesce(sum(multiplier) filter (where achievement_key = 'candidat'), 0)::bigint as candidat,
      coalesce(sum(multiplier) filter (where achievement_key = 'kamikaze'), 0)::bigint as kamikaze,
      coalesce(sum(multiplier) filter (where achievement_key = 'xop-xop-salinas'), 0)::bigint as xop_xop_salinas
    from multiplier_rows
    group by user_id
  ),
  reranked as (
    select
      row_number() over (
        order by
          case when parameters.scope = 'general' then eligible_rows.total_points end desc,
          case when parameters.scope = 'general' then coalesce(medal_stats.medal_total, 0) end desc,
          case when parameters.scope = 'general' then coalesce(medal_stats.season_champion, 0) end desc,
          case when parameters.scope = 'general' then coalesce(medal_stats.winter_champion, 0) end desc,
          case when parameters.scope = 'general' then coalesce(medal_stats.winner, 0) end desc,
          case when parameters.scope = 'general' then coalesce(medal_stats.preseason_champion, 0) end desc,
          case when parameters.scope = 'general' then coalesce(medal_stats.nostradamus, 0) end desc,
          case when parameters.scope = 'general' then coalesce(medal_stats.flick_reader, 0) end desc,
          case when parameters.scope = 'general' then coalesce(medal_stats.yoyalodije, 0) end desc,
          case when parameters.scope = 'general' then coalesce(medal_stats.candidat, 0) end desc,
          case when parameters.scope = 'general' then coalesce(medal_stats.kamikaze, 0) end desc,
          case when parameters.scope = 'general' then coalesce(medal_stats.xop_xop_salinas, 0) end desc,
          case when parameters.scope = 'general' then eligible_rows.result_points end desc,
          case when parameters.scope = 'general' then eligible_rows.xi_points end desc,
          case when parameters.scope = 'general' then eligible_rows.protagonist_points end desc,
          case when parameters.scope = 'general' then eligible_rows.participation_count end desc,
          case when parameters.scope = 'general' then eligible_rows.registered_at end asc nulls last,
          case when parameters.scope = 'jornada' then eligible_rows.total_points end desc,
          case when parameters.scope = 'jornada' then eligible_rows.result_points end desc,
          case when parameters.scope = 'jornada' then eligible_rows.xi_points end desc,
          case when parameters.scope = 'jornada' then eligible_rows.protagonist_points end desc,
          case when parameters.scope = 'jornada' then eligible_rows.selected_last_action_at end asc nulls last,
          case when parameters.scope = 'jornada' then eligible_rows.registered_at end asc nulls last,
          eligible_rows.user_id
      ) as canonical_position,
      eligible_rows.*,
      coalesce(medal_stats.achievement_keys, array[]::text[]) as general_achievement_keys
    from eligible_rows
    left join medal_stats on medal_stats.user_id = eligible_rows.user_id
    cross join parameters
  )
  select
    reranked.canonical_position,
    reranked.user_id,
    reranked.display_name,
    reranked.avatar_url,
    reranked.provider,
    reranked.x_handle,
    reranked.joined_year,
    reranked.result_points,
    reranked.xi_points,
    reranked.protagonist_points,
    reranked.total_points,
    case
      when (select public.vesalaporra_public_competition_state()->>'phase') is distinct from 'clausura'
        then reranked.achievement_keys
      when parameters.scope = 'general' then reranked.general_achievement_keys
      else coalesce((select array_agg(a.achievement_key order by a.display_order,a.awarded_at)
        from public.vesalaporra_public_user_achievements(reranked.user_id) a),array[]::text[])
    end,
    case when parameters.scope = 'general' then reranked.previous_position else null end,
    case
      when parameters.scope = 'general' and reranked.previous_position is not null
        then reranked.previous_position - reranked.canonical_position
      else null
    end
  from reranked
  cross join parameters
  order by reranked.canonical_position
  limit greatest(1, least(coalesce(p_limit, 500), 1000));
$function$;
