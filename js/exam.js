/* ===== 刷题页 ===== */
const STORAGE_KEY = 'quiz_rym_v2';
const CUSTOM_BANK_KEY = 'quiz_rym_bank';

let mode = 'exam';
let bank = null;
let state = null;
let sub = null;
let qList = [];        // [{q, idx}]，idx = 该题在科目题库中的下标
let cur = 0;
let score = 0;
let hasAnswered = false;
let selected = [];     // 多选题已选项（选项下标）
let submitted = false;
let revealed = false;

function load() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); }
  catch (e) { return null; }
}

function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function init() {
  const params = new URLSearchParams(location.search);
  // file:// 下有些浏览器会丢掉 ?mode=，所以再用 localStorage 兜一层
  let saved = null;
  try { saved = localStorage.getItem('quiz_rym_mode'); } catch (e) {}
  mode = params.get('mode') || saved || 'exam';
  try { localStorage.setItem('quiz_rym_mode', mode); } catch (e) {}

  // 同步用户导入的自定义题库
  try {
    const raw = localStorage.getItem(CUSTOM_BANK_KEY);
    if (raw) {
      const custom = JSON.parse(raw);
      if (Array.isArray(custom) && custom.length) {
        const ids = new Set(custom.map(b => b.id));
        for (let i = BANK.length - 1; i >= 0; i--) if (ids.has(BANK[i].id)) BANK.splice(i, 1);
        custom.forEach(b => BANK.unshift(b));
      }
    }
  } catch (e) {}

  state = load();
  if (!state || !state.subjects) {
    alert('没有题库数据，请从首页进入');
    location.href = 'index.html';
    return;
  }
  sub = state.subjects[state.currentSubject];
  sub.done = sub.done || {};
  sub.wrong = sub.wrong || {};
  bank = BANK.find(b => b.id === state.currentSubject) || BANK[0];
  const all = bank.qs;

  if (mode === 'wrong') {
    document.getElementById('pageTitle').textContent = '错题重练';
    const keys = Object.keys(sub.wrong).map(Number).filter(i => all[i]);
    qList = shuffle(keys).map(i => ({ q: all[i], idx: i }));
    if (qList.length === 0) {
      showEmpty('这个科目还没有错题。<br>先去刷几道，做错的题会自动收进这里。');
      return;
    }
  } else if (mode === 'practice') {
    document.getElementById('pageTitle').textContent = '顺序练习';
    qList = all.map((q, i) => ({ q, idx: i }));
  } else if (mode === 'weak') {
    document.getElementById('pageTitle').textContent = '薄弱题练习';
    // 薄弱题：做错的 + 没做过的，优先顺序 = 错题在前，其余随机
    const wrongIdx = Object.keys(sub.wrong).map(Number).filter(i => all[i]);
    const rest = all.map((_, i) => i).filter(i => !wrongIdx.includes(i));
    const picked = shuffle(wrongIdx).concat(shuffle(rest)).slice(0, 30);
    qList = picked.map(i => ({ q: all[i], idx: i }));
  } else {
    document.getElementById('pageTitle').textContent = '考试模式';
    qList = shuffle(all.map((q, i) => ({ q, idx: i }))).slice(0, 50);
  }

  document.getElementById('pageSubtitle').textContent =
    `${sub.name} · 共 ${qList.length} 题 · ${{ exam: '考试模式', practice: '顺序练习', wrong: '错题重练', weak: '薄弱题练习' }[mode] || '刷题'}`;
  document.getElementById('totalCount').textContent = qList.length;
  renderQuestion();
}

function typeLabel(q) {
  if (q.t === 'j') return '判断题';
  if (q.t === 'm') return '多选题';
  return '单选题';
}

function correctIndices(q) {
  // 返回正确选项下标数组；判断题 0=正确 1=错误
  if (q.t === 'j') return [q.a ? 0 : 1];
  if (q.t === 'm') return q.a.map(k => k.charCodeAt(0) - 65);
  return [q.a.charCodeAt(0) - 65];
}

function optionTexts(q) {
  return q.t === 'j' ? ['正确', '错误'] : q.o;
}

function renderQuestion() {
  if (cur >= qList.length) { showResult(); return; }
  const item = qList[cur];
  const q = item.q;

  hasAnswered = false;
  submitted = false;
  revealed = false;
  selected = [];

  document.getElementById('currentIndex').textContent = cur + 1;
  document.getElementById('questionMeta').textContent = `${typeLabel(q)} · 第 ${item.idx + 1} 题`;
  document.getElementById('questionStem').textContent = q.s;

  const optBox = document.getElementById('optionList');
  optBox.innerHTML = '';
  const ansBox = document.getElementById('answerBox');
  ansBox.hidden = true;
  ansBox.className = 'answer-box';
  ansBox.textContent = '';

  const nextBtn = document.getElementById('nextBtn');
  nextBtn.disabled = true;
  nextBtn.textContent = (cur === qList.length - 1) ? '交卷' : '下一题';

  const markBtn = document.getElementById('wrongMarkBtn');
  markBtn.hidden = true;
  markBtn.disabled = false;
  markBtn.textContent = '收错题';

  document.getElementById('toggleAnswerBtn').hidden = (mode !== 'practice');

  optionTexts(q).forEach((text, i) => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.type = 'button';
    btn.textContent = q.t === 'j'
      ? (i === 0 ? '✓ 正确' : '✗ 错误')
      : String.fromCharCode(65 + i) + '. ' + text;
    btn.dataset.value = i;
    btn.addEventListener('click', () => onOptionClick(i));
    optBox.appendChild(btn);
  });
}

function onOptionClick(i) {
  const q = qList[cur].q;
  if (hasAnswered || revealed) return;

  if (q.t === 'm') {
    // 多选：点选切换，再按“提交答案”
    const at = selected.indexOf(i);
    if (at >= 0) selected.splice(at, 1);
    else selected.push(i);
    document.querySelectorAll('.option-btn').forEach(b => {
      b.classList.toggle('picked', selected.includes(Number(b.dataset.value)));
    });
    const nextBtn = document.getElementById('nextBtn');
    nextBtn.disabled = selected.length === 0;
    nextBtn.textContent = '提交答案';
    return;
  }

  // 单选 / 判断：立即判定
  grade([i]);
}

function grade(chosen) {
  const item = qList[cur];
  const q = item.q;
  const correct = correctIndices(q);
  const isRight = chosen.length === correct.length && chosen.every(v => correct.includes(v));

  hasAnswered = true;
  submitted = true;
  if (isRight) score += 1;

  // 记录进度 / 错题
  const id = item.idx;
  sub.done[id] = isRight;
  if (isRight) {
    if (mode === 'wrong') delete sub.wrong[id];
  } else {
    sub.wrong[id] = 1;
  }
  persist();

  // 高亮
  document.querySelectorAll('.option-btn').forEach(b => {
    const v = Number(b.dataset.value);
    b.disabled = true;
    if (correct.includes(v)) b.classList.add('correct');
    if (chosen.includes(v) && !correct.includes(v)) b.classList.add('wrong');
  });

  const texts = optionTexts(q);
  const ansText = (q.t === 'j' ? '' : correct.map(k => String.fromCharCode(65 + k) + '. ').join('')) +
    correct.map(k => texts[k]).join('；');
  const ansBox = document.getElementById('answerBox');
  ansBox.hidden = false;
  ansBox.className = 'answer-box ' + (isRight ? 'right' : 'wrong');
  ansBox.textContent = (isRight ? '✓ 回答正确' : '✗ 回答错误') + ' ｜ 正确答案：' + ansText;

  document.getElementById('nextBtn').disabled = false;
  document.getElementById('nextBtn').textContent = (cur === qList.length - 1) ? '交卷' : '下一题';
  document.getElementById('wrongMarkBtn').hidden = false;
  document.getElementById('wrongMarkBtn').textContent = isRight ? '已掌握' : '已收错题';
  document.getElementById('wrongMarkBtn').disabled = isRight;
}

/* ===== 下一题 / 提交多选 ===== */
document.getElementById('nextBtn').addEventListener('click', () => {
  const q = qList[cur].q;
  if (q.t === 'm' && !submitted) {
    grade(selected.slice());
    return;
  }
  cur += 1;
  renderQuestion();
});

/* ===== 看答案（顺序练习） ===== */
document.getElementById('toggleAnswerBtn').addEventListener('click', () => {
  const q = qList[cur].q;
  if (revealed) return;
  revealed = true;
  const correct = correctIndices(q);
  document.querySelectorAll('.option-btn').forEach(b => {
    b.disabled = true;
    if (correct.includes(Number(b.dataset.value))) b.classList.add('correct');
  });
  const texts = optionTexts(q);
  const ansBox = document.getElementById('answerBox');
  ansBox.hidden = false;
  ansBox.className = 'answer-box';
  ansBox.textContent = '正确答案：' +
    (q.t === 'j' ? '' : correct.map(k => String.fromCharCode(65 + k) + '. ').join('')) +
    correct.map(k => texts[k]).join('；');
  document.getElementById('nextBtn').disabled = false;
});

/* ===== 收藏到错题 ===== */
document.getElementById('wrongMarkBtn').addEventListener('click', () => {
  const id = qList[cur].idx;
  if (sub.done[id] !== false) return;
  delete sub.wrong[id];
  sub.done[id] = true;
  persist();
  const btn = document.getElementById('wrongMarkBtn');
  btn.textContent = '已掌握';
  btn.disabled = true;
});

/* ===== 空状态 ===== */
function showEmpty(html) {
  document.getElementById('questionStem').textContent = '暂无题目';
  document.getElementById('optionList').innerHTML = '';
  const box = document.getElementById('answerBox');
  box.hidden = false;
  box.className = 'answer-box';
  box.innerHTML = html + '<br><a href="index.html">返回首页 →</a>';
  document.getElementById('questionMeta').textContent = '';
  document.getElementById('pageTitle').textContent = '错题重练';
  document.getElementById('pageSubtitle').textContent = '空空如也';
  document.getElementById('totalCount').textContent = '0';
  document.getElementById('footerBar').style.display = 'none';
}

/* ===== 结算 ===== */
function showResult() {
  const card = document.getElementById('resultCard');
  card.hidden = false;
  const total = qList.length;
  const pct = total ? Math.round(score / total * 100) : 0;
  card.innerHTML = `
    <h2>答题结束</h2>
    <p class="big">${score} / ${total}</p>
    <p>正确率 ${pct}%</p>
    <div class="action-list" style="margin-top:14px;">
      <button class="action-btn primary" onclick="location.href='exam.html?mode=${mode}'">再来一次</button>
      <button class="action-btn" onclick="location.href='index.html'">返回首页</button>
    </div>`;
  document.querySelector('.question-card').style.display = 'none';
  document.getElementById('footerBar').style.display = 'none';
}

document.addEventListener('DOMContentLoaded', init);

/* 开发/自动化测试钩子：仅在 localhost、127.0.0.1 或 file:// 下暴露 */
if (location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.protocol === 'file:') {
  window.__exam = {
    get cur() { return cur; }, set cur(v) { cur = v; },
    get qList() { return qList; }, set qList(v) { qList = v; },
    render: renderQuestion
  };
}
