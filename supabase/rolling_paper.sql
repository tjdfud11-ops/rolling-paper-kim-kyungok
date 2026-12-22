-- Rolling paper notes for teacher Kim Kyung-ok (Shindo Middle School)
-- Supabase SQL Editor 에서 이 파일 전체를 실행하세요. 여러 번 실행해도 안전합니다(idempotent).
create table if not exists public.rolling_paper_notes (
  id uuid primary key default gen_random_uuid(),
  author text not null,
  message text not null,
  color text not null default 'yellow' check (color in ('yellow','pink','sky','mint','apricot','lavender')),
  pin text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.rolling_paper_notes enable row level security;

-- 공개 뷰: PIN 을 뺀 컬럼만 노출한다. (테이블 직접 SELECT 는 RLS 정책이 없어 막힌다)
create or replace view public.rolling_paper_notes_public as
  select id, author, message, color, created_at, updated_at
  from public.rolling_paper_notes;

grant usage on schema public to anon, authenticated;
grant select on public.rolling_paper_notes_public to anon, authenticated;

create or replace function public.rp_create_note(p_author text, p_message text, p_color text, p_pin text)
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
  r   public.rolling_paper_notes;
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
  insert into public.rolling_paper_notes (author, message, color, pin)
  values (au, msg, col, pn)
  returning * into r;
  return jsonb_build_object('ok', true, 'note', jsonb_build_object(
    'id', r.id, 'author', r.author, 'message', r.message, 'color', r.color,
    'created_at', r.created_at, 'updated_at', r.updated_at));
end;
$$;

create or replace function public.rp_update_note(p_id uuid, p_pin text, p_author text, p_message text, p_color text)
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
  update public.rolling_paper_notes
     set author = au, message = msg, color = col, updated_at = now()
   where id = p_id
  returning * into r;
  return jsonb_build_object('ok', true, 'note', jsonb_build_object(
    'id', r.id, 'author', r.author, 'message', r.message, 'color', r.color,
    'created_at', r.created_at, 'updated_at', r.updated_at));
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

grant execute on function public.rp_create_note(text, text, text, text) to anon, authenticated;
grant execute on function public.rp_update_note(uuid, text, text, text, text) to anon, authenticated;
grant execute on function public.rp_delete_note(uuid, text) to anon, authenticated;
