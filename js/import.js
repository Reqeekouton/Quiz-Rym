// 复用主程序的本地存储 key
const STORAGE_KEY = 'quiz_app_state_v1';

// 简单解析器逻辑（直接搬过来）
function normalize(text) {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function matchQuestionStart(line) {
  const m = line.match(/^\s*(\d+)\s*[.、．·]\s*(.+)$/);
  return m ? { num: parseInt(m[1], 10), text: m[2].trim() } : null;
}

function matchSingleOption(line) {
  const m = line.match(/^\s*[\(（]?([A-Da-d])[\)）]?\s*[.、．:：]\s*(.+)$/);
  return m ? { key: m[1].toUpperCase(), text: m[2].trim() } : null;
}

function matchMultiOptions(line) {
  const regex = /(^|[\s\u3000])[\(（]?([A-Da-d])[\)）]?\s*[.、．:：]\s*/g;
  const hits = [];
  let m;
  while ((m = regex.exec(line)) !== null) {
    hits.push({ key: m[2].toUpperCase(), index: m.index + m[1].length, end: regex.lastIndex });
  }
  if (hits.length < 2) return null;
  for (let i = 1; i < hits.length; i++) {
    if (hits[i].key.charCodeAt(0) !== hits[i - 1].key.charCodeAt(0) + 1) return null;
  }
  const options = [];
  for (let i = 0; i < hits.length; i++) {
    const start = hits[i].end;
    const end = (i + 1 < hits.length) ? hits[i + 1].index : line.length;
    const text = line.slice(start, end).trim();
    if (text) options.push({ key: hits[i].key, text: text });
  }
  return options.length >= 2 ? options : null;
}

function matchOptions(line) {
  const multi = matchMultiOptions(line);
  if (multi) return multi;
  const single = matchSingleOption(line);
  if (single) return [single];
  return null;
}

function matchAnswer(line) {
  const m = line.match(/^\s*(?:正确)?答案\s*[:：]\s*([A-Da-d]|正确|错误|对|错|√|×)\s*$/);
  if (!m) return null;
  const v = m[1].trim();
  if (v === '正确' || v === '对' || v === '√') return { type: 'judge', value: true };
  if (v === '错误' || v === '错' || v === '×') return { type: 'judge', value: false };
  return { type: 'choice', value: v.toUpperCase() };
}

function matchAnalysis(line) {
  const m = line.match(/^\s*解析\s*[:：]\s*(.+)$/);
  return m ? m[1].trim() : null;
}

function parseQuestions(rawText) {
  const lines = normalize(rawText).split('\n');
  const judges = [];
  const choices = [];
  let i = 0;

  while (i < lines.length) {
    const qs = matchQuestionStart(lines[i]);
    if (!qs) { i++; continue; }

    const block = { num: qs.num, stem: qs.text, options: [], answer: null, qType: null, analysis: null, answerLineNo: null };
    let j = i + 1;

    while (j < lines.length) {
      if (matchQuestionStart(lines[j])) break;
      const cur = lines[j];
      const opts = matchOptions(cur);
      if (opts) { opts.forEach(o => block.options.push(o)); j++; continue; }
      const ans = matchAnswer(cur);
      if (ans) { block.answer = ans.value; block.qType = ans.type; block.answerLineNo = j; j++; continue; }
      const ana = matchAnalysis(cur);
      if (ana) { block.analysis = ana; j++; continue; }
      if (cur.trim() !== '' && block.answerLineNo === null) block.stem += ' ' + cur.trim();
      j++;
    }

    block.stem = block.stem.replace(/[\(（]\s*[\)）]\s*$/, '').trim();

    if (block.qType === 'judge') judges.push(block);
    else if (block.qType === 'choice' && block.options.length >= 2) {
      const keys = block.options.map(o => o.key);
      if (keys.includes(block.answer)) choices.push(block);
    }
    i = j;
  }
  return { judges, choices };
}

// ===== 页面逻辑 =====
let parsedData = null;

document.getElementById('fileInput').addEventListener('change', function (e) {
  const file = e.target.files[0];
  const statusEl = document.getElementById('uploadStatus');
  if (!file) return;

  if (!file.name.toLowerCase().endsWith('.docx')) {
    statusEl.textContent = '只支持 .docx 文件';
    statusEl.style.color = '#dc2626';
    return;
  }

  statusEl.textContent = '正在解析...';
  statusEl.style.color = '#64748b';

  const reader = new FileReader();
  reader.onload = function (ev) {
    mammoth.extractRawText({ arrayBuffer: ev.target.result })
      .then(res => {
        const text = res.value || '';
        parsedData = parseQuestions(text);

        document.getElementById('judgeCount').textContent = parsedData.judges.length + ' 道';
        document.getElementById('choiceCount').textContent = parsedData.choices.length + ' 道';
        document.getElementById('failCount').textContent = '0 道'; // 简化版暂不显示具体失败项

        statusEl.textContent = '解析成功：' + file.name;
        document.getElementById('saveBtn').disabled = false;
      })
      .catch(err => {
        statusEl.textContent = '解析失败，请检查文件';
        statusEl.style.color = '#dc2626';
      });
  };
  reader.readAsArrayBuffer(file);
});

// 保存逻辑
document.getElementById('saveBtn').addEventListener('click', function () {
  if (!parsedData) return;

  const rawState = localStorage.getItem(STORAGE_KEY);
  let state = rawState ? JSON.parse(rawState) : null;

  if (!state || !state.subjects) {
    alert('主页面数据未初始化，请先回主页面刷新一下');
    return;
  }

  const currentId = state.currentSubject;
  const sub = state.subjects[currentId];

  // 合并题库：清除旧的，存入新的（你也可以改成追加）
  sub.bank = [...parsedData.judges, ...parsedData.choices];
  sub.wrong = []; // 重新导入时清空错题

  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  
  alert(`成功导入 ${sub.bank.length} 道题到「${sub.name}」！`);
  location.href = 'index.html';
});