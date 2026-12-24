-- 113 GSC internal-linking pass: six natural body links on five /media articles.
-- Apply manually only after George's YES. This pull request does not apply it.
-- Each UPDATE is idempotent: it rewrites body only when the before snippet is
-- still present and the after snippet is not. Document titles, meta, nav,
-- and every other column stay untouched.
-- Revert: run the matching reverse replace of after -> before on the same slug.

-- 1. /media/strategy/prove-last-slice-google-search-spend
--    body para 9: AI Max -> /media/execution/ai-max-one-click-experiment-win-condition
UPDATE public.media_stories
SET
  body = replace(
    body,
    $before$with money moving toward AI Max, Performance Max, YouTube and Demand Gen.$before$,
    $after$with money moving toward [AI Max](/media/execution/ai-max-one-click-experiment-win-condition), Performance Max, YouTube and Demand Gen.$after$
  ),
  updated_at = now()
WHERE slug = $slug$prove-last-slice-google-search-spend$slug$
  AND position($before$with money moving toward AI Max, Performance Max, YouTube and Demand Gen.$before$ in body) > 0
  AND position($after$with money moving toward [AI Max](/media/execution/ai-max-one-click-experiment-win-condition), Performance Max, YouTube and Demand Gen.$after$ in body) = 0;

-- 2. /media/strategy/prove-last-slice-google-search-spend
--    body para 6: AI Overviews -> /media/strategy/geo-chatgpt-blind
UPDATE public.media_stories
SET
  body = replace(
    body,
    $before$Digiday gives three reasons. AI Overviews answer more queries on the results page.$before$,
    $after$Digiday gives three reasons. [AI Overviews](/media/strategy/geo-chatgpt-blind) answer more queries on the results page.$after$
  ),
  updated_at = now()
WHERE slug = $slug$prove-last-slice-google-search-spend$slug$
  AND position($before$Digiday gives three reasons. AI Overviews answer more queries on the results page.$before$ in body) > 0
  AND position($after$Digiday gives three reasons. [AI Overviews](/media/strategy/geo-chatgpt-blind) answer more queries on the results page.$after$ in body) = 0;

-- 3. /media/strategy/ai-overviews-80-percent-chatgpt-traffic-plan
--    body para 2: AI Overviews -> /media/strategy/geo-chatgpt-blind
UPDATE public.media_stories
SET
  body = replace(
    body,
    $before$Search Engine Roundtable reported on Oct 26, 2026 that AI Overviews show for over 80% of Google searches$before$,
    $after$Search Engine Roundtable reported on Oct 26, 2026 that [AI Overviews](/media/strategy/geo-chatgpt-blind) show for over 80% of Google searches$after$
  ),
  updated_at = now()
WHERE slug = $slug$ai-overviews-80-percent-chatgpt-traffic-plan$slug$
  AND position($before$Search Engine Roundtable reported on Oct 26, 2026 that AI Overviews show for over 80% of Google searches$before$ in body) > 0
  AND position($after$Search Engine Roundtable reported on Oct 26, 2026 that [AI Overviews](/media/strategy/geo-chatgpt-blind) show for over 80% of Google searches$after$ in body) = 0;

-- 4. /media/strategy/lush-owned-audience-no-paid-social
--    body para 4: creators -> /media/strategy/ai-platforms-need-creators
UPDATE public.media_stories
SET
  body = replace(
    body,
    $before$Marketing money went to the Lush app, brand collaborations, creators and in-person events.$before$,
    $after$Marketing money went to the Lush app, brand collaborations, [creators](/media/strategy/ai-platforms-need-creators) and in-person events.$after$
  ),
  updated_at = now()
WHERE slug = $slug$lush-owned-audience-no-paid-social$slug$
  AND position($before$Marketing money went to the Lush app, brand collaborations, creators and in-person events.$before$ in body) > 0
  AND position($after$Marketing money went to the Lush app, brand collaborations, [creators](/media/strategy/ai-platforms-need-creators) and in-person events.$after$ in body) = 0;

-- 5. /media/strategy/what-ai-agents-actually-automate
--    body para 4: Google Ads -> /media/strategy/prove-last-slice-google-search-spend
UPDATE public.media_stories
SET
  body = replace(
    body,
    $before$connects Business Profile, Google Ads, Merchant Center and YouTube.$before$,
    $after$connects Business Profile, [Google Ads](/media/strategy/prove-last-slice-google-search-spend), Merchant Center and YouTube.$after$
  ),
  updated_at = now()
WHERE slug = $slug$what-ai-agents-actually-automate$slug$
  AND position($before$connects Business Profile, Google Ads, Merchant Center and YouTube.$before$ in body) > 0
  AND position($after$connects Business Profile, [Google Ads](/media/strategy/prove-last-slice-google-search-spend), Merchant Center and YouTube.$after$ in body) = 0;

-- 6. /media/strategy/ai-tokens-materials-line
--    body para 2: ChatGPT -> /media/strategy/geo-chatgpt-blind
UPDATE public.media_stories
SET
  body = replace(
    body,
    $before$subscriptions for tools like Claude, ChatGPT, and Google's AI suite$before$,
    $after$subscriptions for tools like Claude, [ChatGPT](/media/strategy/geo-chatgpt-blind), and Google's AI suite$after$
  ),
  updated_at = now()
WHERE slug = $slug$ai-tokens-materials-line$slug$
  AND position($before$subscriptions for tools like Claude, ChatGPT, and Google's AI suite$before$ in body) > 0
  AND position($after$subscriptions for tools like Claude, [ChatGPT](/media/strategy/geo-chatgpt-blind), and Google's AI suite$after$ in body) = 0;
