/* Token 年报引擎：解析 CC Switch 的 SQL 导出，算出某一年的统计。
 * 浏览器与 Node 通用，不依赖任何库。
 *   const db = await TokenEngine.parseDump(fileOrText, p => {...})
 *   const years = TokenEngine.years(db)
 *   const stats = TokenEngine.computeStats(db, 2026)
 */
(function (root) {
  'use strict';

  const WANT = ['usage_daily_rollups', 'proxy_request_logs', 'session_log_sync', 'model_pricing', 'providers'];
  // 丢弃敏感列(如 providers.settings_config 里的 API Key、日志里的 error_message), 不留存在内存中
  const KEEP_COLS = {
    providers: ['id', 'app_type', 'name'],
    proxy_request_logs: ['request_id', 'created_at', 'app_type', 'model', 'input_tokens', 'output_tokens', 'cache_read_tokens', 'cache_creation_tokens', 'total_cost_usd', 'latency_ms', 'first_token_ms', 'status_code', 'session_id', 'input_token_semantics'],
  };

  const APP_NAMES = {
    claude: 'Claude Code', codex: 'Codex', gemini: 'Gemini CLI', opencode: 'OpenCode', agy: 'Antigravity',
    dsh: 'dsh', workbuddy: 'WorkBuddy', zcode: 'ZCode', grokbuild: 'Grok Build', 'claude-desktop': 'Claude Desktop',
    hermes: 'Hermes', mcode: 'MCode', pi: 'Pi', kimi: 'Kimi CLI', omp: 'OMP', copilot: 'Copilot',
    codebuddy: 'CodeBuddy', qoder: 'Qoder', cursor: 'Cursor', openclaw: 'OpenClaw',
  };
  const BRANDS = { gpt: 'GPT', glm: 'GLM', deepseek: 'DeepSeek', mimo: 'MiMo', kimi: 'Kimi', grok: 'Grok',
    gemini: 'Gemini', claude: 'Claude', step: 'Step', codex: 'Codex', qwen: 'Qwen', qwen3: 'Qwen3', sensenova: 'SenseNova',
    opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku', minimax: 'MiniMax', doubao: 'Doubao', o3: 'o3', o4: 'o4' };
  const EFFORT = /-(tiered-)?(xhigh|high|medium|low|minimal)$|-thinking$/;

  /* ---------------- SQL 导出解析 ---------------- */

  const unq = s => {
    s = s.trim();
    const c = s[0];
    if (c === '"' || c === '`') return s.slice(1, -1).replace(c === '"' ? /""/g : /``/g, c);
    if (c === '[') return s.slice(1, -1);
    return s;
  };

  function splitTop(body) { // 按顶层逗号切分
    const out = []; let depth = 0, q = null, last = 0;
    for (let i = 0; i < body.length; i++) {
      const c = body[i];
      if (q) { if (c === q) q = null; continue; }
      if (c === "'" || c === '"' || c === '`') q = c;
      else if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (c === ',' && depth === 0) { out.push(body.slice(last, i)); last = i + 1; }
    }
    out.push(body.slice(last));
    return out;
  }

  const NUM = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/y;
  const IDENT = /[A-Za-z_][\w]*/y;
  const isWs = c => c === 32 || c === 10 || c === 13 || c === 9;

  function readValue(s, p) {
    while (isWs(s.charCodeAt(p))) p++;
    const c = s.charCodeAt(p);
    if (c === 39) { // 'string' , '' 为转义
      let out = '', q = p + 1;
      for (;;) {
        const j = s.indexOf("'", q);
        if (j < 0) throw new Error('字符串没有结束');
        if (s.charCodeAt(j + 1) === 39) { out += s.slice(q, j + 1); q = j + 2; }
        else { out += s.slice(q, j); return [out, j + 1]; }
      }
    }
    if ((c >= 48 && c <= 57) || c === 45 || c === 43 || c === 46) {
      NUM.lastIndex = p;
      const m = NUM.exec(s);
      if (m) return [Number(m[0]), NUM.lastIndex];
    }
    if ((c === 88 || c === 120) && s.charCodeAt(p + 1) === 39) { // X'..' 二进制
      const j = s.indexOf("'", p + 2);
      return [s.slice(p + 2, j), j + 1];
    }
    IDENT.lastIndex = p;
    const m = IDENT.exec(s);
    if (!m) throw new Error('无法识别的值: ' + s.slice(p, p + 20));
    const id = m[0].toLowerCase(); p = IDENT.lastIndex;
    while (isWs(s.charCodeAt(p))) p++;
    if (s[p] !== '(') {
      if (id === 'null') return [null, p];
      if (id === 'true') return [1, p];
      if (id === 'false') return [0, p];
      return [m[0], p];
    }
    // 函数调用, 例如 sqlite3 .dump 的 replace('a\nb','\n',char(10))
    p++;
    const args = [];
    for (;;) {
      while (isWs(s.charCodeAt(p))) p++;
      if (s[p] === ')') { p++; break; }
      const r = readValue(s, p); args.push(r[0]); p = r[1];
      while (isWs(s.charCodeAt(p))) p++;
      if (s[p] === ',') p++;
    }
    if (id === 'char') return [String.fromCharCode(...args.map(Number)), p];
    if (id === 'replace' && args.length === 3) return [String(args[0]).split(String(args[1])).join(String(args[2])), p];
    if (id === 'unhex' || id === 'cast') return [args[0], p];
    return [args[0] ?? null, p];
  }

  const INSERT_HEAD = /^INSERT\s+(?:OR\s+\w+\s+)?INTO\s+("(?:[^"]|"")+"|`[^`]+`|\[[^\]]+\]|[\w.]+)\s*(?:\(([^)]*)\))?\s*VALUES\s*/i;
  const CREATE_HEAD = /^CREATE\s+(?:TEMP\w*\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?("(?:[^"]|"")+"|`[^`]+`|\[[^\]]+\]|[\w.]+)\s*\(/i;

  function handleStatement(stmt, db, want) {
    let p = 0;
    for (;;) { // 跳过开头的空白和注释
      while (isWs(stmt.charCodeAt(p))) p++;
      if (stmt.startsWith('--', p)) { const j = stmt.indexOf('\n', p); if (j < 0) return; p = j + 1; continue; }
      if (stmt.startsWith('/*', p)) { const j = stmt.indexOf('*/', p); if (j < 0) return; p = j + 2; continue; }
      break;
    }
    const s = p ? stmt.slice(p) : stmt;
    const c0 = s.charCodeAt(0) | 32;
    if (c0 === 99 /* c */) {
      const m = CREATE_HEAD.exec(s);
      if (!m) return;
      const name = unq(m[1].split('.').pop());
      const body = s.slice(m[0].length, s.lastIndexOf(')'));
      const cols = [];
      for (const part of splitTop(body)) {
        const t = part.trim();
        if (!t || /^(CONSTRAINT|PRIMARY|FOREIGN|UNIQUE|CHECK)\b/i.test(t)) continue;
        const nm = /^("(?:[^"]|"")+"|`[^`]+`|\[[^\]]+\]|[^\s]+)/.exec(t);
        if (nm) cols.push(unq(nm[1]));
      }
      db.schema[name] = cols;
      return;
    }
    if (c0 !== 105 /* i */) return;
    const m = INSERT_HEAD.exec(s);
    if (!m) return;
    const name = unq(m[1].split('.').pop());
    if (!want.includes(name)) return;
    const cols = m[2] ? m[2].split(',').map(unq) : db.schema[name];
    if (!cols) return;
    let t = db.tables[name];
    if (!t) {
      const kcols = KEEP_COLS[name] || cols;
      t = db.tables[name] = { cols: kcols, idx: Object.fromEntries(kcols.map((c, i) => [c, i])), rows: [] };
    }
    if (t.cols.length !== cols.length || t.cols.some((c, i) => cols[i] !== c)) { // 过滤敏感列或对齐列顺序
      const map = cols.map(c => t.idx[c]);
      return parseTuples(s, m[0].length, row => { const r = new Array(t.cols.length); for (let i = 0; i < map.length; i++) if (map[i] != null) r[map[i]] = row[i]; t.rows.push(r); });
    }
    parseTuples(s, m[0].length, row => t.rows.push(row));
  }

  function parseTuples(s, p, push) {
    const n = s.length;
    while (p < n) {
      while (p < n && (isWs(s.charCodeAt(p)) || s[p] === ',')) p++;
      if (s[p] !== '(') break;
      p++;
      const row = [];
      for (;;) {
        const r = readValue(s, p); row.push(r[0]); p = r[1];
        while (isWs(s.charCodeAt(p))) p++;
        if (s[p] === ',') { p++; continue; }
        if (s[p] === ')') { p++; break; }
        throw new Error('VALUES 格式不对');
      }
      push(row);
    }
  }

  /** 流式解析。src 可以是 File/Blob 或字符串。onProgress({read,total,rows}) */
  async function parseDump(src, onProgress, want = WANT) {
    const db = { schema: {}, tables: {} };
    const total = typeof src === 'string' ? src.length : src.size;
    let buf = '', i = 0, start = 0, q = 0, lineC = false, blockC = false, read = 0, stmts = 0;
    const rowsNow = () => Object.values(db.tables).reduce((a, t) => a + t.rows.length, 0);
    const feed = chunk => {
      buf = start ? buf.slice(start) + chunk : buf + chunk;
      i -= start; start = 0;
      const n = buf.length;
      for (; i < n; i++) {
        const c = buf.charCodeAt(i);
        if (q) { if (c === q) q = 0; continue; }
        if (lineC) { if (c === 10) lineC = false; continue; }
        if (blockC) { if (c === 47 && buf.charCodeAt(i - 1) === 42) blockC = false; continue; }
        if (c === 39 || c === 34 || c === 96) q = c;
        else if (c === 45 && buf.charCodeAt(i + 1) === 45) lineC = true;
        else if (c === 47 && buf.charCodeAt(i + 1) === 42) { blockC = true; i++; }
        else if (c === 59) { handleStatement(buf.slice(start, i), db, want); start = i + 1; stmts++; }
      }
    };
    const tick = () => new Promise(r => setTimeout(r, 0));
    if (typeof src === 'string') {
      const step = 1 << 20;
      for (let k = 0; k < total; k += step) {
        feed(src.slice(k, k + step)); read = Math.min(total, k + step);
        if (onProgress) { onProgress({ read, total, rows: rowsNow() }); await tick(); }
      }
    } else if (src && typeof src.stream === 'function') {
      const reader = src.stream().getReader();
      const dec = new TextDecoder('utf-8');
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        read += value.byteLength;
        feed(dec.decode(value, { stream: true }));
        if (onProgress) { onProgress({ read, total, rows: rowsNow() }); await tick(); }
      }
      feed(dec.decode());
    } else if (src && typeof src.slice === 'function') {
      const dec = new TextDecoder('utf-8');
      const step = 1 << 20;
      const readBlob = b => (typeof b.arrayBuffer === 'function'
        ? b.arrayBuffer()
        : new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsArrayBuffer(b); }));
      for (let k = 0; k < total; k += step) {
        const ab = await readBlob(src.slice(k, k + step));
        read += ab.byteLength;
        feed(dec.decode(new Uint8Array(ab), { stream: true }));
        if (onProgress) { onProgress({ read, total, rows: rowsNow() }); await tick(); }
      }
      feed(dec.decode());
    } else {
      throw new Error('不支持的文件对象');
    }
    const rest = buf.slice(start).trim();
    if (rest) handleStatement(rest, db, want);
    db.statements = stmts;
    return db;
  }

  /* ---------------- 统计 ---------------- */

  const pad = n => String(n).padStart(2, '0');
  const ymdOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const tsToDate = ts => new Date(ts > 1e14 ? ts / 1e6 : ts > 1e11 ? ts : ts * 1000); // 纳秒 / 毫秒 / 秒
  const num = v => (v == null || v === '' ? 0 : Number(v) || 0);
  const dayIndex = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const weekdayOf = s => (new Date(dayIndex(s) * 864e5).getUTCDay() + 6) % 7; // 周一 = 0

  function baseModel(m) {
    m = String(m || 'unknown').trim().toLowerCase();
    m = m.replace(/^.*\//, ''); // provider/model
    while (EFFORT.test(m)) m = m.replace(EFFORT, '');
    return m;
  }
  function prettyModel(id, pricing) {
    if (pricing[id] && pricing[id].name) return pricing[id].name;
    // claude-haiku-4-5 -> 4.5, kimi-k3-1 -> K3.1 (日期 2024-08-06 不动)
    id = id.replace(/(^|-)([a-z]?[1-9]\d?)-(\d)(?=-|$)/g, '$1$2.$3');
    return id.split('-').map(p => BRANDS[p] || (/^k\d/.test(p) ? p.toUpperCase() : p[0] ? p[0].toUpperCase() + p.slice(1) : p)).join(' ');
  }
  const appName = id => APP_NAMES[id] || (id ? id[0].toUpperCase() + id.slice(1) : '未知');

  // 通用的根目录名: 会话直接开在这些目录里时, 不算一个项目
  const ROOTS = new Set(['e', 'c', 'd', 'f', 'projects', 'project', 'work', 'workspace', 'desktop', 'documents', 'downloads', 'code', 'src', 'repos', 'dev', 'github', 'home']);
  const SKIP = /users|windows|workbuddy-20\d\d|mimo-sessions|^home-|^tmp|temp/i;

  // 只做通用的清理: 盘符、用户目录。"装项目的大文件夹" 之后按出现频率统一去掉
  function projectOf(path) {
    const p = String(path).replace(/\//g, '\\');
    let tool = null, raw = null, exact = false, anc = null, m;
    if (p.startsWith('dsh:')) {
      tool = 'dsh';
      if ((m = /sessions\\--(.+?)--\\/.exec(p))) {
        raw = m[1].replace(/~([0-9A-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
        raw = raw.replace(/^[A-Z]-/, '').replace(/^Users-[^-]+-/i, '').replace(/^\.dsh-/, '');
      }
    } else if (p.startsWith('workbuddy:')) {
      tool = 'workbuddy';
      if ((m = /projects\\([^\\]+)\\/.exec(p))) raw = m[1].replace(/^[a-z]-/i, '');
    } else if (p.includes('\\.grok\\')) {
      tool = 'grokbuild';
      if ((m = /sessions\\([^\\]+)\\/.exec(p))) {
        try {
          const segs = decodeURIComponent(m[1]).split(/[\\/]/).filter(Boolean);
          if (/^[a-z]:$/i.test(segs[0])) segs.shift();
          if (/^(users|home)$/i.test(segs[0] || '')) segs.splice(0, 2);
          raw = segs.pop() || null; anc = segs; exact = true;
        } catch { raw = null; }
      }
    } else if (p.includes('\\.claude\\projects\\')) {
      tool = 'claude';
      if ((m = /projects\\([^\\]+)\\/.exec(p))) {
        raw = m[1];
        if ((raw.match(/-/g) || []).length > raw.replace(/-/g, '').length / 2) return [tool, null]; // 中文目录被替换成横线
        raw = raw.replace(/^[a-z]--/i, '').replace(/^-?(home|Users)-[^-]+-/i, '');
      }
    } else if (p.includes('antigravity')) tool = 'agy';
    else if (p.includes('\\.codex\\')) tool = 'codex';
    else if (p.includes('\\.gemini\\')) tool = 'gemini';
    if (!raw || SKIP.test(raw)) return [tool, null, false, anc];
    raw = raw.replace(/^[\s.\-_]+|[\s.\-_]+$/g, '');
    if (!raw || ROOTS.has(raw.toLowerCase())) return [tool, null, false, anc];
    return [tool, raw, exact, anc];
  }

  /* 装项目的文件夹: (1) 自己也开过会话、下面还有 2 个以上项目的目录; (2) 很多项目共用的前缀。去掉它们 */
  const GENERIC = /^(projects?|work|workspace|code|src|repos|dev|github|desktop|documents)-/i;
  function stripContainers(list) {
    const norm = s => s.toLowerCase().replace(/_/g, '-');
    const names = [...new Set(list.filter(x => x.name && !x.exact).map(x => norm(x.name)))];
    const containers = new Set();
    for (const n of names) {
      let c = 0;
      for (const o of names) if (o !== n && o.startsWith(n + '-')) c++;
      if (c >= 2) containers.add(n + '-');
    }
    const cnt = new Map();
    for (const n of names) {
      const seen = new Set();
      for (let i = n.indexOf('-'); i > 0; i = n.indexOf('-', i + 1)) { const pre = n.slice(0, i + 1); if (!seen.has(pre)) { seen.add(pre); cnt.set(pre, (cnt.get(pre) || 0) + 1); } }
    }
    const min = Math.max(3, names.length * 0.2);
    for (const [pre, c] of cnt) if (c >= min) containers.add(pre);
    // 真实路径 (Grok) 里的上级目录, 一定是装项目的文件夹
    for (const x of list) if (x.anc) x.anc.forEach((_, i) => containers.add(norm(x.anc.slice(0, i + 1).join('-')) + '-'));
    const cl = [...containers].sort((a, b) => b.length - a.length);
    for (const x of list) {
      if (!x.name) continue;
      let n = x.name;
      if (containers.has(norm(n) + '-')) { x.name = null; continue; }
      if (x.exact) continue;
      const pre = cl.find(c => norm(n).startsWith(c) && n.length > c.length);
      if (pre) n = n.slice(pre.length);
      if (GENERIC.test(n) && n.replace(GENERIC, '')) n = n.replace(GENERIC, '');
      if (/[\u4e00-\u9fff]/.test(n)) n = n.split('-').pop();
      n = n.replace(/^[\s.\-_]+|[\s.\-_]+$/g, '');
      x.name = n && !ROOTS.has(n.toLowerCase()) ? n : null;
    }
  }

  /** 把两张用量表统一成按 (日期, 工具, 模型) 的记录 */
  function unify(db) {
    if (db._unified) return db._unified;
    const T = db.tables, recs = [];
    const pricing = {};
    const mp = T.model_pricing;
    if (mp) for (const r of mp.rows) {
      const g = k => r[mp.idx[k]];
      const id = String(g('model_id') || '').toLowerCase();
      if (id) pricing[id] = { name: g('display_name'), in: num(g('input_cost_per_million')), cr: num(g('cache_read_cost_per_million')) };
    }
    const ru = T.usage_daily_rollups;
    if (ru) {
      const I = ru.idx, has = k => I[k] != null;
      for (const r of ru.rows) {
        const app = r[I.app_type] || 'unknown', raw = r[I.model] || 'unknown';
        const inp = num(r[I.input_tokens]), cr = num(r[I.cache_read_tokens]);
        const sem = has('input_token_semantics') ? num(r[I.input_token_semantics]) : (app === 'codex' && inp >= cr ? 1 : 0);
        const req = num(r[I.request_count]);
        const lat = has('avg_latency_ms') ? num(r[I.avg_latency_ms]) : 0;
        recs.push({
          d: String(r[I.date]).slice(0, 10), app, raw, model: baseModel(raw), req, kind: 'r', prov: has('provider_id') ? r[I.provider_id] : '',
          fresh: Math.max(0, sem === 1 ? inp - cr : inp), out: num(r[I.output_tokens]), cr, cc: num(r[I.cache_creation_tokens]),
          cost: num(r[I.total_cost_usd]), waitMs: lat > 0 ? lat * req : 0, waitN: lat > 0 ? req : 0,
          fail: has('success_count') ? Math.max(0, req - num(r[I.success_count])) : 0,
        });
      }
    }
    const lg = T.proxy_request_logs, events = [];
    if (lg) {
      const I = lg.idx, has = k => I[k] != null;
      for (const r of lg.rows) {
        const app = r[I.app_type] || 'unknown', raw = r[I.model] || 'unknown';
        const inp = num(r[I.input_tokens]), cr = num(r[I.cache_read_tokens]), cc = num(r[I.cache_creation_tokens]);
        const sem = has('input_token_semantics') ? num(r[I.input_token_semantics]) : (app === 'codex' && inp >= cr ? 1 : 0);
        const dt = tsToDate(num(r[I.created_at]));
        const d = ymdOf(dt);
        const lat = has('latency_ms') ? num(r[I.latency_ms]) : 0;
        const status = has('status_code') ? num(r[I.status_code]) : 200;
        const rec = {
          d, app, raw, model: baseModel(raw), req: 1, kind: 'l', rid: has('request_id') ? r[I.request_id] : null, fresh: Math.max(0, sem === 1 ? inp - cr : inp),
          out: num(r[I.output_tokens]), cr, cc, cost: num(r[I.total_cost_usd]),
          waitMs: lat > 0 ? lat : 0, waitN: lat > 0 ? 1 : 0, fail: status >= 400 ? 1 : 0,
        };
        recs.push(rec);
        events.push({
          d, ts: dt.getTime(), h: dt.getHours(), mi: dt.getMinutes(), app, model: rec.model, rid: rec.rid,
          t: rec.fresh + rec.out + cr + cc, ctx: sem === 1 ? inp + cc : inp + cr + cc,
          ft: has('first_token_ms') ? num(r[I.first_token_ms]) : 0, sid: has('session_id') ? r[I.session_id] : null, status,
        });
      }
    }
    // 会话文件
    const sessions = [], rollouts = new Map();
    const sl = T.session_log_sync;
    if (sl) {
      const I = sl.idx, seen = new Set();
      for (const r of sl.rows) {
        const path = String(r[I.file_path] || '');
        const lm = num(r[I.last_modified]);
        const lines = num(r[I.last_line_offset]), bytes = I.last_byte_offset != null ? num(r[I.last_byte_offset]) : 0;
        const m = /rollout-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-([0-9a-f-]{36})/i.exec(path);
        if (m) {
          const old = rollouts.get(m[5]);
          if (!old || lines > old.lines) rollouts.set(m[5], { d: m[1], h: +m[2], mi: +m[3], lines, bytes, id: m[5] });
        }
        const key = (/^(dsh|agy):/.test(path) ? path.slice(4) : path).replace(/\.zst$/, '');
        if (path.replace(/\//g, '\\').split('\\').includes('subagents') || seen.has(key)) continue;
        seen.add(key);
        const [tool, name, exact, anc] = projectOf(path);
        sessions.push({ d: lm ? ymdOf(tsToDate(lm)) : null, tool, name, exact, anc, key });
      }
      stripContainers(sessions);
      for (const x of sessions) { delete x.exact; delete x.anc; }
    }
    const pv = T.providers, providerKeys = [];
    if (pv) for (const r of pv.rows) providerKeys.push(`${r[pv.idx.app_type] ?? ''}|${r[pv.idx.name] ?? r[pv.idx.id] ?? ''}`);
    db._unified = { recs, events, sessions, rollouts: [...rollouts.values()], pricing, providers: providerKeys.length, providerKeys };
    return db._unified;
  }

  /**
   * 合并多份导出。
   * 同一台电脑的多次导出 (共享 request_id 或完全相同的日汇总行) 归成一组: 每天取那天最完整的一份;
   * 不同电脑直接相加。返回一个可以直接交给 years / computeStats 的对象。
   */
  function merge(dbs) {
    const us = dbs.map(unify), n = us.length;
    const ridSets = us.map(u => new Set(u.events.map(e => e.rid).filter(Boolean)));
    const fp = r => [r.d, r.app, r.prov, r.raw, r.req, r.fresh, r.out, r.cr].join('|');
    const rollSets = us.map(u => new Set(u.recs.filter(r => r.kind === 'r' && (r.req >= 2 || r.fresh + r.out + r.cr > 1000)).map(fp)));
    const par = us.map((_, i) => i), find = i => (par[i] === i ? i : (par[i] = find(par[i])));
    const links = [];
    const overlap = (a, b) => { let c = 0; const [x, y] = a.size < b.size ? [a, b] : [b, a]; for (const k of x) if (y.has(k)) c++; return c; };
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const shared = overlap(ridSets[i], ridSets[j]) + overlap(rollSets[i], rollSets[j]);
      if (shared >= 2) { par[find(j)] = find(i); links.push({ a: i, b: j, shared }); }
    }
    const groupOf = new Map(), groups = [];
    for (let i = 0; i < n; i++) { const r = find(i); if (!groupOf.has(r)) { groupOf.set(r, groups.length); groups.push([]); } groups[groupOf.get(r)].push(i); }
    const gi = i => groupOf.get(find(i));

    const recs = [];
    groups.forEach((files, g) => {
      if (files.length === 1) { for (const r of us[files[0]].recs) { r.src = g; recs.push(r); } return; }
      // 同一台电脑: 按天选请求数最多 (其次逐条明细最多) 的那份
      const byDay = files.map(f => { const m = new Map(); for (const r of us[f].recs) { let x = m.get(r.d); if (!x) m.set(r.d, x = { req: 0, logs: 0, recs: [] }); x.req += r.req; if (r.kind === 'l') x.logs++; x.recs.push(r); } return m; });
      const days = new Set(); byDay.forEach(m => m.forEach((_, d) => days.add(d)));
      for (const d of days) {
        let best = null;
        for (const m of byDay) { const x = m.get(d); if (x && (!best || x.req > best.req || (x.req === best.req && x.logs > best.logs))) best = x; }
        for (const r of best.recs) { r.src = g; recs.push(r); }
      }
    });
    const seenE = new Set(), events = [];
    us.forEach((u, i) => { for (const e of u.events) { const k = e.rid || `${e.ts}|${e.app}|${e.model}|${e.t}`; if (seenE.has(k)) continue; seenE.add(k); e.src = gi(i); events.push(e); } });
    const seenS = new Set(), sessions = [];
    us.forEach((u, i) => { for (const s of u.sessions) { const k = s.key || Math.random(); if (seenS.has(k)) continue; seenS.add(k); s.src = gi(i); sessions.push(s); } });
    const ro = new Map();
    us.forEach((u, i) => { for (const s of u.rollouts) { const o = ro.get(s.id); if (!o || s.lines > o.lines) { s.src = gi(i); ro.set(s.id, s); } } });
    const pricing = Object.assign({}, ...us.map(u => u.pricing));
    const pk = new Set(); us.forEach(u => (u.providerKeys || []).forEach(k => pk.add(k)));
    const merged = { recs, events, sessions, rollouts: [...ro.values()], pricing, providers: pk.size,
      sources: groups.map(files => ({ files, label: '' })), links };
    return { _unified: merged, tables: {} };
  }

  /** 有数据的年份 (新到旧), 附每年的 token 总量 */
  function years(db) {
    const u = unify(db), y = new Map();
    for (const r of u.recs) { const k = +r.d.slice(0, 4); y.set(k, (y.get(k) || 0) + r.fresh + r.out + r.cr + r.cc); }
    for (const s of u.rollouts) { const k = +s.d.slice(0, 4); if (!y.has(k)) y.set(k, 0); }
    return [...y.entries()].filter(([k]) => k > 2000).sort((a, b) => b[0] - a[0]).map(([year, tokens]) => ({ year, tokens }));
  }

  const counter = () => new Map();
  const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
  const top = m => { let k = null, v = -Infinity; for (const [a, b] of m) if (b > v) { k = a; v = b; } return k; };
  const sorted = m => [...m.entries()].sort((a, b) => b[1] - a[1]);

  function computeStats(db, year) {
    const u = unify(db), Y = String(year), pricing = u.pricing;
    const tok = r => r.fresh + r.out + r.cr + r.cc;
    const recs = u.recs.filter(r => r.d.startsWith(Y));
    const ev = u.events.filter(e => e.d.startsWith(Y));
    const T = { tokens: 0, fresh: 0, out: 0, cacheRead: 0, cacheWrite: 0, req: 0, cost: 0, savings: 0, waitMs: 0, waitN: 0, fail: 0 };
    const days = new Map(), apps = new Map(), models = new Map(), months = new Map();
    const modelName = id => prettyModel(id, pricing);
    const canon = new Map(), byName = new Map();
    const mkey = id => {
      let c = canon.get(id);
      if (c === undefined) { const n = modelName(id); c = byName.get(n); if (c === undefined) byName.set(n, c = id); canon.set(id, c); }
      return c;
    };
    for (const r of recs) {
      const rm = mkey(r.model);
      const t = tok(r);
      T.tokens += t; T.fresh += r.fresh; T.out += r.out; T.cacheRead += r.cr; T.cacheWrite += r.cc;
      T.req += r.req; T.cost += r.cost; T.waitMs += r.waitMs; T.waitN += r.waitN; T.fail += r.fail;
      const p = pricing[String(r.raw).toLowerCase()] || pricing[r.model];
      if (p && r.cr) T.savings += r.cr * Math.max(p.in - p.cr, 0) / 1e6;
      let d = days.get(r.d);
      if (!d) days.set(r.d, d = { d: r.d, t: 0, req: 0, cost: 0, out: 0, apps: counter(), models: counter() });
      d.t += t; d.req += r.req; d.cost += r.cost; d.out += r.out; add(d.apps, r.app, t); add(d.models, rm, t);
      let a = apps.get(r.app);
      if (!a) apps.set(r.app, a = { t: 0, req: 0, cost: 0, out: 0, days: counter() });
      a.t += t; a.req += r.req; a.cost += r.cost; a.out += r.out; add(a.days, r.d, t);
      let m = models.get(rm);
      if (!m) models.set(rm, m = { t: 0, req: 0, cost: 0, out: 0, apps: counter(), days: counter() });
      m.t += t; m.req += r.req; m.cost += r.cost; m.out += r.out; add(m.apps, r.app, t); add(m.days, r.d, t);
      const mk = +r.d.slice(5, 7);
      let mo = months.get(mk);
      if (!mo) months.set(mk, mo = { t: 0, req: 0, cost: 0, models: counter(), apps: counter() });
      mo.t += t; mo.req += r.req; mo.cost += r.cost; add(mo.models, rm, t); add(mo.apps, r.app, t);
    }
    if (!recs.length) return null;

    const daily = [...days.values()].sort((a, b) => (a.d < b.d ? -1 : 1)).map(d => ({
      d: d.d, t: d.t, req: d.req, cost: d.cost, out: d.out,
      apps: sorted(d.apps), nModels: [...d.models.values()].filter(Boolean).length,
      top: modelName(top(d.models)), topShare: d.models.get(top(d.models)) / (d.t || 1),
    }));
    const activeDays = daily.filter(d => d.t > 0 || d.req > 0);

    // 连续 / 休息
    let streak = { n: 0 }, gap = { n: 0 }, cur = 0, runStart = null, prev = null;
    for (const d of activeDays) {
      const di = dayIndex(d.d);
      if (prev != null && di - prev === 1) cur++;
      else {
        if (prev != null && di - prev - 1 > gap.n) gap = { n: di - prev - 1, from: activeDays[activeDays.indexOf(d) - 1].d, to: d.d };
        cur = 1; runStart = d.d;
      }
      if (cur > streak.n) streak = { n: cur, from: runStart, to: d.d };
      prev = di;
    }

    const weekday = { t: [0, 0, 0, 0, 0, 0, 0], req: [0, 0, 0, 0, 0, 0, 0], days: [0, 0, 0, 0, 0, 0, 0] };
    for (const d of activeDays) { const w = weekdayOf(d.d); weekday.t[w] += d.t; weekday.req[w] += d.req; weekday.days[w]++; }

    const monthly = [];
    for (let m = 1; m <= 12; m++) {
      const mo = months.get(m);
      monthly.push(mo ? { m, t: mo.t, req: mo.req, cost: mo.cost, top: modelName(top(mo.models)), topApp: top(mo.apps) } : { m, t: 0, req: 0, cost: 0, top: null, topApp: null });
    }

    const tools = [...apps.entries()].map(([id, a]) => ({
      id, name: appName(id), t: a.t, req: a.req, cost: a.cost, out: a.out,
      days: [...a.days.entries()].sort(), first: [...a.days.keys()].sort()[0], last: [...a.days.keys()].sort().pop(),
    })).sort((a, b) => b.t - a.t || b.req - a.req);

    const modelList = [...models.entries()].map(([id, m]) => ({
      id, name: modelName(id), t: m.t, req: m.req, cost: m.cost, out: m.out, app: top(m.apps),
      apps: sorted(m.apps).map(x => x[0]), days: [...m.days.entries()].sort(),
    })).sort((a, b) => b.t - a.t || b.req - a.req);

    // 作息: Codex 会话开启时刻优先 (全年都有), 否则用逐条请求的时刻
    const ro = u.rollouts.filter(s => s.d.startsWith(Y));
    const punch = Array.from({ length: 7 }, () => new Array(24).fill(0));
    let punchSource = null, punchN = 0;
    if (ro.length >= 20) {
      for (const s of ro) punch[weekdayOf(s.d)][s.h]++;
      punchSource = 'sessions'; punchN = ro.length;
    } else if (ev.length >= 50) {
      for (const e of ev) punch[weekdayOf(e.d)][e.h]++;
      punchSource = 'requests'; punchN = ev.length;
    }
    const hourReq = new Array(24).fill(0);
    for (const e of ev) hourReq[e.h]++;

    // 纪录
    // "开工" = 会话开启, 或者歇了 3 小时以上之后的第一条请求
    const evStarts = [];
    { const byTs = ev.slice().sort((a, b) => a.ts - b.ts); let prevTs = -Infinity;
      for (const e of byTs) { if (e.ts - prevTs >= 3 * 36e5) evStarts.push(e); prevTs = e.ts; } }
    const nightCands = [...ro.filter(s => s.h < 5).map(s => ({ d: s.d, h: s.h, mi: s.mi, kind: 'session' })),
      ...evStarts.filter(e => e.h < 5).map(e => ({ d: e.d, h: e.h, mi: e.mi, kind: 'request' }))];
    const latest = nightCands.sort((a, b) => b.h * 60 + b.mi - (a.h * 60 + a.mi))[0] || null;
    const earlyCands = [...ro.filter(s => s.h >= 5).map(s => ({ d: s.d, h: s.h, mi: s.mi, kind: 'session' })),
      ...evStarts.filter(e => e.h >= 5).map(e => ({ d: e.d, h: e.h, mi: e.mi, kind: 'request' }))];
    const earliest = earlyCands.sort((a, b) => a.h * 60 + a.mi - (b.h * 60 + b.mi))[0] || null;

    const sess = new Map();
    for (const e of ev) {
      if (!e.sid) continue;
      let s = sess.get(e.sid);
      if (!s) sess.set(e.sid, s = { id: e.sid, app: e.app, req: 0, t: 0, a: e.ts, b: e.ts, models: new Set() });
      s.req++; s.t += e.t; s.a = Math.min(s.a, e.ts); s.b = Math.max(s.b, e.ts); s.models.add(e.model);
    }
    const sessList = [...sess.values()];
    const topSession = sessList.sort((a, b) => b.t - a.t)[0] || null;
    const longestLive = [...sess.values()].sort((a, b) => (b.b - b.a) - (a.b - a.a))[0] || null;
    const longRoll = ro.slice().sort((a, b) => b.lines - a.lines)[0] || null;
    let longest = null;
    if (longRoll) {
      const s = sess.get(longRoll.id);
      longest = { d: longRoll.d, h: longRoll.h, mi: longRoll.mi, lines: longRoll.lines, app: 'Codex',
        req: s ? s.req : null, t: s ? s.t : null, hours: s ? (s.b - s.a) / 36e5 : null };
    } else if (longestLive && longestLive.b > longestLive.a) {
      const st = new Date(longestLive.a);
      longest = { d: ymdOf(st), h: st.getHours(), mi: st.getMinutes(), lines: null, app: appName(longestLive.app),
        req: longestLive.req, t: longestLive.t, hours: (longestLive.b - longestLive.a) / 36e5 };
    }
    const lastTs = u.events.reduce((a, e) => Math.max(a, e.ts), 0);
    if (longest && longRoll && sess.get(longRoll.id)) longest.live = lastTs - sess.get(longRoll.id).b < 30 * 60e3;

    let bigCtx = null;
    for (const e of ev) if (!bigCtx || e.ctx > bigCtx.ctx) bigCtx = e;
    if (bigCtx) bigCtx = { d: bigCtx.d, app: appName(bigCtx.app), model: modelName(bigCtx.model), ctx: bigCtx.ctx };

    // 首字延迟中位数最低的模型
    const ft = new Map();
    for (const e of ev) if (e.ft > 0) { if (!ft.has(e.model)) ft.set(e.model, []); ft.get(e.model).push(e.ft); }
    let fastest = null;
    for (const [m, arr] of ft) {
      if (arr.length < 30) continue;
      arr.sort((a, b) => a - b);
      const med = arr[arr.length >> 1];
      if (!fastest || med < fastest.ms) fastest = { model: modelName(m), ms: med, n: arr.length };
    }

    const peak = daily.reduce((a, d) => (d.t > a.t ? d : a), daily[0]);
    const peakReq = daily.reduce((a, d) => (d.req > a.req ? d : a), daily[0]);
    const mostModels = daily.reduce((a, d) => (d.nModels > a.nModels ? d : a), daily[0]);
    const mm = days.get(mostModels.d);
    const mostTools = daily.reduce((a, d) => (d.apps.length > a.apps.length ? d : a), daily[0]);

    // 项目
    const projects = new Map();
    let sessionsN = 0;
    for (const s of u.sessions) {
      if (!s.d || !s.d.startsWith(Y)) continue;
      sessionsN++;
      if (!s.name) continue;
      const k = s.name.toLowerCase().replace(/_/g, '-');
      let p = projects.get(k);
      if (!p) projects.set(k, p = { name: s.name, n: 0, tools: counter(), first: s.d, last: s.d });
      if (s.name !== s.name.toLowerCase() && p.name === p.name.toLowerCase()) p.name = s.name;
      p.n++; add(p.tools, s.tool, 1);
      if (s.d < p.first) p.first = s.d;
      if (s.d > p.last) p.last = s.d;
    }
    const projList = [...projects.values()].map(p => ({ name: p.name, n: p.n, tools: sorted(p.tools).map(x => appName(x[0])), first: p.first, last: p.last }))
      .sort((a, b) => b.tools.length - a.tools.length || b.n - a.n || a.name.localeCompare(b.name));

    // 记录里最早的一天 (可能在往年)
    let firstEver = null;
    for (const r of u.recs) if (!firstEver || r.d < firstEver) firstEver = r.d;
    let origin = null;
    if (firstEver) {
      const rs = u.recs.filter(r => r.d === firstEver);
      const mc = counter(), ac = counter();
      rs.forEach(r => { add(mc, mkey(r.model), tok(r)); add(ac, r.app, tok(r)); });
      const proj = u.sessions.find(s => s.d === firstEver && s.name);
      origin = { d: firstEver, req: rs.reduce((a, r) => a + r.req, 0), t: rs.reduce((a, r) => a + tok(r), 0),
        cost: rs.reduce((a, r) => a + r.cost, 0), model: modelName(top(mc)), app: appName(top(ac)), project: proj ? proj.name : null };
    }

    // 多个来源 (多台电脑) 时, 每台各自的画像
    let sources = null;
    if (u.sources && u.sources.length > 1) {
      const S = u.sources.map(x => ({ label: x.label, files: x.files.length, t: 0, req: 0, cost: 0, days: new Set(), we: 0, models: counter(), apps: counter(), work: 0, off: 0 }));
      for (const r of recs) {
        const x = S[r.src || 0], t = tok(r);
        x.t += t; x.req += r.req; x.cost += r.cost; x.days.add(r.d); add(x.models, mkey(r.model), t); add(x.apps, r.app, t);
        if (weekdayOf(r.d) >= 5) x.we += t;
      }
      const roBy = S.map(() => 0); for (const r of ro) roBy[r.src || 0]++;
      const tally = (x, d, h) => { if (weekdayOf(d) < 5 && h >= 9 && h < 19) x.work++; else x.off++; };
      for (const r of ro) tally(S[r.src || 0], r.d, r.h);
      for (const e of ev) if (roBy[e.src || 0] < 20) tally(S[e.src || 0], e.d, e.h);
      sources = S.map(x => ({ label: x.label, files: x.files, t: x.t, req: x.req, cost: x.cost, days: x.days.size,
        weekend: x.t ? x.we / x.t : 0, workHours: x.work + x.off >= 20 ? x.work / (x.work + x.off) : null,
        topModel: x.models.size ? modelName(top(x.models)) : null, topApp: x.apps.size ? appName(top(x.apps)) : null }));
    }

    const exportTs = lastTs || null;
    return {
      year: +Y,
      first: daily[0].d, last: daily[daily.length - 1].d,
      exportAt: exportTs,
      totals: { ...T, activeDays: activeDays.length, models: modelList.length, tools: tools.length, sessions: sessionsN + (ro.length && !u.sessions.length ? ro.length : 0) },
      daily, monthly, weekday, punch, punchSource, punchN, hourReq,
      streak, gap, peak, peakReq,
      tools, models: modelList,
      mains: monthly.filter(m => m.top).map(m => ({ m: m.m, top: m.top })),
      records: {
        latest, earliest, longest, bigCtx, fastest,
        topSession: topSession ? { app: appName(topSession.app), req: topSession.req, t: topSession.t, hours: (topSession.b - topSession.a) / 36e5 } : null,
        mostModels: { d: mostModels.d, n: mostModels.nModels, names: mm ? sorted(mm.models).map(x => modelName(x[0])) : [] },
        mostTools: { d: mostTools.d, n: mostTools.apps.length, names: mostTools.apps.map(x => appName(x[0])) },
        providers: u.providers,
      },
      projects: projList,
      origin,
      hasDetail: ev.length > 0,
      detailFrom: ev.length ? ev.reduce((a, e) => (e.d < a ? e.d : a), ev[0].d) : null,
      rolloutN: ro.length,
      sources,
    };
  }

  const api = { parseDump, computeStats, years, unify, merge, appName, baseModel, APP_NAMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TokenEngine = api;
})(typeof self !== 'undefined' ? self : globalThis);
