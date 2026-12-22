-- Rolling paper notes for teacher Kim Kyung-ok (Shindo Middle School)
-- Supabase SQL Editor 에서 이 파일 전체를 실행하세요. 여러 번 실행해도 안전합니다(idempotent).
create table if not exists public.rolling_paper_notes (
  id uuid primary key default gen_random_uuid(),
  author text not null,
  message text not null,
  color text not null default 'yellow' check (color in ('yellow','pink','sky','mint','apricot','lavender')),
  pin text,
  slot_index integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 이미 만들어진 테이블에도 자리 번호 컬럼을 추가한다.
alter table public.rolling_paper_notes add column if not exists slot_index integer;

-- 기존 글(자리 번호가 없는 글)은 작성 순서대로 1, 2, 3 ... 빈 번호를 채운다.
with unassigned as (
  select id, row_number() over (order by created_at asc, id asc) as rn
  from public.rolling_paper_notes
  where slot_index is null
),
base as (
  select coalesce(max(slot_index), 0) as max_slot from public.rolling_paper_notes
)
update public.rolling_paper_notes n
   set slot_index = base.max_slot + u.rn
  from unassigned u, base
 where n.id = u.id;

-- 한 자리에는 포스트잇 한 장만. (slot_index 가 null 인 행은 제한하지 않음)
create unique index if not exists rolling_paper_notes_slot_index_key
  on public.rolling_paper_notes (slot_index)
  where slot_index is not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'rolling_paper_notes_slot_index_positive'
       and conrelid = 'public.rolling_paper_notes'::regclass
  ) then
    alter table public.rolling_paper_notes
      add constraint rolling_paper_notes_slot_index_positive
      check (slot_index is null or slot_index >= 1);
  end if;
end $$;

alter table public.rolling_paper_notes enable row level security;

-- 공개 뷰: PIN 을 뺀 컬럼만 노출한다. (테이블 직접 SELECT 는 RLS 정책이 없어 막힌다)
-- 기존 뷰에 새 컬럼은 맨 뒤에만 추가할 수 있으므로 slot_index 를 마지막에 둔다.
create or replace view public.rolling_paper_notes_public as
  select id, author, message, color, created_at, updated_at, slot_index
  from public.rolling_paper_notes;

grant usage on schema public to anon, authenticated;
grant select on public.rolling_paper_notes_public to anon, authenticated;

-- 예전 인자 개수의 함수가 남아 있으면 RPC 호출이 모호해지므로 정리한다.
drop function if exists public.rp_create_note(text, text, text, text);
drop function if exists public.rp_update_note(uuid, text, text, text, text);

create or replace function public.rp_create_note(
  p_author text,
  p_message text,
  p_color text,
  p_pin text,
  p_slot_index integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  au  text := left(btrim(coalesce(p_author, '')), 30);
  msg text := left(btrim(coalesce(p_message, '')), 600);
  col text := coalesce(nullif(btrim(coalesce(p_color, '')), ''), 'yellow');
  pn  text := nullif(btrim(coalesce(p_pin, '')), '');
  -- 1~12번 자리만 직접 지정할 수 있다. 그 밖의 값이나 null 이면 빈 번호를 자동 배정.
  want integer := case when p_slot_index between 1 and 12 then p_slot_index else null end;
  chosen integer;
  attempt integer;
  r public.rolling_paper_notes;
begin
  if au = '' then
    return jsonb_build_object('ok', false, 'error', '작성자 이름을 입력해 주세요.');
  end if;
  if msg = '' then
    return jsonb_build_object('ok', false, 'error', '응원 메시지를 입력해 주세요.');
  end if;
  if col not in ('yellow','pink','sky','mint','apricot','lavender') then
    col := 'yellow';
  end if;
  if pn is not null and pn !~ '^[0-9]{4}$' then
    return jsonb_build_object('ok', false, 'error', '비밀번호는 숫자 4자리로 입력해 주세요.');
  end if;

  -- 1) 원하는 자리가 비어 있으면 그 자리에 붙인다.
  if want is not null then
    if not exists (select 1 from public.rolling_paper_notes where slot_index = want) then
      begin
        insert into public.rolling_paper_notes (author, message, color, pin, slot_index)
        values (au, msg, col, pn, want)
        returning * into r;
        return jsonb_build_object(
          'ok', true,
          'note', jsonb_build_object(
            'id', r.id, 'author', r.author, 'message', r.message, 'color', r.color,
            'slot_index', r.slot_index, 'created_at', r.created_at, 'updated_at', r.updated_at),
          'slot_reassigned', false);
      exception when unique_violation then
        -- 그 사이 다른 사람이 같은 자리에 붙인 경우 → 아래에서 빈 번호를 찾는다.
        null;
      end;
    end if;
  end if;

  -- 2) 원하는 자리가 찼거나 지정하지 않았으면 가장 낮은 빈 번호(1, 2, 3 ...)에 붙인다.
  for attempt in 1..5 loop
    select g into chosen
      from generate_series(1, 100000) as g
     where not exists (select 1 from public.rolling_paper_notes n where n.slot_index = g)
     order by g
     limit 1;
    begin
      insert into public.rolling_paper_notes (author, message, color, pin, slot_index)
      values (au, msg, col, pn, chosen)
      returning * into r;
      return jsonb_build_object(
        'ok', true,
        'note', jsonb_build_object(
          'id', r.id, 'author', r.author, 'message', r.message, 'color', r.color,
          'slot_index', r.slot_index, 'created_at', r.created_at, 'updated_at', r.updated_at),
        'slot_reassigned', (want is not null and r.slot_index is distinct from want));
    exception when unique_violation then
      null;
    end;
  end loop;

  return jsonb_build_object('ok', false, 'error', '빈 자리를 찾지 못했어요. 잠시 후 다시 시도해 주세요.');
end;
$$;

create or replace function public.rp_update_note(
  p_id uuid,
  p_pin text,
  p_author text,
  p_message text,
  p_color text,
  p_slot_index integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r   public.rolling_paper_notes;
  au  text := left(btrim(coalesce(p_author, '')), 30);
  msg text := left(btrim(coalesce(p_message, '')), 600);
  col text := coalesce(nullif(btrim(coalesce(p_color, '')), ''), 'yellow');
  pn  text := coalesce(p_pin, '');
  -- null 이면 지금 자리를 그대로 유지한다.
  want integer := case when p_slot_index is not null and p_slot_index > 0 then p_slot_index else null end;
begin
  select * into r from public.rolling_paper_notes where id = p_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', '이미 삭제된 포스트잇이에요.');
  end if;
  if pn <> '1234' and (r.pin is null or r.pin <> pn) then
    return jsonb_build_object('ok', false, 'error', '비밀번호가 일치하지 않습니다.');
  end if;
  if au = '' then
    return jsonb_build_object('ok', false, 'error', '작성자 이름을 입력해 주세요.');
  end if;
  if msg = '' then
    return jsonb_build_object('ok', false, 'error', '응원 메시지를 입력해 주세요.');
  end if;
  if col not in ('yellow','pink','sky','mint','apricot','lavender') then
    col := r.color;
  end if;

  if want is not null and want is distinct from r.slot_index then
    if want < 1 or want > 12 then
      return jsonb_build_object('ok', false, 'error', '자리 번호는 1번부터 12번 사이에서 선택해 주세요.');
    end if;
    if exists (select 1 from public.rolling_paper_notes where slot_index = want and id <> p_id) then
      return jsonb_build_object('ok', false, 'error', want::text || '번 자리는 이미 다른 포스트잇이 있어요. 다른 빈 자리를 선택해 주세요.');
    end if;
  end if;

  begin
    update public.rolling_paper_notes
       set author = au, message = msg, color = col,
           slot_index = coalesce(want, r.slot_index),
           updated_at = now()
     where id = p_id
    returning * into r;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', '선택한 자리는 방금 다른 포스트잇이 채워졌어요. 다른 빈 자리를 선택해 주세요.');
  end;

  return jsonb_build_object('ok', true, 'note', jsonb_build_object(
    'id', r.id, 'author', r.author, 'message', r.message, 'color', r.color,
    'slot_index', r.slot_index, 'created_at', r.created_at, 'updated_at', r.updated_at));
end;
$$;

create or replace function public.rp_delete_note(p_id uuid, p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r  public.rolling_paper_notes;
  pn text := coalesce(p_pin, '');
begin
  select * into r from public.rolling_paper_notes where id = p_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', '이미 삭제된 포스트잇이에요.');
  end if;
  if pn <> '1234' and (r.pin is null or r.pin <> pn) then
    return jsonb_build_object('ok', false, 'error', '비밀번호가 일치하지 않습니다.');
  end if;
  delete from public.rolling_paper_notes where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.rp_create_note(text, text, text, text, integer) to anon, authenticated;
grant execute on function public.rp_update_note(uuid, text, text, text, text, integer) to anon, authenticated;
grant execute on function public.rp_delete_note(uuid, text) to anon, authenticated;

-- PostgREST 스키마 캐시를 새 함수 시그니처로 새로 고친다.
notify pgrst, 'reload schema';
