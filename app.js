/* Token 年报生成器 · 界面
 * 依赖: engine.js (TokenEngine), 可选 gsap / canvas-confetti (加载失败也能用, 只是没有动效)
 */
(() => {
'use strict';
const E = window.TokenEngine;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const G = window.gsap || null;
const ANIM = !!G && !RM;
if (!ANIM) document.documentElement.classList.add('noanim');
const tick = () => new Promise(r => setTimeout(r, 0));

/* ---------------- 格式 ---------------- */
const nf = n => Math.round(n || 0).toLocaleString('en-US');
const trimz = s => (s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s);
function cnParts(n) {
  n = Math.max(0, n || 0);
  if (n >= 1e8) { const v = n / 1e8; return [trimz(v.toFixed(v >= 100 ? 1 : 2)), '亿']; }
  if (n >= 1e4) { const v = n / 1e4; return [v >= 100 ? nf(v) : trimz(v.toFixed(1)), '万']; }
  return [nf(n), ''];
}
const cn = n => cnParts(n).join(' ').trim();
const usd = n => '$' + (n >= 100 ? nf(n) : trimz((n || 0).toFixed(2)));
const cny = n => '¥' + (n >= 100 ? nf(n) : trimz((n || 0).toFixed(2)));
const pct = (a, b = 1, d = 1) => (b ? trimz((a / b * 100).toFixed(d)) : '0') + '%';
const pad = n => String(n).padStart(2, '0');
const dayIdx = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
const fromIdx = i => new Date(i * 864e5).toISOString().slice(0, 10);
const WD = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const wdOf = s => WD[(new Date(dayIdx(s) * 864e5).getUTCDay() + 6) % 7];
const md = s => `${+s.slice(5, 7)} 月 ${+s.slice(8, 10)} 日`;
const ymd = s => `${s.slice(0, 4)} 年 ${md(s)}`;
const hm = (h, m) => `${h}:${pad(m)}`;
const hrs = h => (h >= 1 ? trimz(h.toFixed(h >= 100 ? 0 : 1)) + ' 小时' : Math.max(1, Math.round(h * 60)) + ' 分钟');
const sum = a => a.reduce((x, y) => x + y, 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const monthStart = s => s.slice(0, 8) + '01';
const monthEnd = s => { const y = +s.slice(0, 4), m = +s.slice(5, 7); return `${y}-${pad(m)}-${pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}`; };
function readTime(tokens) { // 1 token ≈ 0.75 词, 每分钟 250 词, 不吃不睡
  const min = tokens * 0.75 / 250, d = min / 60 / 24;
  if (d >= 365) return [trimz((d / 365).toFixed(1)), '年'];
  if (d >= 1) return [trimz(d.toFixed(1)), '天'];
  return [trimz((min / 60).toFixed(1)), '小时'];
}

/* ---------------- 图标 ---------------- */
const GL = {
  spark: '<path d="M12 3.5 13.8 10 20.5 12l-6.7 2L12 20.5 10.2 14 3.5 12l6.7-2z"/>',
  flame: '<path d="M12 21c4 0 7-2.8 7-6.8 0-3.6-2.6-5.6-4-8.2-.6 2-1.6 3-3 3.6.3-2.6-.8-5-3-6.6.4 3.4-4 5.8-4 11.2C5 18.2 8 21 12 21z"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  bolt: '<path d="M13 2.5 4.5 13.5H12l-1 8 8.5-11H12z"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9.5 2.5h5"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  loop: '<path d="M7.5 15.5c-2 0-3.5-1.6-3.5-3.5s1.5-3.5 3.5-3.5c3.5 0 5.5 7 9 7 2 0 3.5-1.6 3.5-3.5s-1.5-3.5-3.5-3.5c-3.5 0-5.5 7-9 7z"/>',
  hourglass: '<path d="M7 3h10M7 21h10M8 3c0 4 4 5 4 9s-4 5-4 9M16 3c0 4-4 5-4 9s4 5 4 9"/>',
  chat: '<path d="M5 5.5h14a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2h-7l-4.5 3.5V17H5a2 2 0 0 1-2-2V7.5a2 2 0 0 1 2-2z"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-.8-1.5-1.2-2.8-1.2-1.6 0-2.8.8-2.8 2s1.2 1.7 2.8 2 2.8.8 2.8 2-1.2 2-2.8 2c-1.3 0-2.4-.5-2.9-1.3M12 6.5v11"/>',
  folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2H10l2 2h6.5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  poster: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8.5 15.5 11 13l2 2 2.5-3"/><circle cx="9.5" cy="8" r="1.4"/>',
  swap: '<path d="M7 4 3.5 7.5 7 11M3.5 7.5H17M17 13l3.5 3.5L17 20M20.5 16.5H7"/>',
  warn: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  x: '<path d="M7 7l10 10M17 7 7 17"/>',
  server: '<rect x="4" y="4" width="16" height="7" rx="2"/><rect x="4" y="13" width="16" height="7" rx="2"/><path d="M8 7.5h.01M8 16.5h.01"/>',
};
const ico = (k, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${GL[k] || ''}</svg>`;

/* 换算用的小物件 (40×40, 填色) */
const OBJ = {
  phone: '<rect x="11" y="2.5" width="18" height="35" rx="5" fill="currentColor"/><rect x="13" y="5" width="14" height="30" rx="3" fill="#8fd3ff"/><rect x="17" y="6.5" width="6" height="2.2" rx="1.1" fill="currentColor"/>',
  laptop: '<rect x="7" y="8" width="26" height="18" rx="2.5" fill="currentColor"/><rect x="9" y="10" width="22" height="14" rx="1" fill="#c7e3ff"/><path d="M3 28h34l-2.4 3.5H5.4z" fill="currentColor"/>',
  buds: '<rect x="8" y="6" width="9" height="12" rx="4.5" fill="currentColor"/><rect x="12" y="15" width="3.6" height="16" rx="1.8" fill="currentColor"/><rect x="23" y="6" width="9" height="12" rx="4.5" fill="currentColor"/><rect x="24.4" y="15" width="3.6" height="16" rx="1.8" fill="currentColor"/>',
  cup: '<path d="M9 12h19l-2.2 21a3 3 0 0 1-3 2.6h-8.6a3 3 0 0 1-3-2.6z" fill="currentColor"/><rect x="7.5" y="8" width="22" height="5" rx="2.5" fill="currentColor"/><path d="M11 19h15l-.5 5H11.5z" fill="#ffcc80"/><path d="M27 17h3a3.5 3.5 0 0 1 0 7h-3.6" fill="none" stroke="currentColor" stroke-width="2.4"/>',
  bowl: '<path d="M4 17h32a16 13 0 0 1-32 0z" fill="currentColor"/><path d="M12 15c0-4 2-6 2-9M18 15c0-4 2-6 2-9M24 15c0-4 2-6 2-9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="13" y="31" width="14" height="4" rx="2" fill="currentColor"/>',
  pot: '<rect x="5" y="15" width="30" height="16" rx="5" fill="currentColor"/><rect x="2" y="17" width="5" height="4" rx="2" fill="currentColor"/><rect x="33" y="17" width="5" height="4" rx="2" fill="currentColor"/><path d="M20 15v16" stroke="#ff9f0a" stroke-width="2.4"/><path d="M13 12c0-3 2-3 2-6M25 12c0-3 2-3 2-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  leg: '<path d="M24.5 4.5c6.5 0 11 4.6 11 10.6 0 6.3-5.3 10.4-11.7 10.4-2.2 0-3.6.8-5 2.2l-3.4 3.4a3.6 3.6 0 1 1-4.6 4.6 3.6 3.6 0 1 1-4.6-4.6 3.6 3.6 0 0 1 4.6-.4l3.4-3.4c1.4-1.4 2.2-2.8 2.2-5C14.4 9.8 18.2 4.5 24.5 4.5z" fill="currentColor"/><path d="M22 10c3-1.5 7-.5 8.5 2.5" fill="none" stroke="#ffb340" stroke-width="2.4" stroke-linecap="round"/>',
  card: '<rect x="4" y="9" width="32" height="22" rx="4" fill="currentColor"/><rect x="4" y="14" width="32" height="4" fill="#ffd60a"/><rect x="8" y="23" width="10" height="3" rx="1.5" fill="#fff"/>',
};
const ITEMS = [
  { id: 'iphone', name: 'iPhone 17 Pro', unit: '台', cny: 8999, obj: 'phone', note: 'iPhone 17 Pro 国行 256GB 起售价 ¥8,999' },
  { id: 'mac', name: 'MacBook Air', unit: '台', cny: 7999, obj: 'laptop', note: '13 英寸 MacBook Air (M4) 国行起售价 ¥7,999' },
  { id: 'buds', name: 'AirPods Pro 3', unit: '副', cny: 1899, obj: 'buds', note: 'AirPods Pro 3 国行售价 ¥1,899' },
  { id: 'pro', name: '个月 Claude Pro', chip: 'Claude Pro', unit: '', usd: 20, obj: 'card', note: 'Claude Pro 月付 $20' },
  { id: 'max', name: '个月 Claude Max', chip: 'Claude Max', unit: '', usd: 200, obj: 'card', note: 'Claude Max 20x 月付 $200' },
  { id: 'v50', name: '次疯狂星期四', chip: 'V 我 50', unit: '', cny: 50, obj: 'leg', note: '疯狂星期四按「V 我 50」计' },
  { id: 'coffee', name: '杯咖啡', chip: '咖啡', unit: '', cny: 15, obj: 'cup', note: '一杯咖啡按 ¥15 计' },
  { id: 'hotpot', name: '顿火锅', chip: '火锅', unit: '', cny: 120, obj: 'pot', note: '火锅按人均 ¥120 计' },
];
const objSvg = (k, extra = '') => `<svg viewBox="0 0 40 40" ${extra}>${OBJ[k]}</svg>`;

/* 工具图标: 圆角方块 + 字母, 不使用任何官方标志 */
const APPC = {
  codex: ['#64d2ff', '#0a84ff'], claude: ['#ffb340', '#ff6b00'], agy: ['#4cd964', '#00a884'], dsh: ['#7d7aff', '#3634a3'],
  opencode: ['#636366', '#1c1c1e'], workbuddy: ['#ff6482', '#d70040'], zcode: ['#40c8e0', '#0a7e8c'], grokbuild: ['#aeaeb2', '#48484a'],
  'claude-desktop': ['#ffe066', '#ffb000', 1], gemini: ['#6ea8ff', '#2f5fd0'], kimi: ['#3a3a3c', '#000'], qoder: ['#30d158', '#0b8f5a'],
  copilot: ['#8e8e93', '#3a3a3c'], codebuddy: ['#5ac8fa', '#5856d6'], hermes: ['#ff9f0a', '#ff375f'],
};
const FALL = [['#ff9f0a', '#ff375f'], ['#30d158', '#0b8f5a'], ['#5ac8fa', '#5856d6'], ['#ff453a', '#c3241b'], ['#66d4cf', '#0a7e8c']];
function appColor(id) {
  if (APPC[id]) return APPC[id];
  let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return FALL[Math.abs(h) % FALL.length];
}
function mono(name) {
  if (/[\u4e00-\u9fff]/.test(name)) return name.replace(/[^\u4e00-\u9fff]/g, '').slice(0, 1) || '?';
  const w = String(name).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/);
  if (w.length > 1) return (w[0][0] + w[1][0]).toUpperCase();
  const s = w[0] || '?';
  return s[0].toUpperCase() + (s[1] || '');
}
const appIcon = (id, name, cls = '') => { const [a, b, dark] = appColor(id); return `<span class="appi ${dark ? 'dark' : ''} ${cls}" style="--a:${a};--b:${b}">${esc(mono(name))}</span>`; };
const COLORS = ['#007aff', '#ff2d55', '#ff9500', '#ffcc00', '#34c759', '#5ac8fa', '#5856d6'];

/* ---------------- 状态 ---------------- */
const S = { stats: null, years: [], year: null, demo: false, files: [], groups: [], rate: 7.2, conv: 'iphone', view: 'home', dm: !RM };
const cur = () => (S.stats ? S.stats[S.year] : null);
let DL = null;
try { const p = window.claude && window.claude.use && window.claude.use('downloads'); if (p && p.then) p.then(d => { DL = d; }).catch(() => {}); } catch (e) { /* 本地打开时没有 */ }

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2200);
}

/* 分段控件 */
function segCtl(el, opts, val, onChange) {
  el.innerHTML = `<div class="seg" role="group">${opts.map(o => `<button type="button" data-v="${esc(o.v)}" aria-pressed="${String(o.v) === String(val)}">${esc(o.label)}</button>`).join('')}<i></i></div>`;
  const seg = el.firstElementChild, th = seg.lastElementChild, n = opts.length;
  const place = () => { const k = Math.max(0, opts.findIndex(o => String(o.v) === String(val))); th.style.width = `calc((100% - 4px) / ${n})`; th.style.transform = `translateX(${k * 100}%)`; };
  place();
  seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    val = b.dataset.v; $$('button', seg).forEach(x => x.setAttribute('aria-pressed', x === b)); place(); onChange(val);
  });
}

/* ---------------- 首页 ---------------- */
function setDrop(k) { ['idle', 'busy', 'done', 'err'].forEach(x => { $('#d-' + x).hidden = x !== k; }); }
(function decoratePreview() {
  const g = $('#pvgrid'); if (g) { let h = ''; for (let i = 0; i < 84; i++) { const v = (Math.sin(i * 1.7) + Math.sin(i * .37) * 1.3 + 2.3) / 4.6; h += `<i style="opacity:${(.12 + v * .88).toFixed(2)}"></i>`; } g.innerHTML = h; }
  const b = $('#pvbars'); if (b) { let h = ''; for (let i = 0; i < 18; i++) h += `<i class="${i === 11 ? 'p' : ''}" style="height:${i === 11 ? 100 : 12 + Math.abs(Math.sin(i * 1.3)) * 55}%"></i>`; b.innerHTML = h; }
})();

const fileIn = $('#file');
fileIn.addEventListener('change', () => { const fs = [...fileIn.files]; fileIn.value = ''; if (fs.length) addFiles(fs); });
$('#pick').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileIn.click(); } });
$('#demo').addEventListener('click', loadDemo);
$('#retry').addEventListener('click', () => { setDrop(S.files.length ? 'done' : 'idle'); fileIn.click(); });
$('#again').addEventListener('click', () => { S.files = []; S.stats = null; S.demo = false; setDrop('idle'); });
$('#addmore').addEventListener('click', () => fileIn.click());
$('#play').addEventListener('click', () => openStory(0));
$('#toreport').addEventListener('click', showReport);
let dragN = 0;
const hasFiles = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
addEventListener('dragenter', e => { if (!hasFiles(e) || $('#home').hidden) return; dragN++; $('#dropmask').hidden = false; $('#drop').classList.add('over'); });
addEventListener('dragleave', e => { if (!hasFiles(e)) return; if (--dragN <= 0) { dragN = 0; $('#dropmask').hidden = true; $('#drop').classList.remove('over'); } });
addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
addEventListener('drop', e => {
  if (!hasFiles(e)) return; e.preventDefault(); dragN = 0; $('#dropmask').hidden = true; $('#drop').classList.remove('over');
  const fs = [...e.dataTransfer.files]; if (fs.length && !$('#home').hidden) addFiles(fs);
});

function progress(p) {
  const f = p.total ? p.read / p.total : 0;
  $('#ringfg').style.strokeDashoffset = (169.6 * (1 - f)).toFixed(1);
  const mb = x => (x / 1048576).toFixed(1);
  $('#busy-p').textContent = `已读取 ${mb(p.read)} / ${mb(p.total)} MB · ${cn(p.rows)} 条记录`;
}

/* 多份导出: 逐个解析, 存在 S.files 里, 然后合并统计。再拖进来的文件会追加 */
async function addFiles(list) {
  if (S.demo) { S.files = []; S.demo = false; }
  const items = list.map(f => (typeof f === 'string' ? { name: 'test.sql', size: f.length, src: f } : typeof f.text === 'string' ? { name: f.name, size: f.text.length, src: f.text } : { name: f.name, size: f.size, src: f }));
  const total = sum(items.map(f => f.size)) || 1, skipped = [];
  let done = 0;
  setDrop('busy');
  try {
    for (const [i, it] of items.entries()) {
      if (S.files.some(f => f.name === it.name && f.size === it.size)) { skipped.push(it.name + '（已经加过了）'); done += it.size; continue; }
      $('#busy-t').textContent = items.length > 1 ? `正在解析 ${i + 1}/${items.length}：${it.name}` : '正在解析 ' + it.name;
      const db = await E.parseDump(it.src, p => progress({ read: done + p.read, total, rows: p.rows }));
      done += it.size;
      if (!db.tables.usage_daily_rollups && !db.tables.proxy_request_logs) { skipped.push(it.name); continue; }
      S.files.push({ name: it.name, size: it.size, db, label: '' });
    }
    if (!S.files.length) throw new Error('notables');
    $('#busy-t').textContent = '正在合并统计…'; await tick();
    rebuild();
    afterData();
    if (skipped.length) toast('跳过了：' + skipped.join('、'));
  } catch (e) {
    console.error(e);
    $('#err-p').textContent = e.message === 'notables'
      ? '文件里没有找到 usage_daily_rollups 或 proxy_request_logs 表。请确认它是 CC Switch 导出的数据库 .sql 文件。'
      : e.message === 'empty' ? '找到了用量表，但里面还没有任何记录。用一段时间再来吧。' : '文件格式没能识别：' + e.message;
    setDrop('err');
  }
}

/* 来源名: 用户填的 > 文件名里猜 > 电脑 N */
function guessLabel(names) {
  const t = names.join(' ').toLowerCase();
  if (/公司|单位|办公|工作|company|office|work(?!buddy)|corp/.test(t)) return '公司';
  if (/个人|家|自己|私|home|personal|mine/.test(t)) return '个人';
  if (/笔记本|laptop|macbook|mbp/.test(t)) return '笔记本';
  return '';
}
function rebuild() {
  const pdb = E.merge(S.files.map(f => f.db));
  const srcs = pdb._unified.sources;
  const used = new Set();
  srcs.forEach((g, i) => {
    const fs = g.files.map(k => S.files[k]);
    let lab = (fs.find(f => f.label) || {}).label || guessLabel(fs.map(f => f.name));
    if (!lab || used.has(lab)) lab = lab ? `${lab} ${i + 1}` : `电脑 ${i + 1}`;
    used.add(lab); g.label = lab; fs.forEach(f => { f.label = lab; f.group = i; });
  });
  S.groups = srcs.map(g => ({ label: g.label, files: g.files.slice() }));
  const ys = E.years(pdb).filter(y => y.tokens > 0);
  if (!ys.length) throw new Error('empty');
  const stats = {};
  for (const y of ys) { const s = E.computeStats(pdb, y.year); if (s) stats[y.year] = s; }
  S.stats = stats;
}

function pickYear() {
  const ys = Object.keys(S.stats).map(Number).sort((a, b) => b - a);
  S.years = ys;
  const ok = ys.find(y => S.stats[y].totals.activeDays >= 14);
  return ok || ys.slice().sort((a, b) => S.stats[b].totals.tokens - S.stats[a].totals.tokens)[0];
}

function afterData(keepYear) {
  if (!keepYear || !S.stats[S.year]) S.year = pickYear();
  else S.years = Object.keys(S.stats).map(Number).sort((a, b) => b - a);
  const s = cur();
  setDrop('done');
  $('#done-t').textContent = `${S.year} 年报已生成${S.demo ? '（示例）' : ''}`;
  $('#done-p').textContent = `${s.totals.activeDays} 天 · ${nf(s.totals.req)} 次请求 · ${cn(s.totals.tokens)} token`;
  const ysEl = $('#yearseg');
  if (S.years.length > 1) {
    segCtl(ysEl, S.years.map(y => ({ v: y, label: y + ' 年' })), S.year, v => { S.year = +v; afterData(true); });
  } else ysEl.innerHTML = '';
  renderSources();
  $('#addmore').parentElement.hidden = $('#addmore').hidden && !ysEl.innerHTML;
  if (ANIM && !keepYear) G.from('.check', { scale: 0, rotate: -90, duration: .7, ease: 'back.out(2.2)' });
}

const SRC_C = ['#007aff', '#ff2d55', '#ff9500', '#34c759', '#5856d6', '#00c7be'];
function renderSources() {
  const el = $('#srcs'), s = cur();
  if (!S.files.length) { el.innerHTML = ''; $('#addmore').hidden = true; return; }
  $('#addmore').hidden = S.demo;
  const multi = S.groups.length > 1;
  const kb = n => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  el.innerHTML = S.groups.map((g, i) => {
    const fs = g.files.map(k => S.files[k]), src = s && s.sources ? s.sources[i] : null;
    const info = src ? `${cn(src.t)} token · ${src.days} 天` : kb(sum(fs.map(f => f.size)));
    return `<div class="src" data-g="${i}"><i class="dot" style="background:${SRC_C[i % SRC_C.length]}"></i>
      <div class="nm"><b>${fs.map(f => esc(f.name)).join(' + ')}</b><span>${info}${fs.length > 1 ? ` · 同一台电脑的 ${fs.length} 次导出，重叠部分只算一次` : ''}</span></div>
      ${multi ? `<input class="lbl" list="lbls" maxlength="8" value="${esc(g.label)}" aria-label="给这份数据起个名字" ${S.demo ? 'readonly' : ''}>` : ''}
      ${S.demo ? '' : `<button class="x" type="button" aria-label="移除这份数据">${ico('x')}</button>`}</div>`;
  }).join('') + (multi ? '' : `<p class="srctip">公司和家里分开用、或者有好几台电脑？把每台的导出都拖进来，会自动合并去重。</p>`);
}
$('#srcs').addEventListener('change', e => {
  const inp = e.target.closest('.lbl'); if (!inp) return;
  const g = +inp.closest('.src').dataset.g, v = inp.value.trim().slice(0, 8);
  if (!v) { inp.value = S.groups[g].label; return; }
  S.groups[g].files.forEach(k => { S.files[k].label = v; });
  rebuild(); afterData(true);
});
$('#srcs').addEventListener('click', e => {
  const b = e.target.closest('.x'); if (!b) return;
  const g = +b.closest('.src').dataset.g, drop = new Set(S.groups[g].files);
  S.files = S.files.filter((_, k) => !drop.has(k));
  if (!S.files.length) { S.stats = null; setDrop('idle'); return; }
  try { rebuild(); afterData(true); } catch (err) { S.files = []; S.stats = null; setDrop('idle'); }
});

/* ---------------- 示例数据 ---------------- */
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function demoDB() {
  const R = mulberry(20261218);
  const now = new Date();
  const Y = now.getMonth() < 1 ? now.getFullYear() - 1 : now.getFullYear();
  const lastDay = Y === now.getFullYear() ? `${Y}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` : `${Y}-12-31`;
  // [id, 工具, 起, 止(年内第几天), 权重, 输入价, 输出价, 缓存读价, 缓存写价, 名称, 最常用的时间点]
  const M = [
    ['claude-sonnet-4-5', 'claude', 30, 366, 1.1, 3, 15, .3, 3.75, 'Claude Sonnet 4.5', 80],
    ['claude-opus-4-1', 'claude', 150, 290, .35, 15, 75, 1.5, 18.75, 'Claude Opus 4.1', 170],
    ['gpt-5', 'codex', 150, 300, .9, 1.25, 10, .125, 0, 'GPT-5', 215],
    ['gpt-5-codex', 'codex', 255, 366, 1.3, 1.25, 10, .125, 0, 'GPT-5 Codex', 290],
    ['gemini-2.5-pro', 'gemini', 60, 366, .6, 1.25, 10, .31, 0, 'Gemini 2.5 Pro', 350],
    ['deepseek-v3.1', 'opencode', 120, 366, .28, .56, 1.68, .07, 0, 'DeepSeek V3.1', 140],
    ['kimi-k2', 'opencode', 190, 300, .18, .6, 2.5, .15, 0, 'Kimi K2', 230],
    ['glm-4.6', 'claude', 270, 366, .3, .6, 2.2, .11, 0, 'GLM-4.6', 320],
    ['qwen3-coder-plus', 'opencode', 200, 366, .12, 1, 5, .1, 0, 'Qwen3 Coder Plus', 260],
    ['grok-code-fast-1', 'opencode', 230, 262, .07, .2, 1.5, .02, 0, 'Grok Code Fast 1', 240],
    ['minimax-m2', 'opencode', 300, 330, .04, .3, 1.2, .03, 0, 'MiniMax M2', 310],
    ['gpt-5-mini', 'codex', 175, 200, .008, .25, 2, .025, 0, 'GPT-5 Mini', 182],
    ['gemini-2.5-flash', 'gemini', 95, 125, .006, .3, 2.5, .03, 0, 'Gemini 2.5 Flash', 102],
  ];
  const projects = ['PixelDiary', 'tiny-crm', 'BlogEngine', 'weather-bot', 'Portfolio', 'LeetNotes'];
  const roll = [], logs = [], sess = [];
  const start = dayIdx(`${Y}-02-08`), end = dayIdx(lastDay), detailFrom = end - 24;
  const hourPick = we => {
    const w = we ? [1, .5, 0, 0, 0, 0, 0, 0, .3, 1.2, 2.4, 2.6, 2.2, 1.8, 1.9, 2, 1.7, 1.2, .9, 1, 1.1, 1.2, .9, .5]
      : [1.1, .6, .1, 0, 0, 0, 0, .1, .3, .5, .5, .4, .5, .4, .4, .5, .5, .6, .9, 1.8, 2.6, 3.2, 2.8, 1.8];
    let r = R() * sum(w); for (let h = 0; h < 24; h++) { r -= w[h]; if (r <= 0) return h; } return 21;
  };
  const uuid = () => 'xxxxxxxx-xxxx-7xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (R() * 16 | 0).toString(16));
  for (let di = start; di <= end; di++) {
    const d = fromIdx(di), doy = di - dayIdx(`${Y}-01-01`) + 1;
    const wd = (new Date(di * 864e5).getUTCDay() + 6) % 7, we = wd >= 5;
    const grow = (di - start) / Math.max(1, end - start);
    if (R() > .5 + grow * .38 + (we ? .08 : 0)) continue;
    let k = (.35 + grow * 1.7) * (we ? 1.45 : 1) * Math.exp(R() * 1.5 - .75);
    if (R() < .025) k *= 5.5;
    const dayTok = 2.6e7 * k;
    const act = M.filter(m => doy >= m[2] && doy <= m[3]);
    const inDetail = di >= detailFrom;
    // 明细期内, 每天一个长 Codex 会话, 请求 id 和会话文件 id 对得上
    const cx = inDetail ? { id: uuid(), h: hourPick(we), mi: R() * 60 | 0, span: (2 + R() * R() * 22) * 3600 } : null;
    if (cx) {
      cx.t0 = Math.floor(new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), cx.h, cx.mi).getTime() / 1000);
      sess.push([`C:\\Users\\demo\\.codex\\sessions\\${d.slice(0, 4)}\\${d.slice(5, 7)}\\${d.slice(8, 10)}\\rollout-${d}T${pad(cx.h)}-${pad(cx.mi)}-00-${cx.id}.jsonl`, cx.t0 + cx.span, Math.round(cx.span / 3600 * (300 + R() * 300)), 0]);
    }
    const ws = act.map(m => m[4] * (.4 + 2.2 * Math.exp(-(((doy - m[10]) / 45) ** 2))) * (.5 + R() * .8));
    const wsum = sum(ws);
    act.forEach((m, i) => {
      const t = dayTok * ws[i] / wsum; if (t < 2e5) return;
      const hit = .9 + R() * .07, out = t * (.004 + R() * .004), cc = m[1] === 'claude' ? t * .01 : 0;
      const cr = t * hit, fresh = Math.max(0, t - cr - out - cc);
      const req = Math.max(1, Math.round(t / (9e4 + R() * 8e4)));
      const cost = (fresh * m[5] + out * m[6] + cr * m[7] + cc * m[8]) / 1e6;
      if (!inDetail) {
        roll.push([d, m[1], '_session', m[0], req, req - (R() < .05 ? 1 : 0), Math.round(fresh), Math.round(out), Math.round(cr), Math.round(cc), cost.toFixed(6), Math.round(3000 + R() * 9000), 2]);
      } else {
        const isCx = m[1] === 'codex', sid = isCx ? cx.id : uuid();
        for (let q = 0; q < Math.min(req, 60); q++) {
          const f = 1 / Math.min(req, 60), h = hourPick(we);
          const ts = isCx ? cx.t0 + Math.floor(R() * cx.span) : Math.floor(new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), h, R() * 60 | 0, R() * 60 | 0).getTime() / 1000);
          logs.push([ts, m[1], m[0], Math.round(fresh * f), Math.round(out * f), Math.round(cr * f), Math.round(cc * f), (cost * f).toFixed(6), Math.round(2500 + R() * 20000), Math.round(800 + R() * 3000 + (m[0].includes('opus') ? 1800 : 0)), 200, sid, 2]);
        }
      }
    });
    const nS = 1 + Math.floor(R() * (we ? 4 : 3) * (.5 + grow));
    for (let q = 0; q < nS; q++) {
      const h = hourPick(we), mi = R() * 60 | 0;
      const tsn = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), h, mi).getTime();
      if (doy >= 150 && R() < .6) sess.push([`C:\\Users\\demo\\.codex\\sessions\\${d.slice(0, 4)}\\${d.slice(5, 7)}\\${d.slice(8, 10)}\\rollout-${d}T${pad(h)}-${pad(mi)}-${pad(R() * 60 | 0)}-${uuid()}.jsonl`, tsn / 1000 + 3600, Math.round(40 + R() * R() * 1400), 0]);
      else sess.push([`C:\\Users\\demo\\.claude\\projects\\d--code-${projects[(R() * projects.length) | 0]}\\${uuid()}.jsonl`, tsn / 1000 + 3600, Math.round(30 + R() * 400), 0]);
    }
  }
  const mk = (cols, rows) => ({ cols, idx: Object.fromEntries(cols.map((c, i) => [c, i])), rows });
  // 拆成两台电脑: 工作日白天的进 "公司", 其余进 "个人"
  const parts = [{ roll: [], logs: [], sess: [] }, { roll: [], logs: [], sess: [] }];
  const wdN = d => (new Date(dayIdx(d) * 864e5).getUTCDay() + 6) % 7;
  const isWork = dt => { const d = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`, h = dt.getHours(); return wdN(d) < 5 && h >= 9 && h < 19; };
  for (const r of roll) parts[wdN(r[0]) < 5 && R() < .7 ? 0 : 1].roll.push(r);
  const pick = w => (w ? (R() < .88 ? 0 : 1) : (R() < .1 ? 0 : 1));
  for (const r of logs) parts[pick(isWork(new Date(r[0] * 1000)))].logs.push(r);
  for (const r of sess) {
    const m = /rollout-(\d{4})-(\d\d)-(\d\d)T(\d\d)-(\d\d)/.exec(r[0]);
    const dt = m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : new Date((r[1] - 3600) * 1000);
    parts[pick(isWork(dt))].sess.push(r);
  }
  return parts.map((pt, i) => ({ schema: {}, tables: {
    usage_daily_rollups: mk(['date', 'app_type', 'provider_id', 'model', 'request_count', 'success_count', 'input_tokens', 'output_tokens', 'cache_read_tokens', 'cache_creation_tokens', 'total_cost_usd', 'avg_latency_ms', 'input_token_semantics'], pt.roll),
    proxy_request_logs: mk(['created_at', 'app_type', 'model', 'input_tokens', 'output_tokens', 'cache_read_tokens', 'cache_creation_tokens', 'total_cost_usd', 'latency_ms', 'first_token_ms', 'status_code', 'session_id', 'input_token_semantics'], pt.logs),
    session_log_sync: mk(['file_path', 'last_modified', 'last_line_offset', 'last_byte_offset'], pt.sess),
    model_pricing: mk(['model_id', 'display_name', 'input_cost_per_million', 'output_cost_per_million', 'cache_read_cost_per_million', 'cache_creation_cost_per_million'], M.map(m => [m[0], m[9], m[5], m[6], m[7], m[8]])),
    providers: mk(['id', 'app_type', 'name'], (i ? [['a', 'claude', '个人中转'], ['b', 'codex', '官方'], ['c', 'opencode', 'OpenRouter']] : [['a', 'claude', '公司网关'], ['b', 'codex', '公司网关']])),
  } }));
}
async function loadDemo() {
  setDrop('busy'); $('#busy-t').textContent = '正在生成示例数据'; $('#busy-p').textContent = '一份随机的示例年份'; $('#ringfg').style.strokeDashoffset = 40;
  await tick();
  const [a, b] = demoDB();
  S.files = [{ name: '示例 · 公司电脑.sql', size: 0, db: a, label: '公司' }, { name: '示例 · 家里电脑.sql', size: 0, db: b, label: '个人' }];
  S.demo = true;
  rebuild();
  afterData();
}

/* ---------------- 年度人格 ---------------- */
const PERSONA = {
  night: { noun: '夜猫子', adj: '深夜的', glyph: 'moon', c: ['#7d7aff', '#3634a3'], desc: '城市睡了，你的终端还亮着。AI 不用睡，你要。爱你老己，早点睡。' },
  weekend: { noun: '周末战神', adj: '周末限定的', glyph: 'cal', c: ['#ffb340', '#ff6b00'], desc: '工作日上班，周末上 AI。双休？那是给人类准备的。' },
  collector: { noun: '模型海王', adj: '雨露均沾的', glyph: 'layers', c: ['#64d2ff', '#0a84ff'], desc: '新模型一上线你就去试，哪个夯哪个拉，你门儿清。' },
  multi: { noun: 'AI 包工头', adj: '多线程的', glyph: 'grid', c: ['#4cd964', '#0b8f5a'], desc: '工具开一排，AI 当工人，你来派活。一人公司，已经开张。' },
  cache: { noun: 'Token 精算师', adj: '精打细算的', glyph: 'loop', c: ['#40c8e0', '#0a7e8c'], desc: '同一段上下文反复复用，缓存命中率高得离谱，账单一点不烧心。' },
  marathon: { noun: '卷王', adj: '停不下来的', glyph: 'timer', c: ['#ff6961', '#d70015'], desc: '不是在 vibe，就是在去 vibe 的路上。' },
  loyal: { noun: '纯爱战士', adj: '专一的', glyph: 'heart', c: ['#ff6482', '#d70040'], desc: '弱水三千只取一瓢。别的模型降不降智，跟你没关系。' },
  early: { noun: '早八战神', adj: '早起的', glyph: 'sun', c: ['#ffd60a', '#ff9f0a'], desc: '额度刚刷新、服务器还空着，先把活干完。' },
  burst: { noun: '爆肝侠', adj: '爆发型的', glyph: 'flame', c: ['#ff9f0a', '#ff375f'], desc: '平时细水长流，关键时刻一天烧掉几个亿，额度都顶不住。' },
};
function persona(s) {
  const T = s.totals, P = s.punch, tot = sum(P.flat());
  const hs = f => (tot ? sum(P.map(r => sum(r.filter((_, h) => f(h))))) / tot : 0);
  const night = hs(h => h >= 21 || h < 3), early = hs(h => h >= 5 && h < 10);
  const weekend = (s.weekday.t[5] + s.weekday.t[6]) / (T.tokens || 1);
  const hit = T.cacheRead / Math.max(1, T.cacheRead + T.fresh + T.cacheWrite);
  const avgDay = T.tokens / Math.max(1, T.activeDays);
  const tm = s.models[0], loyal = tm ? tm.t / (T.tokens || 1) : 0;
  const unit = s.punchSource === 'requests' ? '请求' : '会话';
  const L = [
    ['night', tot ? night / .3 : 0, `${pct(night, 1, 0)} 的${unit}在晚上 9 点后`],
    ['weekend', weekend / .34, `周末贡献了 ${pct(weekend, 1, 0)} 的 token`],
    ['collector', T.models / 12, `用过 ${T.models} 个模型`],
    ['multi', T.tools / 4, `用过 ${T.tools} 款工具`],
    ['cache', Math.min(2, hit > .85 ? (hit - .85) / .05 : 0), `缓存命中率 ${pct(hit)}`],
    ['marathon', Math.max(s.streak.n / 14, s.records.longest && s.records.longest.hours ? s.records.longest.hours / 10 : 0), `最长连续 ${s.streak.n} 天`],
    ['loyal', loyal / .45, tm ? `${tm.name} 占 ${pct(loyal, 1, 0)}` : ''],
    ['early', tot ? early / .2 : 0, `${pct(early, 1, 0)} 的${unit}在早上 10 点前`],
    ['burst', (s.peak.t / Math.max(1, avgDay)) / 5, `最忙那天是日均的 ${trimz((s.peak.t / Math.max(1, avgDay)).toFixed(1))} 倍`],
  ].map(([id, score, why]) => ({ id, score: Math.min(3, score || 0), why, ...PERSONA[id] })).sort((a, b) => b.score - a.score);
  const [a, b] = L;
  const adj = b.score >= .9 ? b.adj : '';
  return { title: adj + a.noun, html: (adj ? `<span class="nw">${esc(adj)}</span>` : '') + `<span class="nw">${esc(a.noun)}</span>`, main: a, traits: L.slice(0, 3) };
}

/* 多台电脑时, 谁在 "带薪 vibe coding", 谁在 "为爱发电" */
function srcRoles(s) {
  const L = s.sources; if (!L || L.length < 2) return null;
  const isCo = l => /公司|单位|办公|工作|company|office|work|corp/i.test(l), isMe = l => /个人|家|自己|私|home|personal|笔记本/i.test(l);
  const wk = x => (x.workHours != null ? x.workHours : 1 - x.weekend);
  let co = L.findIndex(x => isCo(x.label)), me = L.findIndex(x => isMe(x.label));
  if (co < 0) co = L.reduce((b, x, i) => (i !== me && (b < 0 || wk(x) > wk(L[b])) ? i : b), -1);
  if (me < 0) me = L.reduce((b, x, i) => (i !== co && (b < 0 || wk(x) < wk(L[b])) ? i : b), -1);
  return { co, me };
}

/* 年度关键词: 按数据挑一个最贴切的网络热词 */
function keywords(s) {
  const T = s.totals, R = s.records, tm = s.models[0], L = [];
  const P = s.punch, tot = sum(P.flat());
  const night = tot ? sum(P.map(r => sum(r.filter((_, h) => h >= 21 || h < 3)))) / tot : 0;
  const loyal = tm ? tm.t / (T.tokens || 1) : 0;
  const unit = s.punchSource === 'requests' ? '请求' : '会话';
  const add = (k, score, why) => L.push({ k, score: Math.min(3, score), why });
  const has = id => s.tools.some(t => t.id === id);
  if (R.longest && R.longest.hours >= 6) add('硬控', R.longest.hours / 8, `最长一次被 ${R.longest.app} 硬控了 ${hrs(R.longest.hours)}`);
  if (T.tokens >= 1e9) add('夯', T.tokens / 5e9, `一年 ${cn(T.tokens)} token，从夯到拉，你是夯`);
  if (has('openclaw')) add('养龙虾', 2.2, `OpenClaw 也养上了，赛博养虾人实锤`);
  if (tot && night >= .25) add('爱你老己', night / .25, `${pct(night, 1, 0)} 的${unit}在晚上 9 点到凌晨 3 点，早点睡`);
  if (T.models >= 10) add('海王', T.models / 12, `和 ${T.models} 个模型都有过交集`);
  if (s.streak.n >= 10) add('卷', s.streak.n / 12, `连续 ${s.streak.n} 天没停过`);
  if (loyal >= .5) add('纯爱', loyal / .45, `${tm.name} 一个就占了 ${pct(loyal, 1, 0)}`);
  const roles = srcRoles(s);
  if (roles && roles.me >= 0) add('为爱发电', 1.4 + 3 * s.sources[roles.me].t / (T.tokens || 1), `${s.sources[roles.me].label}那台电脑贡献了 ${pct(s.sources[roles.me].t, T.tokens, 0)}`);
  if (T.tools >= 4) add('一人公司', T.tools / 4.5, `手下 ${T.tools} 款 AI 工具，你一个人就是一家公司`);
  if (T.cost >= 300) add('token 自由', T.cost / 1500, `按 API 价，一年烧掉 ${usd(T.cost)}`);
  if (s.peak && wdOf(s.peak.d) === '周四') add('疯狂星期四', 1.15, `最疯狂的一天（${md(s.peak.d)}）正好是周四`);
  if (T.activeDays < 30) add('不吃压力', 2.5, `一年只用了 ${T.activeDays} 天，别人卷别人的`);
  add('大结果', .7, `${T.activeDays} 天，和 AI 一起把事办成了`);
  add('Vibe Coding', .6, `${cn(T.tokens)} token，写代码全靠感觉`);
  return L.sort((a, b) => b.score - a.score).slice(0, 4);
}

/* 弹幕: 每页几条跟数据有关的, 再混两条 AI 编程圈的梗 */
const MEMES = ["You're absolutely right!", '今天降智了吗', '中转站还没跑路吧', '又要 /compact 了', 'ultrathink 一下', '一路 Accept 到底',
  '人类的工作：按回车', 'Agent 在跑，人在摸鱼', '养龙虾了吗', '一人公司，全员 AI', '额度焦虑犯了', '上下文又满了',
  'AI 写的，我只负责署名', '先让 AI 读一遍仓库', '测试也让 AI 写', '夯爆了', '大结果', '不吃压力'];
function danmakuFor(key, s) {
  const T = s.totals, tm = s.models[0], tt = s.tools[0];
  const P = s.punch, tot = sum(P.flat());
  const night = tot ? sum(P.map(r => sum(r.filter((_, h) => h >= 21 || h < 3)))) / tot : 0;
  const thu = s.peak && wdOf(s.peak.d) === '周四';
  const has = id => s.tools.some(t => t.id === id);
  const pv = s.records.providers || 0;
  const rows = key === 'tier' ? tiers(s) : null;
  const M = {
    intro: ['年报来了', '开奖开奖', '先截图再说', '仪式感拉满'],
    total: ['夯爆了', '手搓？都是 AI 搓的', 'AI 写的，我只负责署名', `AI 亲手写了 ${cn(T.out)}`],
    sources: ['带薪 vibe coding', '为爱发电', '下班接着 vibe', '公司额度，香', '一人公司预备役'],
    origin: ['梦开始的地方', '一切从 /init 开始', '那时还会自己写代码', '第一次按下回车'],
    calendar: s.streak.n >= 14 ? ['全勤', '比打卡还准时', '休息日？不认识', '卷'] : ['随缘 vibe', '不吃压力', '想起来才用'],
    peak: [...(thu ? ['疯狂星期四！', 'V 我 50'] : []), '那天在重构什么', '额度：救命', '限额警告', '这天服务器在冒烟'],
    cache: ['又要 /compact 了', '上下文又满了', '缓存才是 MVP', '账单不烧心'],
    podium: ['颁奖 BGM 响起', tm ? `${tm.name}，夯` : '夯', /claude/i.test(tm ? tm.name : '') ? "You're absolutely right!" : '实至名归', T.models >= 12 ? '海王本王' : '专一'],
    tier: ['从夯到拉，排得明白', 'NPC 区好挤', '按用量排，不是按实力', ...(rows && rows[4].list.length ? ['拉完了那排好真实', '用一次就拉黑'] : [])],
    relay: ['降智了？换！', '新模型一出就换', '前任模型：在吗', '旧模型：我还能打'],
    tools: [has('claude') && has('codex') ? 'Claude 写，Codex 审' : 'AI 包工头', '一人公司，全员 AI',
      pv >= 3 ? `${pv} 个供应商来回切` : '中转站还没跑路吧', ...(has('openclaw') ? ['赛博养虾人'] : []), tt ? `${tt.name} 劳模` : '劳模'],
    rhythm: night >= .3 ? ['凌晨还在 vibe', '爱你老己，早点睡', 'AI 不用睡，你要', '额度刷新了，再来一轮'] : ['作息比 AI 还规律', '准点下班，大结果', '不熬夜，不吃压力'],
    time: ['被硬控了', 'Agent 在跑，人在摸鱼', '盯着 spinner 发呆', '等的时候刷了会儿手机'],
    conv: ['看到账单有点烧心', '别慌，按 API 价算的', T.cost >= 400 ? '要是订 Max，早回本了' : '还挺省', '拼车党狂喜'],
    keyword: ['盖章', '年度词条', '这词选得夯', '太准了'],
    persona: ['是我没错', '被看穿了', '这人设我认', '精准'],
    outro: ['爱你老己，明年见', '大结果', '明年接着 vibe', '额度明年见', '下班！'],
  };
  const own = (M[key] || []).slice(0, 5), pool = MEMES.filter(m => !own.includes(m));
  for (let i = 0; i < 2 && pool.length; i++) own.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return own;
}

/* 从夯到拉: 按 token 用量给模型分档 (不代表模型本身实力) */
const TIERS = [
  { k: '夯', min: .25, c: '#ff3b30' },
  { k: '顶级', min: .05, c: '#ff9500' },
  { k: '人上人', min: .01, c: '#ffcc00', ink: '#1c1c1e' },
  { k: 'NPC', min: .001, c: '#c7c7cc', ink: '#1c1c1e' },
  { k: '拉完了', min: -1, c: '#48484a' },
];
const tierOf = (m, s, i) => (i === 0 ? 0 : TIERS.findIndex(t => m.t / (s.totals.tokens || 1) >= t.min));
function tiers(s) {
  const rows = TIERS.map(t => ({ ...t, list: [] }));
  s.models.forEach((m, i) => rows[tierOf(m, s, i)].list.push(m));
  return rows;
}
function addDanmaku(node, list) {
  const lanes = [9.5, 85.5, 14.5, 90.5];
  const box = document.createElement('div'); box.className = 'dmk'; box.setAttribute('aria-hidden', 'true');
  box.style.setProperty('--w', ($('#stage').clientWidth || 400) + 'px');
  list.forEach((t, i) => {
    const sp = document.createElement('span');
    sp.textContent = t;
    sp.style.top = lanes[i % lanes.length] + 'cqh';
    sp.style.animationDelay = (.5 + i * .85 + Math.random() * .5).toFixed(2) + 's';
    sp.style.animationDuration = (6.5 + Math.random() * 2.5).toFixed(2) + 's';
    if (i % 3 === 1) sp.className = 'c' + (1 + (i % 3));
    box.appendChild(sp);
  });
  node.appendChild(box);
}

/* ---------------- 动画小工具 ---------------- */
function TL(o) {
  if (ANIM) return G.timeline(o);
  const t = new Proxy({}, { get: (_, k) => (...a) => { if (k === 'call' && typeof a[0] === 'function') a[0](); return t; } });
  return t;
}
const chars = str => [...String(str)].map(c => (c === ' ' ? ' ' : `<span class="ch">${esc(c)}</span>`)).join('');
const odo = str => [...String(str)].map(c => (/\d/.test(c)
  ? `<span class="od"><i>${c}</i><span style="--k:${10 + +c}">${'01234567890123456789'.split('').map(d => `<span>${d}</span>`).join('')}</span></span>`
  : `<span>${esc(c)}</span>`)).join('');
function boom(x = .5, y = .45, n = 90) {
  if (RM || !window.confetti || $('#story').hidden) return;
  const r = $('#stage').getBoundingClientRect();
  window.confetti({ particleCount: n, spread: 80, startVelocity: 40, ticks: 240, scalar: .95, zIndex: 100,
    colors: COLORS, origin: { x: (r.left + r.width * x) / innerWidth, y: (r.top + r.height * y) / innerHeight }, disableForReducedMotion: true });
}
const orbs = (list) => list.map(([w, l, t, c]) => `<i class="orb" style="width:${w}cqw;height:${w}cqw;left:${l}cqw;top:${t}cqh;background:radial-gradient(circle,${c},transparent 66%)"></i>`).join('');
const floatOrbs = (tl, node) => { if (ANIM) $$('.orb', node).forEach((o, i) => G.to(o, { x: (i % 2 ? -1 : 1) * 30, y: (i % 2 ? 1 : -1) * 40, duration: 5 + i, yoyo: true, repeat: -1, ease: 'sine.inOut' })); };

/* ---------------- 故事页 ---------------- */
function buildSlides(s) {
  const T = s.totals, tm = s.models[0], tt = s.tools[0], R = s.records, out = [];
  const ratio = Math.max(1, Math.round((T.tokens - T.out) / Math.max(1, T.out)));
  const hit = T.cacheRead / Math.max(1, T.cacheRead + T.fresh + T.cacheWrite);
  const per = persona(s);
  const [tA, tB] = cnParts(T.tokens);

  // 开场
  {
    const words = [...s.models.slice(0, 5).map(m => m.name), ...s.tools.slice(0, 3).map(t => t.name), cn(T.tokens) + ' token', nf(T.req) + ' 次请求'];
    const spots = ['left:6%;top:11%', 'right:6%;top:8%', 'left:14%;top:20%', 'right:12%;top:23%', 'left:6%;top:73%', 'right:6%;top:76%', 'left:14%;top:86%', 'right:14%;top:89%'];
    const yc = [['#5ac8fa', '#007aff'], ['#64d2ff', '#5856d6'], ['#ff6482', '#ff2d55'], ['#ffcc00', '#ff9500']];
    const yearHtml = [...String(s.year)].map((c, i) => `<span class="ch" style="background-image:linear-gradient(170deg,${yc[i % 4][0]},${yc[i % 4][1]})">${c}</span>`).join('');
    out.push({
    key: 'intro',
      dur: 6000,
      bd: 'linear-gradient(135deg,#5ac8fa,#ff9f0a)',
      html: () => `<section class="sl light" style="background:linear-gradient(170deg,#fff 15%,#eaf4ff 60%,#fff0f3)">
        <div class="chipfly">${words.slice(0, 8).map((w, i) => `<span style="${spots[i]}">${esc(w)}</span>`).join('')}</div>
        <div class="sl-in" style="align-items:center;text-align:center">
          <p class="kick" style="opacity:.55">${S.demo ? '示例数据 · ' : ''}Token 年报</p>
          <div class="yearnum">${yearHtml}</div>
          <h2 class="t2">你的 AI 编程年报</h2>
          <p class="p" style="opacity:.6">${md(s.first)} – ${md(s.last)} · ${T.activeDays} 天的记录</p>
        </div><p class="tap">轻点屏幕继续</p></section>`,
      enter(n) {
        const tl = TL();
        tl.from($$('.yearnum .ch', n), { yPercent: 110, rotate: 12, opacity: 0, stagger: .09, duration: .9, ease: 'back.out(1.8)' })
          .from($$('.kick,.t2,.p', n), { y: 24, opacity: 0, stagger: .1, duration: .6 }, '-=.4')
          .from($$('.chipfly span', n), { scale: 0, opacity: 0, stagger: .06, duration: .5, ease: 'back.out(2)' }, '-=.6')
          .from($('.tap', n), { opacity: 0, duration: .4 });
        if (ANIM) $$('.chipfly span', n).forEach((c, i) => G.to(c, { y: i % 2 ? -14 : 14, duration: 2.4 + (i % 3) * .5, yoyo: true, repeat: -1, ease: 'sine.inOut', delay: 1 }));
        return tl;
      },
    });
  }

  // 总量
  out.push({
    key: 'total',
    dur: 8500,
    bd: 'linear-gradient(160deg,#0a84ff,#0040dd)',
    html: () => { const [ry, ru] = readTime(T.tokens); return `<section class="sl" style="background:linear-gradient(165deg,#0a84ff,#0040dd)">
      ${orbs([[90, -30, -8, 'rgba(100,210,255,.55)'], [80, 40, 60, 'rgba(94,92,230,.5)']])}
      <div class="sl-in">
        <p class="kick">这一年，你和 AI 之间流过了</p>
        <div class="huge num">${odo(tA)}<span class="u">${tB}</span></div>
        <p class="t3">个 token</p>
        <div class="glass kv"><div><b>${cn(T.out)}</b><span>AI 亲手写给你的</span></div><div><b>${nf(T.req)}</b><span>次请求</span></div></div>
        <p class="p">让一个人不吃不睡地读完它们，要读 <b>${ry} ${ru}</b>。</p>
        <p class="small">按 1 token ≈ 0.75 个英文单词、每分钟读 250 词粗略估算</p>
      </div></section>`; },
    enter(n) {
      const tl = TL(); floatOrbs(tl, n);
      tl.from($('.kick', n), { y: 20, opacity: 0, duration: .5 })
        .from($$('.od > span', n), { y: 0, duration: 2.4, ease: 'expo.out', stagger: { each: .12, from: 'end' }, clearProps: 'transform' }, .2)
        .from($('.u', n), { scale: 0, opacity: 0, duration: .5, ease: 'back.out(3)' }, 1.4)
        .from($$('.t3,.glass,.p,.small', n), { y: 30, opacity: 0, stagger: .12, duration: .6 }, 1.6);
      return tl;
    },
  });

  // 多台电脑
  if (s.sources && s.sources.length > 1) {
    const L = s.sources, roles = srcRoles(s);
    const tag = i => (roles && i === roles.co ? '带薪 vibe coding' : roles && i === roles.me ? '为爱发电' : '');
    const both = roles && roles.co >= 0 && roles.me >= 0;
    const TC = ['#fff', '#ffd60a', '#1c1c1e', '#64d2ff', '#30d158', '#ff9fb4'];
    out.push({
      key: 'sources',
      dur: 9000,
      bd: 'linear-gradient(160deg,#ff9f0a,#ff2d55)',
      html: () => `<section class="sl" style="background:linear-gradient(165deg,#ff9f0a,#ff375f 70%)">
        ${orbs([[80, 30, -12, 'rgba(255,214,10,.45)']])}
        <div class="sl-in">
          <p class="kick">这 ${cn(T.tokens)} token，来自 ${L.length} 台电脑</p>
          <h2 class="t1">${both ? '<span class="nw">带薪 vibe coding</span><br><span class="nw">vs 为爱发电</span>' : `${L.length} 台电脑，一起卷`}</h2>
          <div class="tug">${L.map((x, i) => `<i style="flex:${Math.max(x.t, T.tokens * .04)} 1 0;background:${TC[i % TC.length]};color:${i === 2 ? '#fff' : '#1c1c1e'}">${pct(x.t, T.tokens, 0)}</i>`).join('')}</div>
          <div class="srcc" style="grid-template-columns:repeat(${Math.min(L.length, 2)},minmax(0,1fr))">${L.slice(0, 4).map((x, i) => `<div class="sc glass"><div class="sh"><i style="background:${TC[i % TC.length]}"></i><b>${esc(x.label)}</b></div>${tag(i) ? `<em>${tag(i)}</em>` : ''}<div class="sv num">${cn(x.t)}</div><p>${x.days} 天 · 主力 ${esc(x.topApp || '-')}<br>${x.workHours != null ? `${pct(x.workHours, 1, 0)} 在工作时间` : `周末占 ${pct(x.weekend, 1, 0)}`}</p></div>`).join('')}</div>
          ${both ? `<p class="p">下班后的「${esc(L[roles.me].label)}」还贡献了 <b>${pct(L[roles.me].t, T.tokens, 0)}</b>。一人公司，下班后照常营业。</p>` : ''}
        </div></section>`,
      enter(n) {
        const tl = TL(); floatOrbs(tl, n);
        tl.from($$('.kick,.t1', n), { y: 24, opacity: 0, stagger: .12, duration: .5 })
          .from($$('.tug i', n), { scaleX: 0, transformOrigin: '0 50%', duration: .9, ease: 'expo.out', stagger: .25 }, .5)
          .from($$('.sc', n), { y: 40, opacity: 0, scale: .9, duration: .6, ease: 'back.out(1.8)', stagger: .15 }, 1)
          .from($$('.sc em', n), { scale: 0, rotate: -20, duration: .5, ease: 'back.out(3)', stagger: .2 }, 1.6)
          .from($$('.p', n), { y: 20, opacity: 0, duration: .5 }, 2);
        return tl;
      },
    });
  }

  // 起点
  if (s.origin) {
    const o = s.origin, earlier = o.d < s.first, pr = s.peakReq;
    const x = pr.req / Math.max(1, o.req);
    out.push({
    key: 'origin',
      bd: 'linear-gradient(160deg,#30d1c4,#0a7e8c)',
      html: () => `<section class="sl" style="background:linear-gradient(165deg,#1fc8bd,#0a6f8c)">
        ${orbs([[80, 30, -10, 'rgba(255,255,255,.25)']])}
        <div class="sl-in">
          <p class="kick">${earlier ? '故事要从这一天说起' : '今年的第一条记录'}</p>
          <h2 class="t1 split">${chars(ymd(o.d))}</h2>
          <p class="p">那天，${esc(o.app)} 里的 <b>${esc(o.model)}</b>${o.project ? ` 在 ${esc(o.project)} 项目里` : ''}回应了你 <b>${nf(o.req)}</b> 次请求。</p>
          <div style="display:flex;align-items:flex-end;gap:6cqw;padding:0 4cqw">
            <div style="flex:1;display:flex;flex-direction:column;gap:2cqw;align-items:center"><b class="t3 num">${nf(o.req)}</b><i class="vbar" style="display:block;width:100%;height:${Math.max(1.6, 36 / Math.max(1, x)).toFixed(1)}cqw;border-radius:2.4cqw;background:rgba(255,255,255,.55)"></i><span class="small">${md(o.d)}</span></div>
            <div style="flex:1;display:flex;flex-direction:column;gap:2cqw;align-items:center"><b class="t3 num">${nf(pr.req)}</b><i class="vbar" style="display:block;width:100%;height:36cqw;border-radius:2.4cqw;background:#fff"></i><span class="small">${md(pr.d)}</span></div>
          </div>
          <p class="p">到了 ${md(pr.d)}，你一天就发了 <b>${nf(pr.req)}</b> 次${x >= 2 ? `，是那天的 <b>${trimz(x.toFixed(x >= 10 ? 0 : 1))}</b> 倍` : ''}。</p>
        </div></section>`,
      enter(n) {
        const tl = TL(); floatOrbs(tl, n);
        tl.from($('.kick', n), { y: 20, opacity: 0, duration: .5 })
          .from($$('.split .ch', n), { y: 30, opacity: 0, stagger: .035, duration: .5, ease: 'back.out(2)' }, .1)
          .from($$('.p', n)[0], { y: 20, opacity: 0, duration: .5 })
          .from($$('.vbar', n), { scaleY: 0, transformOrigin: '50% 100%', stagger: .5, duration: 1, ease: 'expo.out' })
          .from($$('.p', n)[1], { y: 20, opacity: 0, duration: .5 });
        return tl;
      },
    });
  }

  // 活跃日历
  {
    const Y = s.year, byD = new Map(s.daily.map(d => [d.d, d.t]));
    const vals = s.daily.map(d => d.t).filter(Boolean).sort((x, y) => x - y);
    const q = p => vals[Math.floor(p * (vals.length - 1))] || 0;
    const qs = [q(.25), q(.5), q(.8)];
    const sa = s.streak.from ? dayIdx(s.streak.from) : -1, sb = s.streak.to ? dayIdx(s.streak.to) : -1;
    const shades = ['#c4efd0', '#86dd9e', '#3fc463', '#1f8f3e'];
    let months = '';
    for (let m = 1; m <= 12; m++) {
      const a = dayIdx(`${Y}-${pad(m)}-01`), nd = new Date(Date.UTC(Y, m, 0)).getUTCDate(), off = (new Date(a * 864e5).getUTCDay() + 6) % 7;
      let cells = '<i class="e"></i>'.repeat(off);
      for (let k = 0; k < nd; k++) {
        const v = byD.get(fromIdx(a + k)) || 0;
        const lv = v ? (v <= qs[0] ? 0 : v <= qs[1] ? 1 : v <= qs[2] ? 2 : 3) : -1;
        cells += `<i class="${v && a + k >= sa && a + k <= sb ? 'stk' : ''}" style="${lv >= 0 ? `background:${shades[lv]}` : ''}"></i>`;
      }
      months += `<div class="mo"><b>${m} 月</b><div>${cells}</div></div>`;
    }
    out.push({
    key: 'calendar',
      bd: 'linear-gradient(160deg,#34c759,#0b8f5a)',
      html: () => `<section class="sl light" style="background:linear-gradient(175deg,#fff,#eefaf1)">
        <div class="sl-in">
          <p class="kick">${s.year} 年里</p>
          <h2 class="t1">有 <span class="num" style="color:#1f8f3e">${T.activeDays}</span> 天，你都在和 AI 一起写代码</h2>
          <div class="glass"><div class="cal12">${months}</div></div>
          <div class="row" style="gap:2.4cqw"><span class="badge"><i></i>最长连续 ${s.streak.n} 天</span>${s.gap.n ? `<span class="badge"><i style="background:#8e8e93"></i>最长休息 ${s.gap.n} 天</span>` : ''}</div>
          <p class="p" style="opacity:.75">${s.streak.n > 1 ? `${md(s.streak.from)}到 ${md(s.streak.to)}，一天都没断。` : ''}</p>
        </div></section>`,
      enter(n) {
        const tl = TL();
        tl.from($$('.kick,.t1', n), { y: 24, opacity: 0, stagger: .12, duration: .6 })
          .from($$('.cal12 .mo', n), { scale: .7, opacity: 0, duration: .5, ease: 'back.out(2)', stagger: .06 }, .3)
          .from($$('.cal12 i:not(.e)', n), { scale: 0, duration: .3, ease: 'back.out(3)', stagger: { amount: 1.4 } }, .5)
          .to($$('.cal12 i.stk', n), { backgroundColor: '#ff2d55', duration: .25, stagger: .04 }, '+=.1')
          .from($$('.badge,.p', n), { y: 20, opacity: 0, stagger: .1, duration: .5, ease: 'back.out(2)' }, '-=.4');
        return tl;
      },
    });
  }

  // 巅峰日
  {
    const P = s.peak, [pA, pB] = cnParts(P.t);
    const a = dayIdx(s.first), b = dayIdx(s.last), N = b - a + 1, byD = new Map(s.daily.map(d => [d.d, d.t]));
    let bars = '';
    for (let i = 0; i < N; i++) {
      const d = fromIdx(a + i), v = byD.get(d) || 0; if (!v) continue;
      const h = Math.max(1, v / P.t * 100);
      bars += `<rect x="${(i * 300 / N).toFixed(2)}" y="${(110 - h).toFixed(2)}" width="${Math.max(.8, 300 / N - .6).toFixed(2)}" height="${h.toFixed(2)}" rx="1" fill="${d === P.d ? '#fff' : 'rgba(255,255,255,.42)'}" ${d === P.d ? 'class="pk"' : ''}/>`;
    }
    const early = R.earliest && R.earliest.d === P.d ? `那天早上 ${hm(R.earliest.h, R.earliest.mi)} 就开工了。` : '';
    out.push({
    key: 'peak',
      bd: 'linear-gradient(160deg,#ff6a00,#e0245e)',
      html: () => `<section class="sl" style="background:linear-gradient(165deg,#ff6a00,#e0245e)">
        ${orbs([[90, 20, -15, 'rgba(255,214,10,.45)']])}
        <div class="sl-in">
          <p class="kick">${md(P.d)} · ${wdOf(P.d)}${wdOf(P.d) === '周四' ? ' · 疯狂星期四' : ''}</p>
          <h2 class="t1 split">${chars('你最疯狂的一天')}</h2>
          <div class="huge num" style="font-size:19cqw">${odo(pA)}<span class="u">${pB} token</span></div>
          <svg viewBox="0 0 300 112" style="width:100%;overflow:visible" aria-hidden="true">${bars}</svg>
          <div class="glass kv"><div><b>${nf(P.req)}</b><span>次请求</span></div><div><b>${usd(P.cost)}</b><span>按 API 价折算</span></div></div>
          <p class="p">${P.topShare > .99 ? '几乎全部' : pct(P.topShare, 1, 0) + ' '}交给了 <b>${esc(P.top)}</b>。${early}</p>
        </div></section>`,
      enter(n) {
        const tl = TL(); floatOrbs(tl, n);
        tl.from($('.kick', n), { y: 20, opacity: 0, duration: .4 })
          .from($$('.split .ch', n), { y: 40, opacity: 0, rotate: 8, stagger: .05, duration: .55, ease: 'back.out(2.4)' }, .1)
          .from($$('.od > span', n), { y: 0, duration: 2, ease: 'expo.out', stagger: { each: .1, from: 'end' }, clearProps: 'transform' }, .4)
          .from($$('svg rect', n), { scaleY: 0, transformOrigin: '50% 100%', duration: .5, stagger: { amount: 1.2 } }, .6)
          .call(() => boom(.5, .5, 120))
          .from($('rect.pk', n), { attr: { fill: '#ffd60a' }, duration: .8, repeat: 1, yoyo: true }, '<')
          .from($$('.glass,.p', n), { y: 26, opacity: 0, stagger: .12, duration: .5 }, '-=.6');
        return tl;
      },
    });
  }

  // 缓存
  {
    const cap = 400, perDot = ratio + 1 > cap ? Math.ceil((ratio + 1) / cap) : 1, nDots = Math.ceil((ratio + 1) / perDot);
    const cols = nDots > 240 ? 24 : 20;
    const save = T.savings > 1;
    out.push({
    key: 'cache',
      bd: 'linear-gradient(160deg,#5e5ce6,#3634a3)',
      html: () => `<section class="sl" style="background:linear-gradient(165deg,#5e5ce6,#2c2a8f)">
        <div class="sl-in">
          <p class="kick">每写 1 个 token</p>
          <h2 class="t1">AI 要先读 <span class="num cnt" style="color:#ffd60a">${nf(ratio)}</span> 个</h2>
          <div class="dots" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${'<i></i>'.repeat(nDots - 1)}<i class="me"></i></div>
          ${perDot > 1 ? `<p class="small">每个点代表 ${perDot} 个 token</p>` : ''}
          <div class="glass kv"><div><b>${pct(hit)}</b><span>缓存命中率</span></div>${save ? `<div><b>${usd(T.savings)}</b><span>缓存帮你省下（估算）</span></div>` : `<div><b>${cn(T.cacheRead)}</b><span>缓存读 token</span></div>`}</div>
          <p class="p">它在一遍遍重读你的代码和对话${save ? `，缓存让这些重读便宜了 ${pct(T.savings, T.savings + T.cost, 0)}` : ''}。</p>
        </div></section>`,
      enter(n) {
        const tl = TL(), o = { v: ratio }, c = $('.cnt', n);
        tl.from($$('.kick,.t1', n), { y: 24, opacity: 0, stagger: .1, duration: .5 })
          .from(o, { v: 1, duration: 1.6, ease: 'power3.out', onUpdate: () => { c.textContent = nf(o.v); } }, .3)
          .from($$('.dots i:not(.me)', n), { scale: 0, duration: .25, stagger: { amount: 1.3, grid: 'auto', from: 'start' } }, .3)
          .from($('.dots .me', n), { scale: 0, duration: .6, ease: 'elastic.out(1.2,.4)' })
          .to($('.dots .me', n), { scale: 1.6, duration: .35, yoyo: true, repeat: 3, ease: 'sine.inOut' })
          .from($$('.glass,.p,.small', n), { y: 24, opacity: 0, stagger: .1, duration: .5 }, '-=1.2');
        return tl;
      },
    });
  }

  // 模型领奖台
  if (tm) {
    const top3 = s.models.slice(0, 3);
    const medal = [['#ffd60a', '#ff9f0a'], ['#d1d1d6', '#8e8e93'], ['#f0a86a', '#c2703d']];
    const order = top3.length === 3 ? [1, 0, 2] : top3.length === 2 ? [1, 0] : [0];
    out.push({
    key: 'podium',
      bd: 'linear-gradient(160deg,#ffd60a,#ff9f0a)',
      html: () => `<section class="sl light" style="background:linear-gradient(175deg,#fff,#fff6e0)">
        <div class="sl-in">
          <p class="kick">这一年，有 ${T.models} 个模型为你工作</p>
          <h2 class="t1 split">${chars('年度模型领奖台')}</h2>
          <div class="podium" style="grid-template-columns:repeat(${top3.length},minmax(0,1fr))">${order.map(i => { const m = top3[i]; const h = i === 0 ? 100 : Math.max(38, 30 + m.t / tm.t * 60); return `<div class="pod"><div class="nm">${esc(m.name)}</div><div class="medal" style="background:linear-gradient(160deg,${medal[i][0]},${medal[i][1]})">${i + 1}</div><div class="col" style="height:${h * .62}%;background:linear-gradient(170deg,${medal[i][0]},${medal[i][1]})"><b>${pct(m.t, T.tokens, 0)}</b><span>${cn(m.t)}</span></div></div>`; }).join('')}</div>
          <p class="p">冠军 <b>${esc(tm.name)}</b> 一个就扛下了 ${pct(tm.t, T.tokens, 0)}，主要在 ${esc(E.appName(tm.app))} 里。</p>
        </div></section>`,
      enter(n) {
        const tl = TL(), cols = $$('.pod', n);
        const seq = top3.length === 3 ? [cols[2], cols[0], cols[1]] : cols.slice().reverse();
        tl.from($('.kick', n), { y: 20, opacity: 0, duration: .4 })
          .from($$('.split .ch', n), { y: 30, opacity: 0, stagger: .05, duration: .5, ease: 'back.out(2)' }, .1);
        seq.forEach((c, i) => {
          tl.from($('.col', c), { scaleY: 0, transformOrigin: '50% 100%', duration: .9, ease: 'elastic.out(1,.6)' }, .6 + i * .45)
            .from([$('.medal', c), $('.nm', c)], { y: 30, scale: 0, opacity: 0, duration: .5, ease: 'back.out(2.5)', stagger: .08 }, .9 + i * .45);
        });
        tl.call(() => boom(.5, .5, 80)).from($('.p', n), { y: 20, opacity: 0, duration: .5 });
        return tl;
      },
    });
  }

  // 从夯到拉
  if (s.models.length >= 5) {
    const rows = tiers(s), cap = 4;
    const worst = rows[4].list.slice().sort((a, b) => a.req - b.req)[0];
    out.push({
      key: 'tier',
      bd: 'linear-gradient(160deg,#ff3b30,#ffcc00)',
      html: () => `<section class="sl light" style="background:linear-gradient(175deg,#fff,#f2f2f7)">
        <div class="sl-in">
          <p class="kick">${T.models} 个模型，按用量排一排</p>
          <h2 class="t1 split">${chars('你的模型，从夯到拉')}</h2>
          <div class="tierl">${rows.map(r => `<div class="tr"><b style="background:${r.c};color:${r.ink || '#fff'}">${r.k}</b><div class="tc">${r.list.length
            ? r.list.slice(0, cap).map(m => `<span>${esc(m.name)}</span>`).join('') + (r.list.length > cap ? `<span class="more">+${r.list.length - cap}</span>` : '')
            : '<span class="empty">虚位以待</span>'}</div></div>`).join('')}</div>
          <p class="p">${worst ? `<b>${esc(worst.name)}</b> 只用了 ${nf(worst.req)} 次，就被你拉完了。` : `${esc(rows[0].list[0].name)} 稳坐夯位。`}<span class="dim">按 token 用量排，不代表模型实力。</span></p>
        </div></section>`,
      enter(n) {
        const tl = TL(), tr = $$('.tr', n);
        tl.from($('.kick', n), { y: 20, opacity: 0, duration: .4 })
          .from($$('.split .ch', n), { y: 30, opacity: 0, stagger: .05, duration: .5, ease: 'back.out(2)' }, .1);
        tr.forEach((r, i) => {
          tl.from($('b', r), { scale: 0, rotation: -12, duration: .5, ease: 'back.out(2.6)' }, .55 + i * .32)
            .from($$('.tc', r), { x: -24, opacity: 0, duration: .4, ease: 'power3.out' }, .62 + i * .32)
            .from($$('.tc span', r), { scale: .4, opacity: 0, stagger: .05, duration: .35, ease: 'back.out(2.2)' }, .7 + i * .32);
          if (i === 0) tl.call(() => boom(.3, .38, 50), null, .9);
        });
        tl.from($('.p', n), { y: 20, opacity: 0, duration: .5 }, '>-.1');
        return tl;
      },
    });
  }

  // 主力模型更替
  {
    const groups = [];
    for (const m of s.mains) {
      const g = groups[groups.length - 1];
      if (g && g.top === m.top && g.to === m.m - 1) g.to = m.m; else groups.push({ top: m.top, from: m.m, to: m.m });
    }
    if (groups.length >= 2) {
      const dense = groups.length > 6;
      out.push({
    key: 'relay',
        bd: 'linear-gradient(160deg,#ffd60a,#ffb000)',
        html: () => `<section class="sl dark-ink" style="background:linear-gradient(170deg,#ffe066,#ffb000)">
          <div class="sl-in">
            <p class="kick">每个月用得最多的模型</p>
            <h2 class="t1">你的主力换了 <span class="num">${groups.length - 1}</span> 次</h2>
            <div class="relay" style="${dense ? 'gap:1.4cqw' : ''}">${groups.map(g => `<div class="it"><span class="m">${g.from === g.to ? g.from + ' 月' : `${g.from}–${g.to} 月`}</span><span class="n" style="${dense ? 'font-size:3.8cqw;padding:1.2cqw 3cqw' : ''}">${esc(g.top)}</span></div>`).join('')}</div>
            <p class="p">${esc(groups[0].top)} 开局，${esc(groups[groups.length - 1].top)} 收尾。</p>
          </div></section>`,
        enter(n) {
          const tl = TL();
          tl.from($$('.kick,.t1', n), { y: 24, opacity: 0, stagger: .1, duration: .5 })
            .from($$('.relay .it', n), { x: -60, opacity: 0, stagger: .22, duration: .6, ease: 'back.out(1.8)' }, .4)
            .from($('.p', n), { y: 20, opacity: 0, duration: .5 });
          return tl;
        },
      });
    }
  }

  // 工具
  if (tt) {
    const show = s.tools.slice(0, 8);
    const mt = R.mostTools;
    out.push({
    key: 'tools',
      bd: 'linear-gradient(160deg,#64d2ff,#0040dd)',
      html: () => `<section class="sl" style="background:linear-gradient(172deg,#64d2ff,#0a84ff 52%,#0040dd)">
        ${orbs([[70, -20, 50, 'rgba(255,255,255,.28)']])}
        <div class="sl-in">
          <p class="kick">你的 AI 工具箱</p>
          <h2 class="t1">${T.tools} 款工具，${esc(tt.name)} 扛下了 <span class="num">${pct(tt.t, T.tokens, 0)}</span></h2>
          <div class="icons">${show.map((t, i) => `<div class="ap ${i === 0 ? 'lead' : ''}">${appIcon(t.id, t.name)}<span>${esc(t.name)}</span></div>`).join('')}</div>
          ${mt.n > 1 ? `<div class="glass"><p class="p"><b>${md(mt.d)}</b>，你同时开着 ${mt.n} 款：${mt.names.map(esc).join('、')}。</p></div>` : ''}
        </div></section>`,
      enter(n) {
        const tl = TL(); floatOrbs(tl, n);
        tl.from($$('.kick,.t1', n), { y: 24, opacity: 0, stagger: .1, duration: .5 })
          .from($$('.ap', n), { scale: 0, y: 40, duration: .8, ease: 'elastic.out(1,.55)', stagger: .09 }, .4)
          .to($('.ap.lead .appi', n), { rotate: 4, duration: .1, yoyo: true, repeat: 9, ease: 'sine.inOut' })
          .from($$('.glass', n), { y: 24, opacity: 0, duration: .5 }, '-=.6');
        return tl;
      },
    });
  }

  // 作息
  if (s.punchSource) {
    const H = Array.from({ length: 24 }, (_, h) => sum(s.punch.map(r => r[h])));
    const maxH = Math.max(...H), peakH = H.indexOf(maxH);
    const wk = s.punch.slice(0, 5), we = s.punch.slice(5);
    const share = (rows, f) => sum(rows.map(r => sum(r.filter((_, h) => f(h))))) / Math.max(1, sum(rows.map(sum)));
    const nightS = share(wk, h => h >= 19 || h < 3), dayS = share(we, h => h >= 9 && h < 19);
    const unit = s.punchSource === 'sessions' ? '会话' : '请求';
    const title = nightS > .6 && dayS > .5 ? '工作日上夜班，周末上白班' : peakH >= 21 || peakH < 3 ? '你是个夜猫子' : peakH < 10 ? '你是个早起的人' : `你最常在 ${peakH} 点开工`;
    let lines = '';
    for (let h = 0; h < 24; h++) {
      const a = (h * 15 - 90) * Math.PI / 180, r0 = 52, r1 = 52 + (H[h] / maxH) * 84;
      if (!H[h]) continue;
      lines += `<line pathLength="1" x1="${(150 + Math.cos(a) * r0).toFixed(1)}" y1="${(150 + Math.sin(a) * r0).toFixed(1)}" x2="${(150 + Math.cos(a) * r1).toFixed(1)}" y2="${(150 + Math.sin(a) * r1).toFixed(1)}" stroke="${h === peakH ? '#ff375f' : (h >= 21 || h < 3) ? '#ffd60a' : 'rgba(255,255,255,.85)'}" stroke-width="9" stroke-linecap="round" style="stroke-dasharray:1;stroke-dashoffset:0"/>`;
    }
    const labs = [0, 6, 12, 18].map(h => { const a = (h * 15 - 90) * Math.PI / 180; return `<text x="${150 + Math.cos(a) * 146}" y="${150 + Math.sin(a) * 146 + 4}" text-anchor="middle">${h}</text>`; }).join('');
    const stars = Array.from({ length: 22 }, (_, i) => `<i class="star" style="left:${(i * 37) % 97}%;top:${(i * 53) % 40 + 2}%;opacity:${.3 + (i % 5) * .14}"></i>`).join('');
    const lt = R.latest;
    out.push({
    key: 'rhythm',
      bd: 'linear-gradient(160deg,#2c2c6c,#0b0b1e)',
      html: () => `<section class="sl" style="background:linear-gradient(175deg,#23235a,#0b0b1e)">
        ${stars}
        <div class="sl-in">
          <p class="kick">你的作息</p>
          <h2 class="t1 split">${chars(title)}</h2>
          <svg class="clock" viewBox="0 0 300 300" aria-hidden="true"><circle cx="150" cy="150" r="44" fill="rgba(255,255,255,.08)"/>${lines}${labs}<text x="150" y="146" text-anchor="middle" style="fill:#fff;font-size:26px;font-weight:800">${peakH}:00</text><text x="150" y="166" text-anchor="middle">最常开工</text></svg>
          <p class="p">工作日 <b>${pct(nightS, 1, 0)}</b> 的${unit}在晚上 7 点后开启，周末 <b>${pct(dayS, 1, 0)}</b> 在白天。${lt ? `最晚一次：${md(lt.d)}凌晨 <b>${hm(lt.h, lt.mi)}</b>。` : ''}</p>
          <p class="small">统计的是${s.punchSource === 'sessions' ? ` ${nf(s.punchN)} 个 Codex 会话的开启时刻` : ` ${nf(s.punchN)} 条请求的时刻`}，黄色是晚 9 点到凌晨 3 点</p>
        </div></section>`,
      enter(n) {
        const tl = TL();
        if (ANIM) G.to($$('.star', n), { opacity: .1, duration: 1.2, yoyo: true, repeat: -1, stagger: { each: .2, from: 'random' } });
        tl.from($('.kick', n), { y: 20, opacity: 0, duration: .4 })
          .from($$('.split .ch', n), { y: 30, opacity: 0, stagger: .04, duration: .5, ease: 'back.out(2)' }, .1)
          .from($$('.clock line', n), { strokeDashoffset: 1, duration: .7, stagger: .05, ease: 'power2.out' }, .5)
          .from($$('.p,.small', n), { y: 20, opacity: 0, stagger: .1, duration: .5 }, '-=.6');
        return tl;
      },
    });
  }

  // 时间
  {
    const L = R.longest, waitH = T.waitMs / 36e5;
    if ((L && L.hours) || waitH > .5) {
      const hours = L && L.hours ? L.hours : 0, lap1 = Math.min(1, hours / 24), lap2 = clamp((hours - 24) / 24, 0, 1);
      const C = 2 * Math.PI * 70;
      out.push({
    key: 'time',
        bd: 'linear-gradient(160deg,#30d158,#07705e)',
        html: () => `<section class="sl" style="background:linear-gradient(165deg,#12a150,#07605e)">
          ${orbs([[80, 30, 55, 'rgba(255,255,255,.18)']])}
          <div class="sl-in">
            <p class="kick">时间都去哪了</p>
            ${hours ? `<h2 class="t1">最长的一次会话，你被 ${esc(L.app)} 硬控了 <span class="num">${hrs(hours)}</span></h2>
            <div class="rings"><svg viewBox="0 0 180 180" aria-hidden="true"><circle cx="90" cy="90" r="70" fill="none" stroke="rgba(255,255,255,.2)" stroke-width="20"/><circle class="lap" cx="90" cy="90" r="70" fill="none" stroke="#fff" stroke-width="20" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - lap1)).toFixed(1)}" transform="rotate(-90 90 90)"/>${lap2 > 0 ? `<circle class="lap" cx="90" cy="90" r="70" fill="none" stroke="#ffd60a" stroke-width="20" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - lap2)).toFixed(1)}" transform="rotate(-90 90 90)"/>` : ''}<text x="90" y="98" text-anchor="middle" fill="#fff" style="font:800 22px Inter,sans-serif">${hours > 24 ? '超过 1 天' : '24 小时'}</text></svg>
              <div class="trow"><div><b>${hm(L.h, L.mi)}</b><span>${md(L.d)}开启的 ${esc(L.app)} 会话${L.live ? '，导出时还在跑' : ''}</span></div>${L.req ? `<div><b>${nf(L.req)} 次</b><span>请求 · ${cn(L.t)} token</span></div>` : ''}</div></div>` : `<h2 class="t1">你等 AI 回复，一共等了 <span class="num">${hrs(waitH)}</span></h2>`}
            ${waitH > .5 ? `<div class="glass kv"><div><b>${hrs(waitH)}</b><span>等 AI 回复的时间</span></div><div><b>${nf(waitH / 2)} 部</b><span>这些时间够看的电影</span></div></div>
            <p class="small">${T.waitN / Math.max(1, T.req) > .98 ? '把每次请求的耗时加起来' : `只统计有耗时记录的 ${pct(T.waitN, T.req, 0)} 请求`}，电影按 2 小时一部</p>` : ''}
          </div></section>`,
        enter(n) {
          const tl = TL(); floatOrbs(tl, n);
          tl.from($$('.kick,.t1', n), { y: 24, opacity: 0, stagger: .1, duration: .5 })
            .from($$('.lap', n), { strokeDashoffset: C, duration: 1.6, ease: 'power3.inOut', stagger: 1.2 }, .4)
            .from($$('.trow > div', n), { x: 30, opacity: 0, stagger: .2, duration: .5 }, .8)
            .from($$('.glass,.small', n), { y: 24, opacity: 0, stagger: .1, duration: .5 }, '-=.6');
          return tl;
        },
      });
    }
  }

  // 换算
  if (T.cost > 0) {
    out.push({
    key: 'conv',
      dur: 9000,
      bd: 'linear-gradient(160deg,#ff9f0a,#ff375f)',
      html: () => `<section class="sl light" style="background:linear-gradient(175deg,#fff,#f2f2f7)">
        <div class="sl-in">
          <p class="kick">按官方 API 价格，这一年的 token 值</p>
          <div class="huge num" style="font-size:18cqw">${esc(usd(T.cost))}</div>
          <p class="t3" style="opacity:.6">≈ ${cny(T.cost * S.rate)}，够买</p>
          <div style="display:flex;align-items:baseline;gap:2cqw;flex-wrap:wrap"><b class="num cv-n" style="font-size:13cqw;font-weight:900;letter-spacing:-.04em;line-height:1"></b><span class="t3 cv-u"></span></div>
          <div class="stack cv-stack"></div>
          <div class="cchips" data-noadv>${ITEMS.map(it => `<button type="button" data-id="${it.id}" aria-pressed="${it.id === S.conv}">${esc(it.chip || it.name)}</button>`).join('')}</div>
          <p class="small cv-note"></p>
        </div></section>`,
      enter(n) {
        const draw = first => {
          const it = ITEMS.find(i => i.id === S.conv) || ITEMS[0];
          const v = convVal(it, T.cost);
          $('.cv-n', n).textContent = v >= 100 ? nf(v) : trimz(v.toFixed(1));
          $('.cv-u', n).textContent = (it.unit ? it.unit + ' ' : '') + it.name;
          $('.cv-note', n).textContent = `参考价：${it.note}；汇率 1 美元 = ${S.rate} 元。仅供娱乐。`;
          const full = Math.min(24, Math.floor(v)), part = v < 24 ? v - Math.floor(v) : 0;
          let h = '';
          for (let i = 0; i < full; i++) h += objSvg(it.obj);
          if (part > .05) h += objSvg(it.obj, `class="part" style="--cut:${((1 - part) * 100).toFixed(0)}%;opacity:.9"`);
          if (v > 24) h += `<b class="num" style="grid-column:span 2;align-self:center;font-size:5cqw">×${nf(v / 24)}</b>`;
          if (v < 1 && part <= .05) h = objSvg(it.obj, 'class="part" style="--cut:90%"');
          $('.cv-stack', n).innerHTML = h;
          if (ANIM) G.from($$('.cv-stack svg', n), { y: -80, opacity: 0, duration: .7, ease: 'bounce.out', stagger: .05, delay: first ? 1.2 : 0 });
        };
        draw(true);
        $('.cchips', n).addEventListener('click', e => {
          const b = e.target.closest('button'); if (!b) return;
          S.conv = b.dataset.id; $$('.cchips button', n).forEach(x => x.setAttribute('aria-pressed', x === b));
          setPaused(true); draw(false);
        });
        const tl = TL();
        tl.from($$('.kick,.huge,.t3', n), { y: 24, opacity: 0, stagger: .12, duration: .55 })
          .from($$('.cchips button', n), { scale: 0, opacity: 0, stagger: .05, duration: .4, ease: 'back.out(2)' }, 1.4);
        return tl;
      },
    });
  }

  // 年度关键词
  {
    const kws = keywords(s), k0 = kws[0], rest = kws.slice(1, 4);
    const fs = k0.k.length > 5 ? 10.5 : k0.k.length > 3 ? 13 : 19;
    out.push({
      key: 'keyword',
      dur: 8000,
      bd: 'linear-gradient(160deg,#ff3b30,#ff9500)',
      html: () => `<section class="sl light" style="background:linear-gradient(175deg,#fff6e5,#fff 60%,#fff0f0)">
        <div class="sl-in" style="align-items:center;text-align:center">
          <p class="kick">你的 ${s.year} 年度关键词</p>
          <div class="stamp" style="font-size:${fs}cqw"><span>${esc(k0.k)}</span></div>
          <p class="t3">${esc(k0.why)}</p>
          ${rest.length ? `<div class="kwr">${rest.map(k => `<span>#${esc(k.k)}</span>`).join('')}</div><p class="small" style="max-width:76cqw">${rest.map(k => esc(k.why)).join('；')}</p>` : ''}
        </div></section>`,
      enter(n) {
        const tl = TL();
        tl.from($('.kick', n), { y: 20, opacity: 0, duration: .5 })
          .from($('.stamp', n), { scale: 3, rotate: -30, opacity: 0, duration: .45, ease: 'power4.in' }, .7)
          .to(n, { x: 6, duration: .05, yoyo: true, repeat: 5, ease: 'none' })
          .call(() => boom(.5, .42, 70))
          .from($('.t3', n), { y: 20, opacity: 0, duration: .5 })
          .from($$('.kwr span', n), { scale: 0, duration: .45, ease: 'back.out(2.5)', stagger: .12 })
          .from($$('.small', n), { opacity: 0, duration: .4 });
        return tl;
      },
    });
  }

  // 年度人格
  out.push({
    key: 'persona',
    dur: 9500,
    bd: `linear-gradient(160deg,${per.main.c[0]},${per.main.c[1]})`,
    html: () => `<section class="sl" style="background:linear-gradient(160deg,#ff375f,#ff9f0a)">
      ${orbs([[90, -20, -10, 'rgba(255,214,10,.45)'], [70, 40, 70, 'rgba(255,255,255,.25)']])}
      <div class="sl-in">
        <p class="kick">你的年度 AI 人格是</p>
        <div class="flip"><div class="flip-in">
          <div class="face"><div class="pglyph" style="background:linear-gradient(150deg,${per.main.c[0]},${per.main.c[1]})">${ico(per.main.glyph)}</div>
            <div class="ptitle" style="${per.title.length > 8 ? 'font-size:7.4cqw' : ''}">${per.html}</div><p class="p" style="color:var(--ink2);opacity:1">${esc(per.main.desc)}</p>
            <div>${per.traits.map(t => `<div class="trait"><b>${esc(t.noun)}</b><span>${esc(t.why)}</span></div>`).join('')}</div></div>
          <div class="face back"><b>?</b></div>
        </div></div>
      </div></section>`,
    enter(n) {
      const tl = TL(); floatOrbs(tl, n);
      tl.from($('.kick', n), { y: 20, opacity: 0, duration: .5 })
        .from($('.flip-in', n), { rotationY: 180, duration: 1.3, ease: 'back.inOut(1.4)' }, 1)
        .call(() => boom(.5, .4, 150), null, 2.1)
        .from($$('.trait', n), { x: 30, opacity: 0, stagger: .12, duration: .4 }, 2.2);
      return tl;
    },
  });

  // 结尾
  out.push({
    key: 'outro',
    auto: false,
    bd: 'linear-gradient(135deg,#5ac8fa,#ff9f0a)',
    html: () => `<section class="sl light" style="background:linear-gradient(170deg,#fff 20%,#eaf4ff 70%,#fff0f3)">
      <div class="sl-in">
        <p class="kick" style="opacity:.6">这就是你的 ${s.year}</p>
        <h2 class="t1 split">${chars(s.year + '，辛苦了')}</h2>
        <div class="mini"><div class="kv">
          <div><b>${cn(T.tokens)}</b><span>token</span></div><div><b>${nf(T.req)}</b><span>次请求</span></div>
          <div><b>${T.activeDays} 天</b><span>有记录</span></div><div><b style="font-size:${tm && tm.name.length > 9 ? 5.2 : 7.4}cqw;line-height:1.25">${esc(tm ? tm.name : '-')}</b><span>年度模型</span></div>
        </div><div class="trait" style="font-size:4cqw"><b>年度人格</b><span style="color:#1c1c1e;font-weight:700">${esc(per.title)}</span></div><div class="trait" style="font-size:4cqw"><b>年度关键词</b><span style="color:#ff3b30;font-weight:800">#${esc(keywords(s)[0].k)}</span></div></div>
        <div class="endbtns" data-noadv>
          <button class="btn fill" type="button" data-act="report">查看完整报告</button>
          <button class="btn tint" type="button" data-act="poster">生成分享海报</button>
          <button class="btn plain" type="button" data-act="replay">再看一遍</button>
        </div>
      </div></section>`,
    enter(n) {
      n.addEventListener('click', e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const a = b.dataset.act;
        if (a === 'report') showReport(); else if (a === 'poster') openPoster(); else go(0);
      });
      const tl = TL();
      tl.from($$('.split .ch', n), { y: 40, opacity: 0, stagger: .05, duration: .55, ease: 'back.out(2)' })
        .from($('.mini', n), { y: 40, opacity: 0, scale: .94, duration: .6, ease: 'back.out(1.6)' }, '-=.2')
        .from($$('.endbtns .btn', n), { y: 20, opacity: 0, stagger: .1, duration: .45 }, '-=.2')
        .call(() => boom(.5, .3, 100));
      return tl;
    },
  });
  return out;
}
function convVal(it, costUsd) { return it.usd ? costUsd / it.usd : costUsd * S.rate / it.cny; }

/* 故事引擎 */
const ST = { list: [], k: 0, node: null, tl: null, raf: 0, last: 0, elapsed: 0, dur: 7000, paused: false, hold: false };
function openStory(k = 0) {
  const s = cur(); if (!s) return;
  ST.list = buildSlides(s);
  $('#bars').innerHTML = ST.list.map(() => '<i><b></b></i>').join('');
  $('#st-who').textContent = `${s.year} Token 年报`;
  $('#st-demo').hidden = !S.demo;
  $('#story').hidden = false; document.body.style.overflow = 'hidden';
  S.view = 'story';
  if (ANIM) G.from('#stage', { scale: .82, opacity: 0, duration: .7, ease: 'expo.out' });
  go(k);
  $('#stage').tabIndex = -1; $('#stage').focus({ preventScroll: true });
}
function closeStory(toView) {
  cancelAnimationFrame(ST.raf); if (ST.tl && ST.tl.kill) ST.tl.kill();
  if (ANIM && ST.node) G.killTweensOf($$('*', ST.node));
  $('#story').hidden = true; document.body.style.overflow = ''; $('#slides').innerHTML = ''; ST.node = null;
  if (toView !== 'report' && S.view === 'story') S.view = $('#report').hidden ? 'home' : 'report';
}
function go(k) {
  k = clamp(k, 0, ST.list.length - 1);
  const def = ST.list[k], old = ST.node;
  if (ST.tl && ST.tl.kill) ST.tl.kill();
  const w = document.createElement('div'); w.innerHTML = def.html().trim();
  const node = w.firstElementChild;
  $('#slides').appendChild(node);
  if (def.key) addDanmaku(node, danmakuFor(def.key, cur()));
  const darkInk = node.classList.contains('light') || node.classList.contains('dark-ink');
  $('#stage').style.color = darkInk ? '#1c1c1e' : '#fff';
  $$('#bars i').forEach((b, i) => { b.firstChild.style.width = i < k ? '100%' : '0%'; b.style.background = darkInk ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.35)'; });
  $('#story-bd').style.background = def.bd;
  if (old) {
    if (ANIM) { G.killTweensOf($$('*', old)); G.to(old, { opacity: 0, scale: 1.05, duration: .45, ease: 'power2.in', onComplete: () => old.remove() }); }
    else old.remove();
  }
  if (ANIM) G.from(node, { opacity: 0, scale: .94, duration: .6, ease: 'power3.out' });
  ST.k = k; ST.node = node; ST.elapsed = 0; ST.dur = def.dur || 7500; ST.last = 0; ST.hold = false;
  setPaused(false);
  ST.tl = def.enter ? def.enter(node) : null;
  cancelAnimationFrame(ST.raf); ST.raf = requestAnimationFrame(loop);
}
function loop(ts) {
  const dt = ST.last ? ts - ST.last : 0; ST.last = ts;
  if (!ST.paused && !ST.hold) ST.elapsed += Math.min(dt, 100);
  const f = Math.min(1, ST.elapsed / ST.dur);
  const bar = $$('#bars i')[ST.k]; if (bar) bar.firstChild.style.width = (f * 100).toFixed(2) + '%';
  if (f >= 1 && ST.list[ST.k].auto !== false) { go(ST.k + 1); return; }
  ST.raf = requestAnimationFrame(loop);
}
function syncHold() { $('#stage').classList.toggle('hold', ST.paused || ST.hold); }
function setPaused(p) {
  ST.paused = p; $('#st-paused').hidden = !p; syncHold();
  $('#st-pause').setAttribute('aria-label', p ? '继续' : '暂停');
  $('#st-pause').innerHTML = p ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l10.5-6.5z"/></svg>' : '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>';
  if (ST.tl) { if (p && ST.tl.pause) ST.tl.pause(); else if (!p && ST.tl.resume) ST.tl.resume(); }
}
const next = () => { if (ST.k < ST.list.length - 1) go(ST.k + 1); };
const prev = () => go(ST.k - 1);
$('#st-next').addEventListener('click', e => { e.stopPropagation(); next(); });
$('#st-prev').addEventListener('click', e => { e.stopPropagation(); prev(); });
$('#st-close').addEventListener('click', e => { e.stopPropagation(); closeStory(); });
$('#st-pause').addEventListener('click', e => { e.stopPropagation(); setPaused(!ST.paused); });
function syncDm() { $('#stage').classList.toggle('nodm', !S.dm); $('#st-dm').setAttribute('aria-pressed', S.dm); $('#st-dm').setAttribute('aria-label', S.dm ? '关闭弹幕' : '打开弹幕'); }
$('#st-dm').addEventListener('click', e => { e.stopPropagation(); S.dm = !S.dm; syncDm(); toast(S.dm ? '弹幕已打开' : '弹幕已关闭'); });
syncDm();
{
  const stage = $('#stage'); let downAt = 0, holdT = 0, held = false, sx = 0;
  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('button,[data-noadv],a,input')) return;
    downAt = Date.now(); sx = e.clientX; held = false;
    clearTimeout(holdT); holdT = setTimeout(() => { held = true; ST.hold = true; syncHold(); if (ST.tl && ST.tl.pause) ST.tl.pause(); }, 260);
  });
  const up = e => {
    clearTimeout(holdT);
    if (!downAt) return; downAt = 0;
    if (held) { ST.hold = false; syncHold(); if (!ST.paused && ST.tl && ST.tl.resume) ST.tl.resume(); return; }
    if (e.type === 'pointercancel' || e.target.closest('button,[data-noadv],a,input')) return;
    const r = stage.getBoundingClientRect(), dx = e.clientX - sx;
    if (Math.abs(dx) > 50) { dx < 0 ? next() : prev(); return; }
    (e.clientX - r.left) < r.width * .3 ? prev() : next();
  };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);
  addEventListener('keydown', e => {
    if ($('#story').hidden) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    else if (e.key === 'Escape') closeStory();
    else if (e.key === ' ' && !(e.target && e.target.closest && e.target.closest('button,input,textarea'))) { e.preventDefault(); setPaused(!ST.paused); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !$('#story').hidden) setPaused(true); });
}

/* ---------------- 完整报告 ---------------- */
let RO = null;
function showReport() {
  closeStory('report');
  S.view = 'report';
  $('#home').hidden = true; $('#report').hidden = false;
  renderReport();
  scrollTo(0, 0);
}
function srcDesc() {
  const nF = S.files.length || (S.groups || []).reduce((a, g) => a + g.files.length, 0), nG = (S.groups || []).length;
  if (nF <= 1) return S.files[0] ? S.files[0].name : (S.restoredNames || [])[0] || '';
  return `合并了 ${nF} 个文件${nG > 1 ? ` · ${nG} 台电脑` : ' · 同一台电脑'}`;
}
function goHome() {
  S.view = 'home'; $('#report').hidden = true; $('#home').hidden = false; setDrop(S.stats ? 'done' : 'idle'); scrollTo(0, 0);
}

function renderReport() {
  const s = cur(), T = s.totals, R = s.records, el = $('#report');
  const tm = s.models[0], tt = s.tools[0];
  const [tA, tB] = cnParts(T.tokens);
  const hit = T.cacheRead / Math.max(1, T.cacheRead + T.fresh + T.cacheWrite);
  const span = dayIdx(s.last) - dayIdx(s.first) + 1;
  const waitH = T.waitMs / 36e5;
  const per = persona(s);
  const ring = (f, c) => { const C = 2 * Math.PI * 22; return `<svg class="mring" viewBox="0 0 56 56"><circle cx="28" cy="28" r="22" fill="none" stroke="var(--fill)" stroke-width="7"/><circle cx="28" cy="28" r="22" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - clamp(f, 0, 1))).toFixed(1)}" transform="rotate(-90 28 28)"/></svg>`; };
  const W = (cls, c, icon, lab, v, d, extra = '') => `<div class="w ${cls}" style="--c:${c}"><div class="lab">${ico(icon)}${lab}</div>${extra}<div class="v num">${v}</div><div class="d">${d}</div></div>`;
  const extras = [];
  if (waitH > .5) extras.push(W('wide', '#32ade6', 'hourglass', '等 AI 回复的时间', `${trimz(waitH.toFixed(waitH >= 100 ? 0 : 1))}<small>小时</small>`, `够看 ${nf(waitH / 2)} 部电影${T.waitN / Math.max(1, T.req) > .98 ? '' : ` · 只统计有耗时记录的 ${pct(T.waitN, T.req, 0)} 请求`}`));
  if (R.fastest) extras.push(W('wide', '#ff9500', 'bolt', '首字最快的模型', `${trimz((R.fastest.ms / 1000).toFixed(1))}<small>秒</small>`, `${esc(R.fastest.model)} · 首字延迟中位数，${nf(R.fastest.n)} 次请求`));
  if (extras.length < 2 && T.fail) extras.push(W('wide', '#ff3b30', 'warn', '没成功的请求', `${nf(T.fail)}<small>次</small>`, `占全部请求的 ${pct(T.fail, T.req, 2)}`));
  if (extras.length < 2) extras.push(W('wide', '#5856d6', 'server', '供应商配置', `${R.providers}<small>个</small>`, 'CC Switch 里存着的供应商'));

  el.innerHTML = `
  <nav class="navbar" id="navbar"><span class="nt">${s.year} 年报</span>
    <div class="row"><button class="btn tint sm" id="r-play" type="button">${ico('play', 'width="14" height="14"')}回放</button><button class="btn fill sm" id="r-poster" type="button">海报</button><button class="btn plain sm" id="r-new" type="button">首页</button></div></nav>
  <div class="rw">
   <header class="rhead" id="rhead"><div><h1>${s.year} 年报${S.demo ? '<span class="demo-tag">示例数据</span>' : ''}</h1><p>${md(s.first)} – ${md(s.last)} · ${esc(S.demo ? '随机生成的示例（两台电脑），换成你自己的 .sql 就是你的年报' : srcDesc())}</p></div><div id="r-years"></div></header>
   <section class="wg" id="widgets">
    <div class="w wide hero-w"><div class="lab">${ico('spark')}Token 总量</div><svg class="spark" id="spark" preserveAspectRatio="none" viewBox="0 0 120 40"></svg><div class="v num">${tA}<small>${tB}</small></div><div class="d">AI 写出 ${cn(T.out)} · 缓存读占 ${pct(T.cacheRead, T.tokens)}</div></div>
    ${W('', '#ff9500', 'chat', '请求次数', nf(T.req), `日均 ${nf(T.req / Math.max(1, T.activeDays))} 次`)}
    ${W('', '#34c759', 'cal', '活跃天数', `${T.activeDays}<small>天</small>`, `${md(s.first)}起 ${span} 天里的 ${pct(T.activeDays, span, 0)}`, ring(T.activeDays / span, '#34c759'))}
    ${W('', '#ff3b30', 'flame', '最长连续', `${s.streak.n}<small>天</small>`, s.streak.n > 1 ? `${md(s.streak.from)} – ${md(s.streak.to)}` : '继续加油')}
    ${W('', '#30b0c7', 'loop', '缓存命中率', pct(hit), `缓存读 ${cn(T.cacheRead)}`, ring(hit, '#30b0c7'))}
    ${W('', '#ff2d55', 'coin', '按 API 价折算', usd(T.cost), `≈ ${cny(T.cost * S.rate)}`)}
    ${W('', '#5856d6', 'layers', '模型 · 工具', `${T.models}<small>个</small> · ${T.tools}<small>款</small>`, `${nf(T.sessions)} 个会话`)}
    ${extras.join('')}
   </section>

   ${s.sources && s.sources.length > 1 ? (() => {
     const L = s.sources, roles = srcRoles(s);
     const tag = i => (roles && i === roles.co ? '带薪 vibe coding' : roles && i === roles.me ? '为爱发电' : '');
     return `<section class="card" id="c-src"><div class="ch2"><div><h2>${L.length} 台电脑</h2><p>${roles && roles.me >= 0 ? `「${esc(L[roles.me].label)}」在下班和周末也没闲着，贡献了 ${pct(L[roles.me].t, T.tokens, 0)}` : '每台电脑各自的用量'}</p></div></div>
      <div class="segbar">${L.map((x, i) => `<i style="flex:${x.t} 1 0;background:${SRC_C[i % SRC_C.length]}">${x.t / T.tokens > .18 ? `${esc(x.label)} ${pct(x.t, T.tokens, 0)}` : ''}</i>`).join('')}</div>
      <div class="list" style="margin-top:6px">${L.map((x, i) => `<div class="li srcli"><i class="sdot" style="background:${SRC_C[i % SRC_C.length]}"></i><div class="nm"><b>${esc(x.label)}${tag(i) ? `<em class="mtag">${tag(i)}</em>` : ''}</b><span>${x.days} 天 · ${nf(x.req)} 次 · ${usd(x.cost)} · 主力 ${esc(x.topApp || '-')} / ${esc(x.topModel || '-')} · ${x.workHours != null ? `${pct(x.workHours, 1, 0)} 在工作时间` : `周末占 ${pct(x.weekend, 1, 0)}`}</span></div><div class="vl"><b>${cn(x.t)}</b><span>${pct(x.t, T.tokens)}</span></div></div>`).join('')}</div>
     </section>`;
   })() : ''}

   <section class="card" id="c-daily">
    <div class="ch2"><div><h2>每日用量</h2><p>${md(s.peak.d)}是巅峰：${cn(s.peak.t)} token、${nf(s.peak.req)} 次请求</p></div><div id="seg-daily"></div></div>
    <div class="chart" id="ch-daily"><svg id="sv-daily"></svg><div class="tipb" id="tip-daily"></div></div>
   </section>

   <section class="card" id="c-heat">
    <div class="ch2"><div><h2>全年日历</h2><p>${T.activeDays} 天有记录，最长连续 ${s.streak.n} 天${s.gap.n ? `，最长休息 ${s.gap.n} 天` : ''}</p></div></div>
    <div class="chart scroll hmr" id="ch-heat"><svg id="sv-heat"></svg><div class="tipb" id="tip-heat"></div></div>
    <div class="legend-s">少 <i style="background:#e9e9ee"></i><i style="background:#c4efd0"></i><i style="background:#86dd9e"></i><i style="background:#3fc463"></i><i style="background:#1f8f3e"></i> 多 · <i style="background:#ff2d55"></i> 最长连续</div>
   </section>

   <div class="cols">
    <section class="card" id="c-comp">
     <div class="ch2"><div><h2>每写 1 个，先读 ${nf((T.tokens - T.out) / Math.max(1, T.out))} 个</h2><p>token 都花在了哪里</p></div></div>
     <div class="segbar" id="segbar"></div><ul class="lg" id="seglg"></ul>
     ${T.savings > 1 ? `<div class="cmp" style="margin-top:16px"><div class="r"><span>没有缓存、全按原价输入</span><b>${usd(T.cost + T.savings)}</b><div class="t"><i style="width:100%;background:#c7c7cc"></i></div></div><div class="r"><span>实际折算</span><b>${usd(T.cost)}</b><div class="t"><i style="width:${(T.cost / (T.cost + T.savings) * 100).toFixed(1)}%;background:var(--pink)"></i></div></div></div><p class="d" style="font-size:13px;color:var(--ink2);margin-top:8px">按 CC Switch 价目表估算，缓存让同样的流量便宜了 ${pct(T.savings, T.savings + T.cost, 0)}</p>` : ''}
    </section>
    <section class="card" id="c-month">
     <div class="ch2"><div><h2>每月</h2><p>${(() => { const m = s.monthly.reduce((a, x) => (x.t > a.t ? x : a), s.monthly[0]); return `${m.m} 月最多：${cn(m.t)} token，占全年 ${pct(m.t, T.tokens, 0)}`; })()}</p></div></div>
     <div class="chart" id="ch-month"><svg id="sv-month"></svg><div class="tipb" id="tip-month"></div></div>
    </section>
   </div>

   <section class="card" id="c-models">
    <div class="ch2"><div><h2>${T.models} 个模型</h2><p>${tm ? `${esc(tm.name)} 一个就占了 ${pct(tm.t, T.tokens, 0)}` : ''}</p></div><div id="seg-models"></div></div>
    <div class="list" id="models-list"></div>
    ${s.models.length > 10 ? `<button class="btn tint sm more" id="models-more" type="button">展开全部 ${s.models.length} 个</button>` : ''}
   </section>

   <section class="card" id="c-tools">
    <div class="ch2"><div><h2>${T.tools} 款工具</h2><p>${tt ? `${esc(tt.name)} 扛下了 ${pct(tt.t, T.tokens, 0)}${R.mostTools.n > 1 ? `；${md(R.mostTools.d)}你同时开着 ${R.mostTools.n} 款` : ''}` : ''}</p></div></div>
    <div class="dockr" id="dock">${s.tools.map((t, i) => `<button type="button" data-i="${i}" aria-pressed="${i === 0}">${appIcon(t.id, t.name)}<span>${esc(t.name)}</span></button>`).join('')}</div>
    <div id="tool-detail"></div>
   </section>

   ${s.punchSource ? `<section class="card" id="c-rhythm">
    <div class="ch2"><div><h2>作息</h2><p>${s.punchSource === 'sessions' ? `${nf(s.punchN)} 个 Codex 会话的开启时刻` : `${nf(s.punchN)} 条请求的时刻`}，按星期和小时</p></div></div>
    <div class="chart" id="ch-punch"><svg id="sv-punch"></svg><div class="tipb" id="tip-punch"></div></div>
   </section>` : ''}

   <div class="cols">
    <section class="card" id="c-week"><div class="ch2"><div><h2>按星期</h2><p>${(() => { const t = s.weekday.t, mx = t.indexOf(Math.max(...t)), mn = t.indexOf(Math.min(...t)); return `${WD[mx]}最多，${WD[mn]}最少`; })()}</p></div></div><div class="cmp" id="week"></div></section>
    <section class="card" id="c-persona"><div class="ch2"><div><h2>年度人格</h2><p>根据你的作息、模型和工具算出来的</p></div></div>
     <div class="persona-r"><div class="pglyph" style="background:linear-gradient(150deg,${per.main.c[0]},${per.main.c[1]})">${ico(per.main.glyph)}</div><div><h3>${per.html}</h3><p>${esc(per.main.desc)}</p></div></div>
     <div style="margin-top:10px">${per.traits.map(t => `<div class="trait" style="font-size:15px;padding:10px 0"><b>${esc(t.noun)}</b><span>${esc(t.why)}</span></div>`).join('')}</div>
     <div class="kwbox"><b>年度关键词</b><div class="kwr">${keywords(s).map((k, i) => `<span class="${i ? '' : 'on'}">#${esc(k.k)}</span>`).join('')}</div><p>${esc(keywords(s)[0].why)}</p></div>
    </section>
   </div>

   <section class="card" id="c-records"><div class="ch2"><div><h2>纪录</h2><p>这一年里的几个极值</p></div></div><div class="recs" id="recs"></div></section>

   <section class="card" id="c-fun">
    <div class="ch2"><div><h2>趣味换算</h2><p>按官方 API 价格，这一年的 token 值 ${usd(T.cost)}</p></div></div>
    <div class="conv">
     <div><div class="convchips" id="convchips">${ITEMS.map(it => `<button type="button" data-id="${it.id}" aria-pressed="${it.id === S.conv}">${esc(it.chip || it.name)}</button>`).join('')}</div>
      <div class="convout"><b id="cv-n"></b><span id="cv-u"></span></div><div class="convicons" id="cv-icons"></div>
      <label class="rate" for="rate">汇率 1 美元 = <input id="rate" type="number" step="0.01" min="0.1" inputmode="decimal" value="${S.rate}"> 元</label>
      <p class="d" id="cv-note" style="font-size:13px;color:var(--ink2);margin-top:6px"></p></div>
     <div class="facts" id="facts"></div>
    </div>
   </section>

   ${s.projects.length ? `<section class="card" id="c-proj"><div class="ch2"><div><h2>项目足迹</h2><p>${s.projects.length} 个项目 · 来自会话日志路径，Codex 和 Antigravity 的日志不带项目名</p></div></div><div class="pjs">${s.projects.slice(0, 40).map(p => `<div class="pj"><b>${esc(p.name)}</b><span>${p.n} 个会话 · ${p.first === p.last ? md(p.first) : `${md(p.first)} – ${md(p.last)}`}</span><div class="tags">${p.tools.map(t => `<em class="${p.tools.length > 2 ? 'hot' : ''}">${esc(t)}</em>`).join('')}</div></div>`).join('')}</div></section>` : ''}

   <section class="card" id="c-notes"><div class="ch2"><div><h2>数据口径</h2></div></div>
    <ul class="notes">
     <li>文件只在这个浏览器里解析，没有上传到任何地方，并启用了浏览器级 CSP 禁止外传。</li>
     ${S.files.length > 1 || (S.groups || []).length > 1 ? `<li>合并了多个导出文件：共享同一批请求 ID 或日汇总的文件视为同一台电脑，每天取最完整的一份；不同电脑的用量直接相加，逐条请求按 ID 去重。</li>` : ''}
     <li>${s.hasDetail && s.detailFrom ? `${md(s.detailFrom)}起用的是逐条请求明细，更早的用 CC Switch 的按日汇总；两段不重叠。` : '用量来自 CC Switch 的按日汇总表。'}</li>
     <li>token 总量 = 新输入 + 输出 + 缓存读 + 缓存写。OpenAI 口径的输入本身包含缓存命中，已经扣掉，不会重复计算。</li>
     <li>费用是按 CC Switch 价目表折算的 API 等价价格，不是你实际花的钱；中转站、订阅另算，没有价目的模型记为 0。</li>
     <li>日期和时刻按你这台电脑的时区计算。作息${s.punchSource === 'sessions' ? '用的是 Codex 会话文件名里的开始时间' : '用的是逐条请求的时间'}。</li>
     <li>换算里的商品价格是参考价，可能已经变动，仅供娱乐。</li>
    </ul></section>
   <footer class="rfoot"><a class="ghlink" href="https://github.com/tianyin231/TokenYear" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5.99.11-.77.42-1.3.76-1.6-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.25 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.62-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.83.58A12 12 0 0 0 12 .5z"/></svg>开源仓库：tianyin231/TokenYear</a></footer>
  </div>`;

  // 交互
  $('#r-play').onclick = () => openStory(0);
  $('#r-poster').onclick = openPoster;
  $('#r-new').onclick = goHome;
  if (S.years.length > 1) segCtl($('#r-years'), S.years.map(y => ({ v: y, label: String(y) })), S.year, v => { S.year = +v; renderReport(); });
  const nav = $('#navbar');
  if (window.IntersectionObserver) { const io = new IntersectionObserver(([e]) => nav.classList.toggle('stuck', !e.isIntersecting), { rootMargin: '-60px 0px 0px 0px' }); io.observe($('#rhead')); }

  // 构成
  const parts = [['缓存读', '模型重读的上下文', T.cacheRead, '#5ac8fa'], ['新输入', '第一次送进去的', T.fresh, '#007aff'], ['输出', 'AI 写出来的', T.out, '#ff2d55'], ['缓存写', '存进缓存的', T.cacheWrite, '#ffcc00']].filter(p => p[2] > 0);
  $('#segbar').innerHTML = parts.map(p => `<i style="flex:${p[2]} 1 0;background:${p[3]}" title="${p[0]} ${pct(p[2], T.tokens)}">${p[2] / T.tokens > .25 ? p[0] + ' ' + pct(p[2], T.tokens) : ''}</i>`).join('');
  $('#seglg').innerHTML = parts.map(p => `<li><s style="background:${p[3]}"></s><span>${p[0]}<small>${p[1]}</small></span><b class="num">${cn(p[2])}</b><em>${pct(p[2], T.tokens, p[2] / T.tokens < .01 ? 2 : 1)}</em></li>`).join('');

  // 星期
  const wmax = Math.max(...s.weekday.t, 1), wmx = s.weekday.t.indexOf(wmax);
  $('#week').innerHTML = s.weekday.t.map((v, i) => `<div class="r"><span>${WD[i]} · ${s.weekday.days[i]} 天</span><b>${cn(v)}</b><div class="t"><i style="width:${(v / wmax * 100).toFixed(1)}%;background:${i === wmx ? 'var(--pink)' : i >= 5 ? 'var(--orange)' : 'var(--blue)'}"></i></div></div>`).join('');

  // 纪录
  const recs = [];
  const RC = (icon, c, t, p, v) => recs.push(`<div class="rec"><div class="ic" style="background:${c}">${ico(icon)}</div><div><b>${t}</b><p>${p}</p></div><div class="rv">${v}</div></div>`);
  RC('flame', '#ff9500', '最忙的一天', `${md(s.peak.d)}，${wdOf(s.peak.d)} · ${nf(s.peak.req)} 次请求 · ${esc(s.peak.top)}`, cn(s.peak.t));
  if (R.longest && R.longest.hours) RC('timer', '#34c759', '最长的一次会话', `${md(R.longest.d)} ${hm(R.longest.h, R.longest.mi)} 开启的 ${esc(R.longest.app)} 会话${R.longest.req ? ` · ${nf(R.longest.req)} 次请求` : ''}${R.longest.live ? ' · 导出时还在跑' : ''}`, hrs(R.longest.hours));
  if (s.streak.n > 1) RC('cal', '#ff3b30', '最长连续', `${md(s.streak.from)} – ${md(s.streak.to)}`, s.streak.n + ' 天');
  if (s.gap.n) RC('moon', '#8e8e93', '最长的一次休息', `${md(s.gap.from)} 之后，到 ${md(s.gap.to)} 才回来`, s.gap.n + ' 天');
  if (R.bigCtx) RC('layers', '#5856d6', '单次请求最大上下文', `${md(R.bigCtx.d)} · ${esc(R.bigCtx.app)} · ${esc(R.bigCtx.model)}（逐条明细里）`, cn(R.bigCtx.ctx));
  if (R.latest) RC('moon', '#3634a3', '最晚开工', `${md(R.latest.d)}凌晨开了${R.latest.kind === 'session' ? '一个新会话' : '一次请求'}`, hm(R.latest.h, R.latest.mi));
  if (R.earliest) RC('sun', '#ffcc00', '最早开工', `${md(R.earliest.d)}，${R.earliest.kind === 'session' ? '一个会话' : '一次请求'}`, hm(R.earliest.h, R.earliest.mi));
  if (R.mostModels.n > 1) RC('grid', '#007aff', '一天里用过最多模型', `${md(R.mostModels.d)}：${R.mostModels.names.slice(0, 6).map(esc).join('、')}`, R.mostModels.n + ' 个');
  if (s.origin) RC('spark', '#ff2d55', '记录里的第一天', `${ymd(s.origin.d)} · ${esc(s.origin.model)} · ${nf(s.origin.req)} 次请求`, s.origin.d.slice(0, 4));
  $('#recs').innerHTML = recs.join('');

  // 模型列表
  let mSort = 't', mAll = false;
  const tierIdx = new Map(s.models.map((m, i) => [m, tierOf(m, s, i)]));
  const drawModels = () => {
    const arr = s.models.slice().sort((a, b) => b[mSort] - a[mSort]);
    const max = arr[0] ? arr[0][mSort] || 1 : 1, tot = sum(arr.map(m => m[mSort])) || 1;
    const fmt = v => (mSort === 't' ? cn(v) : mSort === 'req' ? nf(v) + ' 次' : usd(v));
    $('#models-list').innerHTML = (mAll ? arr : arr.slice(0, 10)).map((m, i) => `<div class="li"><span class="rk">${i + 1}</span>${appIcon(m.app, E.appName(m.app))}<div class="nm"><b>${esc(m.name)}${(t => `<em class="tierb" style="background:${t.c};color:${t.ink || '#fff'}">${t.k}</em>`)(TIERS[tierIdx.get(m)])}</b><span>${esc(m.apps.map(E.appName).join('、'))} · ${m.days.length} 天</span></div><div class="vl"><b>${fmt(m[mSort])}</b><span>${pct(m[mSort], tot)}</span></div><div class="bar"><i style="width:${(m[mSort] / max * 100).toFixed(1)}%;background:${appColor(m.app)[1]}"></i></div></div>`).join('');
    if ($('#models-more')) $('#models-more').textContent = mAll ? '收起' : `展开全部 ${s.models.length} 个`;
    if (ANIM) G.from($$('#models-list .bar i'), { width: 0, duration: .8, ease: 'power3.out', stagger: .03 });
  };
  segCtl($('#seg-models'), [{ v: 't', label: 'Token' }, { v: 'req', label: '请求' }, { v: 'cost', label: '费用' }], mSort, v => { mSort = v; drawModels(); });
  if ($('#models-more')) $('#models-more').onclick = () => { mAll = !mAll; drawModels(); };
  drawModels();

  // 工具详情
  const drawTool = i => {
    const t = s.tools[i]; if (!t) return;
    const ms = s.models.filter(m => m.apps.includes(t.id)).slice(0, 5);
    $('#tool-detail').innerHTML = `<div class="li" style="border:0;grid-template-columns:56px minmax(0,1fr) auto">${appIcon(t.id, t.name)}<div class="nm"><b style="font-size:18px">${esc(t.name)}</b><span>${md(t.first)} – ${md(t.last)} · ${t.days.length} 天 · ${nf(t.req)} 次请求 · ${usd(t.cost)}</span></div><div class="vl"><b style="font-size:20px">${cn(t.t)}</b><span>${pct(t.t, T.tokens)}</span></div></div>
      <div class="list">${s.tools.map((x, j) => `<div class="li" style="grid-template-columns:26px 36px minmax(0,1fr) auto;${j === i ? 'background:rgba(0,122,255,.06);border-radius:12px' : ''}"><span class="rk">${j + 1}</span>${appIcon(x.id, x.name)}<div class="nm"><b>${esc(x.name)}</b><span>${x.days.length} 天 · ${nf(x.req)} 次</span></div><div class="vl"><b>${cn(x.t)}</b><span>${pct(x.t, T.tokens)}</span></div><div class="bar"><i style="width:${(x.t / (tt.t || 1) * 100).toFixed(1)}%;background:${appColor(x.id)[1]}"></i></div></div>`).join('')}</div>
      ${ms.length ? `<p class="d" style="font-size:13px;color:var(--ink2);margin-top:10px">${esc(t.name)} 里用得最多的模型：${ms.map(m => esc(m.name)).join('、')}</p>` : ''}`;
  };
  $('#dock').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $$('#dock button').forEach(x => x.setAttribute('aria-pressed', x === b));
    drawTool(+b.dataset.i);
    if (ANIM) G.fromTo(b.querySelector('.appi'), { scale: .8 }, { scale: 1, duration: .5, ease: 'elastic.out(1.2,.4)' });
  });
  drawTool(0);

  // 换算
  const drawConv = () => {
    const it = ITEMS.find(i => i.id === S.conv) || ITEMS[0], v = convVal(it, T.cost);
    $('#cv-n').textContent = v >= 100 ? nf(v) : trimz(v.toFixed(1));
    $('#cv-u').textContent = (it.unit ? it.unit + ' ' : '') + it.name;
    $('#cv-note').textContent = `参考价：${it.note}。仅供娱乐。`;
    const n = Math.min(30, Math.max(1, Math.ceil(v)));
    $('#cv-icons').innerHTML = Array.from({ length: n }, (_, i) => objSvg(it.obj, i === n - 1 && v < 30 && v % 1 > .05 ? `style="clip-path:inset(0 ${((1 - v % 1) * 100).toFixed(0)}% 0 0)"` : '')).join('') + (v > 30 ? `<b class="num" style="grid-column:span 3;align-self:center">×${nf(v / 30)}</b>` : '');
    if (ANIM) G.from($$('#cv-icons svg'), { y: -30, opacity: 0, duration: .5, ease: 'bounce.out', stagger: .025 });
  };
  $('#convchips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.conv = b.dataset.id; $$('#convchips button').forEach(x => x.setAttribute('aria-pressed', x === b)); drawConv(); });
  $('#rate').addEventListener('input', e => { const v = parseFloat(e.target.value); if (v > 0) { S.rate = v; drawConv(); } });
  drawConv();
  const [ry, ru] = readTime(T.tokens);
  const facts = [
    [`${ry} ${ru}`, '让一个人不吃不睡读完这一年的 token 要花的时间（1 token ≈ 0.75 个英文单词，每分钟 250 词）'],
    [`${trimz((T.out * .75 / 1084170).toFixed(1))} 套`, 'AI 写给你的输出，约等于多少套《哈利·波特》全七册（约 108 万英文单词一套）'],
  ];
  facts.push([`${nf(T.out / 880000)} 套`, '换成中文，AI 写的字够印多少套《三体》三部曲（按 1 token ≈ 1 个汉字、一套约 88 万字）']);
  if (waitH > .5) facts.push([`${nf(waitH / 2)} 部`, `等 AI 回复的 ${hrs(waitH)}，够看的电影（按 2 小时一部）`]);
  facts.push([`${nf(T.tokens / Math.max(1, T.activeDays) / 1e4)} 万`, '有记录的日子里，平均每天的 token']);
  $('#facts').innerHTML = facts.map(([b, p]) => `<div class="fact"><b>${b}</b><p>${p}</p></div>`).join('');

  // 迷你折线
  const mv = s.monthly.map(m => m.t), mmax = Math.max(...mv, 1);
  const pts = mv.map((v, i) => `${(i / 11 * 120).toFixed(1)},${(38 - v / mmax * 34).toFixed(1)}`).join(' ');
  $('#spark').innerHTML = `<polygon points="0,40 ${pts} 120,40" fill="#fff"/>`;

  // 图表
  let metric = 't';
  segCtl($('#seg-daily'), [{ v: 't', label: 'Token' }, { v: 'req', label: '请求' }, { v: 'cost', label: '费用' }], metric, v => { metric = v; drawDaily(true); });
  const drawDaily = anim => chartDaily(s, metric, anim);
  const all = (anim) => { drawDaily(anim); chartHeat(s); chartMonth(s, anim); if (s.punchSource) chartPunch(s); };
  all(true);
  if (RO) RO.disconnect();
  let lw = 0;
  RO = new ResizeObserver(() => { const w = $('#ch-daily') ? $('#ch-daily').clientWidth : 0; if (w && w !== lw) { lw = w; all(false); } });
  RO.observe($('#ch-daily'));
  if (ANIM) G.from('#widgets .w', { y: 30, opacity: 0, scale: .96, duration: .6, stagger: .05, ease: 'back.out(1.6)' });
}

const fmtMetric = (m, v) => (m === 'req' ? nf(v) + ' 次' : m === 'cost' ? usd(v) : cn(v));
function niceMax(v) { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(k => k * p).find(x => x >= v); }
function tipAt(tip, box, x, y, html) {
  tip.innerHTML = html; tip.classList.add('on');
  const w = tip.offsetWidth, bw = Math.max(box.clientWidth, box.scrollWidth);
  tip.style.left = clamp(x, w / 2 + 4, bw - w / 2 - 4) + 'px'; tip.style.top = Math.max(y - 8, tip.offsetHeight + 4) + 'px';
}

function chartDaily(s, metric, anim) {
  const box = $('#ch-daily'), svg = $('#sv-daily'), tip = $('#tip-daily'); if (!box) return;
  const W = box.clientWidth, H = W < 520 ? 190 : 250, top = 14, bot = 24, right = 50;
  svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const a = dayIdx(monthStart(s.first)), b = dayIdx(monthEnd(s.last)), N = b - a + 1, pw = W - right, bw = pw / N;
  const val = d => (metric === 'req' ? d.req : metric === 'cost' ? d.cost : d.t);
  const byI = new Map(s.daily.map(d => [dayIdx(d.d) - a, d]));
  const max = niceMax(Math.max(...s.daily.map(val), 0));
  const y = v => H - bot - v / max * (H - top - bot);
  let g = '';
  for (let k = 0; k <= 2; k++) { const v = max * k / 2; g += `<line x1="0" x2="${pw}" y1="${y(v)}" y2="${y(v)}" stroke="${k ? 'var(--sep)' : 'rgba(60,60,67,.25)'}"/><text x="${pw + 8}" y="${y(v) + 4}">${fmtMetric(metric, v).replace(' 次', '')}</text>`; }
  const pk = s.daily.reduce((m, d) => (val(d) > val(m) ? d : m), s.daily[0]);
  let bars = '';
  for (const [i, d] of byI) { const v = val(d); if (!v) continue; const h = Math.max(1, H - bot - y(v)); bars += `<rect x="${(i * bw + (bw > 3 ? .5 : 0)).toFixed(2)}" y="${(H - bot - h).toFixed(2)}" width="${Math.max(1, bw - (bw > 3 ? 1 : 0)).toFixed(2)}" height="${h.toFixed(2)}" rx="${Math.min(2, bw / 2).toFixed(1)}" fill="${d.d === pk.d ? '#ff2d55' : '#007aff'}"/>`; }
  const act = s.daily.filter(d => val(d) > 0), avg = sum(act.map(val)) / Math.max(1, act.length);
  g += `<g class="bars">${bars}</g><line x1="0" x2="${pw}" y1="${y(avg)}" y2="${y(avg)}" stroke="#ff9500" stroke-width="1.5" stroke-dasharray="6 4"/><text x="4" y="${y(avg) - 6}" style="fill:#c76a00;font-weight:600">日均 ${fmtMetric(metric, avg)}</text>`;
  const every = pw / (N / 30) < 40 ? 2 : 1;
  for (let i = 0; i < N; i++) { const d = fromIdx(a + i); if (d.endsWith('-01') && (+d.slice(5, 7) - 1) % every === 0) g += `<text x="${i * bw + 2}" y="${H - 6}">${+d.slice(5, 7)}月</text>`; }
  g += `<rect id="dl-hl" x="0" y="${top}" width="${Math.max(2, bw)}" height="${H - top - bot}" fill="rgba(0,122,255,.12)" visibility="hidden"/>`;
  svg.innerHTML = g;
  if (anim && ANIM) G.from($$('.bars rect', svg), { scaleY: 0, transformOrigin: '50% 100%', duration: .6, stagger: { amount: .8 }, ease: 'power3.out' });
  svg.onpointermove = e => {
    const r = svg.getBoundingClientRect(), i = Math.floor((e.clientX - r.left) / bw);
    if (i < 0 || i >= N) return;
    const d = byI.get(i), ds = fromIdx(a + i), hl = $('#dl-hl', svg);
    hl.setAttribute('x', i * bw); hl.setAttribute('visibility', 'visible');
    tipAt(tip, box, i * bw + bw / 2, d ? y(val(d)) : H - bot, d ? `<b>${md(ds)} · ${wdOf(ds)}</b>${cn(d.t)} token · ${nf(d.req)} 次 · ${usd(d.cost)}<br><span>主力 ${esc(d.top)}</span>` : `<b>${md(ds)}</b><span>没有记录</span>`);
  };
  svg.onpointerleave = () => { tip.classList.remove('on'); const hl = $('#dl-hl', svg); if (hl) hl.setAttribute('visibility', 'hidden'); };
}

function chartHeat(s) {
  const box = $('#ch-heat'), svg = $('#sv-heat'), tip = $('#tip-heat'); if (!box) return;
  const Y = s.year, a = dayIdx(`${Y}-01-01`), b = dayIdx(`${Y}-12-31`), off = (new Date(a * 864e5).getUTCDay() + 6) % 7;
  const weeks = Math.ceil((off + b - a + 1) / 7), L = 24, Tp = 18, gap = 3;
  const c = clamp((box.clientWidth - L) / weeks - gap, 9, 17), W = L + weeks * (c + gap), H = Tp + 7 * (c + gap);
  svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const byD = new Map(s.daily.map(d => [d.d, d]));
  const vals = s.daily.map(d => d.t).filter(Boolean).sort((x, y) => x - y), q = p => vals[Math.floor(p * (vals.length - 1))] || 0;
  const qs = [q(.25), q(.5), q(.8)], shades = ['#c4efd0', '#86dd9e', '#3fc463', '#1f8f3e'];
  const sa = s.streak.from ? dayIdx(s.streak.from) : -1, sb = s.streak.to ? dayIdx(s.streak.to) : -1;
  let g = ['一', '三', '五'].map((t, k) => `<text x="0" y="${Tp + (k * 2) * (c + gap) + c - 2}">${t}</text>`).join('');
  for (let m = 1; m <= 12; m++) { const i = dayIdx(`${Y}-${pad(m)}-01`) - a + off; g += `<text x="${L + Math.floor(i / 7) * (c + gap)}" y="12">${m}月</text>`; }
  for (let i = a; i <= b; i++) {
    const k = i - a + off, col = Math.floor(k / 7), row = k % 7, ds = fromIdx(i), d = byD.get(ds), v = d ? d.t : 0;
    const fill = v ? (i >= sa && i <= sb ? '#ff2d55' : shades[v <= qs[0] ? 0 : v <= qs[1] ? 1 : v <= qs[2] ? 2 : 3]) : '#e9e9ee';
    g += `<rect x="${L + col * (c + gap)}" y="${Tp + row * (c + gap)}" width="${c}" height="${c}" rx="${(c / 4).toFixed(1)}" fill="${fill}" data-d="${ds}"/>`;
  }
  svg.innerHTML = g;
  svg.onpointermove = e => {
    const t = e.target.closest('rect'); if (!t) return tip.classList.remove('on');
    const ds = t.dataset.d, d = byD.get(ds);
    const br = box.getBoundingClientRect(), tr = t.getBoundingClientRect();
    tipAt(tip, box, tr.left - br.left + box.scrollLeft + tr.width / 2, tr.top - br.top, d ? `<b>${md(ds)} · ${wdOf(ds)}</b>${cn(d.t)} token · ${nf(d.req)} 次<br><span>${esc(d.top)}</span>` : `<b>${md(ds)}</b><span>没有记录</span>`);
  };
  svg.onpointerleave = () => tip.classList.remove('on');
}

function chartMonth(s, anim) {
  const box = $('#ch-month'), svg = $('#sv-month'), tip = $('#tip-month'); if (!box) return;
  const W = box.clientWidth, H = 200, B = 22, bw = W / 12, max = Math.max(...s.monthly.map(m => m.t), 1);
  const mx = s.monthly.reduce((a, m) => (m.t > a.t ? m : a), s.monthly[0]);
  svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  let g = `<line x1="0" x2="${W}" y1="${H - B}" y2="${H - B}" stroke="var(--sep)"/>`;
  s.monthly.forEach((m, i) => {
    g += `<text x="${i * bw + bw / 2}" y="${H - 5}" text-anchor="middle">${m.m}${bw > 34 ? '月' : ''}</text>`;
    if (!m.t) return;
    const h = Math.max(3, m.t / max * (H - B - 30)), w = Math.min(28, bw * .62);
    g += `<rect class="mb" x="${i * bw + (bw - w) / 2}" y="${H - B - h}" width="${w}" height="${h}" rx="6" fill="${m === mx ? '#ff2d55' : '#5ac8fa'}" data-i="${i}"/>`;
    if (m === mx) g += `<text x="${i * bw + bw / 2}" y="${H - B - h - 8}" text-anchor="middle" style="font-weight:700;fill:#000">${cn(m.t)}</text>`;
  });
  svg.innerHTML = g;
  if (anim && ANIM) G.from($$('.mb', svg), { scaleY: 0, transformOrigin: '50% 100%', duration: .8, stagger: .05, ease: 'back.out(1.4)' });
  svg.onpointermove = e => {
    const r = svg.getBoundingClientRect(), i = clamp(Math.floor((e.clientX - r.left) / bw), 0, 11), m = s.monthly[i];
    tipAt(tip, box, i * bw + bw / 2, m.t ? H - B - Math.max(3, m.t / max * (H - B - 30)) : H - B, m.t ? `<b>${m.m} 月</b>${cn(m.t)} token · ${nf(m.req)} 次 · ${usd(m.cost)}<br><span>主力 ${esc(m.top)}</span>` : `<b>${m.m} 月</b><span>没有记录</span>`);
  };
  svg.onpointerleave = () => tip.classList.remove('on');
}

function chartPunch(s) {
  const box = $('#ch-punch'), svg = $('#sv-punch'), tip = $('#tip-punch'); if (!box) return;
  const W = box.clientWidth, L = 40, Tp = 20, c = (W - L) / 24, H = Tp + 7 * c;
  svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const max = Math.max(...s.punch.flat(), 1);
  let g = '';
  for (let h = 0; h < 24; h += 3) g += `<text x="${L + h * c + c / 2}" y="12" text-anchor="middle">${h}</text>`;
  s.punch.forEach((row, w) => {
    g += `<text x="${L - 8}" y="${Tp + w * c + c / 2 + 4}" text-anchor="end">${c < 22 ? WD[w].slice(1) : WD[w]}</text>`;
    row.forEach((v, h) => {
      const cx = L + h * c + c / 2, cy = Tp + w * c + c / 2;
      g += v ? `<circle cx="${cx}" cy="${cy}" r="${Math.max(2.2, Math.sqrt(v / max) * c * .46).toFixed(1)}" fill="${v === max ? '#ff2d55' : (h >= 21 || h < 3) ? '#5856d6' : '#5ac8fa'}"/>` : `<circle cx="${cx}" cy="${cy}" r="1.4" fill="#d1d1d6"/>`;
    });
  });
  svg.innerHTML = g;
  svg.onpointermove = e => {
    const r = svg.getBoundingClientRect(), h = Math.floor((e.clientX - r.left - L) / c), w = Math.floor((e.clientY - r.top - Tp) / c);
    if (h < 0 || h > 23 || w < 0 || w > 6) return tip.classList.remove('on');
    tipAt(tip, box, L + h * c + c / 2, Tp + w * c, `<b>${WD[w]} ${h}:00–${h + 1}:00</b>${s.punch[w][h]} ${s.punchSource === 'sessions' ? '个会话开启' : '次请求'}`);
  };
  svg.onpointerleave = () => tip.classList.remove('on');
}

/* ---------------- 海报 ---------------- */
const PF = '-apple-system,"PingFang SC","Noto Sans SC","Inter","Microsoft YaHei",sans-serif';
function rr(x, X, Y, w, h, r) { x.beginPath(); if (x.roundRect) x.roundRect(X, Y, w, h, r); else { x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); } }
async function makePoster(s) {
  try { await document.fonts.ready; } catch (e) { /* ignore */ }
  const W = 1080, H = 1920, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'), T = s.totals, per = persona(s), tm = s.models[0], tt = s.tools[0];
  x.fillStyle = '#f2f2f7'; x.fillRect(0, 0, W, H);
  const blob = (cx, cy, r, c) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, c); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); };
  blob(120, 140, 560, 'rgba(90,200,250,.55)'); blob(1000, 380, 560, 'rgba(255,179,64,.5)'); blob(160, 1780, 640, 'rgba(255,107,139,.45)'); blob(980, 1500, 460, 'rgba(52,199,89,.35)');
  const F = (w, sz) => `${w} ${sz}px ${PF}`;
  const text = (t, X, Y, f, c, al = 'left') => { x.font = f; x.fillStyle = c; x.textAlign = al; x.fillText(t, X, Y); };
  const fit = (t, f, max) => { x.font = f; let s2 = t; while (x.measureText(s2).width > max && s2.length > 2) s2 = s2.slice(0, -2) + '…'; return s2; };
  // 头
  const lg = x.createConicGradient ? x.createConicGradient(3.6, 110, 126) : null;
  if (lg) { ['#007aff', '#5ac8fa', '#34c759', '#ffcc00', '#ff9500', '#ff2d55', '#007aff'].forEach((c, i) => lg.addColorStop(i / 6, c)); x.fillStyle = lg; } else x.fillStyle = '#007aff';
  rr(x, 80, 96, 60, 60, 16); x.fill();
  text(`Token 年报 · ${s.year}${s.sources && s.sources.length > 1 ? ` · ${s.sources.length} 台电脑` : ''}${S.demo ? ' · 示例' : ''}`, 160, 138, F(700, 34), 'rgba(60,60,67,.7)');
  text('我的 AI 编程年报', 80, 268, F(900, 92), '#000');
  // 主卡
  x.save(); x.shadowColor = 'rgba(0,0,0,.08)'; x.shadowBlur = 40; x.shadowOffsetY = 12;
  const g1 = x.createLinearGradient(80, 330, 1000, 820); g1.addColorStop(0, '#0a84ff'); g1.addColorStop(1, '#0040dd');
  x.fillStyle = g1; rr(x, 80, 320, 920, 500, 56); x.fill(); x.restore();
  text('这一年，我和 AI 之间流过了', 136, 410, F(600, 38), 'rgba(255,255,255,.88)');
  const [tA, tB] = cnParts(T.tokens);
  x.font = F(900, 190); const wA = x.measureText(tA).width;
  text(tA, 130, 600, F(900, 190), '#fff'); text(`${tB} token`, 150 + wA, 600, F(800, 64), '#fff');
  // 每日柱
  const a = dayIdx(s.first), b = dayIdx(s.last), N = b - a + 1, byD = new Map(s.daily.map(d => [d.d, d.t])), bw = 808 / N;
  for (let i = 0; i < N; i++) { const d = fromIdx(a + i), v = byD.get(d) || 0; if (!v) continue; const h = Math.max(3, v / s.peak.t * 150); x.fillStyle = d === s.peak.d ? '#ffd60a' : 'rgba(255,255,255,.5)'; x.fillRect(136 + i * bw, 780 - h, Math.max(1.5, bw - 1), h); }
  // 四宫格
  const cells = [['请求', nf(T.req), '次', '#ff9500'], ['活跃天数', String(T.activeDays), '天', '#34c759'], ['最长连续', String(s.streak.n), '天', '#ff3b30'], ['按 API 价折算', usd(T.cost), '', '#ff2d55']];
  cells.forEach(([l, v, u, c], i) => {
    const X = 80 + (i % 2) * 470, Y = 860 + Math.floor(i / 2) * 230;
    x.save(); x.shadowColor = 'rgba(0,0,0,.06)'; x.shadowBlur = 30; x.shadowOffsetY = 8; x.fillStyle = '#fff'; rr(x, X, Y, 450, 210, 44); x.fill(); x.restore();
    x.fillStyle = c; rr(x, X + 40, Y + 40, 16, 16, 5); x.fill();
    text(l, X + 68, Y + 56, F(700, 30), c);
    const vv = fit(v, F(900, 84), 330); text(vv, X + 40, Y + 160, F(900, 84), '#000');
    if (u) { x.font = F(900, 84); text(u, X + 48 + x.measureText(vv).width, Y + 160, F(800, 38), 'rgba(60,60,67,.75)'); }
  });
  // 人格
  const Y2 = 1340;
  x.save(); x.shadowColor = 'rgba(0,0,0,.06)'; x.shadowBlur = 30; x.shadowOffsetY = 8; x.fillStyle = '#fff'; rr(x, 80, Y2, 920, 300, 48); x.fill(); x.restore();
  const g2 = x.createLinearGradient(120, Y2 + 40, 260, Y2 + 180); g2.addColorStop(0, per.main.c[0]); g2.addColorStop(1, per.main.c[1]);
  x.fillStyle = g2; rr(x, 120, Y2 + 50, 150, 150, 40); x.fill();
  text(per.main.noun.slice(0, 1), 195, Y2 + 152, F(900, 76), '#fff', 'center');
  text('年度 AI 人格', 310, Y2 + 92, F(700, 30), 'rgba(60,60,67,.6)');
  text(fit(per.title, F(900, 64), 640), 310, Y2 + 170, F(900, 64), '#000');
  text(fit('年度关键词  ' + keywords(s).slice(0, 3).map(k => '#' + k.k).join('  '), F(700, 30), 640), 310, Y2 + 226, F(700, 30), '#ff3b30');
  text(fit(per.main.desc, F(500, 30), 840), 120, Y2 + 268, F(500, 30), 'rgba(60,60,67,.55)');
  // 年度模型 / 工具
  const Y3 = 1680;
  [['年度模型', tm ? tm.name : '-', tm ? pct(tm.t, T.tokens, 0) : ''], ['年度工具', tt ? tt.name : '-', tt ? pct(tt.t, T.tokens, 0) : '']].forEach(([l, v, p], i) => {
    const X = 80 + i * 470;
    x.fillStyle = 'rgba(255,255,255,.75)'; rr(x, X, Y3, 450, 150, 40); x.fill();
    text(`${l} · ${p}`, X + 36, Y3 + 56, F(700, 28), 'rgba(60,60,67,.6)');
    text(fit(v, F(800, 46), 380), X + 36, Y3 + 116, F(800, 46), '#000');
  });
  text('用 CC Switch 导出 · Token 年报生成器', W / 2, 1886, F(600, 26), 'rgba(60,60,67,.5)', 'center');
  return cv;
}
let posterBlob = null, posterURL = '';
async function openPoster() {
  const s = cur(); if (!s) return;
  if (!$('#story').hidden) setPaused(true);
  $('#sheet').hidden = false; $('#manual').hidden = true;
  $('#sh-note').textContent = '正在生成…';
  const cv = await makePoster(s);
  posterBlob = await new Promise(r => cv.toBlob(r, 'image/png'));
  if (posterURL) URL.revokeObjectURL(posterURL);
  posterURL = URL.createObjectURL(posterBlob);
  $('#poster-img').src = posterURL;
  const canSave = !!DL || !window.claude;
  $('#sh-save').hidden = !canSave;
  $('#sh-copyimg').hidden = !(navigator.clipboard && window.ClipboardItem);
  $('#sh-note').textContent = canSave ? '也可以长按或右键图片保存。' : '长按或右键图片即可保存。';
  if (ANIM) G.from('.sheet-c', { y: 80, opacity: 0, duration: .5, ease: 'back.out(1.4)' });
}
function summaryText(s) {
  const T = s.totals, per = persona(s), tm = s.models[0];
  return `我的 ${s.year} AI 编程年报：和 AI 之间流过了 ${cn(T.tokens)} token，${nf(T.req)} 次请求，${T.activeDays} 天有记录，最长连续 ${s.streak.n} 天。用过 ${T.models} 个模型、${T.tools} 款工具${tm ? `，年度模型是 ${tm.name}（${pct(tm.t, T.tokens, 0)}）` : ''}。最疯狂的一天是 ${md(s.peak.d)}，${cn(s.peak.t)} token。按 API 价折算 ${usd(T.cost)}。年度 AI 人格：${per.title}，年度关键词：${keywords(s)[0].k}。`;
}
$('#sh-close').onclick = () => { $('#sheet').hidden = true; };
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') $('#sheet').hidden = true; });
$('#sh-save').onclick = async () => {
  if (!posterBlob) return;
  const name = `token-year-${S.year}.png`;
  if (DL) {
    try { await DL.save({ filename: name, data: posterBlob }); toast('已保存'); }
    catch (e) { if (e && e.code !== 'declined') toast('这里没法保存，长按或右键图片试试'); }
    return;
  }
  const a = document.createElement('a'); a.href = posterURL; a.download = name; document.body.appendChild(a); a.click(); a.remove();
};
$('#sh-copyimg').onclick = async () => {
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': posterBlob })]); toast('图片已复制'); }
  catch (e) { toast('浏览器不让复制图片，长按或右键保存吧'); }
};
$('#sh-copy').onclick = async () => {
  const t = summaryText(cur());
  try { await navigator.clipboard.writeText(t); toast('文字已复制'); }
  catch (e) { const m = $('#manual'); m.hidden = false; m.value = t; m.focus(); m.select(); toast('已选中文字，手动复制一下'); }
};
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').hidden) $('#sheet').hidden = true; });

/* ---------------- 启动 / 热更新时恢复 ---------------- */
function boot(d) {
  if (d && d.stats && Object.keys(d.stats).length) {
    const { fileNames, ...rest } = d;
    Object.assign(S, rest, { files: [] });
    S.restoredNames = fileNames || [];
    afterData(true);
    if (d.view === 'report' || d.view === 'story') showReport();
  } else if (location.hash === '#demo') loadDemo().then(() => openStory(0));
}
try { if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => (S.stats ? { stats: S.stats, years: S.years, year: S.year, demo: S.demo, groups: S.groups, fileNames: S.files.map(f => f.name), rate: S.rate, conv: S.conv, view: S.view, dm: S.dm } : {})); } catch (e) { /* ignore */ }
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(boot);
else boot((window.claude && window.claude.hot && window.claude.hot.data) || {});

/* 方便调试 / 截图 */
window.TY = { S, ST, addFiles, loadDemo, openStory, go: k => go(k), showReport, openPoster, cur, setPaused, keywords, loadText: (t, name) => addFiles([name ? { text: t, name } : t]) };
})();
