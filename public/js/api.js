// Supabase REST/RPC 데이터 레이어 (의존성 없는 fetch 기반)
// · 읽기: rolling_paper_notes_public 뷰 (PIN 컬럼 제외)
// · 쓰기/수정/삭제: PIN 검증을 포함한 security definer RPC

const cfg = window.RP_CONFIG || {};
const BASE = String(cfg.supabaseUrl || '').replace(/\/+$/, '');
const KEY = String(cfg.supabaseAnonKey || '');

function authHeaders(extra = {}) {
  return {
    apikey: KEY,
    Authorization: `Bearer ${KEY}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function parse(res) {
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const msg =
      (data && (data.message || data.hint || data.error || data.error_description)) ||
      `요청이 실패했어요 (HTTP ${res.status})`;
    throw new Error(msg);
  }
  return data;
}

export async function listNotes() {
  const url =
    `${BASE}/rest/v1/rolling_paper_notes_public` +
    `?select=id,author,message,color,slot_index,created_at,updated_at` +
    `&order=slot_index.asc.nullsfirst,created_at.asc`;
  const res = await fetch(url, { headers: authHeaders(), cache: 'no-store' });
  const data = await parse(res);
  return Array.isArray(data) ? data : [];
}

async function rpc(name, args) {
  const res = await fetch(`${BASE}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(args),
  });
  const data = await parse(res);
  if (!data || data.ok !== true) {
    throw new Error((data && data.error) || '요청을 처리하지 못했어요.');
  }
  return data;
}

export async function createNote({ author, message, color, pin, slotIndex = null }) {
  const data = await rpc('rp_create_note', {
    p_author: author,
    p_message: message,
    p_color: color,
    p_pin: pin || '',
    p_slot_index: slotIndex,
  });
  return { note: data.note, slotReassigned: data.slot_reassigned === true };
}

export async function updateNote({ id, pin, author, message, color, slotIndex = null }) {
  const data = await rpc('rp_update_note', {
    p_id: id,
    p_pin: pin || '',
    p_author: author,
    p_message: message,
    p_color: color,
    p_slot_index: slotIndex,
  });
  return data.note;
}

export async function deleteNote({ id, pin }) {
  await rpc('rp_delete_note', { p_id: id, p_pin: pin || '' });
  return true;
}
