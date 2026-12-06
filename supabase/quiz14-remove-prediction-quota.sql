begin;

create or replace function public.quiz14_history_leaderboard(p_quiz_id bigint)
returns table(user_id uuid, display_name text, avatar_url text, score integer, finished boolean)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
    if not exists (
        select 1
        from public.quiz14_editions
        where id = p_quiz_id and published_at is not null
    ) then
        return;
    end if;

    if exists (
        select 1
        from public.quiz14_editions
        where id = p_quiz_id and closed_at is not null
    ) then
        return query
        select x.user_id, x.display_name, x.avatar_url, x.score, x.finished
        from public.quiz14_editions e
        cross join lateral jsonb_array_elements(e.final_ranking) with ordinality j(value, n)
        cross join lateral jsonb_to_record(j.value) as x(
            user_id uuid, display_name text, avatar_url text, score integer, finished boolean
        )
        where e.id = p_quiz_id
        order by j.n;
        return;
    end if;

    return query
    select r.user_id, coalesce(nullif(p.display_name, ''), 'Culer'),
           p.avatar_url, r.score, r.finished_at is not null
    from public.quiz14_runs r
    join public.profiles p on p.id = r.user_id
    where r.quiz_id = p_quiz_id
      and (r.question_index > 0 or r.finished_at is not null)
      and not coalesce(p.ranking_excluded, false)
    order by r.score desc, r.finished_at nulls last, r.started_at, r.user_id;
end;
$function$;

create or replace function public.quiz14_close(p_quiz_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
    e public.quiz14_editions%rowtype;
    snapshot jsonb;
begin
    perform public.vesalaporra_assert_current_admin();

    select * into e
    from public.quiz14_editions
    where id = p_quiz_id
    for update;

    if not found or e.published_at is null then
        raise exception 'Aquest quiz encara no està publicat';
    end if;

    if e.closed_at is null then
        select coalesce(
            jsonb_agg(to_jsonb(x) order by x.score desc, x.finished_at nulls last, x.started_at, x.user_id),
            '[]'::jsonb
        ) into snapshot
        from (
            select r.user_id, coalesce(nullif(p.display_name, ''), 'Culer') as display_name,
                   p.avatar_url, r.score, r.finished_at is not null as finished, r.finished_at, r.started_at
            from public.quiz14_runs r
            join public.profiles p on p.id = r.user_id
            where r.quiz_id = e.id
              and (r.question_index > 0 or r.finished_at is not null)
              and not coalesce(p.ranking_excluded, false)
        ) x;

        update public.quiz14_editions
        set closed_at = clock_timestamp(), final_ranking = snapshot
        where id = e.id
        returning * into e;
    end if;

    return to_jsonb(e) - 'final_ranking';
end;
$function$;

-- General uses the recorded attempts across published editions.
create or replace function public.quiz14_general_leaderboard()
returns table(user_id uuid, display_name text, avatar_url text, score double precision, editions integer)
language sql
stable
security definer
set search_path = ''
as $function$
    select r.user_id, coalesce(nullif(p.display_name, ''), 'Culer'), p.avatar_url,
           avg(r.score)::double precision as score, count(*)::integer as editions
    from public.quiz14_runs r
    join public.quiz14_editions e on e.id = r.quiz_id
    join public.profiles p on p.id = r.user_id
    where e.published_at is not null
      and (r.question_index > 0 or r.finished_at is not null)
      and not coalesce(p.ranking_excluded, false)
    group by r.user_id, p.display_name, p.avatar_url
    having count(*) filter (where r.finished_at is not null) >= 3
    order by score desc, editions desc, r.user_id;
$function$;

revoke all on function public.quiz14_general_leaderboard() from public;
grant execute on function public.quiz14_general_leaderboard() to anon, authenticated;

-- Keep the response shape for clients that already loaded an older build.
create or replace function public.quiz14_ranking_eligibility()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
    select jsonb_build_object(
        'enabled', false,
        'eligible_user_ids', '[]'::jsonb,
        'total_porres', 0,
        'minimum_porres', 0,
        'percentage', 0
    );
$function$;

drop function if exists vesalaporra_private.quiz14_ranking_eligible(bigint, uuid);

commit;
