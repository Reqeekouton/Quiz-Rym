/* ===== 全局状态 ===== */
const STORAGE_KEY = 'quiz_rym_v2';
const CUSTOM_BANK_KEY = 'quiz_rym_bank';

/* 取当前题库列表：内置 + 用户导入的自定义题库（自定义放最前） */
function getBankList() {
  let custom = [];
  try {
    const raw = localStorage.getItem(CUSTOM_BANK_KEY);
    if (raw) {
      const c = JSON.parse(raw);
      if (Array.isArray(c)) custom = c;
    }
  } catch (e) {}
  const ids = new Set(custom.map(b => b.id));
  return custom.concat(BANK.filter(b => !ids.has(b.id)));
}

function getDefaultBankId(list) {
  const firstReal = list.find(b => !String(b.id).startsWith('c')) || list[0];
  return firstReal ? firstReal.id : (list[0] && list[0].id) || 's1';
}

function getDefaultState() {
  const list = getBankList();
  const subjects = {};
  list.forEach(b => {
    subjects[b.id] = { name: b.name, done: {}, wrong: {} };
  });
  return { currentSubject: getDefaultBankId(list), subjects };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

function saveState(state) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
}

function ensureState() {
  const list = getBankList();
  let state = loadState();
  if (!state || !state.subjects) state = getDefaultState();
  list.forEach(b => {
    if (!state.subjects[b.id]) {
      state.subjects[b.id] = { name: b.name, done: {}, wrong: {} };
    } else {
      state.subjects[b.id].name = b.name;
      state.subjects[b.id].done = state.subjects[b.id].done || {};
      state.subjects[b.id].wrong = state.subjects[b.id].wrong || {};
    }
  });
  if (!state.subjects[state.currentSubject]) {
    state.currentSubject = getDefaultBankId(list);
  }
  return state;
}

function getBank(list, id) {
  return list.find(b => b.id === id) || list[0];
}

/* ===== 渲染科目列表 ===== */
function renderSubjects(state) {
  const list = getBankList();
  const container = document.getElementById('subjectList');
  container.innerHTML = '';
  list.forEach(b => {
    const btn = document.createElement('button');
    btn.className = 'subject-btn';
    btn.textContent = b.name;
    if (b.id === state.currentSubject) btn.classList.add('active');
    btn.addEventListener('click', () => {
      state.currentSubject = b.id;
      saveState(state);
      renderSubjects(state);
      renderStatus(state);
    });
    container.appendChild(btn);
  });
}

/* ===== 渲染统计 ===== */
function renderStatus(state) {
  const list = getBankList();
  const sub = state.subjects[state.currentSubject];
  if (!sub) return;
  const bank = getBank(list, state.currentSubject);
  const total = bank.qs.length;
  const doneKeys = Object.keys(sub.done);
  const done = doneKeys.length;
  const right = doneKeys.filter(k => sub.done[k] === true).length;
  const wrong = Object.keys(sub.wrong).length;

  document.getElementById('curSubjectName').textContent = sub.name;
  document.getElementById('bankCount').textContent = total + ' 道';
  document.getElementById('doneCount').textContent = done + ' 道';
  document.getElementById('wrongCount').textContent = wrong + ' 道';
  const dist = { single: 0, multi: 0, judge: 0 };
  bank.qs.forEach(q => {
    if (q.t === 'c') dist.single++;
    else if (q.t === 'm') dist.multi++;
    else dist.judge++;
  });
  document.getElementById('typeDist').textContent =
    `单选 ${dist.single} / 多选 ${dist.multi} / 判断 ${dist.judge}`;
  document.getElementById('accuracy').textContent =
    done > 0 ? Math.round(right / done * 100) + '%' : '—';
}

/* ===== 初始化 ===== */
function init() {
  const state = ensureState();
  saveState(state);  // 首次进入就把默认状态落盘，避免答题页读不到
  renderSubjects(state);
  renderStatus(state);

  document.getElementById('examBtn').addEventListener('click', () => {
    location.href = 'exam.html?mode=exam';
  });
  document.getElementById('practiceBtn').addEventListener('click', () => {
    location.href = 'exam.html?mode=practice';
  });
  document.getElementById('wrongBtn').addEventListener('click', () => {
    const sub = state.subjects[state.currentSubject];
    if (Object.keys(sub.wrong).length === 0) {
      alert('当前科目没有错题，先去刷几道吧～');
      return;
    }
    location.href = 'exam.html?mode=wrong';
  });
  document.getElementById('weakBtn').addEventListener('click', () => {
    location.href = 'exam.html?mode=weak';
  });
}

document.addEventListener('DOMContentLoaded', init);
