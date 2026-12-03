const STORAGE_KEY = 'quiz_app_state_v1';

// 全局状态
let currentQuestions = [];
let currentIndex = 0;
let score = 0;
let wrongAnswers = []; // 记录本次做错的题
let mode = 'exam'; // 'exam' 或 'wrong'

// 初始化
function init() {
  const params = new URLSearchParams(window.location.search);
  mode = params.get('mode') || 'exam';

  const rawState = localStorage.getItem(STORAGE_KEY);
  if (!rawState) {
    alert('没有题库数据，请先导入');
    location.href = 'index.html';
    return;
  }
  const state = JSON.parse(rawState);
  const sub = state.subjects[state.currentSubject];

  if (mode === 'wrong') {
    document.getElementById('pageTitle').textContent = '错题集';
    document.getElementById('pageSubtitle').textContent = sub.name;
    currentQuestions = sub.wrong || [];
    if (currentQuestions.length === 0) {
      alert('当前没有错题');
      location.href = 'index.html';
      return;
    }
  } else {
    document.getElementById('pageTitle').textContent = '开始考试';
    document.getElementById('pageSubtitle').textContent = sub.name;
    currentQuestions = generateExam(sub.bank, sub.wrong);
  }

  // 打乱题目顺序
  currentQuestions.sort(() => Math.random() - 0.5);
  
  document.getElementById('totalCount').textContent = currentQuestions.length;
  renderQuestion();
}

// 生成考试题目（抽100道，优先抽错题最多40道）
function generateExam(bank, wrongs) {
  if (!bank || bank.length === 0) {
    alert('题库为空，请先导入');
    location.href = 'index.html';
    return [];
  }
  
  let examQuestions = [];
  const shuffledWrongs = [...wrongs].sort(() => Math.random() - 0.5);
  const takeWrongCount = Math.min(wrongs.length, 40);
  
  // 抽出 40 道错题（或全部错题）
  const selectedWrongs = shuffledWrongs.slice(0, takeWrongCount);
  examQuestions.push(...selectedWrongs);

  // 剩下的从题库随机抽（排除已经抽中的错题）
  const wrongStems = new Set(selectedWrongs.map(q => q.stem));
  const restBank = bank.filter(q => !wrongStems.has(q.stem));
  const needCount = 100 - examQuestions.length;
  
  const shuffledBank = restBank.sort(() => Math.random() - 0.5);
  examQuestions.push(...shuffledBank.slice(0, needCount));

  return examQuestions;
}

// 渲染当前题目
let hasAnswered = false;
function renderQuestion() {
  if (currentIndex >= currentQuestions.length) {
    showResult();
    return;
  }

  hasAnswered = false;
  const q = currentQuestions[currentIndex];
  
  document.getElementById('currentIndex').textContent = currentIndex + 1;
  document.getElementById('questionStem').textContent = q.stem;
  
  const optContainer = document.getElementById('optionList');
  optContainer.innerHTML = '';
  document.getElementById('nextBtn').disabled = true;
  document.getElementById('nextBtn').textContent = (currentIndex === currentQuestions.length - 1) ? '交卷' : '下一题';

  if (q.qType === 'judge') {
    renderOption('正确', true, q.answer === true);
    renderOption('错误', false, q.answer === false);
  } else {
    q.options.forEach(opt => {
      renderOption(opt.key + '. ' + opt.text, opt.key, q.answer === opt.key);
    });
  }
}

// 渲染选项并绑定点击
function renderOption(text, value, isCorrect) {
  const btn = document.createElement('button');
  btn.className = 'option-btn';
  btn.textContent = text;
  
  btn.addEventListener('click', () => {
    if (hasAnswered) return;
    hasAnswered = true;

    // 禁用所有按钮并高亮
    const allBtns = document.querySelectorAll('.option-btn');
    allBtns.forEach(b => {
      b.disabled = true;
      if (b.textContent === text) {
        b.classList.add(isCorrect ? 'correct' : 'wrong');
      } else {
        // 显示正确选项
        const isThisCorrect = (b.textContent === (String(value) || b.textContent));
        // 简单判断：如果它是对应的正确答案样式，给绿色
      }
    });

    // 如果错了，记录到错题集，也记录到本次答题错误
    if (!isCorrect) {
      wrongAnswers.push(currentQuestions[currentIndex]);
    } else {
      score++;
    }

    document.getElementById('nextBtn').disabled = false;
  });

  document.getElementById('optionList').appendChild(btn);
}

// 下一题
document.getElementById('nextBtn').addEventListener('click', () => {
  currentIndex++;
  renderQuestion();
});

// 结算
function showResult() {
  document.getElementById('mainContent').innerHTML = `
    <div class="status-card" style="text-align:center; padding: 32px;">
      <h2 style="margin-top:0;">答题结束</h2>
      <p style="font-size: 24px; font-weight: bold; color: #2563eb;">得分：${score}</p>
      <p>答对 ${score} 题，答错 ${wrongAnswers.length} 题</p>
      <button class="action-btn primary" style="margin-top:20px;" onclick="location.href='index.html'">返回主页面</button>
    </div>
  `;
  document.getElementById('footerBar').style.display = 'none';

  // 保存错题到 state
  if (mode === 'exam' || mode === 'wrong') {
    const rawState = localStorage.getItem(STORAGE_KEY);
    if (rawState) {
      const state = JSON.parse(rawState);
      const sub = state.subjects[state.currentSubject];
      
      // 如果是考试模式，把新错题加进错题集（去重）
      if (mode === 'exam' && wrongAnswers.length > 0) {
        const existingStems = new Set(sub.wrong.map(q => q.stem));
        wrongAnswers.forEach(q => {
          if (!existingStems.has(q.stem)) {
            sub.wrong.push(q);
          }
        });
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      }
      
      // 如果是错题集模式，把做对的从错题集里删掉
      if (mode === 'wrong') {
        const newWrongs = sub.wrong.filter(w => !wrongAnswers.includes(w));
        sub.wrong = newWrongs;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      }
    }
  }
}

document.addEventListener('DOMContentLoaded', init);