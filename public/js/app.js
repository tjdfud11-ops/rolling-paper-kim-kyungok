// 김경옥 선생님 온라인 롤링페이퍼 — 앱 로직
import { listNotes, createNote, updateNote, deleteNote } from './api.js';

const COLORS = [
  { key: 'yellow', name: '노랑' },
  { key: 'pink', name: '분홍' },
  { key: 'sky', name: '하늘' },
  { key: 'mint', name: '민트' },
  { key: 'apricot', name: '살구' },
  { key: 'lavender', name: '연보라' },
];
const COLOR_KEYS = COLORS.map((c) => c.key);
const TARGET = 12;
const TILTS = [-1.8, 1.4, -1.2, 2.0, 1.6, -2.1, 1.3, -1.5, 2.2, -1.9, 1.7, -1.3];
const MAX_AUTHOR = 20;
const MAX_MESSAGE = 200;
const ADMIN_PIN = '1234';
const MY_KEY = 'rp_my_notes_v1';
const AUTHOR_KEY = 'rp_last_author_v1';
const POLL_MS = 5000;

const els = {
  grid: document.getElementById('notesGrid'),
  counter: document.getElementById('counter'),
  status: document.getElementById('status'),
  modalRoot: document.getElementById('modalRoot'),
  toastRoot: document.getElementById('toastRoot'),
  addBtn: document.getElementById('addBtn'),
  printBtn: document.getElementById('printBtn'),
};

let notes = [];
let loaded = false;
let refreshing = false;
let highlightId = null;

// 이 기기에서 남긴 포스트잇의 PIN 기억: { [id]: '1234' }
function readMyNotes() {
  try {
    const o = JSON.parse(localStorage.getItem(MY_KEY) || '{}');
    return o && typeof o === 'object' ? o : {};
  } catch {
    return {};
  }
}
function saveMyNotes(o) {
  try {
    localStorage.setItem(MY_KEY, JSON.stringify(o));
  } catch {
    /* 저장 공간이 막혀도 글쓰기는 계속된다 */
  }
}
let myNotes = readMyNotes();

function isMine(id) {
  return Object.prototype.hasOwnProperty.call(myNotes, id);
}

function sizeClass(len) {
  if (len <= 54) return '';
  if (len <= 100) return 'txt-md';
  if (len <= 150) return 'txt-sm';
  return 'txt-xs';
}

function noteColor(color) {
  return COLOR_KEYS.includes(color) ? color : 'yellow';
}

/* --------------------------------------------------------------------------
   렌더링
   -------------------------------------------------------------------------- */

function buildNoteElement(note, index) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `note note-${noteColor(note.color)} ${sizeClass(note.message.length)}`.trim();
  btn.style.setProperty('--tilt', `${TILTS[index % TILTS.length]}deg`);
  btn.dataset.id = note.id;
  if (highlightId === note.id) btn.classList.add('just-added');
  btn.setAttribute('aria-label', `${note.author}님이 남긴 포스트잇. 눌러서 보기·수정·삭제`);

  if (isMine(note.id)) {
    const badge = document.createElement('span');
    badge.className = 'mine-badge';
    badge.textContent = '내 글';
    btn.appendChild(badge);
  }

  const msg = document.createElement('span');
  msg.className = 'note-message';
  msg.textContent = note.message;

  const author = document.createElement('span');
  author.className = 'note-author';
  author.textContent = `- ${note.author}`;

  btn.append(msg, author);
  btn.addEventListener('click', () => openViewModal(note));
  return btn;
}

function buildPlaceholder(slotIndex) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'note placeholder';
  btn.style.setProperty('--tilt', `${TILTS[slotIndex % TILTS.length]}deg`);
  btn.setAttribute('aria-label', `${slotIndex + 1}번째 빈 포스트잇 자리. 눌러서 글 남기기`);

  const num = document.createElement('span');
  num.className = 'ph-num';
  num.textContent = String(slotIndex + 1);

  const plus = document.createElement('span');
  plus.className = 'ph-plus';
  plus.setAttribute('aria-hidden', 'true');
  plus.textContent = '＋';

  const text = document.createElement('span');
  text.className = 'ph-text';
  text.textContent = '여기에 마음을 남겨보세요';

  btn.append(num, plus, text);
  btn.addEventListener('click', () =>
    openWriteModal({ color: COLORS[slotIndex % COLORS.length].key })
  );
  return btn;
}

function render() {
  const grid = els.grid;
  grid.textContent = '';

  notes.forEach((note, i) => grid.appendChild(buildNoteElement(note, i)));

  const empty = Math.max(0, TARGET - notes.length);
  for (let j = 0; j < empty; j += 1) {
    grid.appendChild(buildPlaceholder(notes.length + j));
  }

  const count = notes.length;
  els.counter.textContent = '현재 ';
  const strong = document.createElement('strong');
  strong.textContent = String(count);
  els.counter.append(strong, ` / ${TARGET}개의 마음이 모였어요`);
  if (count >= TARGET) {
    const done = document.createElement('span');
    done.className = 'done';
    done.textContent = ' 🎉 모두 모였어요!';
    els.counter.append(done);
  }
}

function setStatus(message) {
  if (!els.status) return;
  if (message) {
    els.status.textContent = message;
    els.status.hidden = false;
  } else {
    els.status.hidden = true;
    els.status.textContent = '';
  }
}

async function refresh({ initial = false } = {}) {
  if (refreshing) return;
  refreshing = true;
  try {
    const list = await listNotes();
    const changed = JSON.stringify(list) !== JSON.stringify(notes);
    notes = list;
    loaded = true;
    setStatus('');
    if (changed || initial) render();
  } catch {
    if (!loaded) {
      loaded = true;
      render();
    }
    setStatus('연결이 잠시 불안정해요. 자동으로 다시 연결하는 중…');
  } finally {
    refreshing = false;
  }
}

/* --------------------------------------------------------------------------
   토스트 · 모달
   -------------------------------------------------------------------------- */

function toast(message, isError = false) {
  const el = document.createElement('div');
  el.className = `toast${isError ? ' err' : ''}`;
  el.textContent = message;
  els.toastRoot.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 280);
  }, 2600);
}

let currentModal = null;

function onModalKeydown(e) {
  if (e.key === 'Escape') {
    e.preventDefault();
    closeModal();
  }
}

function closeModal() {
  if (!currentModal) return;
  currentModal.backdrop.remove();
  currentModal = null;
  document.removeEventListener('keydown', onModalKeydown, true);
  document.body.style.overflow = '';
}

function openModal(builder) {
  closeModal();
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  backdrop.appendChild(modal);
  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop) closeModal();
  });
  els.modalRoot.appendChild(backdrop);
  document.addEventListener('keydown', onModalKeydown, true);
  document.body.style.overflow = 'hidden';
  currentModal = { backdrop, modal };
  builder(modal);
  const closeBtn = modal.querySelector('.modal-close');
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  return modal;
}

function digitsOnly(input) {
  input.addEventListener('input', () => {
    const v = input.value.replace(/\D+/g, '').slice(0, 4);
    if (input.value !== v) input.value = v;
  });
}

function formatDate(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
  } catch {
    return '';
  }
}

/* --------------------------------------------------------------------------
   글쓰기 / 수정 모달
   -------------------------------------------------------------------------- */

function openWriteModal({ color = 'yellow', note = null, pin = '' } = {}) {
  const editing = !!note;
  let selectedColor = noteColor(color);

  openModal((modal) => {
    modal.innerHTML = `
      <button type="button" class="modal-close" aria-label="닫기">×</button>
      <h2>${editing ? '포스트잇 수정' : '포스트잇 남기기'}</h2>
      <p class="modal-sub">${
        editing
          ? '내용을 고치고 저장해 주세요.'
          : '김경옥 선생님께 전하고 싶은 마음을 적어 주세요.'
      }</p>
      <form novalidate>
        <div class="field">
          <label for="f-author">작성자 <span class="count" id="authorCount"></span></label>
          <input type="text" id="f-author" maxlength="${MAX_AUTHOR}" autocomplete="name" placeholder="예) 3학년 1반, 김○○ 드림">
        </div>
        <div class="field">
          <label for="f-message">응원 메시지 <span class="count" id="msgCount">0 / ${MAX_MESSAGE}</span></label>
          <textarea id="f-message" maxlength="${MAX_MESSAGE}" rows="4" placeholder="선생님께 남기고 싶은 한마디를 적어 주세요"></textarea>
        </div>
        <div class="field">
          <label id="colorLabel">포스트잇 색상</label>
          <div class="color-picker" role="group" aria-labelledby="colorLabel"></div>
        </div>
        <div class="field">
          <label for="f-pin">${
            editing ? '수정 권한 비밀번호' : '비밀번호 <span class="optional">선택 · 숫자 4자리</span>'
          }</label>
          <input type="password" id="f-pin" class="pin" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" placeholder="${editing ? '' : '0000'}">
          <p class="help">${
            editing
              ? '작성할 때 정한 비밀번호(관리자는 1234)입니다.'
              : '나중에 내 글을 수정하거나 삭제할 때 써요. 비워 두면 관리자만 수정·삭제할 수 있어요.'
          }</p>
        </div>
        <p class="form-error" id="formError" role="alert" hidden></p>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-act="cancel">취소</button>
          <button type="submit" class="btn btn-primary">${editing ? '수정 저장' : '포스트잇 붙이기'}</button>
        </div>
      </form>
    `;

    const form = modal.querySelector('form');
    const authorInput = modal.querySelector('#f-author');
    const msgInput = modal.querySelector('#f-message');
    const pinInput = modal.querySelector('#f-pin');
    const errorBox = modal.querySelector('#formError');
    const msgCount = modal.querySelector('#msgCount');
    const authorCount = modal.querySelector('#authorCount');
    const submitBtn = form.querySelector('button[type="submit"]');
    const picker = modal.querySelector('.color-picker');

    authorInput.value = editing ? note.author : (() => {
      try { return localStorage.getItem(AUTHOR_KEY) || ''; } catch { return ''; }
    })();
    msgInput.value = editing ? note.message : '';
    if (editing) {
      pinInput.value = pin || '';
      pinInput.readOnly = true;
    } else {
      digitsOnly(pinInput);
    }

    const updateCounts = () => {
      msgCount.textContent = `${msgInput.value.length} / ${MAX_MESSAGE}`;
      authorCount.textContent = `${authorInput.value.length} / ${MAX_AUTHOR}`;
    };
    updateCounts();
    authorInput.addEventListener('input', updateCounts);
    msgInput.addEventListener('input', updateCounts);

    // 색상 선택
    COLOR_KEYS.forEach((key) => {
      const meta = COLORS.find((c) => c.key === key);
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = `swatch sw-${key}`;
      sw.setAttribute('aria-label', `${meta.name} 포스트잇`);
      sw.setAttribute('aria-pressed', String(key === selectedColor));
      sw.addEventListener('click', () => {
        selectedColor = key;
        picker.querySelectorAll('.swatch').forEach((b) => {
          b.setAttribute('aria-pressed', String(b === sw));
        });
      });
      picker.appendChild(sw);
    });

    const showError = (msg) => {
      errorBox.textContent = msg;
      errorBox.hidden = false;
    };
    const clearError = () => {
      errorBox.hidden = true;
      errorBox.textContent = '';
    };

    form.querySelector('[data-act="cancel"]').addEventListener('click', closeModal);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearError();
      const author = authorInput.value.trim();
      const message = msgInput.value.trim();
      const pinVal = pinInput.value.trim();

      if (!author) {
        showError('작성자 이름을 입력해 주세요.');
        authorInput.focus();
        return;
      }
      if (!message) {
        showError('응원 메시지를 입력해 주세요.');
        msgInput.focus();
        return;
      }
      if (pinVal && !/^\d{4}$/.test(pinVal)) {
        showError('비밀번호는 숫자 4자리로 입력해 주세요.');
        pinInput.focus();
        return;
      }

      submitBtn.disabled = true;
      try {
        if (editing) {
          await updateNote({ id: note.id, pin: pinVal, author, message, color: selectedColor });
          highlightId = note.id;
          closeModal();
          toast('포스트잇을 수정했어요.');
          await refresh({ initial: true });
        } else {
          const created = await createNote({ author, message, color: selectedColor, pin: pinVal });
          if (pinVal) {
            myNotes[created.id] = pinVal;
            saveMyNotes(myNotes);
          }
          try { localStorage.setItem(AUTHOR_KEY, author); } catch { /* ignore */ }
          highlightId = created.id;
          closeModal();
          toast('포스트잇을 붙였어요! 🎉');
          await refresh({ initial: true });
        }
        setTimeout(() => { highlightId = null; }, 4000);
      } catch (err) {
        submitBtn.disabled = false;
        showError(err && err.message ? err.message : '저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      }
    });

    const focusTarget = editing ? msgInput : (authorInput.value ? msgInput : authorInput);
    setTimeout(() => focusTarget.focus({ preventScroll: true }), 30);
  });
}

/* --------------------------------------------------------------------------
   포스트잇 보기 · 수정 · 삭제 모달
   -------------------------------------------------------------------------- */

function buildPreview(note) {
  const el = document.createElement('div');
  el.className = `note note-${noteColor(note.color)} ${sizeClass(note.message.length)}`.trim();
  el.style.setProperty('--tilt', '-1.4deg');
  const msg = document.createElement('span');
  msg.className = 'note-message';
  msg.textContent = note.message;
  const author = document.createElement('span');
  author.className = 'note-author';
  author.textContent = `- ${note.author}`;
  el.append(msg, author);
  return el;
}

function openViewModal(note) {
  const mine = isMine(note.id);
  const storedPin = mine ? String(myNotes[note.id] || '') : '';
  const hasStoredPin = mine && /^\d{4}$/.test(storedPin);

  openModal((modal) => {
    modal.innerHTML = `
      <button type="button" class="modal-close" aria-label="닫기">×</button>
      <h2>${mine ? '내가 남긴 포스트잇' : '포스트잇'}</h2>
      <p class="modal-sub">${
        hasStoredPin
          ? '이 기기에서 남긴 글이에요. 바로 수정하거나 삭제할 수 있어요.'
          : '수정·삭제하려면 작성할 때 정한 4자리 비밀번호가 필요해요. (관리자는 1234)'
      }</p>
      <div class="preview-wrap"></div>
      <p class="modal-meta"></p>
      <div class="pin-panel">
        <div class="pin-row">
          <label for="v-pin">비밀번호</label>
          <input type="password" id="v-pin" class="pin" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" placeholder="4자리">
        </div>
        <p class="help">작성할 때 정한 비밀번호를 입력해 주세요. 잊었다면 관리자(1234)에게 요청하세요.</p>
        <p class="form-error" id="viewError" role="alert" hidden></p>
      </div>
      <div class="modal-actions" data-role="actions">
        <button type="button" class="btn btn-soft" data-act="edit">수정</button>
        <button type="button" class="btn btn-danger" data-act="delete">삭제</button>
      </div>
      <div data-role="confirm" hidden>
        <p class="form-error" style="background:#FFF3D6;color:#7a5310;">정말 삭제할까요? 삭제한 포스트잇은 되돌릴 수 없어요.</p>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-act="cancel-delete">취소</button>
          <button type="button" class="btn btn-danger" data-act="confirm-delete">정말 삭제하기</button>
        </div>
      </div>
    `;

    modal.querySelector('.preview-wrap').appendChild(buildPreview(note));
    modal.querySelector('.modal-meta').textContent = `작성일 ${formatDate(note.created_at)}`;

    const pinInput = modal.querySelector('#v-pin');
    const errorBox = modal.querySelector('#viewError');
    const actions = modal.querySelector('[data-role="actions"]');
    const confirmBox = modal.querySelector('[data-role="confirm"]');
    const editBtn = modal.querySelector('[data-act="edit"]');
    const deleteBtn = modal.querySelector('[data-act="delete"]');
    const cancelDeleteBtn = modal.querySelector('[data-act="cancel-delete"]');
    const confirmDeleteBtn = modal.querySelector('[data-act="confirm-delete"]');

    if (hasStoredPin) pinInput.value = storedPin;
    digitsOnly(pinInput);

    const showError = (msg) => {
      errorBox.textContent = msg;
      errorBox.hidden = false;
    };
    const clearError = () => {
      errorBox.hidden = true;
      errorBox.textContent = '';
    };

    const resolvePin = () => {
      const typed = pinInput.value.trim();
      const pin = hasStoredPin ? storedPin : typed;
      if (!/^\d{4}$/.test(pin)) {
        showError(typed ? '비밀번호는 숫자 4자리로 입력해 주세요.' : '비밀번호를 입력해 주세요.');
        pinInput.focus();
        return null;
      }
      return pin;
    };

    editBtn.addEventListener('click', () => {
      clearError();
      const pin = resolvePin();
      if (!pin) return;
      openWriteModal({ color: note.color, note, pin });
    });

    deleteBtn.addEventListener('click', () => {
      clearError();
      const pin = resolvePin();
      if (!pin) return;
      actions.hidden = true;
      confirmBox.hidden = false;
      confirmDeleteBtn.disabled = false;
      confirmDeleteBtn.focus({ preventScroll: true });
    });

    cancelDeleteBtn.addEventListener('click', () => {
      confirmBox.hidden = true;
      actions.hidden = false;
    });

    confirmDeleteBtn.addEventListener('click', async () => {
      const pin = hasStoredPin ? storedPin : pinInput.value.trim();
      confirmDeleteBtn.disabled = true;
      try {
        await deleteNote({ id: note.id, pin });
        if (isMine(note.id)) {
          delete myNotes[note.id];
          saveMyNotes(myNotes);
        }
        closeModal();
        toast('포스트잇을 삭제했어요.');
        await refresh({ initial: true });
      } catch (err) {
        confirmDeleteBtn.disabled = false;
        confirmBox.hidden = true;
        actions.hidden = false;
        showError(err && err.message ? err.message : '삭제하지 못했어요. 잠시 후 다시 시도해 주세요.');
      }
    });

    if (!hasStoredPin) setTimeout(() => pinInput.focus({ preventScroll: true }), 30);
  });
}

/* --------------------------------------------------------------------------
   초기화
   -------------------------------------------------------------------------- */

els.addBtn.addEventListener('click', () => openWriteModal());
els.printBtn.addEventListener('click', () => window.print());

render();
refresh({ initial: true });

setInterval(() => {
  if (document.visibilityState === 'visible' && !currentModal) refresh();
}, POLL_MS);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refresh();
});
window.addEventListener('focus', () => refresh());

// 관리자 PIN 은 RPC가 검증한다 (참고용 상수)
void ADMIN_PIN;
