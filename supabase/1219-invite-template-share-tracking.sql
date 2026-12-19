-- 잔치모아 · 2026-12-19 초대장 분석 — 템플릿별 제작 완료 · 공유 채널별 실행
-- 적용: Supabase 프로젝트 ohlcumwyiesyingdadvg · SQL Editor 에서 그대로 Run
-- 되돌리기: 맨 아래 'DROP' 블록 주석 해제 후 실행
--
-- 설계 요약
--  · analytics_events.event 허용 목록에 초대장 템플릿·공유 이벤트 추가
--      invite_template_complete                템플릿별 제작 완료 (venue_id='__tpl__<styleKey>', venue_name=템플릿 이름)
--      invite_share_copy / _native / _threads  공유 실행 (채널: 링크 복사 / 카톡·공유 시트 / 스레드)
--    ※ '__tpl__' 로 시작하는 venue_id 는 업체가 아니라 템플릿 표식이다.
--  · admin_invite_stats(p_pin) : PIN 2612 확인 후 템플릿별 제작·공유 수와 채널별 공유 수 반환 (관리자 ?admin=1 화면)
--  · admin_analytics           : 인기 업체(interest) 집계에서 '__' 로 시작하는 키(템플릿 이벤트)를 제외

begin;

-- ─────────────────────────────────────────────────────────────
-- 1) 이벤트 허용 — analytics_events 의 event CHECK 에 템플릿·공유 이벤트 추가
--    (제약 이름이 환경마다 다를 수 있어 event 를 참조하는 CHECK 를 찾아 지우고 다시 건다)
-- ─────────────────────────────────────────────────────────────
do $$
declare c record;
begin
  for c in
    select conname
      from pg_constraint
     where conrelid = 'public.analytics_events'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%event%'
  loop
    execute format('alter table public.analytics_events drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.analytics_events
  add constraint analytics_events_event_check
  check (event in (
    'venue_view', 'link_click', 'invite_start', 'invite_complete', 'growth_video_click',
    'invite_template_complete',
    'invite_share_copy', 'invite_share_native', 'invite_share_threads'
  ));

-- ─────────────────────────────────────────────────────────────
-- 2) 관리자 초대장 통계 — 템플릿별 제작·공유, 채널별 공유 실행
-- ─────────────────────────────────────────────────────────────
create or replace function public.admin_invite_stats(p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_day timestamptz := (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul');
  v_out jsonb;
begin
  if p_pin is distinct from '2612' then
    raise exception 'invalid_pin';
  end if;

  with ev as (
    select
      case when event = 'invite_template_complete' then 'complete'
           when event like 'invite_share_%' then substr(event, 14)   -- 'invite_share_' = 13자
      end as kind,
      nullif(replace(coalesce(venue_id, ''), '__tpl__', ''), '') as style_id,
      coalesce(nullif(btrim(venue_name), ''), '') as style_name,
      visitor_id, created_at
    from public.analytics_events
    where event = 'invite_template_complete' or event like 'invite_share_%'
  ),
  tpl as (
    select style_id,
           max(style_name) as style_name,
           count(*) filter (where kind = 'complete')::int as completes,
           count(*) filter (where kind = 'complete' and created_at >= v_day)::int as today_completes,
           count(distinct visitor_id) filter (where kind = 'complete')::int as complete_visitors,
           count(*) filter (where kind = 'copy')::int as share_copy,
           count(*) filter (where kind = 'native')::int as share_native,
           count(*) filter (where kind = 'threads')::int as share_threads,
           count(*) filter (where kind <> 'complete')::int as shares,
           count(*) filter (where kind <> 'complete' and created_at >= v_day)::int as today_shares
      from ev
     where style_id is not null and style_id <> ''
     group by style_id
  ),
  ch as (
    select kind as channel,
           count(*)::int as count,
           count(distinct visitor_id)::int as visitors,
           count(*) filter (where created_at >= v_day)::int as today
      from ev
     where kind <> 'complete' and kind is not null
     group by kind
  )
  select jsonb_build_object(
    'templates', coalesce((
      select jsonb_agg(jsonb_build_object(
               'style_id', style_id, 'style_name', style_name,
               'completes', completes, 'today_completes', today_completes, 'complete_visitors', complete_visitors,
               'share_copy', share_copy, 'share_native', share_native, 'share_threads', share_threads,
               'shares', shares, 'today_shares', today_shares
             ) order by completes desc, shares desc, style_id)
        from tpl
    ), '[]'::jsonb),
    'channels', coalesce((
      select jsonb_agg(jsonb_build_object(
               'channel', channel, 'count', count, 'today', today, 'visitors', visitors
             ) order by count desc, channel)
        from ch
    ), '[]'::jsonb),
    'total_completes',   (select count(*)::int from ev where kind = 'complete'),
    'today_completes',   (select count(*)::int from ev where kind = 'complete' and created_at >= v_day),
    'complete_visitors', (select count(distinct visitor_id)::int from ev where kind = 'complete'),
    'total_shares',      (select count(*)::int from ev where kind <> 'complete'),
    'today_shares',      (select count(*)::int from ev where kind <> 'complete' and created_at >= v_day),
    'share_visitors',    (select count(distinct visitor_id)::int from ev where kind <> 'complete')
  ) into v_out;

  return v_out;
end;
$fn$;

revoke all on function public.admin_invite_stats(text) from public;
grant execute on function public.admin_invite_stats(text) to anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- 3) admin_analytics — 인기 업체(interest) 집계에서 '__' 로 시작하는 키 제외
--    (템플릿 이벤트가 venue_id='__tpl__…' 로 쌓여도 업체 TOP 목록이 밀리지 않게)
-- ─────────────────────────────────────────────────────────────
create or replace function public.admin_analytics(p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_today  date := (now() at time zone 'Asia/Seoul')::date;
  v_day    timestamptz := (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul');
  v_out    jsonb;
begin
  if p_pin is distinct from '2612' then
    raise exception 'invalid_pin';
  end if;

  with pv as (
    select coalesce(
             nullif(btrim(channel), ''),
             case
               when referrer is null or btrim(referrer) in ('', 'direct', 'internal') then '직접'
               when referrer ilike '%naver%'     then '네이버'
               when referrer ilike '%threads%'   then '스레드'
               when referrer ilike '%kakao%'     then '카카오톡'
               when referrer ilike '%instagram%' then '인스타'
               when referrer ilike '%google%'    then '구글'
               when referrer ilike '%youtube%'   then '유튜브'
               when referrer ilike '%daum%' or referrer ilike '%tistory%' then '다음·티스토리'
               else '기타'
             end) as ch,
           visitor_id, view_date
    from public.page_views
  ), chs as (
    select ch,
           count(distinct visitor_id)::int as visitors,
           count(*)::int as views,
           count(distinct visitor_id) filter (where view_date = v_today)::int as today_visitors,
           count(distinct visitor_id) filter (where view_date >= v_today - 6)::int as week_visitors
    from pv
    group by ch
  )
  select jsonb_build_object(
    'channels', coalesce((
      select jsonb_agg(jsonb_build_object(
               'channel', ch, 'visitors', visitors, 'views', views,
               'today_visitors', today_visitors, 'week_visitors', week_visitors
             ) order by views desc)
      from chs
    ), '[]'::jsonb),
    'interest', (
      with ev as (
        select venue_id,
               nullif(btrim(coalesce(venue_name, '')), '') as venue_name,
               event as k,
               created_at
        from public.analytics_events
        where venue_id is not null and btrim(venue_id) <> ''
          and left(btrim(venue_id), 2) <> '__'   /* '__tpl__…' 초대장 템플릿 이벤트는 업체 관심 목록에서 제외 */
        union all
        select venue_id, null, action_type, created_at
        from public.venue_action_clicks
      )
      select coalesce(jsonb_agg(jsonb_build_object(
               'venue_id', venue_id, 'venue_name', venue_name,
               'views', views, 'phones', phones, 'maps', maps, 'links', links,
               'total', total, 'last_at', last_at
             ) order by total desc, last_at desc), '[]'::jsonb)
      from (
        select venue_id,
               max(venue_name) as venue_name,
               count(*) filter (where k = 'venue_view')::int as views,
               count(*) filter (where k = 'phone')::int      as phones,
               count(*) filter (where k = 'map')::int        as maps,
               count(*) filter (where k = 'link_click')::int as links,
               count(*)::int as total,
               max(created_at) as last_at
        from ev
        group by venue_id
        order by count(*) desc, max(created_at) desc
        limit 15
      ) t
    ),
    'funnel', jsonb_build_object(
      'invite_start',          (select count(*) from public.analytics_events where event = 'invite_start'),
      'invite_start_visitors', (select count(distinct visitor_id) from public.analytics_events where event = 'invite_start'),
      'invite_complete',       (select count(*) from public.analytics_events where event = 'invite_complete'),
      'invite_complete_visitors', (select count(distinct visitor_id) from public.analytics_events where event = 'invite_complete'),
      'today_start',           (select count(*) from public.analytics_events where event = 'invite_start' and created_at >= v_day),
      'today_complete',        (select count(*) from public.analytics_events where event = 'invite_complete' and created_at >= v_day),
      'invite_saved',          (select count(*) from public.invitations),
      'invite_guestbook',      (select count(*) from public.invitation_guestbook)
    ),
    'event_total', (select count(*) from public.analytics_events)
  ) into v_out;

  return v_out;
end;
$fn$;

revoke all on function public.admin_analytics(text) from public;
grant execute on function public.admin_analytics(text) to anon, authenticated;

commit;

notify pgrst, 'reload schema';

-- 확인
select jsonb_build_object(
  'event_constraint', (select pg_get_constraintdef(oid) from pg_constraint
                        where conrelid = 'public.analytics_events'::regclass
                          and conname = 'analytics_events_event_check'),
  'rpc', (select jsonb_agg(p.proname order by p.proname)
            from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('admin_invite_stats', 'admin_analytics'))
) as ready;

-- ─────────────────────────────────────────────────────────────
-- 되돌리기 (필요할 때만 주석 해제)
-- ─────────────────────────────────────────────────────────────
-- drop function if exists public.admin_invite_stats(text);
-- alter table public.analytics_events drop constraint if exists analytics_events_event_check;
-- alter table public.analytics_events
--   add constraint analytics_events_event_check
--   check (event in ('venue_view', 'link_click', 'invite_start', 'invite_complete', 'growth_video_click'));
-- (admin_analytics 는 1214-admin-power-analytics.sql 의 정의로 다시 덮어쓰면 원래대로 돌아갑니다)
