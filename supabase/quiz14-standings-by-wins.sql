create or replace function public.quiz14_general_leaderboard()
returns table(user_id uuid, display_name text, avatar_url text, score double precision, editions integer)
language sql
stable
security definer
set search_path = ''
as $function$
    with quiz_wins as (
        select final_ranking -> 0 ->> 'user_id' as user_id, count(*) as wins
        from public.quiz14_editions
        where published_at is not null
          and closed_at is not null
          and final_ranking -> 0 ->> 'user_id' is not null
        group by final_ranking -> 0 ->> 'user_id'
    )
    select r.user_id, coalesce(nullif(p.display_name, ''), 'Culer'), p.avatar_url,
           avg(r.score)::double precision as score, count(*)::integer as editions
    from public.quiz14_runs r
    join public.quiz14_editions e on e.id = r.quiz_id
    join public.profiles p on p.id = r.user_id
    left join quiz_wins on quiz_wins.user_id = r.user_id::text
    where e.published_at is not null
      and (r.question_index > 0 or r.finished_at is not null)
      and not coalesce(p.ranking_excluded, false)
    group by r.user_id, p.display_name, p.avatar_url, quiz_wins.wins
    having count(*) filter (where r.finished_at is not null) >= 3
    order by coalesce(quiz_wins.wins, 0) desc, score desc, r.user_id;
$function$;
