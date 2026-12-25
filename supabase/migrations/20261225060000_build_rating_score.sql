-- Top rated: a build with one 5-star rating tied every other 5.0 build and
-- outranked builds rated 4.9 by dozens of players, with ties broken by id
-- (effectively random). rating_score is a Bayesian average: every rated build
-- starts as if it had 5 ratings of 3 stars, so the score only climbs towards
-- its own average as ratings come in. Unrated builds score 0 and sort last.
alter table public.builds
  add column if not exists rating_score numeric(5,4) generated always as (
    case when rating_count > 0
      then round((avg_rating * rating_count + 15) / (rating_count + 5), 4)
      else 0
    end
  ) stored;

drop index if exists public.idx_builds_explore_rating;
drop index if exists public.idx_builds_public_rating;
drop index if exists public.idx_builds_class_rating;

create index if not exists idx_builds_public_rating_score
  on public.builds(rating_score desc, rating_count desc, id) where visibility = 'public';
create index if not exists idx_builds_class_rating_score
  on public.builds(class_slug, rating_score desc, rating_count desc, id) where visibility = 'public';

notify pgrst, 'reload schema';
