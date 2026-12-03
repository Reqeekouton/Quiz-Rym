/* ===== 专业槽位定义 ===== */
const SUBJECTS = [
  { id: 's1', name: '专业1' },
  { id: 's2', name: '专业2' },
  { id: 's3', name: '专业3' },
  { id: 's4', name: '专业4' },
  { id: 's5', name: '专业5' }
];

const STORAGE_KEY = 'quiz_app_state_v1';

/* ===== 状态读写 ===== */
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getDefaultState() {
  const subjects = {};
  SUBJECTS.forEach(s => {
    subjects[s.id] = {
      name: s.name,
      bank: [],      // 题库
      wrong: []      // 错题集
    };
  });
  return {
    currentSubject: 's1',
    subjects: subjects
  };
}

function ensureState() {
  let state = loadState();
  if (!state || !state.subjects) {
    state = getDefaultState();
    saveState(state);
    return state;
  }
  // 补齐缺失的槽位
  SUBJECTS.forEach(s => {
    if (!state.subjects[s.id]) {
      state.subjects[s.id] = { name: s.name, bank: [], wrong: [] };
    }
  });
  return state;
}

/* ===== 渲染专业列表 ===== */
function renderSubjects(state) {
  const container = document.getElementById('subjectList');
  container.innerHTML = '';

  SUBJECTS.forEach(s => {
    const btn = document.createElement('button');
    btn.className = 'subject-btn';
    btn.textContent = state.subjects[s.id].name;
    if (s.id === state.currentSubject) {
      btn.classList.add('active');
    }
    btn.addEventListener('click', () => {
      state.currentSubject = s.id;
      saveState(state);
      renderSubjects(state);
      renderStatus(state);
    });
    container.appendChild(btn);
  });
}

/* ===== 渲染状态卡片 ===== */
function renderStatus(state) {
  const sub = state.subjects[state.currentSubject];
  document.getElementById('bankCount').textContent = sub.bank.length + ' 道';
  document.getElementById('wrongCount').textContent = sub.wrong.length + ' 道';
}

/* ===== 初始化 ===== */
function init() {
  const state = ensureState();
  
  // 1. 渲染初始界面
  renderSubjects(state);
  renderStatus(state);

  // 2. 绑定导入题库按钮跳转
  const importBtn = document.getElementById('importBtn');
  if (importBtn) {
    importBtn.addEventListener('click', () => {
      location.href = 'import.html';
    });
  }

  // 3. 绑定开始考试按钮跳转 (带上 mode=exam 参数)
  const startExamBtn = document.getElementById('startExamBtn');
  if (startExamBtn) {
    startExamBtn.addEventListener('click', () => {
      location.href = 'exam.html?mode=exam';
    });
  }

  // 4. 绑定错题集按钮跳转 (带上 mode=wrong 参数)
  const wrongBookBtn = document.getElementById('wrongBookBtn');
  if (wrongBookBtn) {
    wrongBookBtn.addEventListener('click', () => {
      location.href = 'exam.html?mode=wrong';
    });
  }
}

document.addEventListener('DOMContentLoaded', init);