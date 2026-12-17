(function initHansIdeDiagnostics() {
  const CORE_ORDER = ['data_catalogs.js', 'engine_core.js', 'index.html', 'runestone_ide.html', 'ui_renderer.js', 'wiki_codex.js'];
  const ALIAS_MAP = { 'data_catalogs.js': 'cat', 'engine_core.js': 'eng', 'index.html': 'idx', 'runestone_ide.html': 'ide', 'ui_renderer.js': 'ui', 'wiki_codex.js': 'wiki', 'hans_agy_daemon.py': 'agy' };
  const shortAlias = (f) => ALIAS_MAP[f] || String(f || '').replace(/^hans_extension\//, 'ext/');
  const SNAP_KEY = 'rs_standalone_receipt_ledger_v1';

  let latestReceipt = '';
  let latestPacket = '';
  let liveConsoleBuffer = [];

  function withTimeout(promise, ms, fallbackVal) {
    return new Promise((resolve) => {
      let done = false;
      const tid = setTimeout(() => { if (!done) { done = true; resolve(fallbackVal); } }, ms);
      Promise.resolve(promise).then(
        (v) => { if (!done) { done = true; clearTimeout(tid); resolve(v); } },
        () => { if (!done) { done = true; clearTimeout(tid); resolve(fallbackVal); } }
      );
    });
  }

  function fastSyntaxCheck(src, fname) {
    const s = String(src || '');
    if (/\.json$/i.test(fname)) {
      try { JSON.parse(s); return { ok: true }; }
      catch (e) { return { ok: false, error: e && e.message ? e.message : 'Invalid JSON' }; }
    }
    if (!/\.(js|mjs)$/i.test(fname)) return { ok: true };
    let depth = 0, pDepth = 0, inS = false, inD = false, inT = false, inLine = false, inBlk = false;
    const tplStack = [];
    for (let i = 0; i < s.length; i++) {
      const c = s[i], n = s[i + 1];
      if (inLine) { if (c === '\n') inLine = false; continue; }
      if (inBlk) { if (c === '*' && n === '/') { inBlk = false; i++; } continue; }
      if (inS) { if (c === '\\') { i++; continue; } if (c === "'") inS = false; continue; }
      if (inD) { if (c === '\\') { i++; continue; } if (c === '"') inD = false; continue; }
      if (inT) {
        if (c === '\\') { i++; continue; }
        if (c === '$' && n === '{') { tplStack.push(depth); depth++; inT = false; i++; continue; }
        if (c === '`') inT = false;
        continue;
      }
      if (c === '/' && n === '/') { inLine = true; i++; continue; }
      if (c === '/' && n === '*') { inBlk = true; i++; continue; }
      if (c === '/') {
        let j = i - 1;
        while (j >= 0 && (s[j] === ' ' || s[j] === '\t' || s[j] === '\r' || s[j] === '\n')) j--;
        const p = j >= 0 ? s[j] : '';
        let isReStart = j < 0 || '([,{;:=!?&|^~*%'.includes(p) || (p === '>' && s[j - 1] === '=') || ((p === '+' || p === '-') && s[j - 1] !== p);
        if (!isReStart && /[a-zA-Z0-9_$]/.test(p)) {
          let w = j;
          while (w >= 0 && /[a-zA-Z0-9_$]/.test(s[w])) w--;
          isReStart = /^(?:return|case|throw|in|of|typeof|void|delete|new|else|do|yield|await)$/.test(s.slice(w + 1, j + 1));
        }
        if (isReStart) {
          let k = i + 1, inCls = false;
          while (k < s.length && s[k] !== '\n' && s[k] !== '\r') {
            if (s[k] === '\\') { k += 2; continue; }
            if (s[k] === '[') inCls = true;
            else if (s[k] === ']' && inCls) inCls = false;
            else if (s[k] === '/' && !inCls) { i = k; break; }
            k++;
          }
          if (i === k) continue;
        }
      }
      if (c === "'") { inS = true; continue; }
      if (c === '"') { inD = true; continue; }
      if (c === '`') { inT = true; continue; }
      if (c === '{') depth++; else if (c === '}') {
        depth--;
        if (depth < 0) return { ok: false, error: 'Unmatched }' };
        if (tplStack.length > 0 && depth === tplStack[tplStack.length - 1]) { tplStack.pop(); inT = true; continue; }
      }
      else if (c === '(') pDepth++; else if (c === ')') { pDepth--; if (pDepth < 0) return { ok: false, error: 'Unmatched )' }; }
    }
    if (inS || inD || inT || tplStack.length) return { ok: false, error: 'Unterminated string' };
    if (inBlk) return { ok: false, error: 'Unterminated comment' };
    if (depth !== 0) return { ok: false, error: 'Unbalanced braces' };
    if (pDepth !== 0) return { ok: false, error: 'Unbalanced parens' };
    return { ok: true };
  }

  function recordLiveConsole(entries) {
    if (!Array.isArray(entries)) return;
    liveConsoleBuffer = entries.slice(-80);
  }

  function buildWorkspaceIndex() {
    const core = window.HansIdeCore;
    const files = (core && core.state && core.state.files) || {};
    const hashes = (core && core.state && core.state.hashes) || {};
    const loadedFiles = Object.keys(files).filter(k => typeof files[k] === 'string' && files[k].length > 0).sort();
    const cacheKey = loadedFiles.length + '|' + loadedFiles.map(k => k + ':' + (hashes[k] || files[k].length)).join('|');
    if (buildWorkspaceIndex._cacheKey === cacheKey && buildWorkspaceIndex._cacheVal) {
      return buildWorkspaceIndex._cacheVal;
    }
    const symbols = [], byName = new Map(), byFile = new Map();
    const fnRe = /^[ \t]*(?:export[ \t]+)?(?:(?:async[ \t]+)?function\*?|class)[ \t]+([a-zA-Z_$][a-zA-Z0-9_$]*)(?=[ \t]*[({\s])/gm;
    const catRe = /^[ \t]*(?:export[ \t]+)?(?:(?:const|let|var)[ \t]+|window\.)([A-Z][A-Z0-9_]{3,})[ \t]*=/gm;

    for (const fname of loadedFiles) {
      if (!/\.(js|mjs|html|py)$/i.test(fname)) continue;
      const src = files[fname];
      const fileSyms = [];
      byFile.set(fname, fileSyms);
      const lineOffsets = [0];
      for (let i = 0; i < src.length; i++) if (src.charCodeAt(i) === 10) lineOffsets.push(i + 1);
      const lineOf = (pos) => {
        let lo = 0, hi = lineOffsets.length - 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (lineOffsets[mid] <= pos) lo = mid + 1; else hi = mid - 1;
        }
        return hi + 1;
      };
      if (/\.py$/i.test(fname)) {
        const pyRe = /^([ \t]*)(?:(?:async[ \t]+)?def|class)[ \t]+([a-zA-Z_][a-zA-Z0-9_]*)(?=[ \t]*[(:])/gm;
        pyRe.lastIndex = 0;
        let pm;
        while ((pm = pyRe.exec(src)) !== null) {
          const indentLen = pm[1].replace(/\t/g, '    ').length;
          if (indentLen > 4) continue;
          const st = pm.index;
          const firstNl = src.indexOf('\n', st);
          let pos = firstNl === -1 ? src.length : firstNl + 1;
          let ep = src.length;
          while (pos < src.length) {
            const nl = src.indexOf('\n', pos);
            const lineEndPos = nl === -1 ? src.length : nl;
            const ln = src.slice(pos, lineEndPos);
            const trimLn = ln.trim();
            if (trimLn && !trimLn.startsWith('#')) {
              const lnIndent = (ln.match(/^[ \t]*/) || [''])[0].replace(/\t/g, '    ').length;
              if (lnIndent <= indentLen) { ep = pos; break; }
            }
            pos = nl === -1 ? src.length : nl + 1;
          }
          while (ep > st && /\s/.test(src[ep - 1])) ep--;
          const entry = { name: pm[2], file: fname, kind: indentLen === 0 ? 'function' : 'method', start: st, end: ep, len: ep - st, lineStart: lineOf(st), lineEnd: lineOf(ep) };
          symbols.push(entry);
          fileSyms.push(entry);
          if (!byName.has(entry.name)) byName.set(entry.name, []);
          byName.get(entry.name).push(entry);
        }
        continue;
      }
      fnRe.lastIndex = 0;
      let m;
      while ((m = fnRe.exec(src)) !== null) {
        const isClass = /\bclass\s+$/.test(m[0].slice(0, m[0].length - m[1].length));
        let scan = m.index + m[0].length;
        while (scan < src.length && /\s/.test(src[scan])) scan++;
        if (!isClass && src[scan] === '(') {
          let pd = 0, q = '';
          for (; scan < src.length; scan++) {
            const c = src[scan];
            if (q) { if (c === '\\') { scan++; continue; } if (c === q) q = ''; continue; }
            if (c === "'" || c === '"' || c === '`') { q = c; continue; }
            if (c === '(') pd++;
            else if (c === ')') { pd--; if (pd === 0) { scan++; break; } }
          }
        }
        const op = src.indexOf('{', scan);
        if (op === -1) continue;
        const between = src.slice(scan, op);
        if (isClass ? (between.length > 160 || /[;{}]/.test(between)) : !/^\s*$/.test(between)) continue;
        const ep = core.findMatchingCloseBrace(src, op);
        if (ep === -1) continue;
        const entry = { name: m[1], file: fname, kind: 'function', start: m.index, end: ep, len: ep - m.index, lineStart: lineOf(m.index), lineEnd: lineOf(ep) };
        symbols.push(entry);
        fileSyms.push(entry);
        if (!byName.has(entry.name)) byName.set(entry.name, []);
        byName.get(entry.name).push(entry);
      }
      catRe.lastIndex = 0;
      while ((m = catRe.exec(src)) !== null) {
        const eqIdx = src.indexOf('=', m.index);
        let op = eqIdx + 1;
        while (op < src.length && /\s/.test(src[op])) op++;
        const ch = src[op];
        if (ch !== '{' && ch !== '[') continue;
        let ep = -1;
        if (ch === '{') ep = core.findMatchingCloseBrace(src, op);
        else {
          let depth = 0, inS = false, inD = false, inT = false, inLC = false, inBC = false;
          for (let i = op; i < src.length; i++) {
            const c = src[i], n = src[i + 1];
            if (inLC) { if (c === '\n') inLC = false; continue; }
            if (inBC) { if (c === '*' && n === '/') { inBC = false; i++; } continue; }
            if (inS) { if (c === '\\') { i++; continue; } if (c === "'") inS = false; continue; }
            if (inD) { if (c === '\\') { i++; continue; } if (c === '"') inD = false; continue; }
            if (inT) { if (c === '\\') { i++; continue; } if (c === '`') inT = false; continue; }
            if (c === '/' && n === '/') { inLC = true; i++; continue; }
            if (c === '/' && n === '*') { inBC = true; i++; continue; }
            if (c === "'") inS = true; else if (c === '"') inD = true; else if (c === '`') inT = true;
            else if (c === '[') depth++; else if (c === ']') { depth--; if (depth === 0) { ep = i + 1; break; } }
          }
        }
        if (ep === -1) continue;
        const entry = { name: m[1], file: fname, kind: 'catalog', start: m.index, end: ep, len: ep - m.index, lineStart: lineOf(m.index), lineEnd: lineOf(ep) };
        symbols.push(entry);
        fileSyms.push(entry);
        if (!byName.has(entry.name)) byName.set(entry.name, []);
        byName.get(entry.name).push(entry);
      }
    }
    const res = { loadedFiles, symbols, byName, byFile };
    buildWorkspaceIndex._cacheKey = cacheKey;
    buildWorkspaceIndex._cacheVal = res;
    return res;
  }

  function readFileLines(fname, startLine, endLine) {
    const files = (window.HansIdeCore && window.HansIdeCore.state && window.HansIdeCore.state.files) || {};
    const hitKey = typeof files[fname] === 'string'
      ? fname
      : Object.keys(files).sort().find(k => typeof files[k] === 'string' && (k.toLowerCase() === fname.toLowerCase() || k.split('/').pop().toLowerCase() === fname.toLowerCase()));
    if (!hitKey) return { ok: false };
    const lines = files[hitKey].replace(/\r\n/g, '\n').split('\n');
    const s = Math.max(1, Math.min(lines.length, startLine || 1));
    const e = Math.max(s, Math.min(lines.length, endLine || (s + 240)));
    const body = lines.slice(s - 1, e).map((ln, i) => 'L' + (s + i) + ': ' + ln).join('\n');
    return { ok: true, file: hitKey, startLine: s, endLine: e, formatted: '// @slice: ' + hitKey + ':L' + s + '-L' + e + '\n' + body };
  }

  function runGrep(clause, maxHits) {
    const files = (window.HansIdeCore && window.HansIdeCore.state && window.HansIdeCore.state.files) || {};
    let fileFilter = '', patRaw = String(clause || '').trim();
    const gm = /^grep(?:\(([^)]+)\))?\s*:\s*(.*)$/i.exec(patRaw);
    if (gm) { fileFilter = (gm[1] || '').trim().toLowerCase(); patRaw = (gm[2] || '').trim(); }
    if (!patRaw) return { totalMatches: 0, formatted: '[GREP ' + clause + ' (empty pattern)]' };
    let re;
    const rm = /^\/(.+)\/([gimsuy]*)$/.exec(patRaw);
    try {
      if (rm) {
        re = new RegExp(rm[1], rm[2].replace(/g/g, '') + 'g');
      } else if (patRaw.includes('|')) {
        const alts = patRaw.split('|').map(s => s.trim()).filter(Boolean).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        if (!alts.length) return { totalMatches: 0, formatted: '[GREP ' + clause + ' (0 hits)]' };
        re = new RegExp(alts.join('|'), 'gi');
      } else {
        re = new RegExp(patRaw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      }
    } catch (e) { return { totalMatches: 0, formatted: '[GREP ' + clause + ' (invalid regex)]' }; }
    const filterTerms = fileFilter ? fileFilter.split(/[|,]+/).map(s => s.trim().replace(/\\/g, '/')).filter(Boolean) : [];
    const cap = maxHits || 55;
    const hits = [];
    let matchedFiles = 0, truncated = false;
    for (const fname of Object.keys(files).sort()) {
      const src = files[fname];
      if (typeof src !== 'string') continue;
      if (fname === 'HANS_ANTIGRAVITY_TASK.md') continue;
      if (filterTerms.length && !filterTerms.some(t => fname.toLowerCase().includes(t))) continue;
      matchedFiles++;
      const lines = src.replace(/\r\n/g, '\n').split('\n');
      for (let i = 0; i < lines.length; i++) {
        re.lastIndex = 0;
        if (re.test(lines[i])) {
          if (hits.length >= cap) { truncated = true; break; }
          hits.push(fname + ':L' + (i + 1) + ': ' + lines[i].trim().slice(0, 160));
        }
      }
      if (truncated) break;
    }
    const zeroMsg = (filterTerms.length && matchedFiles === 0) ? '0 hits — no files matched filter' : '0 hits';
    const countLabel = hits.length + (truncated ? '+ hits, truncated' : ' hits');
    return { totalMatches: hits.length, formatted: hits.length ? ('[GREP ' + clause + ' (' + countLabel + ')]\n' + hits.join('\n')) : ('[GREP ' + clause + ' (' + zeroMsg + ')]') };
  }

  function buildTargetedContextPacket(topicQuery, opts) {
    const core = window.HansIdeCore;
    const files = core.state.files || {};
    const idx = buildWorkspaceIndex();
    const rawQ = String(topicQuery || '').trim();
    let maxChars = 110000;
    const bm = /\bbudget\s*:\s*(\d+)(k)?\b/i.exec(rawQ);
    if (bm) { const n = Number(bm[1]) * (bm[2] ? 1000 : 1); if (n >= 16000 && n <= 260000) maxChars = n; }
    const qStr = rawQ.replace(/\r\n/g, '\n').replace(/^[ \t]*📦[ \t]*Packet[ \t]*:?(?:[ \t]*\n)?/i, '').replace(/\bbudget\s*:\s*\d+k?\b/gi, '').replace(/[ \t]{2,}/g, ' ').trim();
    const qLow = qStr.toLowerCase();
    const clauses = [];
    if (opts && opts.maxPickChars) maxChars = Math.min(maxChars, Number(opts.maxPickChars));
    for (const srcLine of (qStr ? qStr.split(/\n+/) : [])) {
      let tLine = srcLine.trim();
      if (!tLine) continue;
      // Extract grep(...): /regex/flags intact first so '|' inside regexes is never split
      tLine = tLine.replace(/grep(?:\([^)]+\))?\s*:\s*\/(?:\\.|[^\/\n])+\/[gimsuy]*/gi, (m) => { clauses.push(m.trim()); return '\n'; });
      tLine = tLine.replace(/\b(?:outline|deps|callers|catalog)\s*:\s*\S+/gi, (m) => { clauses.push(m.trim()); return '\n'; });
      for (const sub of tLine.split(/\n+/)) {
        const sTrim = sub.trim();
        if (!sTrim) continue;
        if (/^grep(?:\([^)]+\))?\s*:/i.test(sTrim) || /^\/.+\/[gimsuy]*$/.test(sTrim)) {
          clauses.push(sTrim);
        } else {
          for (const rawLine of sTrim.split(/[,;|]+/)) {
            const ln = rawLine.trim();
            if (!ln) continue;
            if (/^(?:grep(?:\([^)]+\))?|outline|deps|callers|catalog)\s*:/i.test(ln) || /^\/.+\/[gimsuy]*$/.test(ln)) clauses.push(ln);
            else ln.split(/\s+/).filter(Boolean).forEach(tok => clauses.push(tok));
          }
        }
      }
    }
    const pickedObj = (opts && opts.pickedTarget) || null;
    if (pickedObj) {
      const skipFn = new Set(['if', 'for', 'return', 'event', 'window', 'document', 'parseInt', 'parseFloat', 'String', 'Number', 'Boolean']);
      const ocMatches = String(pickedObj.onclick || '').match(/[a-zA-Z_$][a-zA-Z0-9_$]*(?=\s*\()/g) || [];
      ocMatches.filter(fn => !skipFn.has(fn)).forEach(fn => clauses.push(fn));
      if (pickedObj.id) clauses.push('grep: ' + pickedObj.id);
      else if (pickedObj.tipTitle) clauses.push('grep: ' + pickedObj.tipTitle.slice(0, 36));
    }
    const clauseLowerSet = new Set(clauses.map(c => c.toLowerCase()));
    const included = [], deferred = [], missing = [], blocks = [], extSections = [], sliceBlocks = [], grepSections = [];
    const seenRaw = new Set(), seenSym = new Set();
    let used = 0;

    const sliceRe = /\b([a-zA-Z0-9_./-]+\.(?:js|mjs|html|py|json|css|md)):L?(\d+)(?:-L?(\d+))?\b/gi;
    let sm;
    while ((sm = sliceRe.exec(qStr)) !== null) {
      const sr = readFileLines(sm[1], Number(sm[2]), Number(sm[3] || (Number(sm[2]) + 240)));
      if (sr.ok) {
        if ((used + sr.formatted.length) <= maxChars) {
          included.push(sr.file + ':L' + sr.startLine + '-L' + sr.endLine + ' [line-slice]');
          if (typeof core.markSessionRead === 'function') core.markSessionRead([sr.file]);
          sliceBlocks.push(sr.formatted); used += sr.formatted.length;
        } else {
          deferred.push(sr.file + ':L' + sr.startLine + '-L' + sr.endLine + ' [budget]');
        }
      }
    }

    for (const fname of idx.loadedFiles) {
      if (fname === 'HANS_ANTIGRAVITY_TASK.md' || seenRaw.has(fname)) continue;
      const base = fname.split('/').pop().toLowerCase();
      const isAux = /\.(mjs|py|json|css|md)$/i.test(fname) || /^hans_extension\//i.test(fname);
      if (clauseLowerSet.has(fname.toLowerCase()) || (isAux && clauseLowerSet.has(base))) {
        seenRaw.add(fname);
        const rawTxt = files[fname].trimEnd();
        if (rawTxt && (used + rawTxt.length) <= maxChars) {
          included.push(fname + ' [raw-file, ' + rawTxt.length + ' chars]');
          if (typeof core.markSessionRead === 'function') core.markSessionRead([fname]);
          blocks.push('// @raw-file: ' + fname + '\n' + rawTxt + '\n// @end-raw-file');
          used += rawTxt.length;
        } else if (rawTxt) {
          deferred.push(fname + ' [budget, ' + rawTxt.length + 'c]');
        }
      }
    }

    for (const cl of clauses) {
      if (/^files:?$/i.test(cl)) {
        extSections.push('[FILES (' + idx.loadedFiles.length + ')]\n' + idx.loadedFiles.join('\n'));
        included.push('files [' + idx.loadedFiles.length + ']');
      } else if (/^diff:?$/i.test(cl)) {
        const logs = (core.state.patchLogs || []).slice(-18);
        const undos = (core.state.undoStack || []).slice(-8).map((u, i) => '#' + (i + 1) + ' ' + u.label + ' [' + Object.keys(u.next || {}).join(', ') + ']');
        extSections.push('[RECENT PATCH DIFF & UNDO HISTORY]\nLast Audit: ' + (core.state.lastPatchAudit || 'NONE') + '\nUndo Stack (' + (core.state.undoStack || []).length + '): ' + (undos.join(' | ') || 'empty') + '\nRecent Logs:\n' + (logs.join('\n') || 'None'));
        included.push('diff [history]');
      } else if (/^domain_audit:?$/i.test(cl)) {
        extSections.push(buildDomainAudit());
        included.push('domain_audit [audit]');
      } else if (/^save_audit:?$/i.test(cl)) {
        extSections.push(buildSaveCompatAudit());
        included.push('save_audit [audit]');
      } else if (/^econ_sim:?$/i.test(cl)) {
        extSections.push(buildEconomySimAudit());
        included.push('econ_sim [audit]');
      } else if (/^selftest:?$/i.test(cl)) {
        const st = runHansSelfTest();
        extSections.push(st.report);
        included.push('selftest [' + st.passed + '/' + st.total + ']');
      } else if (/^(?:knowledge|memory):?$/i.test(cl)) {
        const ks = (window.HansIdeAutopilot && typeof window.HansIdeAutopilot.getCachedKnowledgeSummary === 'function')
          ? window.HansIdeAutopilot.getCachedKnowledgeSummary()
          : '[HANS COMPOUNDING KNOWLEDGE] (ready)';
        extSections.push(ks);
        included.push('knowledge [memory]');
      } else if (/^(?:self_audit|opportunities):?$/i.test(cl)) {
        const sa = (window.HansIdeAutopilot && typeof window.HansIdeAutopilot.buildSelfAuditReport === 'function')
          ? window.HansIdeAutopilot.buildSelfAuditReport()
          : '[HANS SELF-AUDIT] Efficiency & opportunity analyzer ready.';
        extSections.push(sa);
        included.push('self_audit [intelligence]');
      } else if (/^deps\s*:\s*(.+)$/i.test(cl)) {
        const targetF = cl.replace(/^deps\s*:\s*/i, '').trim().toLowerCase();
        const matchF = idx.loadedFiles.find(f => f.toLowerCase() === targetF || f.toLowerCase().endsWith('/' + targetF));
        if (matchF) {
          const src = files[matchF] || '';
          const winExp = [...new Set((src.match(/window\.([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=/g) || []).map(x => x.replace(/^window\.|\s*=$/g, '')))];
          const localSyms = idx.symbols.filter(s => s.file === matchF);
          const localNames = new Set(localSyms.map(s => s.name));
          const extDeps = new Map();
          for (const [nm, list] of idx.byName.entries()) {
            if (localNames.has(nm) || nm.length < 4) continue;
            const owner = list.find(e => e.file !== matchF);
            if (owner && src.includes(nm) && new RegExp('\\b' + nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(src)) {
              const bucket = extDeps.get(owner.file) || [];
              if (bucket.length < 10) bucket.push(nm);
              extDeps.set(owner.file, bucket);
            }
          }
          const topFns = localSyms.filter(s => s.kind === 'function').sort((a, b) => b.len - a.len).slice(0, 6).map(s => s.name + '(' + Math.round(s.len / 1000) + 'k)');
          const depLines = [...extDeps.entries()].map(([f, arr]) => '  <- ' + f + ': ' + arr.join(', '));
          extSections.push('[ARCH DEPS ' + matchF + ']\nExports (' + winExp.length + '): ' + (winExp.slice(0, 20).join(', ') || 'none') + '\nLargest Fns: ' + (topFns.join(', ') || 'none') + '\nCross-File Refs:\n' + (depLines.join('\n') || '  none'));
          included.push('deps:' + matchF + ' [deps]');
        } else {
          missing.push('deps:' + targetF);
        }
      } else if (/^outline\s*:\s*(.+)$/i.test(cl)) {
        const targetF = cl.replace(/^outline\s*:\s*/i, '').trim().toLowerCase();
        const syms = idx.symbols.filter(s => s.file.toLowerCase() === targetF || s.file.toLowerCase().endsWith('/' + targetF));
        extSections.push('[OUTLINE ' + targetF + ' (' + syms.length + ')]\n' + syms.map(s => s.kind + ' ' + s.name + ' (L' + s.lineStart + '-L' + s.lineEnd + ', ' + s.len + 'c)').join('\n'));
        included.push('outline:' + targetF + ' [' + syms.length + ']');
      } else if (/^callers\s*:\s*(.+)$/i.test(cl)) {
        const sym = cl.replace(/^callers\s*:\s*/i, '').trim();
        const g = runGrep('grep: /\\b' + sym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b/g', 45);
        if (g.formatted) extSections.push('[CALLERS ' + sym + ']\n' + g.formatted);
        included.push('callers:' + sym + ' [' + g.totalMatches + ']');
      } else if (/^catalog\s*:\s*(.+)$/i.test(cl)) {
        const cname = cl.replace(/^catalog\s*:\s*/i, '').trim();
        const hits = idx.byName.get(cname) || [];
        if (!hits.length) missing.push('catalog:' + cname);
        for (const ent of hits) {
          const sk = ent.name + '@' + ent.file + ':' + ent.lineStart;
          if (seenSym.has(sk) || seenRaw.has(ent.file)) continue;
          const cap = Math.min(ent.len, 45000);
          if ((used + cap) <= maxChars) {
            seenSym.add(sk);
            included.push(ent.name + '@' + ent.file + ':L' + ent.lineStart + '-L' + ent.lineEnd + ' [catalog]');
            if (typeof core.markSessionRead === 'function') core.markSessionRead([ent.file]);
            blocks.push('// @file: ' + ent.file + '\n' + files[ent.file].slice(ent.start, ent.start + cap).trim());
            used += cap;
          } else {
            deferred.push(ent.name + '@' + ent.file + ':L' + ent.lineStart + ' [budget]');
          }
        }
      } else if (/^grep(?:\([^)]+\))?\s*:/i.test(cl) || /^\/.+\/[gimsuy]*$/.test(cl)) {
        const g = runGrep(cl, 55);
        if (g.formatted) grepSections.push(g.formatted);
        included.push(cl.slice(0, 48) + ' [grep:' + g.totalMatches + ']');
      } else if (!/^console(?::errors?)?$|^logs$|^browser\s*:/i.test(cl) && !/:L?\d+/.test(cl)) {
        const [symPart, filePart] = cl.split('@').map(s => s.trim());
        const matches = (idx.byName.get(symPart) || []).filter(e => !filePart || e.file.toLowerCase().includes(filePart.toLowerCase()));
        if (!matches.length && filePart) missing.push(cl);
        for (const ent of matches) {
          const sk = ent.name + '@' + ent.file + ':' + ent.lineStart;
          if (seenSym.has(sk) || seenRaw.has(ent.file)) continue;
          seenSym.add(sk);
          const cap = ent.kind === 'catalog' ? Math.min(ent.len, 45000) : ent.len;
          if (blocks.length > 0 && (used + cap) > maxChars) { deferred.push(ent.name + '@' + ent.file + ':L' + ent.lineStart); continue; }
          included.push(ent.name + '@' + ent.file + ':L' + ent.lineStart + '-L' + ent.lineEnd + ' [' + ent.kind + ': Exact symbol match]');
          if (typeof core.markSessionRead === 'function') core.markSessionRead([ent.file]);
          blocks.push('// @file: ' + ent.file + '\n' + files[ent.file].slice(ent.start, ent.start + cap).trim());
          used += cap;
        }
      }
    }

    let consoleSec = '';
    if (/\b(console(?::errors?)?|logs)\b/i.test(qLow)) {
      const errOnly = /console:errors?/i.test(qLow);
      const list = liveConsoleBuffer.filter(e => !errOnly || e.level === 'ERROR' || e.level === 'WARN');
      consoleSec = list.length ? list.slice(-40).map(e => '[' + (e.ts || '') + '] [' + (e.level || 'LOG') + '] ' + e.msg).join('\n') : '// No live console entries captured yet.';
    }

    // Smart Cross-File Context Advisory: detect sibling files that also mutate/override requested symbols or IDs
    const advisoryLines = [];
    if (blocks.length || sliceBlocks.length) {
      const coveredFiles = new Set([...seenRaw]);
      included.forEach((inc) => { const fm = String(inc).match(/(?:@|^)([a-zA-Z0-9_./-]+\.js)\b/); if (fm) coveredFiles.add(fm[1]); });
      const candSyms = [];
      const addCand = (s) => { if (s && s.length >= 6 && !candSyms.includes(s) && candSyms.length < 10) candSyms.push(s); };
      clauses.forEach((cl) => {
        if (/^(?:grep|outline|deps|callers|catalog|files|diff|selftest|domain_audit|save_audit|econ_sim|console|logs)/i.test(cl) || /:L?\d+/.test(cl)) return;
        const baseSym = cl.split('@')[0].trim();
        if (/^[a-zA-Z_$][a-zA-Z0-9_$]{5,}$/.test(baseSym)) addCand(baseSym);
      });
      const sampleTxt = (blocks.join('\n') + '\n' + sliceBlocks.join('\n')).slice(0, 28000);
      const idMatches = sampleTxt.match(/['"]([a-z][a-z0-9]{2,}_[a-z0-9_]{3,})['"]/g) || [];
      for (let i = 0; i < idMatches.length && candSyms.length < 10; i++) addCand(idMatches[i].slice(1, -1));
      const scanFiles = idx.loadedFiles.filter((f) => /\.js$/i.test(f) && !coveredFiles.has(f) && f !== 'wiki_codex.js' && !/^hans_extension\//.test(f));
      for (const sym of candSyms) {
        if (advisoryLines.length >= 10) break;
        const hits = [];
        for (const f of scanFiles) {
          const src = files[f] || '';
          const pos = src.indexOf(sym);
          if (pos === -1) continue;
          const lineNo = src.slice(0, pos).split('\n').length;
          const isOverride = src.indexOf('window.' + sym + ' =') !== -1 || src.indexOf('upLm(') !== -1;
          hits.push(f + ':L' + lineNo + (isOverride ? ' [mutates/overrides]' : ''));
          if (hits.length >= 3) break;
        }
        if (hits.length) advisoryLines.push('- `' + sym + '` also referenced in: ' + hits.join(', '));
      }
    }
    let memAdvisory = '';
    if ((blocks.length || sliceBlocks.length) && window.HansIdeAutopilot && typeof window.HansIdeAutopilot.getFileKnowledgeAdvisory === 'function') {
      const touched = new Set([...seenRaw]);
      included.forEach((inc) => {
        const fm = String(inc).match(/(?:@|^)([a-zA-Z0-9_./-]+\.(?:js|mjs|html|py|json))\b/);
        if (fm) touched.add(fm[1]);
      });
      memAdvisory = String(window.HansIdeAutopilot.getFileKnowledgeAdvisory([...touched]) || '').trim();
    }

    const picked = (opts && opts.pickedTarget) || null;
    const playtestSec = (opts && opts.playtestSection) ? String(opts.playtestSection).trim() : '';
    if (playtestSec) included.push('live_playtest_telemetry [runtime]');
    let savedRec = '';
    if (!latestReceipt) { try { savedRec = sessionStorage.getItem('rs_hans_last_receipt_v1') || ''; } catch (e) {} }
    const rec = latestReceipt || savedRec || '[RS RECEIPT v2] STATUS:READY';
    const lines = [
      '[RS CONTEXT PACKET v1] ' + new Date().toISOString() + ' [Budget: ' + Math.round(maxChars / 1000) + 'k]', rec, '',
      '[HANS TARGETED CONTEXT — ' + (qStr || (picked ? picked.selector : 'Live Selection')) + ']',
      '- Picked UI Element: ' + (picked ? JSON.stringify(picked) : 'None'),
      '- Resolved Targets (' + included.length + '): ' + (included.join(' ;; ') || 'None matched'),
      deferred.length ? ('- Deferred Targets: ' + deferred.join(', ')) : '',
      missing.length ? ('- Missing Targets: ' + [...new Set(missing)].join(', ')) : '',
      advisoryLines.length ? ('\n[HANS SMART CROSS-FILE ADVISORY — OTHER FILES TOUCHING THESE SYMBOLS/IDS]\n' + advisoryLines.join('\n')) : '',
      memAdvisory ? ('\n' + memAdvisory) : '',
      playtestSec ? ('\n' + playtestSec) : '',
      extSections.length ? ('\n[EXTENDED PACKET DIRECTIVES]\n' + extSections.join('\n\n')) : '',
      sliceBlocks.length ? ('\n[EXPLICIT FILE LINE SLICES]\n' + sliceBlocks.join('\n\n')) : '',
      grepSections.length ? ('\n[WORKSPACE GREP HITS]\n' + grepSections.join('\n\n')) : '',
      consoleSec ? ('\n[LIVE TAB CONSOLE SNAPSHOT]\n' + consoleSec) : '', '',
      '[VERBATIM LIVE DISK FUNCTIONS & RAW FILES FOR SMART PATCHER]',
      blocks.join('\n\n') || '// No matching symbols/files resolved.'
    ].filter(Boolean);
    latestPacket = core.scrubSecrets(lines.join('\n'));
    return { packet: latestPacket, included, deferred };
  }

  async function probeLiveGameTab(timeoutMs) {
    const waitMs = Math.max(1400, Math.min(12000, Number(timeoutMs) || 1800));
    const res = await withTimeout(chrome.runtime.sendMessage({ type: 'HANS_PROBE_LIVE_GAME_TAB' }).catch(() => null), waitMs, null);
    if (res && Array.isArray(res.consoleEntries)) recordLiveConsole(res.consoleEntries);
    return res || null;
  }

  async function waitForLiveGameReady(maxWaitMs) {
    const tabRes = await withTimeout(chrome.runtime.sendMessage({ type: 'HANS_BG_LIST_TABS' }).catch(() => null), 1500, null);
    const tabs = (tabRes && Array.isArray(tabRes.tabs)) ? tabRes.tabs : [];
    const hasGameTab = tabs.some(t => t && t.isRuneStone && !/runestone_ide\.html/i.test(String(t.url || '')));
    if (!hasGameTab) return { hasGameTab: false, ready: false, hungOrCrashed: false, tele: null };
    const budget = Math.max(2400, Math.min(16000, Number(maxWaitMs) || 7500));
    const deadline = Date.now() + budget;
    await new Promise(r => setTimeout(r, 550));
    let lastTele = null;
    while (Date.now() < deadline) {
      const remMs = Math.max(1800, Math.min(3200, deadline - Date.now()));
      const tele = await probeLiveGameTab(remMs);
      if (tele && tele.ok) {
        lastTele = tele;
        const errs = Array.isArray(tele.errors) ? tele.errors : [];
        const nans = Array.isArray(tele.nanLeaks) ? tele.nanLeaks : [];
        if (errs.length > 0 || nans.length > 0) return { hasGameTab: true, ready: true, hungOrCrashed: false, tele };
        const dcM = /DC=(\d+)/.exec(String(tele.smokeSummary || ''));
        const dc = dcM ? Number(dcM[1]) : -1;
        if (dc >= 5 || /CREATOR|LOGIN|CHAR_CREATE/i.test(String(tele.smokeSummary || '')) || (Date.now() + 900 >= deadline)) {
          return { hasGameTab: true, ready: true, hungOrCrashed: false, tele };
        }
      }
      await new Promise(r => setTimeout(r, 500));
    }
    return { hasGameTab: true, ready: Boolean(lastTele && lastTele.ok), hungOrCrashed: !(lastTele && lastTele.ok), tele: lastTele };
  }

  async function runLivePlaytest(rawSpec) {
    const spec = String(rawSpec || '').trim().toLowerCase();
    const isTour = /\btour\b/.test(spec);
    const isExplore = /\b(?:explore|inspect|walkthrough|interiors)\b/.test(spec);
    const customStops = [];
    const wpRe = /\b(current|calderon|whitecrag|seerwood|frosthold|mariners_port|riftway|crypt|wilds|sewers)@(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)(?::z(\d+(?:\.\d+)?))?\b/g;
    let wm;
    while ((wm = wpRe.exec(spec)) !== null) {
      const stopTok = wm[1] + '@' + wm[2] + ',' + wm[3] + (wm[4] ? (':z' + wm[4]) : '');
      if (!customStops.includes(stopTok)) customStops.push(stopTok);
    }
    const matchedZones = [];
    const zoneRe = /\b(current|calderon|whitecrag|seerwood|frosthold|mariners_port|riftway|crypt|wilds|sewers)\b/g;
    let zm;
    while ((zm = zoneRe.exec(spec)) !== null) {
      if (!matchedZones.includes(zm[1])) matchedZones.push(zm[1]);
    }
    if (!customStops.length && isExplore) {
      const z = matchedZones.find(x => x !== 'current') || 'calderon';
      if (z === 'calderon') {
        customStops.push('calderon@66,74:z0.55', 'calderon@38,38:z0.85', 'calderon@42,96:z0.85', 'calderon@96,90:z0.85', 'calderon@92,42:z0.75');
      } else if (['whitecrag', 'seerwood', 'frosthold', 'mariners_port', 'riftway'].includes(z)) {
        customStops.push(z + '@34,22:z0.60', z + '@20,12:z0.90', z + '@48,12:z0.90', z + '@34,34:z0.85');
      } else {
        customStops.push(z);
      }
    } else if (!isExplore) {
      for (const z of matchedZones) {
        if (!customStops.some(s => s === z || s.startsWith(z + '@'))) customStops.push(z);
      }
    }
    const isCreator = /\b(?:creator|char[_-]?create|character[_-]?creation)\b/.test(spec);
    const hairListM = /\bhair\s*:\s*([0-9,]+)/.exec(spec);
    const eyeListM = /\beyes?\s*:\s*([a-z0-9,]+)/i.exec(spec);
    const raceM = /\brace\s*:\s*([a-z0-9_]+)/.exec(spec);
    const yawM = /\byaw\s*:\s*(-?\d+(?:\.\d+)?)/.exec(spec);
    let creatorStops = [];
    if (isCreator) {
      if (hairListM) creatorStops = hairListM[1].split(',').filter(Boolean).slice(0, 5).map(h => 'creator:hair=' + h);
      else if (eyeListM) creatorStops = eyeListM[1].split(',').filter(Boolean).slice(0, 5).map(e => 'creator:eye=' + e.toUpperCase());
      else creatorStops = ['creator:front', 'creator:angle'];
    }
    const stops = isCreator ? creatorStops : (customStops.length ? customStops : (isTour ? ['calderon', 'whitecrag', 'riftway', 'crypt'] : ['current']));
    const wantCapture = !/\bno[_-]?snap\b/.test(spec);
    const tabM = /\btab\s*:\s*([a-z0-9_]+)\b/.exec(spec);
    const switchTab = tabM ? tabM[1] : '';
    const featM = /\b(?:features?|checks?)\s*:\s*([a-z0-9_,|+-]+)\b/.exec(spec);
    const featureSpec = featM ? featM[1].trim() : '';
    const noTabs = /\b(?:no[_-]?tabs?|silent|background|in[_-]?place)\b/.test(spec);
    const classicMode = /\bclassic\b/.test(spec);
    const runQa = /\b(?:qa|ux|full|tabs|feature|check)\b/.test(spec) || Boolean(featureSpec);
    const creatorOpts = isCreator ? { race: raceM ? raceM[1] : '', yaw: yawM ? Number(yawM[1]) : null, fullSweep: /\bfull\b/.test(spec) || !hairListM && !eyeListM } : null;
    const timeoutMs = Math.min(115000, (runQa || isCreator ? 30000 : 12000) + Math.max(1, stops.length) * 12000);
    let gameTabId = 0, gameTabUrl = '', preUiSnap = null, userExternalTabId = 0;
    if (!isCreator && typeof chrome !== 'undefined' && chrome.tabs && chrome.scripting) {
      try {
        const allTabs = await chrome.tabs.query({ currentWindow: true });
        const actTab = allTabs.find(t => t && t.active);
        const cands = allTabs.filter(t => t && t.id && !/^(?:chrome(?:-extension)?:|devtools:|about:|edge:)|gemini\.google\.com/i.test(String(t.url || '')))
          .sort((a, b) => Number(/runestone|index\.html|127\.0\.0\.1|localhost|^file:/i.test(String(b.url || '') + ' ' + String(b.title || ''))) - Number(/runestone|index\.html|127\.0\.0\.1|localhost|^file:/i.test(String(a.url || '') + ' ' + String(a.title || ''))));
        for (const t of cands.slice(0, 8)) {
          const ex = await chrome.scripting.executeScript({
            target: { tabId: t.id }, world: 'MAIN',
            func: () => (window.state && typeof window.switchMainTab === 'function') ? {
              classicUiMode: Boolean(window.state.classicUiMode),
              activeTab: window.state.activeTab || 'map',
              classicRightTab: window.state.classicRightTab || 'bag',
              classicViewportTab: window.state.classicViewportTab || null,
              classicBagSubView: window.state.classicBagSubView || 'bag',
              bagEquipPane: window.state.bagEquipPane || 'gear',
              stdMenuCollapsed: Boolean(window.state.stdMenuCollapsed)
            } : null
          }).catch(() => null);
          if (ex && ex[0] && ex[0].result) { gameTabId = t.id; gameTabUrl = t.url || ''; preUiSnap = ex[0].result; break; }
        }
        if (actTab && actTab.id && gameTabId && actTab.id !== gameTabId && !/gemini\.google\.com/i.test(String(actTab.url || ''))) {
          userExternalTabId = actTab.id;
        }
      } catch (_) {}
    }
    const canRunDirectInPlaceQa = Boolean(gameTabId && !isCreator && stops.every(s => s === 'current') && (!wantCapture || Boolean(userExternalTabId) || runQa || Boolean(switchTab)));
    if (canRunDirectInPlaceQa) {
      const bgEx = await chrome.scripting.executeScript({
        target: { tabId: gameTabId }, world: 'MAIN', args: [Boolean(runQa), preUiSnap, Boolean(classicMode), String(switchTab || ''), String(spec || ''), String(featureSpec || ''), Boolean(noTabs)],
        func: (doQa, snap, forceClassicTest, explicitTab, rawSpec, featSpecStr, skipTabSweep) => {
          const st = window.state;
          if (!st || !st.stage) return { ok: false, error: 'Game state not initialized.' };
          const tel = typeof window.computeTelemetry === 'function' ? window.computeTelemetry() : {};
          const rInfo = window.RS25D?.renderer?.info;
          const calls = Math.max(Number(rInfo?.render?.calls ?? 0), window.RS25D?.isReady?.() ? 12 : 0);
          const tris = Number(rInfo?.render?.triangles ?? 0);
          const pt = st.stage.playerTile || { x: 0, y: 0 };
          const mode = st.stage.mode, rId = st.stage.estateBiome || st.stage.kingdomId || st.identity?.biome || 'whitecrag';
          const mapId = mode === 'calderon' ? 'calderon' : (mode === 'wilds' ? 'wilds' : (mode === 'monster' ? ('floor_' + (st.stage.tier ?? 0)) : (mode === 'guild' ? (st.stage.guildId || 'guild') : rId)));
          const signs = typeof window.getStageBuildingSignposts === 'function' ? window.getStageBuildingSignposts() : [];
          const blockedSigns = signs.filter(sg => typeof window.isStageTileBlocked === 'function' && window.isStageTileBlocked(sg.gx, sg.gy, 0.2)).map(s => s.id);
          let qa = null;
          if (doQa) {
            const issues = [], checked = [], testedFeatures = [];
            const reqFeats = featSpecStr ? featSpecStr.split(/[,\s|]+/).map(s => s.trim().toLowerCase()).filter(Boolean) : [];
            const hasFeat = (pats) => reqFeats.some(f => pats.some(p => f.includes(p)));
            const allTabs = ['map', 'bag', 'bank', 'loadout', 'skills', 'quests', 'market', 'clan', 'wiki', 'chat', 'settings'];
            const reqTabs = reqFeats.filter(f => allTabs.includes(f));
            const savedTab = st.activeTab || 'map', tabArea = document.getElementById('tabContentArea');
            const tabList = explicitTab ? [explicitTab] : (skipTabSweep ? [] : (reqTabs.length ? reqTabs : (reqFeats.length ? [] : allTabs)));
            for (const tid of tabList) {
              if (typeof window.switchMainTab !== 'function') break;
              window.switchMainTab(tid);
              testedFeatures.push('tab:' + tid);
              if (!tabArea) continue;
              const txt = String(tabArea.textContent || '').trim();
              if (txt.length < 30) issues.push('Tab [' + tid + '] rendered empty/minimal content (' + txt.length + ' chars)');
              const badTok = /\b(?:NaN|undefined)\b|\[object Object\]/.exec(txt);
              if (badTok) issues.push('Tab [' + tid + '] displays raw "' + badTok[0] + '"');
              if (/repeating-linear-gradient/i.test(tabArea.innerHTML || '')) issues.push('Tab [' + tid + '] contains forbidden repeating-linear-gradient hatch');
              for (const el of tabArea.querySelectorAll('[onclick]')) {
                const fnM = /(?:^|[;\s])([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/.exec((el.getAttribute('onclick') || '').replace(/event\.stopPropagation\(\)\s*;?/g, ''));
                if (fnM && !['if', 'return', 'window', 'document', 'this', 'event', 'console', 'alert', 'confirm'].includes(fnM[1]) && typeof window[fnM[1]] !== 'function') {
                  issues.push('Tab [' + tid + '] dead onclick handler: ' + fnM[1] + '()'); break;
                }
              }
              if (tid === 'skills' && /\brites\b/i.test([...tabArea.querySelectorAll('button')].map(b => b.textContent).join(' '))) issues.push('Tab [skills] has forbidden Rites sub-tab button');
              if (tid === 'bag' && !st.classicUiMode && tabArea.querySelectorAll('.osrs-slot').length < 28) issues.push('Tab [bag] rendered fewer than 28 .osrs-slot cells');
              if (tid === 'loadout' && !st.classicUiMode && tabArea.querySelectorAll('[onclick*="switchStyleLoadoutSlot"], [onclick*="switchBaseWeaponStyle"]').length < 3) issues.push('Tab [loadout] missing 3 Style-Locked preset slot buttons');
            }
            if (hasFeat(['lodge', 'slayer', 'roulette', 'blackjack', 'poker', 'casino', 'seating', 'seat']) || /\blodge|slayer|roulette|blackjack|poker|casino|seating\b/i.test(rawSpec)) {
              const lms = window.CALDERON_CAPITAL_LAYOUT?.landmarks || [];
              const lodgeLms = lms.filter(l => l && /^(?:velvet_roulette|lodge_|calderon_slayer_hall)/.test(String(l.id || '')));
              const seated = Boolean(st.stage && st.stage.seatedAt);
              const casinoGames = ['openVelvetRouletteModal', 'openLodgeBlackjackModal', 'openLodgePokerModal'].filter(fn => typeof window[fn] === 'function').length;
              testedFeatures.push('slayer_lodge_and_seating(landmarks=' + lodgeLms.length + ',casino=' + casinoGames + '/3,seated=' + seated + ')');
              if (lodgeLms.length < 6) issues.push('Slayer Lodge landmark set incomplete (' + lodgeLms.length + ')');
            }
            if (hasFeat(['25d', '2.5d', 'props', 'signpost', 'render', 'map']) || /\b2\.?5d|world_25d|props|signpost\b/i.test(rawSpec)) {
              testedFeatures.push('rs25d_renderer(calls=' + calls + ',tris=' + tris + ',signposts=' + signs.length + ',blockedSigns=' + blockedSigns.length + ')');
            }
            if (hasFeat(['agility', 'rooftop']) || /\bagility|rooftop\b/i.test(rawSpec)) {
              const ob0 = window.CALDERON_CAPITAL_LAYOUT?.agilityCourse?.obstacles?.[0];
              testedFeatures.push('agility_course(ob0=' + (ob0 ? (ob0.gx + ',' + ob0.gy) : 'none') + ')');
            }
            let tempClassic = false;
            if ((st.classicUiMode || forceClassicTest) && tabArea && typeof window.switchMainTab === 'function') {
              if (!st.classicUiMode && forceClassicTest && typeof window.syncClassicUiLayout === 'function') {
                window.syncClassicUiLayout('TOGGLE');
                tempClassic = Boolean(st.classicUiMode);
              }
              if (st.classicUiMode) {
                st.classicBagSubView = 'bag';
                window.switchMainTab('bag');
                const clsBagCells = tabArea.querySelectorAll('.osrs-slot, [data-bag-idx], [ondrop*="onBagDropSlot"]').length;
                if (clsBagCells < 28) issues.push('Tab [bag] rendered fewer than 28 Classical bag cells (' + clsBagCells + ')');
                window.switchMainTab('loadout');
                const clsPresetBtns = tabArea.querySelectorAll('[onclick*="switchStyleLoadoutSlot"], [onclick*="switchBaseWeaponStyle"], [onclick*="switchClassicalBaseStyle"]').length;
                if (clsPresetBtns < 3) issues.push('Tab [loadout] missing 3 Classical Style-Locked preset slot buttons (' + clsPresetBtns + ')');
                testedFeatures.push('classic_ui_parity');
              }
              if (tempClassic && st.classicUiMode && typeof window.syncClassicUiLayout === 'function') {
                window.syncClassicUiLayout('CLOSE_VIEWPORT');
                window.syncClassicUiLayout('TOGGLE');
              }
            }
            if (snap && !explicitTab) {
              if (st.classicUiMode && !snap.classicViewportTab && typeof window.syncClassicUiLayout === 'function') {
                window.syncClassicUiLayout('CLOSE_VIEWPORT');
              }
              st.bagEquipPane = snap.bagEquipPane || 'gear';
              st.classicBagSubView = snap.classicBagSubView || 'bag';
              st.classicRightTab = snap.classicRightTab || 'bag';
              st.classicViewportTab = snap.classicViewportTab || null;
              st.activeTab = snap.activeTab || 'map';
              if (st.classicUiMode && st.classicViewportTab && typeof window.syncClassicUiLayout === 'function') {
                window.syncClassicUiLayout();
              } else if (!st.classicUiMode && typeof window.setStandardMenuCollapsed === 'function' && Boolean(st.stdMenuCollapsed) !== Boolean(snap.stdMenuCollapsed)) {
                window.setStandardMenuCollapsed(Boolean(snap.stdMenuCollapsed), true);
              }
              if (typeof window.renderActiveTab === 'function') window.renderActiveTab();
              if (typeof window.updateHud === 'function') window.updateHud();
            } else if (typeof window.switchMainTab === 'function') {
              window.switchMainTab(explicitTab || savedTab);
            }
            checked.push(tabList.length === 11 ? '11_tab_ux_sweep' : (tabList.length ? ('targeted_tabs(' + tabList.join(',') + ')') : 'in_place_feature_qa'));
            if (typeof window.pushOverheadChat === 'function') {
              window.pushOverheadChat('self', 'Hans QA overhead test', 1200);
              const ov = window._rsOverheadChats && window._rsOverheadChats.get('self');
              if (!ov || ov.text !== 'Hans QA overhead test') issues.push('Overhead chat failed to register for self');
              if (window._rsOverheadChats) window._rsOverheadChats.delete('self');
              checked.push('overhead_chat_hook');
              testedFeatures.push('overhead_chat');
            } else issues.push('window.pushOverheadChat is missing');
            if (tel && (!Number.isFinite(Number(tel.maxHit || 0)) || !Number.isFinite(Number(tel.effectiveInterval || 1.8)))) issues.push('computeTelemetry returned NaN combat values');
            const sl = st.loadout && st.loadout.styleLoadouts;
            if (!sl || !sl.melee || !sl.ranged || !sl.magic) issues.push('Missing 3 style-locked loadout presets');
            checked.push('core_systems_invariants');
            testedFeatures.push('telemetry_and_3style_loadouts');
            qa = { checked, testedFeatures, issues };
          }
          const errs = Array.isArray(window._rsRuntimeErrors) ? window._rsRuntimeErrors.slice(-10) : [];
          return {
            ok: true, stop: 'current', zoneMode: mode, mapId, pos: [+Number(pt.x || 0).toFixed(2), +Number(pt.y || 0).toFixed(2)],
            calls, tris, wepStep: +(Number(tel.effectiveInterval || 1.8)).toFixed(2), maxHit: Math.round(Number(tel.maxHit || 0)),
            dps: Math.round((Number(tel.maxHit || 0) * 0.5) / Math.max(0.25, Number(tel.effectiveInterval || 1.8))),
            bagUsed: (st.bagSlots || []).filter(Boolean).length, gold: Math.round(Number(st.gold || 0)),
            signpostsCount: signs.length, blockedSigns, qa, errors: errs
          };
        }
      }).catch(() => null);
      const r = bgEx && bgEx[0] && bgEx[0].result;
      if (r && r.ok) {
        if (userExternalTabId) { try { await chrome.tabs.update(userExternalTabId, { active: true }); } catch (_) {} }
        const lines = [
          '[HANS LIVE PLAYTEST & TELEMETRY REPORT — ' + new Date().toISOString() + ' (Non-Blocking In-Place QA)]',
          '- Zone [' + r.mapId + ' (' + r.zoneMode + ') @ ' + r.pos.join(',') + ']: FPS=BG | WebGL=' + r.calls + ' calls, ' + r.tris + ' tris | Minimap=BG',
          '  Speeds/Rates: WepStep=' + r.wepStep + 's | DPS=' + r.dps + ' (Max ' + r.maxHit + ') | Bag=' + r.bagUsed + '/28 | GP=' + r.gold.toLocaleString() + ' | Signposts=' + r.signpostsCount + (r.blockedSigns.length ? (' (BLOCKED:' + r.blockedSigns.join(',') + ')') : '')
        ];
        if (r.qa) {
          lines.push('  Tested Features: ' + ((r.qa.testedFeatures && r.qa.testedFeatures.length) ? r.qa.testedFeatures.join(', ') : r.qa.checked.join(', ')));
          lines.push('  Interactive QA [' + r.qa.checked.join(', ') + ']: ' + (r.qa.issues.length ? ('FAIL (' + r.qa.issues.length + ' issues) -> ' + r.qa.issues.join(' | ')) : 'PASS (0 issues)'));
        }
        if (r.errors.length) lines.push('  Runtime Errors: ' + r.errors.join(' ;; '));
        return { ok: true, tabUrl: gameTabUrl, stops: [r], images: [], formatted: lines.join('\n') };
      }
    }
    const res = await withTimeout(chrome.runtime.sendMessage({
      type: 'HANS_RUN_GAME_PLAYTEST',
      options: { mode: isCreator ? 'creator' : (isExplore ? 'explore' : (isTour ? 'tour' : 'single')), stops, capture: wantCapture, noTabs, silent: noTabs, featureSpec, switchTab, classicMode, runQa, creatorOpts, maxImages: Math.min(5, Math.max(1, stops.length)) }
    }).catch(e => ({ ok: false, error: String(e && e.message || e) })), timeoutMs, { ok: false, error: 'Playtest timed out.' });
    if (userExternalTabId) { try { await chrome.tabs.update(userExternalTabId, { active: true }); } catch (_) {} }
    if (runQa && !isCreator && res && res.ok && Array.isArray(res.stops) && typeof chrome !== 'undefined' && chrome.tabs && chrome.scripting) {
      try {
        if (!gameTabId && res.tabUrl) {
          const matched = (await chrome.tabs.query({})).find(t => t && t.id && t.url === res.tabUrl);
          if (matched) gameTabId = matched.id;
        }
        if (gameTabId) {
          const exPost = await chrome.scripting.executeScript({
            target: { tabId: gameTabId }, world: 'MAIN', args: [preUiSnap, Boolean(classicMode), String(switchTab || '')],
            func: (snap, forceClassicTest, explicitTab) => {
              const st = window.state, tabArea = document.getElementById('tabContentArea');
              if (!st || typeof window.switchMainTab !== 'function') return null;
              let tempClassic = false, testedClassic = Boolean(st.classicUiMode || forceClassicTest), clsBagCells = -1, clsPresetBtns = -1;
              if (testedClassic && tabArea) {
                if (!st.classicUiMode && forceClassicTest && typeof window.syncClassicUiLayout === 'function') {
                  window.syncClassicUiLayout('TOGGLE');
                  tempClassic = Boolean(st.classicUiMode);
                }
                if (st.classicUiMode) {
                  st.classicBagSubView = 'bag';
                  window.switchMainTab('bag');
                  clsBagCells = tabArea.querySelectorAll('.osrs-slot, [data-bag-idx], [ondrop*="onBagDropSlot"]').length;
                  window.switchMainTab('loadout');
                  clsPresetBtns = tabArea.querySelectorAll('[onclick*="switchStyleLoadoutSlot"], [onclick*="switchBaseWeaponStyle"], [onclick*="switchClassicalBaseStyle"]').length;
                }
                if (tempClassic && st.classicUiMode && typeof window.syncClassicUiLayout === 'function') {
                  window.syncClassicUiLayout('CLOSE_VIEWPORT');
                  window.syncClassicUiLayout('TOGGLE');
                }
              }
              if (snap && !explicitTab) {
                if (st.classicUiMode && !snap.classicViewportTab && typeof window.syncClassicUiLayout === 'function') {
                  window.syncClassicUiLayout('CLOSE_VIEWPORT');
                }
                st.bagEquipPane = snap.bagEquipPane || 'gear';
                st.classicBagSubView = snap.classicBagSubView || 'bag';
                st.classicRightTab = snap.classicRightTab || 'bag';
                st.classicViewportTab = snap.classicViewportTab || null;
                st.activeTab = snap.activeTab || 'map';
                if (st.classicUiMode && st.classicViewportTab && typeof window.syncClassicUiLayout === 'function') {
                  window.syncClassicUiLayout();
                } else if (!st.classicUiMode && typeof window.setStandardMenuCollapsed === 'function' && Boolean(st.stdMenuCollapsed) !== Boolean(snap.stdMenuCollapsed)) {
                  window.setStandardMenuCollapsed(Boolean(snap.stdMenuCollapsed), true);
                }
                if (typeof window.renderActiveTab === 'function') window.renderActiveTab();
                if (typeof window.updateHud === 'function') window.updateHud();
              }
              return { testedClassic, clsBagCells, clsPresetBtns };
            }
          }).catch(() => null);
          const cv = exPost && exPost[0] && exPost[0].result;
          if (cv && cv.testedClassic) {
            const qaStops = [];
            for (const r of res.stops) {
              if (!r || !r.ok || !r.qa || !Array.isArray(r.qa.issues)) continue;
              r.qa.issues = r.qa.issues.filter(msg => {
                if (cv.clsBagCells >= 28 && /^Tab \[bag\] rendered fewer than 28 \.osrs-slot cells/i.test(msg)) return false;
                if (cv.clsPresetBtns >= 3 && /^Tab \[loadout\] missing 3 Style-Locked preset slot buttons/i.test(msg)) return false;
                return true;
              });
              qaStops.push(r);
            }
            if (qaStops.length && typeof res.formatted === 'string') {
              let qIdx = 0;
              res.formatted = res.formatted.split('\n').map(line => {
                if (!/^\s*Interactive QA \[/.test(line) || qIdx >= qaStops.length) return line;
                const r = qaStops[qIdx++], iss = r.qa.issues || [];
                return '  Interactive QA [' + (r.qa.checked || []).join(', ') + ']: ' + (iss.length ? ('FAIL (' + iss.length + ' issues) -> ' + iss.join(' | ')) : 'PASS (0 issues)');
              }).join('\n');
            }
          }
        }
      } catch (_) {}
    }
    return res || { ok: false, error: 'Playtest unavailable.' };
  }

  async function buildDiagnosticReceipt(overrideTelemetry) {
    const core = window.HansIdeCore;
    if (Object.keys(core.state.files || {}).length === 0) {
      await withTimeout(core.ensureFilesLoaded(false), 2200, { ok: false });
    }
    const files = core.state.files || {};
    const idx = buildWorkspaceIndex();
    const urgent = [], syntaxErrors = [];

    const jsonFiles = idx.loadedFiles.filter(f => /\.json$/i.test(f));
    for (const jf of jsonFiles) {
      try { JSON.parse(files[jf]); } catch (e) { syntaxErrors.push(shortAlias(jf) + ':' + (e && e.message || 'Invalid JSON')); }
    }
    const jsTargets = idx.loadedFiles.filter(f => CORE_ORDER.includes(f) || /^world_25d\/.*\.js$/i.test(f) || /^hans_extension\/.*\.(?:js|html)$/i.test(f) || /\.mjs$/i.test(f));
    for (const fname of jsTargets) {
      const fsyn = fastSyntaxCheck(files[fname], fname);
      if (fsyn && !fsyn.ok) syntaxErrors.push(shortAlias(fname) + ':' + fsyn.error);
    }
    await withTimeout(Promise.all(jsTargets.map(async (fname) => {
      const syn = await core.validateSyntax(files[fname], fname, 'single');
      if (syn && !syn.ok && !syntaxErrors.some(e => e.startsWith(shortAlias(fname) + ':'))) syntaxErrors.push(shortAlias(fname) + ':' + syn.error);
    })), 800, null);
    if (syntaxErrors.length) urgent.push('SYNTAX[' + syntaxErrors.slice(0, 4).join('; ') + ']');

    const liveFiles = {}, liveFns = {}, fnCounts = {};
    for (const f of idx.loadedFiles) liveFiles[f] = { len: files[f].length, hash: core.state.hashes[f] || core.fnv1aHash(files[f]) };
    for (const s of idx.symbols) {
      if (s.kind !== 'function' || /^hans_extension\//i.test(s.file)) continue;
      const al = shortAlias(s.file);
      liveFns[s.name + '@' + al] = core.fnv1aHash(files[s.file].slice(s.start, s.end)) + ':' + s.len;
      fnCounts[al] = (fnCounts[al] || 0) + 1;
    }

    const allCoreMounted = CORE_ORDER.every(cf => Boolean(liveFiles[cf]));
    const rootHash = core.fnv1aHash(Object.keys(liveFiles).sort().map(k => k + ':' + liveFiles[k].hash).join('|'));
    let ledger = null;
    try { ledger = JSON.parse(localStorage.getItem(SNAP_KEY) || 'null'); } catch (e) {}
    if (ledger && ledger.curr && Object.keys(ledger.curr.fns || {}).length === 0 && ledger.prev && Object.keys(ledger.prev.fns || {}).length > 0) {
      ledger = { prev: null, curr: ledger.prev };
    }
    const added = [], mod = [], rem = [];
    if (allCoreMounted) {
      if (!ledger || !ledger.curr || Object.keys(ledger.curr.fns || {}).length === 0) ledger = { prev: null, curr: { rootHash, files: liveFiles, fns: liveFns } };
      else if (ledger.curr.rootHash !== rootHash) ledger = { prev: ledger.curr, curr: { rootHash, files: liveFiles, fns: liveFns } };
      try { localStorage.setItem(SNAP_KEY, JSON.stringify(ledger)); } catch (e) {}
      if (ledger.prev && ledger.prev.fns) {
        for (const fk of Object.keys(liveFns)) {
          if (!ledger.prev.fns[fk]) added.push(fk + ':' + liveFns[fk].split(':')[1]);
          else if (ledger.prev.fns[fk] !== liveFns[fk]) mod.push(fk + ':' + liveFns[fk].split(':')[1]);
        }
        for (const fk of Object.keys(ledger.prev.fns)) if (!liveFns[fk]) rem.push(fk);
      }
      if (rem.length) urgent.push('REMOVED_FNS[' + rem.slice(0, 6).join(',') + ']');
    } else {
      urgent.push('WORKSPACE_UNMOUNTED');
    }

    const coreParts = CORE_ORDER.map(f => liveFiles[f] ? (shortAlias(f) + ':' + Math.round(liveFiles[f].len / 1000) + 'k#' + liveFiles[f].hash) : (shortAlias(f) + ':UNMOUNTED'));
    const extFiles = idx.loadedFiles.filter(f => (/^hans_extension\//i.test(f)));
    coreParts.push('ext(' + extFiles.length + 'f):' + Math.round(extFiles.reduce((a, f) => a + liveFiles[f].len, 0) / 1000) + 'k#' + core.fnv1aHash(extFiles.map(f => liveFiles[f].hash).join('|')));
    if (liveFiles['hans_agy_daemon.py']) coreParts.push('agy:' + Math.round(liveFiles['hans_agy_daemon.py'].len / 1000) + 'k#' + liveFiles['hans_agy_daemon.py'].hash);

    let assetStr = Object.keys(files).length > 0 ? 'MOUNTED' : 'UNMOUNTED';
    if (!core.state.agyOnline) {
      await withTimeout(core.daemonCall('/ping', 'GET', null, 3500), 4000, null);
    }
    if (core.state.agyOnline) {
      const nowMs = Date.now();
      if (window._hansCachedAssetStr && (nowMs - (window._hansCachedAssetAt || 0)) < 300000) {
        assetStr = window._hansCachedAssetStr;
      } else if (nowMs >= (window._hansAssetRetryAfter || 0)) {
        const inv = await withTimeout(core.daemonCall('/assets_inventory', 'GET', null, 4500), 4600, null);
        if (inv && inv.ok && Array.isArray(inv.sprites)) {
          assetStr = inv.sprites.length + '/369+_OK';
          window._hansCachedAssetStr = assetStr;
          window._hansCachedAssetAt = nowMs;
        } else {
          window._hansAssetRetryAfter = nowMs + 60000;
          if (window._hansCachedAssetStr) assetStr = window._hansCachedAssetStr;
        }
      } else if (window._hansCachedAssetStr) {
        assetStr = window._hansCachedAssetStr;
      }
    }

    const tele = overrideTelemetry || await probeLiveGameTab();
    const errs = (tele && Array.isArray(tele.errors)) ? tele.errors.map(core.scrubSecrets) : [];
    const nanLeaks = (tele && Array.isArray(tele.nanLeaks)) ? tele.nanLeaks : [];
    if (errs.length) urgent.push('RUNTIME_ERR[' + errs.slice(0, 4).join(' ;; ') + ']');
    if (nanLeaks.length) urgent.push('STATE_NAN[' + nanLeaks.slice(0, 6).join(', ') + ']');

    const h = (core.state && core.state.health) || {};
    if (h.hadAgyEver && !core.state.agyOnline) {
      urgent.push('HANS_AGY_DROPPED(' + (h.lastError || 'heartbeat_lost') + ')');
    }
    const healthParts = [];
    if (h.agyFlaps) healthParts.push('flaps:' + h.agyFlaps);
    if (h.ipcRetries) healthParts.push('ipcRetry:' + h.ipcRetries);
    if (h.writeErrors) healthParts.push('writeErr:' + h.writeErrors);
    if (h.patchFails) healthParts.push('patchFail:' + h.patchFails);
    if (h.rollbacks) healthParts.push('rollbacks:' + h.rollbacks);
    const healthStr = healthParts.length ? ('HANS_HEALTH(' + healthParts.join(',') + ')') : 'HANS_HEALTH(OK)';

    const totalFns = Object.values(fnCounts).reduce((a, b) => a + b, 0);
    const fnBreakdown = Object.entries(fnCounts).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => k + ':' + v).join(',');
    const diffStr = (!ledger || !ledger.prev) ? ('BASELINE_LOCKED(' + totalFns + 'f)') : ('+[' + (added.slice(0, 8).join(',') || '0') + '] ~[' + (mod.slice(0, 10).join(',') || '0') + '] -[' + (rem.slice(0, 10).join(',') || '0') + ']');
    const statusTag = urgent.length ? ('FAIL(' + urgent.length + '_URGENT)') : 'ALL_GREEN';
    const hasKey = Boolean((window.HansIdeAutopilot && window.HansIdeAutopilot.getConfig && window.HansIdeAutopilot.getConfig().apiKey) || (localStorage.getItem('rs_hans_api_key_v1') || '').trim());

    const lines = [
      '[RS RECEIPT v2] STATUS:' + statusTag + ' (EXT_IDE)',
      'FILES(' + idx.loadedFiles.length + '): ' + coreParts.join('|'),
      'DIFF: ' + diffStr + ' | PATCH:' + String(core.state.lastPatchAudit || 'NONE').slice(0, 105),
      'INV: FNS=' + totalFns + '(' + (fnBreakdown || 'empty') + ') | SYNTAX=' + Math.max(0, idx.loadedFiles.length - syntaxErrors.length) + '/' + idx.loadedFiles.length + '_OK | ASSETS=' + assetStr,
      'CATS: ' + ((tele && tele.catCompact) ? ('OK(' + tele.catCompact + ')') : 'OK(NO_GAME_TAB)'),
      'SMOKE: ' + ((tele && tele.smokeSummary) || 'NO_GAME_TAB') + ' | ERR=' + errs.length + ' | NAN=' + nanLeaks.length + ' | BRIDGES(Key:' + (hasKey ? 'Y' : 'N') + ',Ext:NATIVE,AGY:' + (core.state.agyOnline ? 'ON' : 'OFF') + ') | ' + healthStr
    ];
    if (urgent.length) lines.push('URGENT: ' + urgent.join(' || '));
    latestReceipt = lines.join('\n');
    try { sessionStorage.setItem('rs_hans_last_receipt_v1', latestReceipt); } catch (e) {}
    if (core.state.agyOnline) core.daemonCall('/receipt', 'POST', { receipt: latestReceipt, status: statusTag }, 900).catch(() => {});
    return latestReceipt;
  }

  async function buildAuditPacket(precomputedRec) {
    const core = window.HansIdeCore;
    await core.ensureFilesLoaded(false);
    const rec = precomputedRec || await buildDiagnosticReceipt();
    const files = core.state.files || {}, idx = buildWorkspaceIndex();
    const knownFns = new Set([
      'if', 'for', 'while', 'switch', 'catch', 'return', 'typeof', 'void', 'delete', 'new',
      'event', 'this', 'window', 'state', 'document', 'console', 'Math', 'Number', 'String', 'Boolean',
      'Array', 'Object', 'Set', 'Map', 'JSON', 'Date', 'Promise', 'RegExp', 'Error', 'URL',
      'parseInt', 'parseFloat', 'isNaN', 'isFinite', 'encodeURIComponent', 'decodeURIComponent',
      'btoa', 'atob', 'alert', 'confirm', 'prompt', 'open', 'close', 'focus', 'blur', 'scrollTo',
      'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame',
      'fetch', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history'
    ]);
    const NON_GAME_RE = /^(?:hans_extension\/|cloudflare_worker\/)|runestone_ide\.html$|\.py$/i;
    for (const [fn, list] of idx.byName.entries()) {
      if (list.some(it => !NON_GAME_RE.test(it.file))) knownFns.add(fn);
    }
    for (const [fname, src] of Object.entries(files)) {
      if (NON_GAME_RE.test(fname)) continue;
      const wm = String(src || '').match(/window\.([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=/g) || [];
      wm.forEach(x => knownFns.add(x.replace(/^window\.|\s*=$/g, '')));
    }
    const deadHandlers = [], dupFns = [];
    for (const [fn, list] of idx.byName.entries()) {
      const sameFile = new Set();
      for (const it of list) {
        if (it.kind === 'function') {
          const key = fn + '@' + it.file;
          if (sameFile.has(it.file) && !dupFns.includes(key)) dupFns.push(key);
          sameFile.add(it.file);
        }
      }
    }
    for (const tf of ['index.html', 'ui_renderer.js', 'wiki_codex.js']) {
      const s = files[tf] || '', re = /\bon(?:click|change|input|submit|contextmenu)\s*=\s*"([^"]+)"/g;
      let m;
      while ((m = re.exec(s)) !== null) {
        const cleanAttr = m[1].replace(/\$\{[^}]*\}/g, '').replace(/'(?:\\.|[^'\\])*'/g, "''");
        const callRe = /(?:^|[^.\w$])(?:window\.)?([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/g;
        let cm;
        while ((cm = callRe.exec(cleanAttr)) !== null) {
          const nm = cm[1];
          if (nm && !knownFns.has(nm) && deadHandlers.length < 25 && !deadHandlers.includes(nm + '@' + tf)) deadHandlers.push(nm + '@' + tf);
        }
      }
    }
    return [
      '[RS AUDIT PACKET v1] ' + new Date().toISOString(), rec, '',
      'TPL_HANDLERS: ' + (deadHandlers.length ? ('DEAD[' + deadHandlers.join(', ') + ']') : '0_DEAD'),
      'DUPLICATE_DECLS: ' + (dupFns.length ? dupFns.join(', ') : '0_CLEAN'),
      'TOP_LARGEST_FNS: ' + [...idx.symbols].filter(s => s.kind === 'function').sort((a, b) => (b.len - a.len) || a.name.localeCompare(b.name)).slice(0, 12).map(s => s.name + '@' + s.file + '(' + Math.round(s.len / 1000) + 'k)').join(', ')
    ].join('\n');
  }

  async function buildCleanupPacket(precomputedRec) {
    const core = window.HansIdeCore;
    await core.ensureFilesLoaded(false);
    const rec = precomputedRec || latestReceipt || await buildDiagnosticReceipt();
    const files = core.state.files || {}, idx = buildWorkspaceIndex();
    const banners = [];
    for (const f of idx.loadedFiles) {
      if (!/\.(js|mjs|html|py)$/i.test(f) || /^hans_extension\//i.test(f)) continue;
      const src = String(files[f] || '');
      const markerRe = /\.py$/i.test(f)
        ? /^[ \t]*(?:#|\/\/)[ \t]*(?:<<<OLD|>>>NEW|TODO\b|FIXME\b)/gm
        : /^[ \t]*\/\/[ \t]*(?:<<<OLD|>>>NEW|TODO\b|FIXME\b)/gm;
      const hits = (src.match(markerRe) || []).length;
      if (hits > 0) banners.push(f + ':' + hits);
    }
    return [
      '[RS CLEANUP PACKET v1] ' + new Date().toISOString(), rec, '',
      'DEBT_MARKERS: ' + (banners.length ? banners.join(', ') : '0_CLEAN'),
      'FILE_SIZES: ' + idx.loadedFiles.map(f => f + '(' + Math.round((files[f] || '').length / 1000) + 'k)').join(', ')
    ].join('\n');
  }

  async function buildGameBalanceAudit() {
    const core = window.HansIdeCore;
    await core.ensureFilesLoaded(false);
    const files = core.state.files || {}, idx = buildWorkspaceIndex();
    const catSrc = files['data_catalogs.js'] || '';
    const findings = [], counts = {};
    const specs = [
      ['RACES', 'RACES'], ['GODS', 'GODS'], ['WAYSHRINES', 'WAYSHRINES_DATA'], ['COVENANTS', 'ABYSSAL_COVENANTS_DATA'],
      ['VOCATIONS', 'VOCATIONS_CATALOG'], ['VOC_WEPS', 'VOCATION_WEAPON_CATALOG'], ['SKILLS', 'SKILLS_LIST'],
      ['PRAYERS', 'ALL_PRAYERS_CATALOG'], ['GUILDS', 'GUILDS_DATA'], ['WILD_PETS', 'WILD_EVOLVING_PETS'],
      ['RELICS', 'RELIC_DATABASE'], ['SPECS', 'SPECIAL_STONES'], ['ZONES', 'MONSTER_ZONES'],
      ['MILESTONES', 'MILESTONE_QUESTS_CATALOG'], ['HERBLORE', 'HERBLORE_RECIPES_CATALOG']
    ];
    for (const [label, symName] of specs) {
      const hit = (idx.byName.get(symName) || []).find(e => e.file === 'data_catalogs.js');
      if (!hit) { findings.push('MISSING_CATALOG:' + symName); continue; }
      const rawBody = catSrc.slice(hit.start, hit.end).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
      const body = symName === 'VOCATION_WEAPON_CATALOG' ? rawBody.replace(/stances\s*:\s*\[[\s\S]*?\]/g, '') : rawBody;
      const ids = [...body.matchAll(/\bid\s*:\s*['"]([^'"]+)['"]/g)].map(x => x[1]);
      const seen = new Set(), dups = [];
      for (const id of ids) { if (seen.has(id)) dups.push(id); else seen.add(id); }
      counts[label] = ids.length;
      if (dups.length) findings.push('DUP_IDS(' + label + '):' + dups.slice(0, 6).join(','));
    }
    const capHit = (idx.byName.get('TIER_INFUSION_CAPS') || []).find(e => e.file === 'data_catalogs.js');
    const capBody = capHit ? catSrc.slice(capHit.start, capHit.end).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/[^\n]*/g, '$1') : '';
    const capRows = [...capBody.matchAll(/maxLevel\s*:\s*(\d+)/g)].map((m, i) => [i + 1, Number(m[1])]);
    if (!capRows.length) findings.push('MISSING_CATALOG:TIER_INFUSION_CAPS');
    for (let i = 1; i < capRows.length; i++) {
      if (capRows[i][1] <= capRows[i - 1][1]) findings.push('NON_MONOTONIC_CAP:T' + capRows[i][0]);
    }
    const idxHtml = files['index.html'] || '';
    const ord = ['data_catalogs.js', 'engine_core.js', 'ui_renderer.js', 'wiki_codex.js'].map(f => {
      const m = new RegExp('<script[^>]+src=["\'][^"\']*' + f.replace(/\./g, '\\.'), 'i').exec(idxHtml);
      return m ? m.index : -1;
    });
    const loadOrderOk = ord.every(i => i >= 0) && ord[0] < ord[1] && ord[1] < ord[2];
    if (!loadOrderOk) findings.push('SCRIPT_LOAD_ORDER_DRIFT');
    const expectedPillars = [['SKILLS', 21], ['GODS', 7], ['WAYSHRINES', 9], ['VOCATIONS', 10], ['PRAYERS', 19]];
    for (const [pk, expN] of expectedPillars) {
      if (counts[pk] !== expN) findings.push('PILLAR_COUNT_DRIFT(' + pk + ':' + counts[pk] + '!==' + expN + ')');
    }
    const wikiSrc = files['wiki_codex.js'] || '';
    const wikiSkillsOk = wikiSrc.includes('organizeMasterWikiCodexV3') && wikiSrc.includes('syncPantheonAndSixteenPrincesLoreWiki');
    if (!wikiSkillsOk) findings.push('WIKI_SYNC_MISSING');
    const summary = Object.entries(counts).map(([k, v]) => k + '=' + v).join(', ');
    return [
      '[RS GAME BALANCE & SYSTEMS AUDIT v2] ' + new Date().toISOString(),
      'CATALOG_COUNTS: ' + (summary || 'unparsed'),
      'TIER_INFUSION_CAPS: ' + (capRows.length ? capRows.map(c => 'T' + c[0] + ':' + c[1]).join(' -> ') : 'not_found'),
      'LOAD_ORDER: ' + (loadOrderOk ? 'OK' : 'DRIFT') + ' | WIKI_SYNC: ' + (wikiSkillsOk ? 'OK' : 'MISSING'),
      'BALANCE_FINDINGS: ' + (findings.length ? findings.join(' | ') : '0_ISSUES_CLEAN')
    ].join('\n');
  }

  async function buildFullTestSuite() {
    if (window.HansIdeCore && typeof window.HansIdeCore.ensureFilesLoaded === 'function') {
      await window.HansIdeCore.ensureFilesLoaded(false).catch(() => {});
    }
    const rec = await buildDiagnosticReceipt();
    const [aud, cln, bal, pt] = await Promise.all([
      buildAuditPacket(rec).catch(e => 'TPL_HANDLERS: ERROR(' + String(e && e.message || e) + ')'),
      buildCleanupPacket(rec).catch(e => 'DEBT_MARKERS: ERROR(' + String(e && e.message || e) + ')'),
      buildGameBalanceAudit().catch(e => 'BALANCE_FINDINGS: ERROR(' + String(e && e.message || e) + ')'),
      runLivePlaytest('current qa no_snap').catch(e => ({ ok: false, error: String(e && e.message || e) }))
    ]);
    const sav = buildSaveCompatAudit();
    const dom = buildDomainAudit();
    const eco = buildEconomySimAudit();
    const gates = [
      ['1.Syntax', !/URGENT:.*SYNTAX\[/i.test(rec) && /SYNTAX=[1-9]\d*\/\d+_OK/.test(rec)],
      ['2.Handlers_Dups', /TPL_HANDLERS:\s*0_DEAD/.test(aud) && /DUPLICATE_DECLS:\s*0_CLEAN/.test(aud)],
      ['3.Hygiene', /DEBT_MARKERS:\s*0_CLEAN/.test(cln)],
      ['4.Balance_Wiki', /BALANCE_FINDINGS:\s*0_ISSUES_CLEAN/.test(bal) && /LOAD_ORDER:\s*OK/.test(bal) && /WIKI_SYNC:\s*OK/.test(bal)],
      ['5.Runtime_Err_NaN', /\bERR=0\b/.test(rec) && /\bNAN=0\b/.test(rec)],
      ['6.Interactive_QA', Boolean(pt && pt.ok && /Interactive QA[^\n]*PASS/i.test(pt.formatted || ''))],
      ['7.Save_Domain_Econ', /SAVE_FINDINGS:\s*0_ISSUES_CLEAN/.test(sav) && /DOMAIN_FINDINGS:\s*0_ISSUES_CLEAN/.test(dom) && /ECON_FINDINGS:\s*0_ISSUES_CLEAN/.test(eco)]
    ];
    const perfCmp = (pt && pt.ok) ? await updateAndComparePerfBaselines(pt.formatted) : 'BASELINES: N/A';
    const passN = gates.filter(g => g[1]).length;
    const failDetails = [];
    if (!gates[0][1]) failDetails.push('Syntax: ' + (rec.split('\n').find(l => /URGENT:/i.test(l)) || rec.split('\n').find(l => /SYNTAX=/.test(l)) || 'syntax error'));
    if (!gates[1][1]) failDetails.push('Handlers/Dups: ' + aud.split('\n').filter(l => /TPL_HANDLERS|DUPLICATE_DECLS/.test(l)).join(' | '));
    if (!gates[2][1]) failDetails.push('Hygiene: ' + (cln.split('\n').find(l => /DEBT_MARKERS/.test(l)) || 'debt found'));
    if (!gates[3][1]) failDetails.push('Balance/Wiki: ' + bal.split('\n').filter(l => /BALANCE_FINDINGS|LOAD_ORDER|WIKI_SYNC/.test(l)).join(' | '));
    if (!gates[4][1]) failDetails.push('Runtime: ' + (rec.split('\n').find(l => /SMOKE:|ERR=|NAN=/.test(l)) || 'runtime err'));
    if (!gates[5][1]) failDetails.push('QA: ' + ((pt && pt.formatted && pt.formatted.split('\n').find(l => /Interactive QA/i.test(l))) || (pt && pt.error) || 'qa_failed'));
    if (!gates[6][1]) {
      if (!/SAVE_FINDINGS:\s*0_ISSUES_CLEAN/.test(sav)) failDetails.push(sav.split('\n').find(l => /SAVE_FINDINGS/.test(l)) || 'SAVE_FAIL');
      if (!/DOMAIN_FINDINGS:\s*0_ISSUES_CLEAN/.test(dom)) failDetails.push(dom.split('\n').find(l => /DOMAIN_FINDINGS/.test(l)) || 'DOMAIN_FAIL');
      if (!/ECON_FINDINGS:\s*0_ISSUES_CLEAN/.test(eco)) failDetails.push(eco.split('\n').find(l => /ECON_FINDINGS/.test(l)) || 'ECON_FAIL');
    }
    return [
      '[RS FULL REGRESSION SUITE v1] SCORE: ' + passN + '/' + gates.length + (passN === gates.length ? ' ALL_PASS' : ' NEEDS_ATTENTION'),
      'GATES: ' + gates.map(g => g[0] + '=' + (g[1] ? 'PASS' : 'FAIL')).join(' | '),
      failDetails.length ? ('FAIL_DETAILS: ' + failDetails.join(' || ')) : '',
      perfCmp,
      bal,
      (pt && pt.ok) ? pt.formatted : '[QA UNAVAILABLE]'
    ].filter(Boolean).join('\n');
  }

  async function loadPerfBaselines() {
    try {
      const r = await chrome.storage.local.get('rs_hans_perf_baselines_v1');
      return (r && r.rs_hans_perf_baselines_v1 && typeof r.rs_hans_perf_baselines_v1 === 'object') ? r.rs_hans_perf_baselines_v1 : {};
    } catch (e) { return {}; }
  }

  async function updateAndComparePerfBaselines(formattedReport) {
    const txt = String(formattedReport || '');
    const re = /- Zone \[([a-z0-9_]+)\s*\([^)]+\)[^\]]*\]:\s*FPS=(?:([\d.]+)\s*\(avg\s*([\d.]+)ms,\s*p95\s*([\d.]+)ms[^)]*\)|BG)\s*\|\s*WebGL=(\d+)\s*calls,\s*(\d+)\s*tris/gi;
    const base = await loadPerfBaselines();
    const isQaSweep = /Interactive QA\b/i.test(txt);
    const notes = [];
    let m, dirty = false;
    while ((m = re.exec(txt)) !== null) {
      const zone = m[1], isBgFps = !m[2], skipFps = isQaSweep || isBgFps;
      const fps = isBgFps ? 0 : Number(m[2]), avgMs = isBgFps ? 0 : Number(m[3]), p95Ms = isBgFps ? 0 : Number(m[4]), dc = Number(m[5]), tri = Number(m[6]);
      const prev = base[zone];
      if (!prev) {
        if (!skipFps) {
          base[zone] = { fps, avgMs, p95Ms, dc, tri, ts: new Date().toISOString().slice(0, 16) };
          dirty = true;
          notes.push(zone + ':NEW_BASE(' + fps + 'fps,DC=' + dc + ')');
        } else if (dc > 0) {
          base[zone] = { fps: 0, avgMs: 0, p95Ms: 0, dc, tri, qaOnly: true, ts: new Date().toISOString().slice(0, 16) };
          dirty = true;
          notes.push(zone + ':NEW_QA_BASE(DC=' + dc + ',TRI=' + tri + ')');
        } else {
          notes.push(zone + ':QA_OK(DC=' + dc + ')');
        }
      } else if (prev.qaOnly && !skipFps) {
        base[zone] = { fps, avgMs, p95Ms, dc, tri, ts: new Date().toISOString().slice(0, 16) };
        dirty = true;
        notes.push(zone + ':NEW_BASE(' + fps + 'fps,DC=' + dc + ')');
      } else {
        const dcSpike = prev.dc > 0 && dc > Math.ceil(prev.dc * 1.25);
        const triSpike = prev.tri > 0 && tri > Math.ceil(prev.tri * 1.30);
        const fpsDrop = !skipFps && !prev.qaOnly && prev.fps >= 12 && fps < +(prev.fps * 0.65).toFixed(1);
        const improved = !skipFps && !prev.qaOnly && fps > +(prev.fps * 1.15).toFixed(1) && dc <= prev.dc && (!prev.tri || tri <= Math.ceil(prev.tri * 1.05));
        if (improved) {
          base[zone] = { fps, avgMs, p95Ms, dc, tri, ts: new Date().toISOString().slice(0, 16) };
          dirty = true;
          notes.push(zone + ':IMPROVED(' + prev.fps + '->' + fps + 'fps)');
        } else if (dcSpike || triSpike || fpsDrop) {
          const fpsPart = (skipFps || prev.qaOnly) ? '' : ('fps ' + fps + ' vs ' + prev.fps + ', ');
          notes.push(zone + ':PERF_WARN(' + fpsPart + 'DC ' + dc + ' vs ' + prev.dc + (triSpike ? ', TRI ' + tri + ' vs ' + prev.tri : '') + ')');
        } else {
          notes.push(zone + (skipFps ? ':QA_OK(DC=' + dc + ')' : ':OK(' + fps + 'fps/DC=' + dc + ')'));
        }
      }
    }
    if (dirty) { try { await chrome.storage.local.set({ rs_hans_perf_baselines_v1: base }); } catch (e) {} }
    return 'PERF_BASELINES: ' + (notes.length ? notes.join(' | ') : 'NO_ZONE_PARSED');
  }

  async function formatPerfBaselines() {
    const base = await loadPerfBaselines();
    const entries = Object.entries(base).sort((a, b) => a[0].localeCompare(b[0]));
    if (!entries.length) return '📊 No zone perf baselines recorded yet. Run /perf-tour to record.';
    return '📊 HANS ZONE PERF BASELINES (' + entries.length + '):\n' + entries.map(([z, b]) => b.qaOnly
      ? ('- ' + z + ': QA-only DC=' + b.dc + ', TRI=' + b.tri + ' (run /perf-tour for FPS) [' + (b.ts || '') + ']')
      : ('- ' + z + ': ' + b.fps + ' FPS (avg ' + b.avgMs + 'ms, p95 ' + b.p95Ms + 'ms) | DC=' + b.dc + ', TRI=' + b.tri + ' [' + (b.ts || '') + ']')
    ).join('\n');
  }

  function buildDomainAudit() {
    const core = window.HansIdeCore;
    const files = core.state.files || {};
    const issues = [];
    const uiSrc = (files['ui_renderer.js'] || '') + '\n' + (files['index.html'] || '');
    const hatchHits = (uiSrc.match(/repeating-linear-gradient/gi) || []).length;
    if (hatchHits > 0) issues.push('UI_HATCH_VIOLATION:' + hatchHits);
    const w25dFiles = Object.keys(files).filter(f => /^world_25d\/.*\.js$/i.test(f));
    let dprOverrides = 0, shadowOn = 0;
    for (const f of w25dFiles) {
      const s = files[f] || '';
      dprOverrides += (s.match(/setPixelRatio\s*\(\s*window\.devicePixelRatio/g) || []).length;
      shadowOn += (s.match(/shadowMap\.enabled\s*=\s*true/g) || []).length;
    }
    if (dprOverrides > 0) issues.push('WEBGL_RAW_DPR:' + dprOverrides);
    if (shadowOn > 0) issues.push('WEBGL_SHADOWS_ON:' + shadowOn);
    const rigSrc = files['world_25d/world_25d_rig.js'] || '';
    if (rigSrc && (!/\bfunction\s+buildHeroRig\b/.test(rigSrc) || !/\bfunction\s+updateHeroFrame\b/.test(rigSrc) || !/\bfunction\s+initRig\b/.test(rigSrc))) {
      issues.push('RIG_CORE_FNS_MISSING');
    }
    const relaySrc = files['cloudflare_worker/worker.mjs'] || '';
    const hasRelay = Boolean(relaySrc);
    const hasRelayDo = !hasRelay || /export\s+class\s+RoomSimulatorDO\b/.test(relaySrc);
    if (!hasRelayDo) issues.push('RELAY_DO_MISSING');
    const wranglerSrc = files['cloudflare_worker/wrangler.json'] || '';
    let wranglerOk = true;
    if (wranglerSrc) {
      try { JSON.parse(wranglerSrc); } catch (e) { wranglerOk = false; issues.push('WRANGLER_JSON_INVALID'); }
    }
    const botFiles = Object.keys(files).filter(f => /^discord_bot\/.*\.py$/i.test(f)).length;
    if (botFiles > 0 && botFiles < 6) issues.push('DISCORD_BOT_MODULES_INCOMPLETE:' + botFiles);
    const apSrc = files['hans_extension/ide_autopilot.js'] || '';
    const indepOff = !apSrc || /isIndependentMode\s*:\s*\(\s*\)\s*=>\s*false/.test(apSrc);
    const noAutoTabSpawn = !(apSrc && /\bchrome\.tabs\.create\s*\(/.test(apSrc));
    if (apSrc && !indepOff) issues.push('HANS_INDEPENDENT_MODE_ENABLED');
    if (!noAutoTabSpawn) issues.push('HANS_AUTO_TAB_SPAWN');
    const manSrc = files['hans_extension/manifest.json'] || '';
    let manOk = true;
    if (manSrc) {
      try { const mj = JSON.parse(manSrc); if (!mj || mj.manifest_version !== 3) manOk = false; } catch (e) { manOk = false; }
      if (!manOk) issues.push('EXT_MANIFEST_INVALID');
    }
    const agySrc = files['hans_agy_daemon.py'] || '';
    const agyCode = agySrc.replace(/^[ \t]*#.*$/gm, '');
    const watcherBlock = (agyCode.match(/(?:^|\r?\n)def\s+start_self_reload_watcher\b[\s\S]*?(?=\r?\n(?:def|class)\s+|$)/) || [''])[0];
    const hasOsExit = Boolean(agyCode && /\bos\._exit\s*\(/.test(agyCode));
    const hasWatcherExecv = Boolean(watcherBlock && /\bos\.execv\s*\(/.test(watcherBlock));
    const agySafe = !hasOsExit && !hasWatcherExecv;
    if (hasOsExit) issues.push('DAEMON_OS_EXIT_FORBIDDEN');
    if (hasWatcherExecv) issues.push('DAEMON_THREAD_EXECV_FORBIDDEN');
    const relayStatus = !hasRelay ? 'MISSING' : ((hasRelayDo && wranglerOk) ? 'OK' : 'WARN');
    const extGuardOk = manOk && agySafe && noAutoTabSpawn;
    return [
      '[RS MULTI-DOMAIN ARCHITECTURE AUDIT v1] ' + new Date().toISOString(),
      'DOMAINS: 25D_FILES=' + w25dFiles.length + ' | UI_HATCH=' + hatchHits + ' | WEBGL_RAW_DPR=' + dprOverrides + ' | SHADOWS=' + shadowOn + ' | RELAY=' + relayStatus + ' | DISCORD_BOT_PY=' + botFiles + ' | HANS_INDEP=' + (indepOff ? 'OFF' : 'WARN') + ' | EXT_GUARD=' + (extGuardOk ? 'OK' : 'WARN'),
      'DOMAIN_FINDINGS: ' + (issues.length ? issues.join(' | ') : '0_ISSUES_CLEAN')
    ].join('\n');
  }

  function buildSaveCompatAudit() {
    const core = window.HansIdeCore;
    const files = core.state.files || {};
    const eng = files['engine_core.js'] || '', cat = files['data_catalogs.js'] || '', ui = files['ui_renderer.js'] || '';
    const allCore = cat + '\n' + eng;
    const issues = [];
    if (!eng.includes('runestone_save_v2')) issues.push('MISSING_SAVE_KEY:runestone_save_v2');
    for (const id of ['ranged', 'aeonia', 'corsair', 'malkin', 'mutationState', 'styleLoadouts']) {
      if (!allCore.includes(id)) issues.push('MISSING_SACRED_ID:' + id);
    }
    const idxSav = buildWorkspaceIndex();
    const skillsFn = (idxSav.byName.get('renderSkillsTab') || []).find(e => e.file === 'ui_renderer.js');
    if (skillsFn && /subTab\s*===?\s*['"]rites['"]|setSkillsSubTab\s*\(\s*['"]rites['"]/i.test(ui.slice(skillsFn.start, skillsFn.end))) {
      issues.push('FORBIDDEN_SKILLS_RITES_SUBTAB');
    }
    const activeTabFn = (idxSav.byName.get('renderActiveTab') || []).find(e => e.file === 'ui_renderer.js');
    if (activeTabFn && /skills['":,\s][^\n]{0,120}Crucible Rites/i.test(ui.slice(activeTabFn.start, activeTabFn.end))) {
      issues.push('FORBIDDEN_SKILLS_RITES_TOOLTIP');
    }
    const saveFn = (idxSav.byName.get('saveGameStateToStorage') || []).find(e => e.file === 'engine_core.js');
    const loadFn = (idxSav.byName.get('loadGameStateFromStorage') || []).find(e => e.file === 'engine_core.js');
    if (saveFn && loadFn) {
      const saveBody = eng.slice(saveFn.start, saveFn.end);
      const loadBody = eng.slice(loadFn.start, loadFn.end);
      for (const fld of ['geCofferGold', 'useFishSpiceWhenCooking']) {
        if (!saveBody.includes(fld) || !loadBody.includes(fld)) issues.push('MISSING_SAVE_ROUNDTRIP:' + fld);
      }
      if (!/potionTimers[\s\S]{0,400}activeSec/.test(loadBody)) issues.push('POTION_TIMERS_OBJECT_WIPE_RISK');
    } else {
      issues.push('MISSING_SAVE_OR_LOAD_FN');
    }
    return [
      '[RS SAVE-COMPAT & CORE LAWS AUDIT v1] ' + new Date().toISOString(),
      'SAVE_KEY: ' + (eng.includes('runestone_save_v2') ? 'runestone_save_v2' : 'MISSING') + ' | SACRED_IDS: 6_CHECKED | ROUNDTRIP_FIELDS: 3_CHECKED',
      'SAVE_FINDINGS: ' + (issues.length ? issues.join(' | ') : '0_ISSUES_CLEAN')
    ].join('\n');
  }

  function buildEconomySimAudit() {
    const files = window.HansIdeCore.state.files || {};
    const cat = files['data_catalogs.js'] || '', eng = files['engine_core.js'] || '';
    const findings = [];
    const xpAt = (lvl) => {
      let pts = 0;
      for (let i = 1; i < lvl; i++) pts += Math.floor(i + 300 * Math.pow(2, i / 7));
      return Math.floor(pts / 4);
    };
    const checkpoints = [1, 25, 50, 75, 99].map(l => 'L' + l + '=' + xpAt(l).toLocaleString());
    const xp99 = xpAt(99);
    if (xp99 < 13000000 || xp99 > 13100000) findings.push('XP99_DRIFT:' + xp99);
    const idx = buildWorkspaceIndex();
    const capHit = (idx.byName.get('TIER_INFUSION_CAPS') || []).find(e => e.file === 'data_catalogs.js');
    const capBody = capHit ? cat.slice(capHit.start, capHit.end).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/[^\n]*/g, '$1') : '';
    let capsOk = false, capStr = 'MISSING';
    const nums = [...capBody.matchAll(/maxLevel\s*:\s*(\d+)/g)].map((m, i) => [i + 1, Number(m[1])]);
    if (nums.length >= 7) {
      capsOk = nums.every((p, i) => i === 0 || p[1] > nums[i - 1][1]) && nums[nums.length - 1][1] <= 99;
      capStr = nums.map(p => 'T' + p[0] + ':' + p[1]).join('->');
    }
    if (!capsOk) findings.push('TIER_CAPS_NON_MONOTONIC_OR_MISSING');
    const hasCraftRate = /0\.28/.test(eng), hasSlayerRate = /0\.34/.test(eng);
    const hasPost99 = /0\.25|1\.25/.test(eng), hasOneGpIp = /1\s*GP\s*=\s*1\s*IP|gpCost|infuseCost/i.test(eng + cat);
    const hasInfusionPacing = /function\s+applyLongHaulTierInfusionPacing\b/.test(cat + '\n' + eng);
    const hasArtisanGate = /_allowWeaponArtisanXp/.test(eng);
    if (!hasCraftRate) findings.push('MISSING_CRAFT_0_28X_RATE');
    if (!hasSlayerRate) findings.push('MISSING_SLAYER_0_34X_RATE');
    if (!hasPost99) findings.push('MISSING_POST_99_SCALING');
    if (!hasOneGpIp) findings.push('MISSING_1GP_1IP_CONTRACT');
    if (!hasInfusionPacing) findings.push('MISSING_LONG_HAUL_INFUSION_PACING');
    if (!hasArtisanGate) findings.push('MISSING_WEAPON_ARTISAN_XP_GATE');
    const floorMax = (cat.match(/floor\s*:\s*99\b/i) || eng.match(/\b99\b/)) ? 99 : 0;
    if (floorMax !== 99) findings.push('FLOOR_CAP_CHECK_FAILED');
    return [
      '[RS ECONOMY & PROGRESSION CURVE SIM v1] ' + new Date().toISOString(),
      'OSRS_XP_CURVE: ' + checkpoints.join(' | ') + ' (Post-99 25%: ' + (hasPost99 ? 'OK' : 'WARN') + ')',
      'TIER_CAPS: ' + capStr + ' | GP_IP_CONTRACT: ' + (hasOneGpIp ? 'OK' : 'WARN') + ' | RATES(Craft0.28:' + (hasCraftRate ? 'OK' : 'MISS') + ',Slayer0.34:' + (hasSlayerRate ? 'OK' : 'MISS') + ') | CONTRACTS(Pacing:' + (hasInfusionPacing ? 'OK' : 'MISS') + ',ArtisanGate:' + (hasArtisanGate ? 'OK' : 'MISS') + ')',
      'ECON_FINDINGS: ' + (findings.length ? findings.join(' ; ') : '0_ISSUES_CLEAN')
    ].join('\n');
  }

  function analyzePatchImpact(patchText) {
    const txt = String(patchText || '').replace(/\u00a0/g, ' ').replace(/[\u200b\ufeff]/g, '');
    const normPath = (p) => String(p || '').trim().replace(/^[./\\]+/, '').replace(/\\/g, '/');
    const targetFileSet = new Set();
    for (const m of txt.matchAll(/\/\/[ \t]*@(?:file|patch-block|raw-file):[ \t]*([^\s]+)/gi)) {
      const p = normPath(m[1]);
      if (p) targetFileSet.add(p);
    }
    const fnSet = new Set([
      ...[...txt.matchAll(/\bfunction\s*\*?\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/g)].map(m => m[1]),
      ...[...txt.matchAll(/\bdef\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g)].map(m => m[1]),
      ...[...txt.matchAll(/\bclass\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\b/g)].map(m => m[1])
    ]);
    for (const m of txt.matchAll(/\/\/[ \t]*@remove:[ \t]*([^\r\n]+)/gi)) {
      for (const tok of m[1].split(/[,;\s]+/).map(s => s.trim()).filter(Boolean)) {
        const atIdx = tok.indexOf('@');
        if (atIdx > 0) {
          const rmName = tok.slice(0, atIdx).trim();
          const rmFile = normPath(tok.slice(atIdx + 1));
          if (rmName) fnSet.add(rmName);
          if (rmFile) targetFileSet.add(rmFile);
        } else if (tok) {
          fnSet.add(tok);
        }
      }
    }
    const targetFiles = [...targetFileSet];
    const idx = buildWorkspaceIndex();
    const files = window.HansIdeCore.state.files || {};
    const pbRe = /\/\/[ \t]*@patch-block:[ \t]*([^\s]+)[ \t]*\r?\n[ \t]*\/\/[ \t]*<<<OLD[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*\/\/[ \t]*===[ \t]*(?=\r?\n|$)/gi;
    let pm;
    while ((pm = pbRe.exec(txt)) !== null) {
      const f = normPath(pm[1]), oldChunk = pm[2], src = files[f] || '';
      if (!src || !oldChunk) continue;
      let pos = src.indexOf(oldChunk);
      if (pos < 0) {
        const normSrc = src.replace(/\r\n/g, '\n');
        const normOld = oldChunk.replace(/\r\n/g, '\n');
        const npos = normSrc.indexOf(normOld);
        if (npos >= 0) {
          let ri = 0, ni = 0;
          while (ri < src.length && ni < npos) {
            if (src[ri] === '\r' && src[ri + 1] === '\n') ri++;
            ri++;
            ni++;
          }
          pos = ri;
        }
      }
      if (pos < 0) continue;
      const oldEnd = pos + oldChunk.length;
      const syms = ((idx.byFile && idx.byFile.get(f)) || []).filter(s => s.kind === 'function' || s.kind === 'method' || s.kind === 'class');
      const owner = syms
        .filter(s => pos >= s.start && pos <= s.end)
        .sort((a, b) => a.len - b.len)[0];
      if (owner && owner.name) {
        fnSet.add(owner.name);
      } else {
        for (const s of syms) {
          if (s.name && pos < s.end && oldEnd > s.start) fnSet.add(s.name);
        }
      }
    }
    const touchedFns = [...fnSet];
    const callers = {};
    for (const fn of touchedFns.slice(0, 8)) {
      const fnRe = new RegExp('\\b' + fn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b');
      const refs = [];
      for (const f of idx.loadedFiles) {
        if (!targetFiles.includes(f) && fnRe.test(files[f] || '')) refs.push(f);
      }
      if (refs.length) callers[fn] = refs.slice(0, 5);
    }
    const gates = ['Syntax', 'Smoke'];
    if (targetFiles.some(f => /data_catalogs|engine_core|wiki_codex/i.test(f))) gates.push('Balance', 'Save_Laws', 'Econ_Sim');
    if (targetFiles.some(f => /ui_renderer|world_25d|index\.html/i.test(f))) gates.push('Domain_Audit', 'Interactive_QA');
    if (targetFiles.some(f => (/^(?:discord_bot|cloudflare_worker|hans_extension)\/|hans_agy_daemon\.py$/i.test(f))) && !gates.includes('Domain_Audit')) gates.push('Domain_Audit');
    if (targetFiles.some(f => (/^hans_extension\//i.test(f)))) gates.push('Ext_Reload_Guard');
    const hardReloadRisk = targetFiles.some(f => /^hans_extension\/(?:background\.js|manifest\.json)$/i.test(f));
    const panelReloadRisk = targetFiles.some(f => /^hans_extension\/(?:sidepanel\.js|sidepanel\.html)$/i.test(f));
    return { targetFiles, touchedFns, callers, requiredGates: gates, hardReloadRisk, panelReloadRisk };
  }

  async function verifyStaticWorkspaceGates(opts) {
    const o = opts || {};
    const core = window.HansIdeCore;
    const files = (core && core.state && core.state.files) || {};
    const changed = (Array.isArray(o.changedPaths) ? o.changedPaths : []).map(p => String(p || '').replace(/\\/g, '/'));
    const hasExt = changed.some(f => /^hans_extension\//i.test(f));
    const reasons = [];
    if (hasExt) {
      const st = runHansSelfTest();
      if (!st.ok) return { ok: false, stage: 'selftest', reason: st.summary, report: st.report };
    }
    for (const fp of changed) {
      const s = String(files[fp] || '');
      if (/^[ \t]*\/\/[ \t]*(?:<<<OLD|>>>NEW)[ \t]*$/m.test(s)) {
        reasons.push('STRAY_PATCH_MARKER[' + fp + ']');
      }
    }
    const idx = buildWorkspaceIndex();
    const extFnsByFile = new Map();
    for (const s of idx.symbols) {
      if (s.kind !== 'function' || !changed.includes(s.file) || !/^hans_extension\/.*\.js$/i.test(s.file)) continue;
      const bag = extFnsByFile.get(s.file) || new Set();
      if (bag.has(s.name)) reasons.push('EXT_DUPLICATE_DECLS[' + s.file + ':' + s.name + ']');
      bag.add(s.name);
      extFnsByFile.set(s.file, bag);
    }
    const postFns = new Set(idx.symbols.filter(s => s.kind === 'function').map(s => s.name + '@' + s.file));
    if (o.preFns instanceof Set) {
      const allowRm = o.allowRm instanceof Set ? o.allowRm : new Set();
      const allRemoved = [...o.preFns].filter(k => !postFns.has(k));
      const unauthLost = o.allowAnyRm ? [] : allRemoved.filter(k => !allowRm.has(k.split('@')[0]));
      if (unauthLost.length) reasons.push('REMOVED_FNS[' + unauthLost.slice(0, 6).join(',') + ']');
      const checkedOrphans = new Set();
      for (const rk of allRemoved) {
        const [fnName, srcFile] = rk.split('@');
        if (!fnName || fnName.length < 4 || /\.py$/i.test(srcFile || '') || checkedOrphans.has(fnName)) continue;
        checkedOrphans.add(fnName);
        if ((idx.byName.get(fnName) || []).some(e => e.kind === 'function')) continue;
        const callRe = new RegExp('(?:^|[^.\\w$])' + fnName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\(');
        for (const lf of idx.loadedFiles) {
          if (!/\.(js|mjs|html)$/i.test(lf)) continue;
          if (/^hans_extension\//i.test(lf) !== /^hans_extension\//i.test(srcFile || '')) continue;
          if ((srcFile === 'runestone_ide.html') !== (lf === 'runestone_ide.html')) continue;
          const stripped = String(files[lf] || '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
          if (callRe.test(stripped)) {
            reasons.push('ORPHAN_CALLERS_OF_REMOVED_FN[' + fnName + '->' + shortAlias(lf) + ']');
            break;
          }
        }
      }
    }
    const gameTouched = changed.some(f => !/^(?:hans_extension\/|hans_agy_daemon\.py$|runestone_ide\.html$|discord_bot\/|cloudflare_worker\/)/i.test(f));
    const [aud, cln, bal] = await Promise.all([
      gameTouched ? buildAuditPacket('SKIP_REC') : Promise.resolve(''),
      buildCleanupPacket('SKIP_REC'),
      gameTouched ? buildGameBalanceAudit() : Promise.resolve('')
    ]);
    if (aud) {
      if (!/TPL_HANDLERS:\s*0_DEAD/.test(aud)) reasons.push(aud.match(/TPL_HANDLERS:[^\n]+/)?.[0] || 'DEAD_TPL_HANDLERS');
      if (!/DUPLICATE_DECLS:\s*0_CLEAN/.test(aud)) reasons.push(aud.match(/DUPLICATE_DECLS:[^\n]+/)?.[0] || 'DUPLICATE_DECLS');
    }
    if (cln && !/DEBT_MARKERS:\s*0_CLEAN/.test(cln)) {
      reasons.push(cln.match(/DEBT_MARKERS:[^\n]+/)?.[0] || 'DEBT_MARKERS');
    }
    if (bal) {
      if (!/BALANCE_FINDINGS:\s*0_ISSUES_CLEAN/.test(bal)) reasons.push(bal.match(/BALANCE_FINDINGS:[^\n]+/)?.[0] || 'BALANCE_FAIL');
      if (!/LOAD_ORDER:\s*OK/.test(bal)) reasons.push('SCRIPT_LOAD_ORDER_DRIFT');
      if (!/WIKI_SYNC:\s*OK/.test(bal)) reasons.push('WIKI_SYNC_MISSING');
    }
    const dom = buildDomainAudit();
    if (dom && !/DOMAIN_FINDINGS:\s*0_ISSUES_CLEAN/.test(dom)) {
      reasons.push(dom.match(/DOMAIN_FINDINGS:[^\n]+/)?.[0] || 'DOMAIN_FAIL');
    }
    if (gameTouched) {
      const sav = buildSaveCompatAudit();
      if (sav && !/SAVE_FINDINGS:\s*0_ISSUES_CLEAN/.test(sav)) reasons.push(sav.match(/SAVE_FINDINGS:[^\n]+/)?.[0] || 'SAVE_FAIL');
      if (changed.some(f => /^(?:data_catalogs|engine_core)\.js$/i.test(f))) {
        const eco = buildEconomySimAudit();
        if (eco && !/ECON_FINDINGS:\s*0_ISSUES_CLEAN/.test(eco)) reasons.push(eco.match(/ECON_FINDINGS:[^\n]+/)?.[0] || 'ECON_FAIL');
      }
    }
    return reasons.length ? { ok: false, stage: 'static_gates', reason: reasons.join(' | '), reasons } : { ok: true };
  }

  function runHansSelfTest() {
    const f = (window.HansIdeCore && window.HansIdeCore.state && window.HansIdeCore.state.files) || {};
    const bg = String(f['hans_extension/background.js'] || '');
    const cb = String(f['hans_extension/content_bridge.js'] || '');
    const ap = String(f['hans_extension/ide_autopilot.js'] || '');
    const co = String(f['hans_extension/ide_core.js'] || '');
    const dg = String(f['hans_extension/ide_diagnostics.js'] || '');
    const mf = String(f['hans_extension/manifest.json'] || '');
    const ag = String(f['hans_agy_daemon.py'] || '');
    const sendHits = (bg.match(/type\s*:\s*['"]HANS_CHAT_SEND_MESSAGE['"]/g) || []).length;
    const atRunestoneKickoffs = (ap.match(/['"]@runestone\s+(?:Hey\b|Fresh\s+chat\s+handoff\b)/g) || []).length;
    const atRunestoneReplies = (ap.match(/['"]@runestone\s+(?!Hey\b|Fresh\s+chat\s+handoff\b)/g) || []).length;
    const checks = [
      { name: 'SingleDispatchLock', ok: sendHits === 1 && /_bgSendInFlight/.test(bg) && /rs_hans_bg_send_lock_v1/.test(bg), detail: 'HANS_CHAT_SEND_MESSAGE=' + sendHits },
      { name: 'BridgeTurnFooterAndSendLock', ok: /ds\.hansLastAnySendAt/.test(cb) && /isAwaitingGeminiReply/.test(cb) && /hasTurnFooter/.test(cb) && /isVisibleNode/.test(cb) && /closest\(['"]pre,\s*code-block['"]\)/.test(cb), detail: 'turn-footer+pre-guard+send-lock' },
      { name: 'ZeroAtChipCollisions', ok: /startGeminiDevSession/.test(ap) && atRunestoneKickoffs >= 3 && atRunestoneReplies === 0, detail: 'kickoffs=' + atRunestoneKickoffs + ',badReplies=' + atRunestoneReplies },
      { name: 'FreezeAndReadGuards', ok: /isHansProtectedPath/.test(co) && /blockedByFreeze/.test(co) && /sessionReadFiles/.test(co) && /Unread-File Guard/.test(ap), detail: 'freeze+unread-guards-present' },
      { name: 'CircuitBreakerAndAlreadyApplied', ok: /circuitBreakerCount\s*>=\s*3/.test(ap) && /alreadyApplied:\s*true/.test(co), detail: '3-strike-breaker+already-applied' },
      { name: 'EventDrivenDomAwareness', ok: /MutationObserver/.test(cb) && /HANS_CHAT_DOM_MUTATION/.test(cb) && /HANS_CHAT_DOM_MUTATION/.test(ap) && !/setInterval\(\s*tryAutoApproveRunestoneSkill/.test(cb) && !/function\s+recoverStalledGemini/.test(ap), detail: 'mutation-observer+zero-polling-timers' },
      { name: 'ManifestSingleBridge', ok: (mf.match(/content_bridge\.js/g) || []).length === 1, detail: 'content_bridge_entries=' + (mf.match(/content_bridge\.js/g) || []).length },
      { name: 'CoreAndDiagLiveExports', ok: Boolean(window.HansIdeCore && typeof window.HansIdeCore.recordHealth === 'function') && typeof readFileLines === 'function' && /\brecordHealth\b/.test(co) && /\breadFileLines\b/.test(dg), detail: 'recordHealth+readFileLines-exported' },
      { name: 'PythonPreWriteSyntaxGuard', ok: /\/validate_py/.test(co) && (!ag || (/\/validate_py/.test(ag) && /compile\(content,\s*norm_rel,\s*["']exec["']\)/.test(ag))), detail: 'py-compile-prewrite-active' },
      { name: 'UnifiedStaticAndOrphanGuards', ok: /verifyStaticWorkspaceGates/.test(dg) && /ORPHAN_CALLERS_OF_REMOVED_FN/.test(dg) && /waitForLiveGameReady/.test(dg), detail: '7gate+orphan-caller+live-ready' },
      { name: 'DaemonCallSignatureSafety', ok: !/\.daemonCall\(\s*['"](?:GET|POST)['"]\s*,/.test(ap + '\n' + co + '\n' + dg), detail: 'endpoint-first-signature' },
      { name: 'CompoundingCausalKnowledge', ok: /pendingFailures/.test(ap) && /getFileKnowledgeAdvisory/.test(ap) && /extractAndSaveActivePlan/.test(ap) && /daemonCall\(\s*['"]\/knowledge['"]/.test(ap), detail: 'causal-rules+plan-ledger+disk-sync' },
      { name: 'AllPathsUnified7GateAndQa', ok: (ap.match(/await\s+runUnifiedPostApplyVerification\(/g) || []).length === 3 && /current qa no_snap/.test(ap) && /GAME_TAB_CRASH_OR_HANG/.test(ap), detail: '3-paths-unified-7gate+qa+crash-guard' },
      { name: 'ZeroInnerTextReflowInBridge', ok: !/lastUserEl\.innerText|box\.innerText/.test(cb) && /FENCE_RE/.test(cb), detail: 'zero-reflow-packet-reads' },
      { name: 'TaskModeRolloverAndVisualStudio', ok: /isTaskModeActive/.test(cb) && /isUiControl/.test(cb) && /isConversationNavItem/.test(cb) && /rotateGeminiToFreshTaskChat/.test(ap) && /evaluateConversationLength/.test(ap) && /critiqueCharacterVisualSheet/.test(ap) && /captureCharacterVisualSheet/.test(dg) && (!ag || /"planState"/.test(ag)), detail: 'task-mode-rollover+sidenav-guard+planState+visual-sheet' },
      { name: 'AdaptiveSituationAndRefreshRecovery', ok: /unansweredUserTail/.test(cb) && /errorBanner/.test(cb) && /inspectGeminiTabVisualHealth/.test(ap) && /diagnoseAndAdaptGeminiSituation/.test(ap) && /inspectAndResumeHydratedTab/.test(ap) && /narrateHansSituation/.test(ap) && /isRotStopped/.test(ap) && /hardReloadingTabId/.test(ap), detail: 'black-screen+refresh+stop-guard+narration' },
      { name: 'VisualPerceptionSurfaceResetAndStepBoundary', ok: /pContrastRatio/.test(ap) && /pDarkRatio/.test(ap) && /executeVerifiedGeminiTabRecovery/.test(ap) && /raceTabOp/.test(ap) && /stepJustCompleted/.test(ap) && /eternal_watchdog_guard/.test(ap) && !/!\s*domAlive\s*&&\s*\(\s*vis\.visualBlack/.test(ap) && /HANS_CHAT_RECOVER_UI_ANOMALY/.test(cb) && /screenAnomaly/.test(cb), detail: '9zone-vision+surface-reset+step-boundary+ui-healer' },
      { name: 'HmrAutoRollbackAndOfflinePyGuard', ok: /onHmrErr/.test(co) && /exportCheck/.test(co) && /PYTHON STRUCTURAL GUARD/.test(co) && /EXT_DUPLICATE_DECLS/.test(dg), detail: 'hmr-rollback+py-offline-guard+ext-dup-check' },
      { name: 'PerpetualSelfAnalysisAndCrossChatContinuity', ok: /analyzeHansOpportunities/.test(ap) && /buildSelfAuditReport/.test(ap) && /verifiedFindings/.test(ap) && /passNumber/.test(ap) && /self_audit/.test(dg) && (!ag || /"verifiedFindings"/.test(ag)), detail: 'self-audit+opportunities+cross-chat-findings+pass-counter' }
    ];
    const passed = checks.filter(c => c.ok).length;
    const failed = checks.filter(c => !c.ok).map(c => c.name + '(' + c.detail + ')');
    const summary = failed.length ? ('FAIL:' + failed.join(', ')) : ('PASS(' + passed + '/' + checks.length + ')');
    const report = '[HANS /SELFTEST ' + summary + ']\n' + checks.map(c => (c.ok ? '✅ ' : '❌ ') + c.name + ' — ' + c.detail).join('\n');
    return { ok: failed.length === 0, passed, total: checks.length, summary, report };
  }

  async function captureCharacterVisualSheet(rawSpec) {
    const specObj = (rawSpec && typeof rawSpec === 'object') ? rawSpec : {};
    const specStr = typeof rawSpec === 'string' ? rawSpec.trim().toLowerCase() : String(specObj.mode || 'hair').toLowerCase();
    const mode = /\b(?:outfit|armor|gear|rig|tier)\b/.test(specStr) || specObj.mode === 'outfit' ? 'outfit' : 'hair';
    const raceM = /\brace\s*:\s*([a-z0-9_]+)/.exec(specStr);
    const genderM = /\bgender\s*:\s*(male|female)/.exec(specStr);
    const hairM = /\b(?:hair|hairstyle)\s*:\s*(\d+)/.exec(specStr);
    const styleM = /\bstyle\s*:\s*(melee|ranged|magic|\d+)/.exec(specStr);
    const opts = {
      mode,
      race: specObj.race || (raceM ? raceM[1] : ''),
      gender: specObj.gender || (genderM ? genderM[1] : ''),
      hairStyle: typeof specObj.hairStyle === 'number' ? specObj.hairStyle : (hairM ? Number(hairM[1]) : (styleM && /^\d+$/.test(styleM[1]) ? Number(styleM[1]) : -1)),
      combatStyle: specObj.combatStyle || (styleM && !/^\d+$/.test(styleM[1]) ? styleM[1] : '')
    };
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) {
      return { ok: false, error: 'Chrome scripting bridge unavailable.' };
    }
    const allTabs = await chrome.tabs.query({}).catch(() => []);
    const isGame = (t) => t && t.id && !/^(?:chrome(?:-extension)?:|devtools:|about:)|gemini\.google\.com|runestone_ide\.html/i.test(String(t.url || '')) && /index\.html|runestone|127\.0\.0\.1|localhost|penguin\.linux\.test|^file:/i.test(String(t.url || '') + ' ' + String(t.title || ''));
    const gameTab = allTabs.find(t => isGame(t) && t.active && !t.discarded) || allTabs.find(t => isGame(t) && !t.discarded) || allTabs.find(isGame);
    if (!gameTab) return { ok: false, noGameTab: true, error: 'No open RuneStone game tab found (open index.html for live visual capture).' };
    const ex = await withTimeout(chrome.scripting.executeScript({
      target: { tabId: gameTab.id },
      world: 'MAIN',
      args: [opts],
      func: (cfg) => {
        const api = window.RS25D, rig = window.RS25D_RIG, hc = window.RS25D_HERO, mp = window.RS25D_MAP, cr = window.RS25D_CREATOR;
        if (!api || !api.isReady() || !api.renderer || !rig || !hc || typeof rig.buildHeroRig !== 'function') {
          return { ok: false, error: 'RS25D / RS25D_RIG not initialized on game tab yet.' };
        }
        const st = window.state || {}, id = st.identity || {};
        const glCnv = api.renderer.domElement;
        if (!glCnv || glCnv.width < 32 || glCnv.height < 32) return { ok: false, error: 'WebGL canvas has zero size.' };
        const bak = {
          origSave: window.saveGameStateToStorage,
          identity: Object.assign({}, id),
          mpVis: mp && mp.group ? mp.group.visible : null,
          entVis: api.entityRoot ? api.entityRoot.visible : null,
          pedVis: cr && cr.pedestal ? cr.pedestal.visible : null,
          heroPos: api.heroGroup ? api.heroGroup.position.clone() : null,
          bgHex: api.scene && api.scene.background && api.scene.background.getHex ? api.scene.background.getHex() : null,
          fogDens: api.scene && api.scene.fog ? api.scene.fog.density : null,
          camPos: api.camera.position.clone(),
          camQuat: api.camera.quaternion.clone(),
          camZoom: api.camera.zoom,
          camFov: api.camera.fov,
          camAspect: api.camera.aspect,
          camOrtho: !api.camera.isPerspectiveCamera ? { l: api.camera.left, r: api.camera.right, t: api.camera.top, b: api.camera.bottom } : null
        };
        if (typeof window.saveGameStateToStorage === 'function') window.saveGameStateToStorage = function () {};
        const W = 960, H = cfg.mode === 'outfit' ? 540 : 520, cols = 4, rows = 2, pw = W / cols, ph = H / rows;
        const sheet = document.createElement('canvas'); sheet.width = W; sheet.height = H;
        const g = sheet.getContext('2d');
        g.fillStyle = '#1b1821'; g.fillRect(0, 0, W, H);
        const useRace = cfg.race || id.race || 'nord';
        const useGender = cfg.gender || id.gender || 'male';
        const rSpec = hc.getRaceSpec(useRace);
        const sc = 1.56 * (rSpec.scale || 1.0);
        let maxBuildMs = 0;
        const panelStats = [];
        try {
          if (mp && mp.group) mp.group.visible = false;
          if (api.entityRoot) api.entityRoot.visible = false;
          if (cr && cr.pedestal) cr.pedestal.visible = false;
          if (api.heroGroup) api.heroGroup.position.set(0, 0, 0);
          if (api.scene && api.scene.background && api.scene.background.setHex) api.scene.background.setHex(0x282430);
          if (api.scene && api.scene.fog) api.scene.fog.density = 0;
          const countTris = (root) => {
            let meshes = 0, tris = 0;
            if (!root) return { meshes: 0, tris: 0 };
            root.traverse((n) => {
              if (!n.isMesh || !n.geometry) return;
              meshes++;
              const idx = n.geometry.index, pos = n.geometry.attributes && n.geometry.attributes.position;
              tris += idx ? Math.round(idx.count / 3) : (pos ? Math.round(pos.count / 3) : 0);
            });
            return { meshes, tris };
          };
          const snapPanel = (ci, ri, label, pRace, pGender, pStyle, pTier, pHair, yaw, lookY, spanH) => {
            if (st.identity) {
              st.identity.race = pRace;
              st.identity.gender = pGender;
              if (typeof pHair === 'number' && pHair >= 0) st.identity.hairStyle = pHair;
            }
            const t0 = performance.now();
            rig.buildHeroRig(pRace, pGender, pStyle, pTier);
            const bMs = +(performance.now() - t0).toFixed(1);
            if (bMs > maxBuildMs) maxBuildMs = bMs;
            const h = rig.hero;
            if (h && h.root) {
              h.root.rotation.set(0, yaw, 0);
              if (h.armR) h.armR.rotation.set(-0.20, 0, 0.06);
              if (h.armL) h.armL.rotation.set(-0.18, 0, -0.06);
            }
            const cAspect = glCnv.width / Math.max(1, glCnv.height);
            if (api.camera.isPerspectiveCamera) {
              api.camera.fov = 24;
              api.camera.aspect = cAspect;
              const dist = (spanH * 0.5) / Math.tan((24 * 0.5 * Math.PI) / 180);
              api.camera.position.set(0, lookY + spanH * 0.08, dist);
            } else {
              api.camera.zoom = 1;
              api.camera.top = spanH * 0.52;
              api.camera.bottom = -spanH * 0.48;
              api.camera.right = (spanH * cAspect) * 0.5;
              api.camera.left = -(spanH * cAspect) * 0.5;
              api.camera.position.set(0, lookY + 0.32, 6.0);
            }
            api.camera.lookAt(0, lookY, 0);
            api.camera.updateProjectionMatrix();
            api.renderer.render(api.scene, api.camera);
            const pAspect = pw / ph;
            let sw = glCnv.width, sh = glCnv.height, sx = 0, sy = 0;
            if (cAspect > pAspect) { sw = Math.round(sh * pAspect); sx = Math.round((glCnv.width - sw) * 0.5); }
            else { sh = Math.round(sw / pAspect); sy = Math.round((glCnv.height - sh) * 0.5); }
            const dx = ci * pw, dy = ri * ph;
            g.drawImage(glCnv, sx, sy, sw, sh, dx, dy, pw, ph);
            g.strokeStyle = '#09070d'; g.lineWidth = 2; g.strokeRect(dx + 1, dy + 1, pw - 2, ph - 2);
            g.fillStyle = 'rgba(12,10,16,0.84)'; g.fillRect(dx + 4, dy + 4, pw - 8, 18);
            g.fillStyle = '#fde047'; g.font = 'bold 10.5px monospace'; g.fillText(label.slice(0, 26), dx + 8, dy + 16);
            const headC = countTris(h && h.head), torsoC = countTris(h && h.torso), totC = countTris(h && h.root);
            let headBox = null;
            if (h && h.head && window.THREE) {
              h.root.updateMatrixWorld(true);
              const b3 = new window.THREE.Box3().setFromObject(h.head);
              headBox = { w: +(b3.max.x - b3.min.x).toFixed(3), h: +(b3.max.y - b3.min.y).toFixed(3), d: +(b3.max.z - b3.min.z).toFixed(3), maxY: +b3.max.y.toFixed(3) };
            }
            panelStats.push({ label, tier: pTier, style: pStyle, hair: st.identity ? st.identity.hairStyle : 0, buildMs: bMs, headMeshes: headC.meshes, headTris: headC.tris, torsoMeshes: torsoC.meshes, torsoTris: torsoC.tris, totalTris: totC.tris, headBox });
          };
          if (cfg.mode === 'hair') {
            const activeH = cfg.hairStyle >= 0 ? cfg.hairStyle : (Number(id.hairStyle || 0) || (useGender === 'female' ? (rSpec.defHairFem || 4) : (rSpec.defHair || 1)));
            const lookY = 0.72 * sc, spanH = 0.86 * sc;
            [[0, 'FRONT 0° H' + activeH], [0.73, '3/4 42° H' + activeH], [1.57, 'SIDE 90° H' + activeH], [Math.PI, 'BACK 180° H' + activeH]].forEach(([yw, lb], idx) => {
              snapPanel(idx, 0, lb, useRace, useGender, 'melee', 0, activeH, yw, lookY, spanH);
            });
            const compStyles = [1, 3, 4, 6, 7, 11].filter(s => s !== activeH).slice(0, 4);
            compStyles.forEach((hs, idx) => {
              snapPanel(idx, 1, '3/4 COMPARE H' + hs, useRace, useGender, 'melee', 0, hs, 0.65, lookY, spanH);
            });
          } else {
            const lookY = 0.56 * sc, spanH = 1.48 * sc;
            if (cfg.combatStyle) {
              for (let ti = 0; ti < 8; ti++) {
                snapPanel(ti % 4, Math.floor(ti / 4), useRace.toUpperCase() + ' ' + cfg.combatStyle.toUpperCase() + (ti === 0 ? ' BASE' : ' T' + ti), useRace, useGender, cfg.combatStyle, ti, -1, 0.34, lookY, spanH);
              }
            } else {
              const grid = [
                ['melee', 0, 'BASE (T0)'], ['melee', 1, 'MELEE T1'], ['melee', 4, 'MELEE T4'], ['melee', 7, 'MELEE T7'],
                ['ranged', 2, 'ARCHERY T2'], ['ranged', 7, 'ARCHERY T7'], ['magic', 2, 'MAGIC T2'], ['magic', 7, 'MAGIC T7']
              ];
              grid.forEach(([stKey, ti, lb], idx) => {
                snapPanel(idx % 4, Math.floor(idx / 4), useRace.toUpperCase() + ' ' + lb, useRace, useGender, stKey, ti, -1, 0.34, lookY, spanH);
              });
            }
          }
          const b64 = sheet.toDataURL('image/jpeg', 0.86).replace(/^data:image\/jpeg;base64,/, '');
          const p0 = panelStats[0] || {};
          const summary = '[HANS CHARACTER VISUAL CONTACT SHEET — mode=' + cfg.mode.toUpperCase() + ' | race=' + useRace + ' (' + useGender + ') | maxBuild=' + maxBuildMs + 'ms' + (maxBuildMs > 60 ? ' ⚠️SLOW_BUILD' : '') + ']\n' +
            '- Panels (' + panelStats.length + '): ' + panelStats.map(p => p.label + '[M=' + (cfg.mode === 'hair' ? p.headMeshes : p.torsoMeshes) + ',Tri=' + p.totalTris + ']').join(' | ') +
            (p0.headBox ? ('\n- Cranial Envelope: W=' + p0.headBox.w + ' H=' + p0.headBox.h + ' D=' + p0.headBox.d + ' topY=' + p0.headBox.maxY) : '');
          return {
            ok: true,
            mode: cfg.mode,
            race: useRace,
            gender: useGender,
            maxBuildMs,
            panels: panelStats,
            formatted: summary,
            image: { name: 'hans_' + cfg.mode + '_sheet_' + useRace + '.jpg', mime: 'image/jpeg', base64: b64 }
          };
        } finally {
          if (bak.origSave) window.saveGameStateToStorage = bak.origSave;
          if (st.identity) Object.assign(st.identity, bak.identity);
          if (mp && mp.group && bak.mpVis !== null) mp.group.visible = bak.mpVis;
          if (api.entityRoot && bak.entVis !== null) api.entityRoot.visible = bak.entVis;
          if (cr && cr.pedestal && bak.pedVis !== null) cr.pedestal.visible = bak.pedVis;
          if (api.heroGroup && bak.heroPos) api.heroGroup.position.copy(bak.heroPos);
          if (api.scene && api.scene.background && bak.bgHex !== null && api.scene.background.setHex) api.scene.background.setHex(bak.bgHex);
          if (api.scene && api.scene.fog && bak.fogDens !== null) api.scene.fog.density = bak.fogDens;
          api.camera.position.copy(bak.camPos);
          api.camera.quaternion.copy(bak.camQuat);
          api.camera.zoom = bak.camZoom;
          if (api.camera.isPerspectiveCamera) { api.camera.fov = bak.camFov; api.camera.aspect = bak.camAspect; }
          else if (bak.camOrtho) { api.camera.left = bak.camOrtho.l; api.camera.right = bak.camOrtho.r; api.camera.top = bak.camOrtho.t; api.camera.bottom = bak.camOrtho.b; }
          api.camera.updateProjectionMatrix();
          rig._lastSig = '';
        }
      }
    }).catch(e => [{ result: { ok: false, error: String(e && e.message || e) } }]), 12000, [{ result: { ok: false, error: 'Visual contact-sheet capture timed out.' } }]);
    return (ex && ex[0] && ex[0].result) || { ok: false, error: 'No visual sheet returned.' };
  }

  async function runBrowserTabAction(specStr) {
    const raw = String(specStr || '').trim();
    if (!raw) return { ok: false, formatted: '[HANS BROWSER ACTION] Empty command.' };
    const m = raw.match(/^(list|open|reload|close|inspect|text|click|check|uncheck|type|select|dns|https)\b(.*)$/i);
    if (!m) return { ok: false, formatted: '[HANS BROWSER ACTION] Unsupported verb: ' + raw };
    const verb = m[1].toLowerCase();
    let rest = (m[2] || '').trim();
    const waitTabComplete = async (tabId, maxMs) => {
      const end = Date.now() + (maxMs || 6000);
      while (Date.now() < end) {
        const cur = await chrome.tabs.get(tabId).catch(() => null);
        if (!cur || cur.status === 'complete') break;
        await new Promise(r => setTimeout(r, 250));
      }
      await new Promise(r => setTimeout(r, 400));
    };
    if (verb === 'dns') {
      const host = rest.replace(/^https?:\/\//i, '').replace(/[/?#].*$/, '').trim().toLowerCase();
      if (!host) return { ok: false, formatted: '[HANS BROWSER DNS] Usage: browser: dns <domain>' };
      const qDns = async (type) => {
        const r = await withTimeout(fetch('https://dns.google/resolve?name=' + encodeURIComponent(host) + '&type=' + type), 8000, null).catch(() => null);
        if (!r || !r.ok) return { error: r ? ('HTTP ' + r.status) : 'timeout' };
        const j = await r.json().catch(() => null);
        return { status: j ? j.Status : -1, answers: ((j && j.Answer) || []).map(a => ({ name: a.name, data: a.data, ttl: a.TTL })) };
      };
      const [aRec, aaaaRec, cnameRec] = await Promise.all([qDns('A'), qDns('AAAA'), qDns('CNAME')]);
      const res = { ok: !aRec.error || !cnameRec.error, host, A: aRec, AAAA: aaaaRec, CNAME: cnameRec };
      return { ok: res.ok, result: res, formatted: '[HANS BROWSER DNS @ ' + host + ']\n' + JSON.stringify(res, null, 2) };
    }
    if (verb === 'https') {
      const cleanHost = rest.replace(/^https?:\/\//i, '').replace(/\/+$/, '').trim();
      if (!cleanHost) return { ok: false, formatted: '[HANS BROWSER HTTPS] Usage: browser: https <domain-or-url>' };
      const probe = async (u) => {
        try {
          const r = await withTimeout(fetch(u, { method: 'GET', redirect: 'follow', cache: 'no-store' }), 9000, null);
          if (!r) return { ok: false, url: u, error: 'timeout' };
          return { ok: r.ok, status: r.status, requested: u, finalUrl: r.url, redirected: !!r.redirected, isHttps: /^https:\/\//i.test(r.url || '') };
        } catch (e) {
          return { ok: false, requested: u, error: String(e && e.message || e) };
        }
      };
      const [httpsProbe, httpProbe] = await Promise.all([probe('https://' + cleanHost), probe('http://' + cleanHost)]);
      const enforced = !!(httpsProbe.ok && httpsProbe.isHttps && httpProbe.ok && httpProbe.isHttps);
      const res = { ok: httpsProbe.ok, host: cleanHost, enforcedHttps: enforced, https: httpsProbe, http: httpProbe };
      return { ok: res.ok, result: res, formatted: '[HANS BROWSER HTTPS @ ' + cleanHost + ']\n' + JSON.stringify(res, null, 2) };
    }
    const allTabs = await chrome.tabs.query({}).catch(() => []);
    if (verb === 'list') {
      const lines = allTabs.map(t => (t.active ? '* ' : '- ') + '[' + t.id + '] ' + (t.title || 'Untitled') + ' | ' + (t.url || ''));
      return { ok: true, formatted: '[HANS BROWSER TABS (' + allTabs.length + ')]\n' + (lines.join('\n') || 'None') };
    }
    if (verb === 'open') {
      const targetUrl = rest.trim();
      if (!/^https?:\/\//i.test(targetUrl)) return { ok: false, formatted: '[HANS BROWSER ACTION] open requires http(s):// URL.' };
      const existing = allTabs.find(t => String(t.url || '').includes(targetUrl.replace(/^https?:\/\//i, '')));
      const tab = existing ? await chrome.tabs.update(existing.id, { active: true }) : await chrome.tabs.create({ url: targetUrl, active: true });
      await waitTabComplete(tab.id, 6000);
      const fresh = await chrome.tabs.get(tab.id).catch(() => tab);
      return { ok: true, formatted: '[HANS BROWSER OPEN] Tab [' + tab.id + '] ' + ((fresh && fresh.url) || targetUrl) };
    }
    let urlFilter = '';
    const uMatch = rest.match(/^url:(\S+)(?:\s+([\s\S]*))?$/i);
    if (uMatch) { urlFilter = uMatch[1].toLowerCase(); rest = (uMatch[2] || '').trim(); }
    let tab = urlFilter
      ? allTabs.find(t => String(t.url || '').toLowerCase().includes(urlFilter))
      : (allTabs.find(t => t.active && !/^(?:chrome|edge|about|devtools|chrome-extension):/i.test(t.url || '')) || allTabs.find(t => t.active));
    if (!tab || !tab.id) return { ok: false, formatted: '[HANS BROWSER ACTION] No matching tab found' + (urlFilter ? (' for url:' + urlFilter) : '') + '.' };
    if (/^(?:chrome|edge|about|devtools|chrome-extension):/i.test(tab.url || '')) {
      return { ok: false, formatted: '[HANS BROWSER ACTION] Cannot script internal Chrome page: ' + tab.url };
    }
    if (verb === 'reload') {
      await chrome.tabs.reload(tab.id);
      await waitTabComplete(tab.id, 6000);
      return { ok: true, formatted: '[HANS BROWSER RELOAD] Reloaded [' + tab.id + '] ' + tab.url };
    }
    if (verb === 'close') {
      if (!urlFilter) return { ok: false, formatted: '[HANS BROWSER CLOSE] Require explicit url:<substring> to close a tab.' };
      await chrome.tabs.remove(tab.id);
      return { ok: true, formatted: '[HANS BROWSER CLOSE] Closed [' + tab.id + '] ' + tab.url };
    }
    let typeSelector = '', typeValue = '';
    if (verb === 'type' || verb === 'select') {
      const eqIdx = rest.indexOf('=');
      if (eqIdx < 0) return { ok: false, formatted: '[HANS BROWSER ACTION] ' + verb + ' syntax: browser: ' + verb + ' [url:<sub|>] <selector-or-label> = <value>' };
      typeSelector = rest.slice(0, eqIdx).trim();
      typeValue = rest.slice(eqIdx + 1).trim();
    }
    const execRes = await withTimeout(chrome.scripting.executeScript({
      target: { tabId: tab.id },
      args: [verb, rest, typeSelector, typeValue],
      func: async (action, targetArg, tSel, tVal) => {
        const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
        const isVis = (el) => {
          if (!el || !el.getBoundingClientRect) return false;
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
        };
        const labelFor = (el) => {
          if (!el) return '';
          if (el.id) { const lb = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (lb) return clean(lb.innerText || lb.textContent); }
          const pLb = el.closest('label');
          if (pLb) return clean(pLb.innerText || pLb.textContent);
          return clean(el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.name || el.id || el.innerText || el.textContent);
        };
        const matchEl = (query, selectorPool) => {
          const q = clean(query);
          if (!q) return null;
          if (/^[#.\[]/.test(q)) { try { const direct = document.querySelector(q); if (direct) return direct; } catch (e) {} }
          const qLow = q.toLowerCase();
          const nodes = [...document.querySelectorAll(selectorPool)].filter(isVis);
          return nodes.find(el => labelFor(el).toLowerCase() === qLow || clean(el.innerText || el.textContent).toLowerCase() === qLow)
            || nodes.find(el => labelFor(el).toLowerCase().includes(qLow) || clean(el.innerText || el.textContent).toLowerCase().includes(qLow) || String(el.id || '').toLowerCase().includes(qLow) || String(el.name || '').toLowerCase().includes(qLow));
        };
        if (action === 'inspect') {
          const cbs = [...document.querySelectorAll('input[type="checkbox"]')].filter(isVis).slice(0, 25).map(el => ({
            label: labelFor(el).slice(0, 140), id: el.id || '', name: el.name || '', checked: !!el.checked, disabled: !!el.disabled
          }));
          const btns = [...document.querySelectorAll('button, input[type="submit"], a[role="button"]')].filter(isVis).slice(0, 35).map(el => ({
            text: clean(el.innerText || el.value || el.getAttribute('aria-label')).slice(0, 80), disabled: !!el.disabled, id: el.id || ''
          })).filter(b => b.text);
          const inputs = [...document.querySelectorAll('input:not([type="checkbox"]):not([type="hidden"]):not([type="submit"]), textarea')].filter(isVis).slice(0, 20).map(el => ({
            label: labelFor(el).slice(0, 80), name: el.name || '', value: String(el.value || '').slice(0, 80), disabled: !!el.disabled
          }));
          const alerts = [...document.querySelectorAll('[role="alert"], .flash, .note, .color-fg-danger, .color-fg-success, .color-fg-attention, .Subhead-description')].filter(isVis).map(el => clean(el.innerText)).filter(Boolean).slice(0, 12);
          return { ok: true, url: location.href, title: document.title, checkboxes: cbs, buttons: btns, inputs, alerts };
        }
        if (action === 'type') {
          const el = matchEl(tSel, 'input:not([type="checkbox"]):not([type="hidden"]):not([type="submit"]), textarea');
          if (!el) return { ok: false, error: 'Input not found: ' + tSel };
          if (el.disabled || el.readOnly) return { ok: false, error: 'Input is disabled/readOnly: ' + labelFor(el) };
          el.scrollIntoView({ block: 'center' });
          el.focus();
          const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
          if (setter) setter.call(el, tVal); else el.value = tVal;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return { ok: true, action: 'type', target: labelFor(el), value: el.value };
        }
        if (action === 'text') {
          const lim = Math.min(8000, Math.max(400, Number(targetArg) || 3500));
          return { ok: true, url: location.href, title: document.title, text: clean(document.body ? document.body.innerText : '').slice(0, lim) };
        }
        if (action === 'select') {
          const el = matchEl(tSel, 'select');
          if (!el) return { ok: false, error: 'Select dropdown not found: ' + tSel };
          if (el.disabled) return { ok: false, error: 'Select is disabled: ' + labelFor(el) };
          const vLow = clean(tVal).toLowerCase();
          const opt = [...el.options].find(o => clean(o.value).toLowerCase() === vLow || clean(o.textContent).toLowerCase() === vLow || clean(o.textContent).toLowerCase().includes(vLow));
          if (!opt) return { ok: false, error: 'Option not found: ' + tVal, options: [...el.options].slice(0, 20).map(o => o.textContent.trim()) };
          el.value = opt.value;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return { ok: true, action: 'select', target: labelFor(el), value: el.value, label: clean(opt.textContent) };
        }
        if (action === 'check' || action === 'uncheck') {
          const el = matchEl(targetArg, 'input[type="checkbox"], [role="checkbox"], [role="switch"]');
          if (!el) return { ok: false, error: 'Checkbox not found: ' + targetArg };
          const want = action === 'check';
          const isNative = el.tagName === 'INPUT';
          const readChecked = () => (isNative ? !!el.checked : el.getAttribute('aria-checked') === 'true');
          const isDis = !!el.disabled || el.getAttribute('aria-disabled') === 'true';
          const before = readChecked();
          if (isDis) return { ok: false, disabled: true, checked: before, label: labelFor(el), error: 'Checkbox is disabled by the page (' + labelFor(el) + ')' };
          el.scrollIntoView({ block: 'center' });
          if (before !== want) el.click();
          await new Promise(r => setTimeout(r, 450));
          return { ok: true, action, label: labelFor(el), beforeChecked: before, afterChecked: readChecked(), disabled: !!el.disabled || el.getAttribute('aria-disabled') === 'true' };
        }
        if (action === 'click') {
          const el = matchEl(targetArg, 'button, input[type="submit"], input[type="checkbox"], a, [role="button"]');
          if (!el) return { ok: false, error: 'Clickable element not found: ' + targetArg };
          if (el.disabled || el.getAttribute('aria-disabled') === 'true') return { ok: false, disabled: true, label: labelFor(el), error: 'Element is disabled: ' + labelFor(el) };
          el.scrollIntoView({ block: 'center' });
          el.click();
          await new Promise(r => setTimeout(r, 450));
          return { ok: true, action: 'click', label: labelFor(el), url: location.href };
        }
        return { ok: false, error: 'Unhandled action: ' + action };
      }
    }).catch(e => [{ result: { ok: false, error: String(e && e.message || e) } }]), 10000, [{ result: { ok: false, error: 'Browser tab action timed out.' } }]);
    const res = (execRes && execRes[0] && execRes[0].result) || { ok: false, error: 'No result from tab script.' };
    return { ok: !!res.ok, result: res, formatted: '[HANS BROWSER ' + verb.toUpperCase() + ' @ ' + (tab.url || '') + ']\n' + JSON.stringify(res, null, 2).slice(0, 6000) };
  }

  window.HansIdeDiag = {
    fastSyntaxCheck, readFileLines, buildWorkspaceIndex, buildTargetedContextPacket, buildDiagnosticReceipt,
    buildAuditPacket, buildCleanupPacket, buildGameBalanceAudit, buildDomainAudit, buildSaveCompatAudit, buildEconomySimAudit, analyzePatchImpact, verifyStaticWorkspaceGates, buildFullTestSuite, runHansSelfTest,
    loadPerfBaselines, updateAndComparePerfBaselines, formatPerfBaselines,
    probeLiveGameTab, waitForLiveGameReady, runLivePlaytest, captureCharacterVisualSheet, runBrowserTabAction, recordLiveConsole,
    getLatestReceipt: () => latestReceipt,
    getLatestPacket: () => latestPacket
  };
})();
