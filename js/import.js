/* ===== 导入自定义 .docx 题库 ===== */
const STORAGE_KEY = 'quiz_rym_v2';

let parsed = null;
let fileName = '';

function normalize(text) {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ').replace(/\u3000/g, ' ').trim();
}

function splitSections(text) {
  const out = {};
  let cur = null;
  text.split('\n').forEach(line => {
    const t = line.trim();
    const m = t.match(/^[一二三四五六七八九十]、?\s*(单选题|多选题|判断题)/);
    const sec = m ? m[1] : (['单选题', '多选题', '判断题'].includes(t) ? t : null);
    if (sec) { cur = sec; out[cur] = out[cur] || []; return; }
    if (cur) out[cur].push(t);
  });
  return out;
}

function parseBlocks(lines) {
  const blocks = [];
  let curBlock = null;
  lines.forEach(line => {
    const m = line.match(/^(\d+)\s*[.、．]\s*(.*)$/);
    if (m) {
      if (curBlock) blocks.push(curBlock);
      curBlock = { num: parseInt(m[1], 10), text: m[2].trim() };
    } else if (curBlock && line.trim()) {
      curBlock.text += ' ' + line.trim();
    }
  });
  if (curBlock) blocks.push(curBlock);
  return blocks;
}

const OPT_RE = /([A-F])[:：]\s*/g;

function splitOptions(qtext) {
  const hits = [];
  let m;
  OPT_RE.lastIndex = 0;
  while ((m = OPT_RE.exec(qtext)) !== null) {
    hits.push({ key: m[1].toUpperCase(), start: m.index, textStart: OPT_RE.lastIndex });
  }
  if (hits.length < 2) return { stem: qtext, options: [] };
  const opts = hits.map((h, i) => ({
    key: h.key,
    text: qtext.slice(h.textStart, i + 1 < hits.length ? hits[i + 1].start : qtext.length).trim()
  })).filter(o => o.text);
  const before = qtext.slice(0, hits[0].start).trim();
  const keys = opts.map(o => o.key);
  const ok = keys.every((k, i) => k === String.fromCharCode(65 + i));
  if (!ok) return { stem: qtext, options: [] };
  return { stem: before, options: opts };
}

function splitAnswer(text) {
  const idx = text.lastIndexOf('答案');
  if (idx < 0) return { q: text, ans: '' };
  return { q: text.slice(0, idx).trim(), ans: text.slice(idx + 2).replace(/^[：:\s]+/, '').trim() };
}

function norm(s) { return s.replace(/\s+/g, ''); }

function matchAnswerText(ans, opts) {
  const a = norm(ans);
  const out = [];
  opts.forEach(o => {
    const t = norm(o.text);
    if (t && (a === t || (t.length >= 2 && a.includes(t)) || (a.length >= 2 && t.includes(a)))) out.push(o.key);
  });
  return out;
}

function parseJudge(text, qid) {
  const { q, ans } = splitAnswer(text);
  if (!ans) return null;
  const a = norm(ans);
  let val = null;
  if (/^正确|^对|^√/.test(a)) val = true;
  else if (/^错误|^错|^×/.test(a)) val = false;
  if (val === null) return null;
  const stem = q.replace(/\s*(?:正确\s*错误|对\s*错|√\s*×)\s*$/, '').trim();
  return { t: 'j', k: 'docx#' + qid + '#', s: stem, a: val };
}

function parseChoice(texts, multi) {
  const out = [];
  let pos = -1;
  parseBlocks(texts).forEach(b => {
    pos += 1;
    const qid = pos;
    const { q, ans } = splitAnswer(b.text);
    if (!ans) return;
    const { stem, options } = splitOptions(q);
    if (!stem) return;
    const baseKey = 'docx#' + qid + '#';

    // 没有选项的题（答案是一段文字）：生成“答案+干扰项”的单选
    if (options.length < 2) {
      if (multi) return;
      const dist = ['以上都不对', '以上都对'].slice(0, 2);
      const opts2 = [ans, ...dist].slice(0, 3);
      out.push({ t: 'c', k: baseKey, s: stem, o: opts2, a: 'A' });
      return;
    }
    if (multi) {
      let parts;
      if (ans.includes('➢')) parts = ans.split('➢').map(s => s.trim());
      else parts = ans.split(/\s*[,，]\s*/).map(s => s.trim());
      parts = parts.filter(Boolean);
      let keys = [];
      parts.forEach(p => {
        const hit = matchAnswerText(p, options);
        if (hit.length) keys.push(...hit);
        else {
          // 答案里有但选项里没有——补一个选项
          options.push({ key: String.fromCharCode(65 + options.length), text: p });
          keys.push(String.fromCharCode(65 + options.length - 1));
        }
      });
      keys = Array.from(new Set(keys)).sort();
      if (keys.length < 2) return;
      out.push({ t: 'm', k: baseKey, s: stem, o: options.map(o => o.text), a: keys });
    } else {
      if (/^[A-F]$/.test(ans) && options.some(o => o.key === ans)) {
        out.push({ t: 'c', k: baseKey, s: stem, o: options.map(o => o.text), a: ans });
        return;
      }
      const hits = matchAnswerText(ans, options);
      if (hits.length >= 1) {
        out.push({ t: 'c', k: baseKey, s: stem, o: options.map(o => o.text), a: hits[0] });
      } else {
        options.push({ key: String.fromCharCode(65 + options.length), text: ans });
        out.push({ t: 'c', k: baseKey, s: stem, o: options.map(o => o.text), a: String.fromCharCode(65 + options.length - 1) });
      }
    }
  });
  return out;
}

function parseDocxText(text) {
  const secs = splitSections(normalize(text));
  return {
    singles: parseChoice(secs['单选题'] || [], false),
    multis: parseChoice(secs['多选题'] || [], true),
    judges: (secs['判断题'] || []).map((t, i) => parseJudge(t, i)).filter(Boolean)
  };
}

/* ===== 页面 ===== */
document.getElementById('fileInput').addEventListener('change', function (e) {
  const file = e.target.files[0];
  const statusEl = document.getElementById('uploadStatus');
  if (!file) return;
  if (!file.name.toLowerCase().endsWith('.docx')) {
    statusEl.textContent = '只支持 .docx 文件';
    statusEl.style.color = '#dc2626';
    return;
  }
  statusEl.textContent = '正在解析…';
  statusEl.style.color = '#64748b';
  fileName = file.name;

  const reader = new FileReader();
  reader.onload = ev => {
    mammoth.extractRawText({ arrayBuffer: ev.target.result })
      .then(res => {
        const r = parseDocxText(res.value || '');
        parsed = r;
        document.getElementById('judgeCount').textContent = r.judges.length + ' 道';
        document.getElementById('choiceCount').textContent = (r.singles.length + r.multis.length) + ' 道';
        document.getElementById('multiCount').textContent = r.multis.length + ' 道';
        document.getElementById('failCount').textContent = '0 道';
        statusEl.textContent = '解析成功：' + file.name;
        statusEl.style.color = '#166534';
        document.getElementById('saveBtn').disabled = false;
      })
      .catch(() => {
        statusEl.textContent = '解析失败，请检查文件';
        statusEl.style.color = '#dc2626';
      });
  };
  reader.readAsArrayBuffer(file);
});

document.getElementById('saveBtn').addEventListener('click', () => {
  if (!parsed) return;
  const newQs = [...parsed.singles, ...parsed.multis, ...parsed.judges];
  if (newQs.length === 0) { alert('没有解析出题目，换一份资料试试'); return; }

  let state = load() || { currentSubject: 'c1', subjects: {} };
  state.subjects = state.subjects || {};
  const id = 'c1';
  state.subjects[id] = { name: '自定义题库', done: {}, wrong: {} };
  state.currentSubject = id;
  persistState(state);

  const customBank = [{ id: id, name: '自定义题库', qs: newQs }];
  try { localStorage.setItem('quiz_rym_bank', JSON.stringify(customBank)); } catch (e) {}

  alert(`已导入 ${newQs.length} 道题，进入「自定义题库」！`);
  location.href = 'index.html';
});

function load() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch (e) { return null; }
}
function persistState(s) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch (e) {}
}
