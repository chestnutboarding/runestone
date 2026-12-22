(function initHansIdeDiagnostics() {
  const CORE_ORDER = ['data_catalogs.js', 'engine_core.js', 'index.html', 'runestone_ide.html', 'ui_renderer.js', 'wiki_codex.js'];
  const ALIAS_MAP = { 'data_catalogs.js': 'cat', 'engine_core.js': 'eng', 'index.html': 'idx', 'runestone_ide.html': 'ide', 'ui_renderer.js': 'ui', 'wiki_codex.js': 'wiki', 'hans_agy_daemon.py': 'agy', 'hans_runtime/hans_agy_daemon.py': 'agy' };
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
    const qStr = rawQ.replace(/\r\n/g, '\n').replace(/^[ \t]*📦[ \t]*Packet[ \t]*:?(?:[ \t]*\n)?/i, '').replace(/\/\/\s*end\s+packet\b/gi, '\n').replace(/\bbudget\s*:\s*\d+k?\b/gi, '').replace(/[ \t]{2,}/g, ' ').trim();
    const qLow = qStr.toLowerCase();
    const clauses = [];
    if (opts && opts.maxPickChars) maxChars = Math.min(maxChars, Number(opts.maxPickChars));
    for (const srcLine of (qStr ? qStr.split(/\n+/) : [])) {
      let tLine = srcLine.trim();
      if (!tLine) continue;
      // Extract grep(...): /regex/flags and playtest zone@x,y tokens intact first so ',' or '|' inside them is never split
      tLine = tLine.replace(/grep(?:\([^)]+\))?\s*:\s*\/(?:\\.|[^\/\n])+\/[gimsuy]*/gi, (m) => { clauses.push(m.trim()); return '\n'; });
      tLine = tLine.replace(/\b(?:outline|deps|callers|catalog)\s*:\s*\S+/gi, (m) => { clauses.push(m.trim()); return '\n'; });
      tLine = tLine.replace(/\b(?:current|calderon|whitecrag|seerwood|frosthold|mariners_port|riftway|crypt|wilds|sewers)@\d+(?:\.\d+)?,\d+(?:\.\d+)?(?::[a-z0-9.]+)*/gi, (m) => { clauses.push(m.trim()); return '\n'; });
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

    const seenDirectives = new Set();
    for (const cl of clauses) {
      if (/^files:?$/i.test(cl)) {
        if (seenDirectives.has('files')) continue;
        seenDirectives.add('files');
        extSections.push('[FILES (' + idx.loadedFiles.length + ')]\n' + idx.loadedFiles.join('\n'));
        included.push('files [' + idx.loadedFiles.length + ']');
      } else if (/^diff:?$/i.test(cl)) {
        if (seenDirectives.has('diff')) continue;
        seenDirectives.add('diff');
        const logs = (core.state.patchLogs || []).slice(-18);
        const undos = (core.state.undoStack || []).slice(-8).map((u, i) => '#' + (i + 1) + ' ' + u.label + ' [' + Object.keys(u.next || {}).join(', ') + ']');
        extSections.push('[RECENT PATCH DIFF & UNDO HISTORY]\nLast Audit: ' + (core.state.lastPatchAudit || 'NONE') + '\nUndo Stack (' + (core.state.undoStack || []).length + '): ' + (undos.join(' | ') || 'empty') + '\nRecent Logs:\n' + (logs.join('\n') || 'None'));
        included.push('diff [history]');
      } else if (/^domain_audit:?$/i.test(cl)) {
        if (seenDirectives.has('domain_audit')) continue;
        seenDirectives.add('domain_audit');
        extSections.push(buildDomainAudit());
        included.push('domain_audit [audit]');
      } else if (/^save_audit:?$/i.test(cl)) {
        if (seenDirectives.has('save_audit')) continue;
        seenDirectives.add('save_audit');
        extSections.push(buildSaveCompatAudit());
        included.push('save_audit [audit]');
      } else if (/^econ_sim:?$/i.test(cl)) {
        if (seenDirectives.has('econ_sim')) continue;
        seenDirectives.add('econ_sim');
        extSections.push(buildEconomySimAudit());
        included.push('econ_sim [audit]');
      } else if (/^selftest:?$/i.test(cl)) {
        if (seenDirectives.has('selftest')) continue;
        seenDirectives.add('selftest');
        const st = runHansSelfTest();
        extSections.push(st.report);
        included.push('selftest [' + st.passed + '/' + st.total + ']');
      } else if (/^(?:knowledge|memory):?$/i.test(cl)) {
        if (seenDirectives.has('knowledge')) continue;
        seenDirectives.add('knowledge');
        const ks = (window.HansIdeAutopilot && typeof window.HansIdeAutopilot.getCachedKnowledgeSummary === 'function')
          ? window.HansIdeAutopilot.getCachedKnowledgeSummary()
          : '[HANS COMPOUNDING KNOWLEDGE] (ready)';
        extSections.push(ks);
        included.push('knowledge [memory]');
      } else if (/^(?:self_audit|opportunities):?$/i.test(cl)) {
        if (seenDirectives.has('self_audit')) continue;
        seenDirectives.add('self_audit');
        const sa = (window.HansIdeAutopilot && typeof window.HansIdeAutopilot.buildSelfAuditReport === 'function')
          ? window.HansIdeAutopilot.buildSelfAuditReport()
          : '[HANS SELF-AUDIT] Efficiency & opportunity analyzer ready.';
        extSections.push(sa);
        included.push('self_audit [intelligence]');
      } else if (/^canon_check:?$/i.test(cl)) {
        if (seenDirectives.has('canon_check')) continue;
        seenDirectives.add('canon_check');
        extSections.push(buildCanonCheckReport(files, idx));
        included.push('canon_check [contract]');
      } else if (/^impact\s*:\s*(.+)$/i.test(cl)) {
        const symRaw = cl.replace(/^impact\s*:\s*/i, '').trim();
        extSections.push(buildImpactReport(symRaw, files, idx));
        included.push('impact:' + symRaw + ' [graph]');
      } else if (/^wiring_audit:?$/i.test(cl)) {
        if (seenDirectives.has('wiring_audit')) continue;
        seenDirectives.add('wiring_audit');
        extSections.push(buildWiringAuditReport(files, idx));
        included.push('wiring_audit [wiring]');
      } else if (/^plan_brief:?$/i.test(cl)) {
        if (seenDirectives.has('plan_brief')) continue;
        seenDirectives.add('plan_brief');
        const pbDom = String(buildDomainAudit() || '');
        const pbSav = String(buildSaveCompatAudit() || '');
        const pbEco = String(buildEconomySimAudit() || '');
        const pbCan = buildCanonCheckReport(files, idx);
        const pbWir = buildWiringAuditReport(files, idx);
        const pbCons = (typeof getLiveConsoleText === 'function') ? String(getLiveConsoleText() || '').trim() : '';
        const idxHtml = files['index.html'] || '';
        const pbOrd = ['data_catalogs.js', 'engine_core.js', 'ui_renderer.js', 'wiki_codex.js'].map(f => {
          const m = new RegExp('<script[^>]+src=["\'][^"\']*' + f.replace(/\./g, '\\.'), 'i').exec(idxHtml);
          return m ? m.index : -1;
        });
        const pbLoadOk = pbOrd.every(i => i >= 0) && pbOrd[0] < pbOrd[1] && pbOrd[1] < pbOrd[2];
        const pbWikiSrc = files['wiki_codex.js'] || '';
        const pbWikiOk = pbWikiSrc.includes('organizeMasterWikiCodexV3') && pbWikiSrc.includes('syncPantheonAndSixteenPrincesLoreWiki');
        const pbLines = [
          '[RS PLAN BRIEF v1] ' + new Date().toISOString(),
          pbCan,
          'LOAD_ORDER: ' + (pbLoadOk ? 'OK' : 'DRIFT') + ' | WIKI_SYNC: ' + (pbWikiOk ? 'OK' : 'MISSING'),
          pbWir.split('\n').filter(l => /WIRING_SUMMARY|UNWIRED/.test(l)).join('\n'),
          pbDom.split('\n').filter(l => /DOMAINS|UI_PARITY|DOMAIN_FINDINGS/.test(l)).join('\n'),
          pbSav.split('\n').filter(l => /SAVE_KEY|SAVE_ROUNDTRIP|SAVE_FINDINGS/.test(l)).join('\n'),
          pbEco.split('\n').filter(l => /ECON_|PACING|FINDINGS/.test(l)).join('\n'),
          pbCons ? ('CONSOLE_RECENT:\n' + pbCons.slice(0, 600)) : 'CONSOLE_RECENT: NONE'
        ].filter(Boolean);
        extSections.push(pbLines.join('\n'));
        included.push('plan_brief [digest]');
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
        if (/^(?:grep|outline|deps|callers|catalog|files|diff|selftest|domain_audit|save_audit|econ_sim|canon_check|impact|wiring_audit|plan_brief|console|logs)/i.test(cl) || /:L?\d+/.test(cl)) return;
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
      picked ? ('- Picked UI Element: ' + JSON.stringify(picked)) : '',
      '- Resolved Targets (' + included.length + '): ' + (included.join(' ;; ') || 'None matched'),
      deferred.length ? ('- Deferred Targets: ' + deferred.join(', ')) : '',
      missing.length ? ('- Missing Targets: ' + [...new Set(missing)].join(', ')) : '',
      advisoryLines.length ? ('\n[HANS SMART CROSS-FILE ADVISORY — OTHER FILES TOUCHING THESE SYMBOLS/IDS]\n' + advisoryLines.join('\n')) : '',
      memAdvisory ? ('\n' + memAdvisory) : '',
      playtestSec ? ('\n' + playtestSec) : '',
      extSections.length ? ('\n[EXTENDED PACKET DIRECTIVES]\n' + extSections.join('\n\n')) : '',
      sliceBlocks.length ? ('\n[EXPLICIT FILE LINE SLICES]\n' + sliceBlocks.join('\n\n')) : '',
      grepSections.length ? ('\n[WORKSPACE GREP HITS]\n' + grepSections.join('\n\n')) : '',
      consoleSec ? ('\n[LIVE TAB CONSOLE SNAPSHOT]\n' + consoleSec) : '',
      blocks.length ? ('\n[VERBATIM LIVE DISK FUNCTIONS & RAW FILES FOR SMART PATCHER]\n' + blocks.join('\n\n')) : ''
    ].filter(Boolean);
    latestPacket = core.scrubSecrets(lines.join('\n'));
    return { packet: latestPacket, included, deferred };
  }

  async function probeLiveGameTab(timeoutMs) {
    const waitMs = Math.max(1800, Math.min(12000, Number(timeoutMs) || 3600));
    const res = await withTimeout(chrome.runtime.sendMessage({ type: 'HANS_PROBE_LIVE_GAME_TAB', timeoutMs: waitMs }).catch(() => null), waitMs + 850, null);
    if (res && Array.isArray(res.consoleEntries)) recordLiveConsole(res.consoleEntries);
    return res || null;
  }

  async function waitForLiveGameReady(maxWaitMs) {
    const tabRes = await withTimeout(chrome.runtime.sendMessage({ type: 'HANS_BG_LIST_TABS' }).catch(() => null), 2000, null);
    const tabs = (tabRes && Array.isArray(tabRes.tabs)) ? tabRes.tabs : [];
    const gameTabs = tabs.filter(t => t && t.isRuneStone && !/runestone_ide\.html/i.test(String(t.url || '')));
    const hasGameTab = gameTabs.some(t => !t.discarded);
    if (!hasGameTab) return { hasGameTab: false, ready: false, hungOrCrashed: false, tele: null };
    const budget = Math.max(3500, Math.min(18000, Number(maxWaitMs) || 12500));
    const deadline = Date.now() + budget;
    await new Promise(r => setTimeout(r, 550));
    let lastTele = null, okCount = 0;
    while (Date.now() < deadline) {
      const remMs = Math.max(2200, Math.min(4500, deadline - Date.now()));
      const tele = await probeLiveGameTab(remMs);
      if (tele && tele.ok) {
        lastTele = tele;
        okCount++;
        const errs = Array.isArray(tele.errors) ? tele.errors : [];
        const nans = Array.isArray(tele.nanLeaks) ? tele.nanLeaks : [];
        if (errs.length > 0 || nans.length > 0) return { hasGameTab: true, ready: true, hungOrCrashed: false, tele };
        const dcM = /DC=(\d+)/.exec(String(tele.smokeSummary || ''));
        const dc = dcM ? Number(dcM[1]) : -1;
        if (dc >= 5 || (okCount >= 2 && /LIVE_TAB_OK/i.test(String(tele.smokeSummary || ''))) || /CREATOR|LOGIN|CHAR_CREATE/i.test(String(tele.smokeSummary || '')) || (Date.now() + 900 >= deadline)) {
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
    const wpRe = /\b(current|calderon|whitecrag|seerwood|frosthold|mariners_port|riftway|crypt|wilds|sewers)@(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)(?::z(\d+(?:\.\d+)?))?(?::(birdseye|top|topdown|overview))?(?::h(\d+(?:\.\d+)?))?\b/g;
    let wm;
    while ((wm = wpRe.exec(spec)) !== null) {
      const stopTok = wm[1] + '@' + wm[2] + ',' + wm[3] + (wm[4] ? (':z' + wm[4]) : '') + (wm[5] ? (':' + wm[5]) : '') + (wm[6] ? (':h' + wm[6]) : '');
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
          const ex = await withTimeout(chrome.scripting.executeScript({
            target: { tabId: t.id }, world: 'MAIN',
            func: () => (document.readyState === 'complete' && window.state && typeof window.switchMainTab === 'function' && typeof window.pushOverheadChat === 'function') ? {
              classicUiMode: Boolean(window.state.classicUiMode),
              activeTab: window.state.activeTab || 'map',
              classicRightTab: window.state.classicRightTab || 'bag',
              classicViewportTab: window.state.classicViewportTab || null,
              classicBagSubView: window.state.classicBagSubView || 'bag',
              bagEquipPane: window.state.bagEquipPane || 'gear',
              stdMenuCollapsed: Boolean(window.state.stdMenuCollapsed)
            } : null
          }).catch(() => null), 2200, null);
          if (ex && ex[0] && ex[0].result) { gameTabId = t.id; gameTabUrl = t.url || ''; preUiSnap = ex[0].result; break; }
        }
        if (actTab && actTab.id && gameTabId && actTab.id !== gameTabId && !/gemini\.google\.com/i.test(String(actTab.url || ''))) {
          userExternalTabId = actTab.id;
        }
      } catch (_) {}
    }
    const canRunDirectInPlaceQa = Boolean(gameTabId && !isCreator && stops.every(s => s === 'current') && (!wantCapture || Boolean(userExternalTabId) || runQa || Boolean(switchTab)));
    if (canRunDirectInPlaceQa) {
      const bgEx = await withTimeout(chrome.scripting.executeScript({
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
              const prevOv = window._rsOverheadChats && window._rsOverheadChats.get('self');
              window.pushOverheadChat('self', 'Hans QA overhead test', 1200);
              const ov = window._rsOverheadChats && window._rsOverheadChats.get('self');
              if (!ov || ov.text !== 'Hans QA overhead test') issues.push('Overhead chat failed to register for self');
              if (window._rsOverheadChats) {
                if (prevOv) window._rsOverheadChats.set('self', prevOv);
                else window._rsOverheadChats.delete('self');
              }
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
      }).catch(() => null), runQa ? 18000 : 10000, null);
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
          const exPost = await withTimeout(chrome.scripting.executeScript({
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
          }).catch(() => null), 4500, null);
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

  async function buildDiagnosticReceipt(overrideTelemetry, opts) {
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
        for (const fk of Object.keys(ledger.prev.fns)) {
        if (liveFns[fk]) continue;
        const _fnBase = fk.split('@')[0];
        if (!Object.keys(liveFns).some((lk) => lk.split('@')[0] === _fnBase)) rem.push(fk);
      }
      }
      const _allowRmSet = (opts && opts.allowRm instanceof Set) ? opts.allowRm : null;
      const _unauthRem = (opts && opts.allowAnyRm) ? [] : (_allowRmSet ? rem.filter(fk => !_allowRmSet.has(fk.split('@')[0])) : rem);
      if (_unauthRem.length) urgent.push('REMOVED_FNS[' + _unauthRem.slice(0, 6).join(',') + ']');
    } else {
      urgent.push('WORKSPACE_UNMOUNTED');
    }

    const coreParts = CORE_ORDER.map(f => liveFiles[f] ? (shortAlias(f) + ':' + Math.round(liveFiles[f].len / 1000) + 'k#' + liveFiles[f].hash) : (shortAlias(f) + ':UNMOUNTED'));
    const extFiles = idx.loadedFiles.filter(f => (/^hans_extension\//i.test(f)));
    coreParts.push('ext(' + extFiles.length + 'f):' + Math.round(extFiles.reduce((a, f) => a + liveFiles[f].len, 0) / 1000) + 'k#' + core.fnv1aHash(extFiles.map(f => liveFiles[f].hash).join('|')));
    const _agyLf = liveFiles['hans_runtime/hans_agy_daemon.py'] || liveFiles['hans_agy_daemon.py'];
    if (_agyLf) coreParts.push('agy:' + Math.round(_agyLf.len / 1000) + 'k#' + _agyLf.hash);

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
      let ipcHint = '';
      if (typeof core.readHansIpcDiagnostics === 'function') {
        const idg = await withTimeout(core.readHansIpcDiagnostics({ compact: true }), 900, null);
        if (idg && idg.compactSummary) ipcHint = '|' + idg.compactSummary;
      }
      urgent.push('HANS_AGY_DROPPED(' + (h.lastError || 'heartbeat_lost') + ipcHint + ')');
    }
    const healthParts = [];
    if (h.agyFlaps) healthParts.push('flaps:' + h.agyFlaps);
    const ipcTag = h.lastIpcRetry || h.lastError || '';
    const ipcStale = Boolean(h.ipcRetries && h.lastIpcRetryAt && (Date.now() - Number(h.lastIpcRetryAt)) > 1800000);
    if (h.ipcRetries) healthParts.push((ipcStale ? 'ipcRetry_stale:' : 'ipcRetry:') + h.ipcRetries + (ipcTag ? ('[' + String(ipcTag).replace(/[\s()]+/g, '_').slice(0, 40) + ']') : ''));
    if (h.writeErrors) healthParts.push('writeErr:' + h.writeErrors);
    if (h.patchFails) healthParts.push('patchFail:' + h.patchFails);
    if (h.rollbacks) healthParts.push('rollbacks:' + h.rollbacks);
    const healthStr = healthParts.length ? ('HANS_HEALTH(' + healthParts.join(',') + ')') : 'HANS_HEALTH(OK)';

    const totalFns = Object.values(fnCounts).reduce((a, b) => a + b, 0);
    const fnBreakdown = Object.entries(fnCounts).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => k + ':' + v).join(',');
    const diffStr = (!ledger || !ledger.prev) ? ('BASELINE_LOCKED(' + totalFns + 'f)') : ('+[' + (added.slice(0, 8).join(',') || '0') + '] ~[' + (mod.slice(0, 10).join(',') || '0') + '] -[' + (rem.slice(0, 10).join(',') || '0') + ']');
    const statusTag = urgent.length ? ('FAIL(' + urgent.length + '_URGENT)') : 'ALL_GREEN';
    const hasKey = Boolean((window.HansIdeAutopilot && window.HansIdeAutopilot.getConfig && window.HansIdeAutopilot.getConfig().apiKey) || (localStorage.getItem('rs_hans_api_key_v1') || '').trim());

    const hasDiff = Boolean(added.length || mod.length || rem.length);
    const invFns = hasDiff ? ('FNS=' + totalFns + '(' + (fnBreakdown || 'empty') + ')') : ('FNS=' + totalFns);
    const lines = [
      '[RS RECEIPT v2] STATUS:' + statusTag + ' (EXT_IDE)',
      'FILES(' + idx.loadedFiles.length + '): ' + coreParts.join('|'),
      'DIFF: ' + diffStr + ' | PATCH:' + String(core.state.lastPatchAudit || 'NONE').slice(0, 260),
      'INV: ' + invFns + ' | SYNTAX=' + Math.max(0, idx.loadedFiles.length - syntaxErrors.length) + '/' + idx.loadedFiles.length + '_OK | ASSETS=' + assetStr,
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
    const gameFiles = Object.entries(files).filter(([f]) => !NON_GAME_RE.test(f) && /\.(js|html)$/i.test(f));
    const allGameText = gameFiles.map(([, s]) => String(s || '')).join('\n');
    const gameFns = idx.symbols.filter(s => s.kind === 'function' && !NON_GAME_RE.test(s.file));
    const uncalledFns = [];
    for (const s of gameFns) {
      if (s.name.length < 5 || /^(_|on[A-Z]|init|render|handle)/.test(s.name)) continue;
      const re = new RegExp('\\b' + s.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g');
      if ((allGameText.match(re) || []).length <= 1) {
        uncalledFns.push(s.name + '@' + s.file);
        if (uncalledFns.length >= 16) break;
      }
    }
    const winExports = new Set();
    for (const [, src] of gameFiles) {
      const wm = String(src || '').match(/window\.([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=/g) || [];
      wm.forEach(x => winExports.add(x.replace(/^window\.|\s*=$/g, '')));
    }
    const unusedWin = [];
    for (const ex of winExports) {
      const re = new RegExp('\\b' + ex.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g');
      if ((allGameText.match(re) || []).length <= 1) {
        unusedWin.push(ex);
        if (unusedWin.length >= 12) break;
      }
    }
    return [
      '[RS AUDIT PACKET v1] ' + new Date().toISOString(), rec, '',
      'TPL_HANDLERS: ' + (deadHandlers.length ? ('DEAD[' + deadHandlers.join(', ') + ']') : '0_DEAD'),
      'DUPLICATE_DECLS: ' + (dupFns.length ? dupFns.join(', ') : '0_CLEAN'),
      'UNCALLED_FNS(advisory): ' + (uncalledFns.length ? uncalledFns.join(', ') : '0_FOUND'),
      'UNUSED_WIN_EXPORTS(advisory): ' + (unusedWin.length ? unusedWin.join(', ') : '0_FOUND'),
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
    const legacyStubs = idx.loadedFiles.filter(f => {
      const sz = (files[f] || '').length;
      return (/^hans_[^/]+\.(py|sh)$/i.test(f) && sz < 2000) || sz === 0;
    }).map(f => f + '(' + (files[f] || '').length + 'B)');
    const monoTop = [...idx.symbols].filter(s => s.kind === 'function').sort((a, b) => b.len - a.len).slice(0, 8)
      .map(s => s.name + '@' + s.file + '(' + Math.round(s.len / 1000) + 'k)');
    return [
      '[RS CLEANUP PACKET v1] ' + new Date().toISOString(), rec, '',
      'DEBT_MARKERS: ' + (banners.length ? banners.join(', ') : '0_CLEAN'),
      'LEGACY_STUBS: ' + (legacyStubs.length ? legacyStubs.join(', ') : '0_STUBS'),
      'MONOLITH_TOP8: ' + monoTop.join(', '),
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
    const canonTargets = [['RACES', 28], ['COVENANTS', 16], ['HERBLORE', 12]];
    const canonGaps = [];
    for (const [ck, expN] of canonTargets) {
      if (typeof counts[ck] === 'number' && counts[ck] < expN) canonGaps.push(ck + ':' + counts[ck] + '/' + expN);
    }
    const summary = Object.entries(counts).map(([k, v]) => k + '=' + v).join(', ');
    return [
      '[RS GAME BALANCE & SYSTEMS AUDIT v2] ' + new Date().toISOString(),
      'CATALOG_COUNTS: ' + (summary || 'unparsed'),
      'TIER_INFUSION_CAPS: ' + (capRows.length ? capRows.map(c => 'T' + c[0] + ':' + c[1]).join(' -> ') : 'not_found'),
      'LOAD_ORDER: ' + (loadOrderOk ? 'OK' : 'DRIFT') + ' | WIKI_SYNC: ' + (wikiSkillsOk ? 'OK' : 'MISSING'),
      'CANON_GAPS: ' + (canonGaps.length ? canonGaps.join(' | ') : '0_GAPS'),
      'BALANCE_FINDINGS: ' + (findings.length ? findings.join(' | ') : '0_ISSUES_CLEAN')
    ].join('\n');
  }

  function buildCanonCheckReport(files, idx) {
    const fMap = files || {}, catSrc = fMap['data_catalogs.js'] || '';
    const engSrc = fMap['engine_core.js'] || '', uiSrc = fMap['ui_renderer.js'] || '', wikiSrc = fMap['wiki_codex.js'] || '';
    const rows = [
      ['RACES', 'RACES', 28], ['GODS', 'GODS', 7], ['WAYSHRINES', 'WAYSHRINES_DATA', 9],
      ['COVENANTS', 'ABYSSAL_COVENANTS_DATA', 16], ['VOCATIONS', 'VOCATIONS_CATALOG', 10],
      ['SKILLS', 'SKILLS_LIST', 21], ['PRAYERS', 'ALL_PRAYERS_CATALOG', 19], ['HERBLORE', 'HERBLORE_RECIPES_CATALOG', 12]
    ];
    const out = ['[RS CANON CONTRACT MATRIX v1]'];
    let gaps = 0;
    for (const [label, sym, targetN] of rows) {
      const hit = (idx && idx.byName && idx.byName.get(sym) || []).find(e => e.file === 'data_catalogs.js');
      const body = hit ? catSrc.slice(hit.start, hit.end).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/[^\n]*/g, '$1') : '';
      const actual = hit ? [...body.matchAll(/\bid\s*:\s*['"]([^'"]+)['"]/g)].length : 0;
      const eOk = engSrc.includes(sym), uOk = uiSrc.includes(sym), wOk = wikiSrc.includes(sym);
      const st = actual >= targetN ? 'OK' : 'GAP';
      if (st === 'GAP') gaps++;
      out.push('- ' + label + ': ' + actual + '/' + targetN + ' [' + st + '] refs(eng:' + (eOk ? 'Y' : 'N') + ',ui:' + (uOk ? 'Y' : 'N') + ',wiki:' + (wOk ? 'Y' : 'N') + ')');
    }
    out.push('CANON_SUMMARY: ' + (gaps === 0 ? 'ALL_TARGETS_MET' : (gaps + '_GAP(S)')));
    return out.join('\n');
  }

  function buildImpactReport(symRaw, files, idx) {
    const clean = String(symRaw || '').trim();
    const parts = clean.split('@');
    const sym = parts[0].trim(), fileHint = (parts[1] || '').trim().toLowerCase();
    if (!sym) return '[RS IMPACT] Missing symbol name.';
    const defs = ((idx && idx.byName && idx.byName.get(sym)) || []).filter(e => !fileHint || e.file.toLowerCase().endsWith(fileHint));
    const re = new RegExp('\\b' + sym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g');
    const callers = [];
    for (const f of (idx && idx.loadedFiles || [])) {
      const m = (String(files[f] || '').match(re) || []).length;
      if (m > 0) callers.push(f + '(' + m + ')');
    }
    const lines = ['[RS IMPACT MAP v1] ' + sym];
    if (!defs.length) {
      lines.push('DEFS: NONE_FOUND');
    } else {
      defs.slice(0, 3).forEach(d => {
        const body = String(files[d.file] || '').slice(d.start, d.end);
        const stateReads = [...new Set([...body.matchAll(/\bstate\.([a-zA-Z0-9_]+)/g)].map(x => x[1]))].slice(0, 12);
        const stateWrites = [...new Set([...body.matchAll(/\bstate\.([a-zA-Z0-9_]+)\s*(?:=(?!=)|\+=|-=|\+\+|--)/g)].map(x => x[1]))].slice(0, 10);
        const sacredHits = ['ranged', 'aeonia', 'corsair', 'malkin', 'mutationState', 'styleLoadouts', 'runestone_save_v2'].filter(k => body.includes(k));
        lines.push('DEF: ' + d.file + ' (' + Math.max(1, body.split('\n').length) + ' lines)');
        lines.push('  state.read: ' + (stateReads.join(', ') || 'none'));
        lines.push('  state.write: ' + (stateWrites.join(', ') || 'none'));
        if (sacredHits.length) lines.push('  sacred_ids: ' + sacredHits.join(', '));
      });
    }
    lines.push('REFS(' + callers.length + ' files): ' + (callers.slice(0, 12).join(', ') || 'none'));
    return lines.join('\n');
  }

  function buildWiringAuditReport(files, idx) {
    const fMap = files || {}, catSrc = fMap['data_catalogs.js'] || '';
    const nonCat = (fMap['engine_core.js'] || '') + '\n' + (fMap['ui_renderer.js'] || '') + '\n' + (fMap['wiki_codex.js'] || '');
    const cats = ['VOCATIONS_CATALOG', 'GUILDS_DATA', 'WAYSHRINES_DATA', 'ABYSSAL_COVENANTS_DATA', 'MILESTONE_QUESTS_CATALOG', 'HERBLORE_RECIPES_CATALOG'];
    const unwired = [];
    for (const cname of cats) {
      const hit = (idx && idx.byName && idx.byName.get(cname) || []).find(e => e.file === 'data_catalogs.js');
      if (!hit) continue;
      const body = catSrc.slice(hit.start, hit.end).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
      const ids = [...new Set([...body.matchAll(/\bid\s*:\s*['"]([^'"]+)['"]/g)].map(x => x[1]))];
      const miss = ids.filter(id => !nonCat.includes(id));
      if (miss.length) unwired.push(cname + ':' + miss.slice(0, 6).join(','));
    }
    return [
      '[RS WIRING AUDIT v1]',
      'WIRING_SUMMARY: ' + cats.length + '_CATALOGS_SCANNED | UNWIRED_GROUPS=' + unwired.length,
      'UNWIRED: ' + (unwired.length ? unwired.join(' | ') : '0_UNWIRED')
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

  async function runPerfDeep() {
    return await withSilentQaGameTab(async (gameTab, meta) => {
    const ex = await withTimeout(chrome.scripting.executeScript({
      target: { tabId: gameTab.id }, world: 'MAIN',
      func: () => {
        const api = window.RS25D;
        if (!api || !api.renderer || !api.scene || !api.camera) return { ok: false, error: 'RS25D renderer not ready.' };
        const info0 = api.renderer.info || { memory: {}, render: {} };
        const mem0 = { geometries: Number((info0.memory && info0.memory.geometries) || 0), textures: Number((info0.memory && info0.memory.textures) || 0) };
        const heap0 = (performance && performance.memory) ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(2) : null;
        const times = [];
        for (let i = 0; i < 12; i++) {
          const t0 = performance.now();
          try { api.renderer.render(api.scene, api.camera); } catch (_) {}
          times.push(+(performance.now() - t0).toFixed(2));
        }
        times.sort((a, b) => a - b);
        const info1 = api.renderer.info || { memory: {}, render: {} };
        const mem1 = { geometries: Number((info1.memory && info1.memory.geometries) || 0), textures: Number((info1.memory && info1.memory.textures) || 0) };
        const heap1 = (performance && performance.memory) ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(2) : null;
        const zone = (window.state && (window.state.activeZone || window.state.zone || window.state.currentZone)) || 'unknown';
        const res = {
          zone,
          samples: times.length,
          p50Ms: times[Math.floor(times.length * 0.5)] || 0,
          p95Ms: times[Math.min(times.length - 1, Math.floor(times.length * 0.95))] || 0,
          maxMs: times[times.length - 1] || 0,
          drawCalls: Number((info1.render && info1.render.calls) || 0),
          triangles: Number((info1.render && info1.render.triangles) || 0),
          geometries: mem1.geometries,
          textures: mem1.textures,
          geomDelta: mem1.geometries - mem0.geometries,
          texDelta: mem1.textures - mem0.textures,
          heapMb: heap1,
          heapDeltaMb: (heap0 !== null && heap1 !== null) ? +(heap1 - heap0).toFixed(2) : null,
          leakWarn: (mem1.geometries > mem0.geometries) || (mem1.textures > mem0.textures)
        };
        return { ok: true, result: res };
      }
    }).catch(e => [{ result: { ok: false, error: String(e && e.message || e) } }]), 8000, [{ result: { ok: false, error: 'perf: deep timed out.' } }]);
    const out = (ex && ex[0] && ex[0].result) || { ok: false, error: 'No perf: deep result.' };
    if (!out.ok) return { ok: false, error: out.error || 'perf: deep failed.' };
    const r = out.result;
    r.ephemeralTab = Boolean(meta && meta.ephemeral);
    let budgetLine = 'PERF_BUDGET: NEW_BASELINE';
    try {
      const storeKey = 'rs_hans_perf_budget_v1';
      const budgets = JSON.parse(localStorage.getItem(storeKey) || '{}') || {};
      const zk = String(r.zone || 'unknown');
      const prev = budgets[zk];
      if (prev && typeof prev.drawCalls === 'number') {
        const warns = [];
        if (prev.drawCalls > 0 && r.drawCalls > prev.drawCalls * 1.2) warns.push('DC:' + prev.drawCalls + '->' + r.drawCalls);
        if (prev.triangles > 0 && r.triangles > prev.triangles * 1.2) warns.push('TRI:' + prev.triangles + '->' + r.triangles);
        if (prev.p95Ms > 1 && r.p95Ms > prev.p95Ms * 1.35) warns.push('P95:' + prev.p95Ms + 'ms->' + r.p95Ms + 'ms');
        budgetLine = warns.length
          ? ('PERF_BUDGET[' + zk + ']: REGRESSION(' + warns.join(', ') + ')')
          : ('PERF_BUDGET[' + zk + ']: OK (base DC=' + prev.drawCalls + ', TRI=' + prev.triangles + ', p95=' + prev.p95Ms + 'ms)');
      } else {
        budgets[zk] = { drawCalls: r.drawCalls, triangles: r.triangles, p95Ms: r.p95Ms, at: new Date().toISOString() };
        localStorage.setItem(storeKey, JSON.stringify(budgets));
        budgetLine = 'PERF_BUDGET[' + zk + ']: BASELINE_SAVED(DC=' + r.drawCalls + ', TRI=' + r.triangles + ', p95=' + r.p95Ms + 'ms)';
      }
      r.perfBudget = budgetLine;
    } catch (e) {
      budgetLine = 'PERF_BUDGET: UNAVAILABLE(' + String((e && e.message) || e).slice(0, 60) + ')';
      r.perfBudget = budgetLine;
    }
    return { ok: true, result: r, formatted: '[HANS PERF DEEP]\n' + budgetLine + '\n' + JSON.stringify(r, null, 2) };
    }, { requireRenderer: true });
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
    const mapSrc = files['world_25d/world_25d_map.js'] || '';
    if (mapSrc) {
      const reqMapFns = ['initMapLayer', 'rebuildVisibleChunks', 'renderMapDrivenFrame', 'buildRS25DFloorAtlas', 'buildCalderonColosseumAndStreets', 'buildCalderonBazaarAndCityBlocks', 'buildReachTownSetDressing', 'buildFrostholdAndHarborTowns', 'buildHarborTowns25D', 'buildCabinInteriorSetDressing', 'batchStaticGroup25D'];
      const missMapFns = reqMapFns.filter(fn => !new RegExp('\\bfunction\\s+' + fn + '\\b').test(mapSrc));
      if (missMapFns.length) issues.push('MAP_CORE_FNS_MISSING:' + missMapFns.join(','));
      if (!/register25D(?:MapWallObstacles|ObstacleList)/.test(mapSrc)) issues.push('MAP_COLLISION_REG_MISSING');
      if (!/_rs25dPerspBound/.test(mapSrc)) issues.push('MAP_PERSP_BIND_MISSING');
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
    const agySrc = files['hans_runtime/hans_agy_daemon.py'] || files['hans_agy_daemon.py'] || '';
    const agyCode = agySrc.replace(/^[ \t]*#.*$/gm, '');
    const watcherBlock = (agyCode.match(/(?:^|\r?\n)def\s+start_self_reload_watcher\b[\s\S]*?(?=\r?\n(?:def|class)\s+|$)/) || [''])[0];
    const hasOsExit = Boolean(agyCode && /\bos\._exit\s*\(/.test(agyCode));
    const hasWatcherExecv = Boolean(watcherBlock && /\bos\.execv\s*\(/.test(watcherBlock));
    const agySafe = !hasOsExit && !hasWatcherExecv;
    if (hasOsExit) issues.push('DAEMON_OS_EXIT_FORBIDDEN');
    if (hasWatcherExecv) issues.push('DAEMON_THREAD_EXECV_FORBIDDEN');
    const relayStatus = !hasRelay ? 'MISSING' : ((hasRelayDo && wranglerOk) ? 'OK' : 'WARN');
    const extGuardOk = manOk && agySafe && noAutoTabSpawn;
    const uiOnly = files['ui_renderer.js'] || '';
    const parityChecks = [
      ['wikiSkill', /openSkillWikiPage\s*\(/.test(uiOnly)],
      ['classicBox', /renderClassicalRightStoneBox/.test(uiOnly)],
      ['skillsTab', /renderSkillsTab/.test(uiOnly)],
      ['ritesInQuests', /renderCrucibleMutationsPanel/.test(uiOnly)]
    ];
    const parityMiss = parityChecks.filter(([, ok]) => !ok).map(([k]) => k);
    return [
      '[RS MULTI-DOMAIN ARCHITECTURE AUDIT v1] ' + new Date().toISOString(),
      'DOMAINS: 25D_FILES=' + w25dFiles.length + ' | UI_HATCH=' + hatchHits + ' | WEBGL_RAW_DPR=' + dprOverrides + ' | SHADOWS=' + shadowOn + ' | RELAY=' + relayStatus + ' | DISCORD_BOT_PY=' + botFiles + ' | HANS_INDEP=' + (indepOff ? 'OFF' : 'WARN') + ' | EXT_GUARD=' + (extGuardOk ? 'OK' : 'WARN'),
      'UI_PARITY: ' + (parityMiss.length ? ('WARN[' + parityMiss.join(',') + ']') : 'OK(4/4)'),
      'DOMAIN_FINDINGS: ' + (issues.length ? issues.join(' | ') : '0_ISSUES_CLEAN')
    ].join('\n');
  }

  async function buildExtendedAudit(kind) {
    const core = window.HansIdeCore;
    const files = (core && core.state && core.state.files) || {};
    const mode = String(kind || 'all').trim().toLowerCase();
    const out = [];
    if (mode === 'secrets' || mode === 'all') {
      const PUBLIC_RE = /^(?:index\.html|data_catalogs\.js|engine_core\.js|ui_renderer\.js|wiki_codex\.js|hans_dev_digest\.json|world_25d\/.*\.js|cloudflare_worker\/worker\.mjs)$/i;
      const SECRET_PATTERNS = [
        ['AIza_KEY', /\bAIza[0-9A-Za-z_-]{20,}\b/g],
        ['OPENAI_SK', /\bsk-[0-9A-Za-z_-]{20,}\b/g],
        ['GH_TOKEN', /\b(?:ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z]{20,}\b/g],
        ['SLACK_TOKEN', /\bxox[baprs]-[0-9A-Za-z-]{16,}\b/g],
        ['PRIV_KEY', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
        ['SERVICE_ROLE', /service_role['"]?\s*[:=]\s*['"][A-Za-z0-9._-]{20,}['"]/gi],
        ['JWT_TOKEN', /\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}\b/g],
        ['HARDCODED_ADMIN', /\b(?:HANS_ADMIN_SECRET|SESSION_SECRET)\s*[:=]\s*['"][^'"]{8,}['"]/g]
      ];
      const hits = [];
      for (const fname of Object.keys(files)) {
        if (!PUBLIC_RE.test(fname)) continue;
        const src = String(files[fname] || '');
        for (const [label, re] of SECRET_PATTERNS) {
          re.lastIndex = 0;
          const m = re.exec(src);
          if (m) {
            const ln = src.slice(0, m.index).split('\n').length;
            hits.push(label + '@' + fname + ':L' + ln);
          }
        }
      }
      out.push('[RS SECRETS DATA-DIODE AUDIT]\nSCANNED_PUBLIC_FILES: ' + Object.keys(files).filter(f => PUBLIC_RE.test(f)).length + '\nSECRET_HITS: ' + (hits.length ? hits.join(' | ') : '0_CLEAN'));
    }
    if (mode === 'assets' || mode === 'all') {
      const codeKeys = Object.keys(files).filter(f => /^(?:index\.html|data_catalogs\.js|engine_core\.js|ui_renderer\.js|wiki_codex\.js|world_25d\/.*\.js)$/i.test(f));
      const corpus = codeKeys.map(f => String(files[f] || '')).join('\n');
      const corpusLow = corpus.toLowerCase();
      let assetList = Array.isArray(core && core.state && core.state.assets) ? core.state.assets : (Array.isArray(core && core.state && core.state.assetPaths) ? core.state.assetPaths : []);
      if (!assetList.length && core && typeof core.daemonCall === 'function') {
        const inv = await withTimeout(core.daemonCall('/assets_inventory', 'GET', null, 4500), 4800, null).catch(() => null);
        if (inv && inv.ok && Array.isArray(inv.sprites)) assetList = inv.sprites;
      }
      const refMatches = [...new Set((corpus.match(/assets\/[A-Za-z0-9_./-]+\.(?:png|jpg|jpeg|webp|svg|gif|mp3|ogg|wav|mid)/gi) || []).map(s => s.toLowerCase()))];
      const normPath = (a) => String(typeof a === 'string' ? a : (a && (a.path || a.rel || a.name)) || '').replace(/\\/g, '/').toLowerCase();
      const assetSet = new Set(assetList.map(normPath).filter(Boolean));
      const zeroBytes = assetList.filter(a => a && typeof a === 'object' && Number(a.bytes ?? a.size) === 0).map(normPath).slice(0, 10);
      const oversized = assetList.filter(a => a && typeof a === 'object' && Number(a.bytes ?? a.size) > 1048576).map(a => normPath(a) + '(' + Math.round(Number(a.bytes ?? a.size) / 1024) + 'KB)').slice(0, 10);
      const missingRefs = assetSet.size ? refMatches.filter(r => !assetSet.has(r) && !assetSet.has(r.replace(/^assets\//, '')) && ![...assetSet].some(a => a.endsWith('/' + r.split('/').pop()))) : [];
      const unusedAll = assetSet.size ? [...assetSet].filter(a => { const fn = a.split('/').pop(); return fn && !corpusLow.includes(fn); }) : [];
      const unusedSample = unusedAll.slice(0, 12);
      out.push('[RS ASSETS AUDIT]\nDISK_ASSETS: ' + (assetSet.size || 'n/a') + ' | CODE_REFS: ' + refMatches.length + ' | MISSING_REFS: ' + (missingRefs.length ? missingRefs.slice(0, 15).join(', ') : '0_CLEAN') + ' | ZERO_BYTE: ' + (zeroBytes.length ? zeroBytes.join(', ') : '0_CLEAN') + ' | OVERSIZED(>1MB): ' + (oversized.length ? oversized.join(', ') : '0_CLEAN') + '\nORPHANED_COUNT: ' + unusedAll.length + (unusedSample.length ? ('\nUNUSED_SAMPLE(12): ' + unusedSample.join(', ')) : ''));
    }
    if (mode === 'wiki' || mode === 'all') {
      const catSrc = String(files['data_catalogs.js'] || '');
      const wikiSrc = String(files['wiki_codex.js'] || '');
      const extractEntries = (decl) => {
        const idx = catSrc.indexOf(decl);
        if (idx === -1) return [];
        const endIdx = catSrc.indexOf('\n];', idx);
        const slice = catSrc.slice(idx, endIdx > idx ? endIdx + 3 : idx + 12000);
        const items = [];
        const re = /\bid\s*:\s*['"]([a-z0-9_]+)['"](?:[\s\S]{0,160}?\bname\s*:\s*['"]([^'"]+)['"])?/gi;
        let m;
        while ((m = re.exec(slice)) !== null && items.length < 80) {
          if (!items.some(x => x.id === m[1])) items.push({ id: m[1], name: m[2] || '' });
        }
        return items;
      };
      const checks = [
        ['SKILLS', 'const SKILLS_LIST = ['],
        ['RACES', 'const RACES = ['],
        ['GODS', 'const GODS = ['],
        ['BIOMES', 'const BIOMES = ['],
        ['VOCATIONS', 'window.VOCATIONS_CATALOG = {'],
        ['PRAYERS', 'const ALL_PRAYERS_CATALOG = ['],
        ['COVENANTS', 'const ABYSSAL_COVENANTS_DATA = ['],
        ['RITES', 'window.CRUCIBLE_MUTATIONS_CATALOG = ['],
        ['ZONES', 'const MONSTER_ZONES = [']
      ];
      const wLow = wikiSrc.toLowerCase();
      const summary = checks.map(([lbl, decl]) => {
        const items = extractEntries(decl);
        if (!items.length) return lbl + ':n/a';
        const missing = items.filter(it => !wLow.includes(it.id.toLowerCase()) && (!it.name || !wLow.includes(it.name.toLowerCase()))).map(it => it.name || it.id);
        return lbl + ':' + (items.length - missing.length) + '/' + items.length + (missing.length ? ('(miss:' + missing.slice(0, 8).join(',') + ')') : '');
      });
      out.push('[RS WIKI COVERAGE AUDIT]\n' + summary.join(' | '));
    }
    if (mode === 'controls' || mode === 'all') {
      const uiSrc = String(files['ui_renderer.js'] || '');
      const mapSrc = String(files['world_25d/world_25d_map.js'] || '') + '\n' + String(files['engine_core.js'] || '');
      const ctxMenus = (uiSrc.match(/oncontextmenu\s*=|showContextMenu|buildContextMenu/gi) || []).length;
      const longCtxLabels = [...uiSrc.matchAll(/label\s*:\s*['"]([^'"]{48,})['"]/g)].slice(0, 8).map(m => m[1].slice(0, 52));
      const signpostDefs = (mapSrc.match(/signpost|getStageBuildingSignposts/gi) || []).length;
      const titleAttrs = (uiSrc.match(/\btitle\s*=\s*["'][^"']{3,}["']/gi) || []).length;
      const ariaLabels = (uiSrc.match(/\baria-label\s*=\s*["'][^"']{3,}["']/gi) || []).length;
      const hatchHits = (uiSrc.match(/repeating-linear-gradient/gi) || []).length;
      out.push('[RS CONTROLS & TOOLTIP AUDIT]\nCTX_MENU_REFS: ' + ctxMenus + ' | LONG_LABELS(>=48c): ' + longCtxLabels.length + (longCtxLabels.length ? (' [' + longCtxLabels.slice(0, 4).join(' ; ') + ']') : '') + '\nSIGNPOST_REFS: ' + signpostDefs + ' | TITLE_TOOLTIPS: ' + titleAttrs + ' | ARIA_LABELS: ' + ariaLabels + ' | HATCH_CSS: ' + (hatchHits || '0_CLEAN'));
    }
    if (mode === 'audio' || mode === 'all') {
      const allJs = Object.keys(files).filter(f => /\.(?:js|html)$/i.test(f) && !/^hans_extension\//i.test(f)).map(f => String(files[f] || '')).join('\n');
      const ctxHits = (allJs.match(/\b(?:AudioContext|webkitAudioContext)\b/g) || []).length;
      const audioTagHits = (allJs.match(/<audio\b|\bnew\s+Audio\(/gi) || []).length;
      const midiRefs = (allJs.match(/\b(?:midi|synth|oscillator|gainNode|createGain)\b/gi) || []).length;
      const muteRefs = (allJs.match(/\b(?:muted|isMuted|toggleMute|soundMuted|musicMuted|audioMuted)\b/gi) || []).length;
      const unlockRefs = (allJs.match(/\b(?:audioCtx\.resume|resume\(\)|pointerdown|gesture)\b/gi) || []).length;
      const highGains = [...allJs.matchAll(/gain\.value\s*=\s*([0-9]+(?:\.[0-9]+)?)/gi)].map(m => Number(m[1])).filter(v => v > 1.0);
      out.push('[RS AUDIO AUDIT]\nAUDIO_CTX: ' + ctxHits + ' | AUDIO_TAG: ' + audioTagHits + ' | MIDI_SYNTH_REFS: ' + midiRefs + ' | MUTE_REFS: ' + muteRefs + ' | GESTURE_UNLOCK_REFS: ' + unlockRefs + ' | GAIN_GT_1: ' + (highGains.length ? highGains.slice(0, 6).join(',') : '0_CLEAN'));
    }
    if (mode === 'release' || mode === 'manifest') {
      const fnv = (s) => {
        let h = 2166136261;
        for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
        return (h >>> 0).toString(16).padStart(8, '0');
      };
      const coreFiles = ['index.html', 'data_catalogs.js', 'engine_core.js', 'ui_renderer.js', 'wiki_codex.js', 'cloudflare_worker/worker.mjs', 'cloudflare_worker/supabase_schema.mjs'];
      const manifest = {
        generatedAt: new Date().toISOString(),
        totalFiles: Object.keys(files).length,
        coreHashes: Object.fromEntries(coreFiles.filter(f => files[f]).map(f => [f, { bytes: String(files[f]).length, hash: fnv(String(files[f]).replace(/\r\n/g, '\n')) }])),
        world25dCount: Object.keys(files).filter(f => /^world_25d\/.*\.js$/i.test(f)).length,
        extCount: Object.keys(files).filter(f => /^hans_extension\//i.test(f)).length,
        discordBotCount: Object.keys(files).filter(f => /^discord_bot\/.*\.py$/i.test(f)).length
      };
      out.push('[RS RELEASE MANIFEST]\n' + JSON.stringify(manifest, null, 2));
    }
    if (mode === 'nav') {
      const tour = await runXrayTour();
      if (!tour || !tour.ok || !tour.result || !Array.isArray(tour.result.zones)) {
        out.push('[RS NAV REACHABILITY AUDIT]\nSTATUS: NO_LIVE_TAB (' + ((tour && tour.error) || 'unavailable') + ')');
      } else {
        const zones = tour.result.zones;
        const fails = zones.filter(z => (z.blockedSigns && z.blockedSigns.length) || (z.unreachableSigns && z.unreachableSigns.length) || z.reachableTiles === 0);
        const lines = zones.map(z => z.zone + ': reach=' + z.reachableTiles + ' signs=' + z.signposts + ' blocked=' + (z.blockedSigns ? z.blockedSigns.length : 0) + ' unreach=' + (z.unreachableSigns ? z.unreachableSigns.length : 0) + ((z.unreachableSigns && z.unreachableSigns.length) ? (' [' + z.unreachableSigns.slice(0, 6).join(',') + ']') : ''));
        out.push('[RS NAV REACHABILITY AUDIT]\nSTATUS: ' + (fails.length ? ('FAIL(' + fails.length + '/' + zones.length + ')') : ('ALL_REACHABLE(' + zones.length + '/' + zones.length + ')')) + '\n' + lines.join('\n'));
      }
    }
    return out.join('\n\n') || '[RS EXTENDED AUDIT] No matching mode: ' + mode;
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
    let rtShared = 0, rtUnloaded = [];
    if (saveFn && loadFn) {
      const sKeys = [...new Set([...eng.slice(saveFn.start, saveFn.end).matchAll(/\bstate\.([a-zA-Z0-9_]+)/g)].map(x => x[1]))];
      const lSet = new Set([...eng.slice(loadFn.start, loadFn.end).matchAll(/\b([a-zA-Z0-9_]+)/g)].map(x => x[1]));
      rtShared = sKeys.filter(k => lSet.has(k)).length;
      rtUnloaded = sKeys.filter(k => !lSet.has(k)).slice(0, 10);
    }
    return [
      '[RS SAVE-COMPAT & CORE LAWS AUDIT v1] ' + new Date().toISOString(),
      'SAVE_KEY: ' + (eng.includes('runestone_save_v2') ? 'runestone_save_v2' : 'MISSING') + ' | SACRED_IDS: 6_CHECKED | ROUNDTRIP_FIELDS: 3_CHECKED',
      'SAVE_ROUNDTRIP_MAP: SHARED=' + rtShared + (rtUnloaded.length ? (' | UNLOADED_ADVISORY=' + rtUnloaded.join(',')) : ' | ALL_MATCHED'),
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
    if (targetFiles.some(f => (/^(?:discord_bot|cloudflare_worker|hans_extension|hans_runtime)\/|(?:hans_agy_daemon|hans_native_host|install_hans_native_host)\.py$/i.test(f))) && !gates.includes('Domain_Audit')) gates.push('Domain_Audit');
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
      const tierSet = new Set();
      for (const fp of changed) {
        if (/^hans_extension\/(?:ide_core|ide_diagnostics|ide_autopilot)\.js$/i.test(fp)) tierSet.add('hmr');
        else if (/^hans_extension\/content_bridge\.js$/i.test(fp)) tierSet.add('bridge');
        else if (/^hans_extension\/(?:sidepanel\.js|sidepanel\.html)$/i.test(fp)) tierSet.add('panel');
        else if (/^hans_extension\/(?:background\.js|manifest\.json)$/i.test(fp)) tierSet.add('ext_hard');
        else if (/^(?:hans_runtime\/|hans_.*\.py$)/i.test(fp)) tierSet.add('daemon');
      }
      if ((tierSet.has('panel') && tierSet.has('daemon')) || (tierSet.has('ext_hard') && tierSet.size > 1)) {
        reasons.push('MIXED_RELOAD_TIERS[' + [...tierSet].join('+') + ']');
      }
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
    const gameTouched = changed.some(f => !/^(?:hans_extension\/|hans_runtime\/|hans_agy_daemon\.py$|hans_native_host\.py$|install_hans_native_host\.py$|runestone_ide\.html$|discord_bot\/|cloudflare_worker\/)/i.test(f));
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
    const secretRe = new RegExp('(?:AI' + 'za[0-9A-Za-z_-]{35}|gh' + 'p_[0-9A-Za-z]{36}|gs' + 'k_[0-9A-Za-z]{32,}|sk-[0-9A-Za-z]{32,})');
    const diodeRe = /(?:hans_runtime\/|\.hans_ipc\/|(?:127\.0\.0\.1|0\.0\.0\.0):18991)/i;
    for (const fp of changed) {
      if (fp === 'hans_extension/ide_diagnostics.js') continue;
      const body = String(files[fp] || '');
      if (secretRe.test(body)) reasons.push('SECRET_LITERAL_LEAK[' + fp + ']');
      if (!/^(?:hans_extension\/|hans_runtime\/|hans_agy_daemon\.py$|hans_native_host\.py$|install_hans_native_host\.py$|runestone_ide\.html$|discord_bot\/|cloudflare_worker\/)/i.test(fp) && diodeRe.test(body)) {
        reasons.push('DATA_DIODE_LEAK[' + fp + ']');
      }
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
    const ag = String(f['hans_runtime/hans_agy_daemon.py'] || f['hans_agy_daemon.py'] || '');
    const wd = String(f['hans_runtime/hans_watchdog.py'] || f['hans_watchdog.py'] || '');
    const ca = String(f['hans_runtime/hans_control_app.py'] || f['hans_control_app.py'] || '');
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
      { name: 'PerpetualSelfAnalysisAndCrossChatContinuity', ok: /analyzeHansOpportunities/.test(ap) && /buildSelfAuditReport/.test(ap) && /verifiedFindings/.test(ap) && /passNumber/.test(ap) && /self_audit/.test(dg) && (!ag || /"verifiedFindings"/.test(ag)), detail: 'self-audit+opportunities+cross-chat-findings+pass-counter' },
      { name: 'AgyAutoHealAndLockGuard', ok: /@hans-lock-start:\s*agy_auto_heal/.test(co) && /@hans-lock-end:\s*agy_auto_heal/.test(co) && /@hans-lock-start:\s*autopilot_agy_write_heal/.test(ap) && /@hans-lock-end:\s*autopilot_agy_write_heal/.test(ap) && /restartAgyDaemon\(\{\s*force:\s*true/.test(co) && /_hansRestartAgy\(\{\s*force:\s*true/.test(ap), detail: 'locked-auto-heal+forced-cold-start' },
      { name: 'NativeHostAndLateCodeBlockGuards', ok: /native_host_timeout/.test(bg) && /st\.codeBlocks\.length/.test(cb) && /hans_native_host\\\.py/.test(dg) && (!(f['hans_runtime/hans_native_host.py'] || f['hans_native_host.py']) || /os\.unlink\(tmp_dest\)/.test(String(f['hans_runtime/hans_native_host.py'] || f['hans_native_host.py']))), detail: 'native-timeout+tmp-cleanup+codeblock-sig' },
      { name: 'PacketPrefixAndPreApplyAiGuards', ok: /const\s+stripPktHdr\s*=/.test(ap) && /pktRe\.test\(stripPktHdr\(/.test(ap) && (ap.match(/await\s+checkPreApplyAiAdvisors\(/g) || []).length >= 3 && /jobs\.push\(callGeminiDirect\(/.test(ap) && /RISK\|BUG\|FAIL\|BLOCK\|CRITICAL/.test(ap) && /core\.recordHealth\('patchFails',\s*'pre_apply_ai_risk'\)/.test(ap) && !/const\s+hasSmellMatch\s*=\s*smells\b/.test(ap), detail: 'pkt-prefix+3-path-pre-apply-ai+parallel-gemini+smell-scope' },
      { name: 'UserTypingAndRollbackTruthGuards', ok: /onTrustedUserComposerInput/.test(cb) && /__hansLastUserKeyAt\s*=\s*Date\.now\(\)/.test(cb) && /skippedUserDraft/.test(cb) && /playtest\[_ \]tim/.test(ap) && /noGameTabErr/.test(ap) && /readyState\s*===\s*'complete'/.test(dg), detail: 'trusted-key-tracking+draft-gate+timeout-and-notab-guards' },
      { name: 'DesktopBridgeAndCleanAdvisorGuards', ok: (!(f['hans_runtime/hans_desktop_agent.py'] || f['hans_desktop_agent.py']) || /def\s+execute_desktop_action/.test(String(f['hans_runtime/hans_desktop_agent.py'] || f['hans_desktop_agent.py']))) && (!ag || /\/desktop\/status/.test(ag)) && /getDesktopStatus/.test(co) && /runDesktopAction/.test(co) && !/start python3 hans_agy_daemon/.test(co + '\n' + ap) && /isUnverifiableText/.test(ap) && /if\s*\(_diffExcerpt\)/.test(ap) && !/HANS_FOCUS_OR_OPEN_IDE/.test(String(f['hans_extension/sidepanel.js'] || '')) && !/Click 📂 Mount/.test(String(f['hans_extension/sidepanel.js'] || '')) && /__hansLastUserKeyAt\s*=\s*0/.test(cb) && /awaitingModelReply\s*\?\s*'A:'/.test(cb), detail: 'desktop-bridge+clean-advisors+no-nudge-tab-steal+enter-reset' },
      { name: 'SingleWinnerHttpAdvisorAndStallGuards', ok: (!ag || /WRITE_LOCK\s*=\s*threading\.RLock\(\)/.test(ag)) && /primaryBase/.test(co) && /winnerBase/.test(co) && /buildAdvisorPatchContext/.test(ap) && /_pendingAdvisorCritiques/.test(ap) && /_cachedRepliesEntries/.test(ap) && /!isPostActionDelay/.test(ap) && /hasDeferredBgCache/.test(ap) && /_lastDomMutAt\s*=\s*Date\.now\(\)/.test(cb) && /detachedClone/.test(dg), detail: 'write-lock+single-winner-http+advisor-ctx+stall-and-soak-isolation' },
      { name: 'IdempotentApplyAndKnowledgeSchemaGuards', ok: (!ag || (/_safe_int/.test(ag) && /"efficiency"/.test(ag) && /"pendingFailures"/.test(ag) && /for\s+sub_dir\s+in\s+\(["']hans_runtime["'],\s*["']hans_extension["']\)/.test(ag))) && /lastAppliedPatchSig/.test(co) && /_hasWarmLiveFiles/.test(co) && /isExplicitPacketBlock/.test(ap) && /hasLinePatchHeader/.test(ap) && /MAP_CORE_FNS_MISSING/.test(dg), detail: 'safe-int-knowledge+hmr-warm-files+idempotent-apply+pkt-guard+map-invariant+runtime-backup' },
      { name: 'WatchdogAndLocalQaReconnectGuards', ok: /heartbeat\.json/.test(co) && /<=\s*25000/.test(co) && /_hans_req_id/.test(co) && /HANS_DAEMON_FETCH/.test(co) && /__hansKeepaliveTimer/.test(co) && (!ag || (/_hans_req_id/.test(ag) && /_RECENT_POST_REQS/.test(ag) && /hans_watchdog\.py/.test(ag) && /\(8085,\s*8888,\s*8080\)/.test(ag))) && (!wd || (/def\s+_reclaim_hung_daemon/.test(wd) && /127\.0\.0\.1:8080/.test(wd) && /came_back/.test(wd) && /except\s+Exception\s+as\s+loop_exc/.test(wd))) && (!ca || (/close_window_keep_daemon/.test(ca) && /run_monitor_loop/.test(ca))) && /liveLocalUrl/.test(dg) && /scoreQaTab/.test(dg), detail: 'watchdog-reclaim+multiport+req-dedupe+local-qa-origin' },
      { name: 'ZombieReloadAndAskIsolationGuards', ok: /function\s+readHansIpcDiagnostics/.test(co) && /function\s+queueWatchdogRecycleIfStale/.test(co) && /ipc_diag/.test(ap) && (!ag || (/def\s+_schedule_hard_reload/.test(ag) && /_LAST_IPC_TICK_TS/.test(ag) && /daemon_reloading_or_ipc_stalled/.test(ag) && /hans_agy_readonly/.test(ag))) && (!wd || (/--recycle/.test(wd) && /ipc_age_sec/.test(wd))) && (!ca || /def\s+_ensure_watchdog_alive/.test(ca)), detail: 'hard-reload+zombie-503+ask-tmp-cwd+ipc-diag+co-supervision' },
      { name: 'SelfProtectionAndLoopGuards', ok: (() => {
        const trailingRe = /\[HANS_STANDBY\]\s*$/i;
        const stripRetry = (s) => String(s || '').replace(/(?:\s*\[Hans Undelivered-Reply Re-send #\d+[^\]]*\])+$/gi, '').trimEnd();
        const behOk = trailingRe.test('Done.\n\n[HANS_STANDBY]') && !trailingRe.test('Do not emit [HANS_STANDBY] mid-plan.') && stripRetry('hi [Hans Undelivered-Reply Re-send #2 | rev 12]') === 'hi';
        return behOk && /ZERO_BEHAVIORAL_DIFF/.test(ap) && /NEW_EMPTY_CATCH/.test(ap) && /_nudgeCountByHash/.test(ap) && /_lastNudgedReplySig/.test(ap) && /_trailingStandby/.test(ap) && /SECRET_LITERAL_LEAK/.test(dg) && /DATA_DIODE_LEAK/.test(dg) && /MIXED_RELOAD_TIERS/.test(dg) && /MAP_COLLISION_REG_MISSING/.test(dg);
      })(), detail: 'anti-churn+loop-breaker+standby-beh+secret-diode+tier-gate' }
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
          const auditRigMesh = (root) => {
            let nanVerts = 0, badNormals = 0, outlines = 0, thinOutlines = 0;
            if (!root) return { nanVerts, badNormals, outlines, thinOutlines };
            root.traverse((n) => {
              if (!n.isMesh || !n.geometry) return;
              const pos = n.geometry.attributes && n.geometry.attributes.position;
              if (pos && pos.array) {
                for (let i = 0; i < pos.array.length; i += 3) {
                  if (!Number.isFinite(pos.array[i]) || !Number.isFinite(pos.array[i + 1]) || !Number.isFinite(pos.array[i + 2])) nanVerts++;
                }
              }
              const norm = n.geometry.attributes && n.geometry.attributes.normal;
              if (norm && norm.array) {
                for (let i = 0; i < norm.array.length; i += 3) {
                  const nx = norm.array[i], ny = norm.array[i + 1], nz = norm.array[i + 2];
                  if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz) || (nx * nx + ny * ny + nz * nz) < 0.01) badNormals++;
                }
              }
              const mats = Array.isArray(n.material) ? n.material : [n.material];
              const isOutline = /outline|ink/i.test(String(n.name || '')) || mats.some(m => m && (m.side === 1 || /outline|ink/i.test(String(m.name || ''))));
              if (isOutline) {
                outlines++;
                const s = n.scale ? Math.max(Math.abs(n.scale.x), Math.abs(n.scale.y), Math.abs(n.scale.z)) : 1;
                if (s > 0 && s < 1.005) thinOutlines++;
              }
            });
            return { nanVerts, badNormals, outlines, thinOutlines };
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
            const rigAudit = auditRigMesh(h && h.root);
            let headBox = null, clipFlag = false;
            if (h && h.head && window.THREE) {
              h.root.updateMatrixWorld(true);
              const b3 = new window.THREE.Box3().setFromObject(h.head);
              const hHeight = Math.max(0.01, b3.max.y - b3.min.y);
              headBox = { w: +(b3.max.x - b3.min.x).toFixed(3), h: +hHeight.toFixed(3), d: +(b3.max.z - b3.min.z).toFixed(3), maxY: +b3.max.y.toFixed(3) };
              if (h.torso) {
                const t3 = new window.THREE.Box3().setFromObject(h.torso);
                if (b3.min.y < t3.max.y - 0.35 * hHeight) clipFlag = true;
              }
            }
            panelStats.push({ label, tier: pTier, style: pStyle, hair: st.identity ? st.identity.hairStyle : 0, buildMs: bMs, headMeshes: headC.meshes, headTris: headC.tris, torsoMeshes: torsoC.meshes, torsoTris: torsoC.tris, totalTris: totC.tris, headBox, rigAudit, clipFlag });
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
          const totNan = panelStats.reduce((s, p) => s + ((p.rigAudit && p.rigAudit.nanVerts) || 0), 0);
          const totBadN = panelStats.reduce((s, p) => s + ((p.rigAudit && p.rigAudit.badNormals) || 0), 0);
          const totOut = panelStats.reduce((s, p) => s + ((p.rigAudit && p.rigAudit.outlines) || 0), 0);
          const totThin = panelStats.reduce((s, p) => s + ((p.rigAudit && p.rigAudit.thinOutlines) || 0), 0);
          const totClip = panelStats.filter(p => p.clipFlag).length;
          const summary = '[HANS CHARACTER VISUAL CONTACT SHEET — mode=' + cfg.mode.toUpperCase() + ' | race=' + useRace + ' (' + useGender + ') | maxBuild=' + maxBuildMs + 'ms' + (maxBuildMs > 60 ? ' ⚠️SLOW_BUILD' : '') + ']\n' +
            '- Panels (' + panelStats.length + '): ' + panelStats.map(p => p.label + '[M=' + (cfg.mode === 'hair' ? p.headMeshes : p.torsoMeshes) + ',Tri=' + p.totalTris + ']').join(' | ') +
            '\n- Rig Integrity: nanVerts=' + totNan + ' | badNormals=' + totBadN + ' | outlines=' + totOut + (totThin ? '(thin:' + totThin + ')' : '') + ' | clipFlags=' + totClip +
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

  async function runXrayProbe(rawSpec) {
    const spec = String(rawSpec || '').trim().toLowerCase();
    const want2d = !spec || /\b(?:all|both|2d|ui|dom|layout)\b/.test(spec);
    const want3d = !spec || /\b(?:all|both|3d|2\.5d|25d|scene|world)\b/.test(spec);
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) {
      return { ok: false, error: 'Chrome scripting API unavailable for xray.' };
    }
    let gameTab = null;
    try {
      const allTabs = await chrome.tabs.query({ currentWindow: true });
      const cands = allTabs.filter(t => t && t.id && !/^(?:chrome(?:-extension)?:|devtools:|about:|edge:)|gemini\.google\.com/i.test(String(t.url || '')))
        .sort((a, b) => Number(/runestone|index\.html|127\.0\.0\.1|localhost|^file:/i.test(String(b.url || '') + ' ' + String(b.title || ''))) - Number(/runestone|index\.html|127\.0\.0\.1|localhost|^file:/i.test(String(a.url || '') + ' ' + String(a.title || ''))));
      for (const t of cands.slice(0, 8)) {
        const probe = await withTimeout(chrome.scripting.executeScript({
          target: { tabId: t.id }, world: 'MAIN',
          func: () => Boolean(document.readyState === 'complete' && window.state)
        }).catch(() => null), 1800, null);
        if (probe && probe[0] && probe[0].result) { gameTab = t; break; }
      }
    } catch (e) {
      return { ok: false, error: String(e && e.message || e) };
    }
    if (!gameTab) return { ok: false, error: 'No live RuneStone game tab found for xray.' };
    const execRes = await withTimeout(chrome.scripting.executeScript({
      target: { tabId: gameTab.id }, world: 'MAIN',
      args: [Boolean(want2d), Boolean(want3d)],
      func: (do2d, do3d) => {
        const r = (n) => Math.round((Number(n) || 0) * 10) / 10;
        const out = { ok: true, ts: new Date().toISOString(), url: location.href, viewport: { w: window.innerWidth, h: window.innerHeight } };
        const st = window.state || {};
        const _stg = st.stage || {};
        const _mode = _stg.mode;
        const _rId = _stg.estateBiome || _stg.kingdomId || (st.identity && st.identity.biome) || 'whitecrag';
        const _zone = _mode === 'calderon' ? 'calderon' : (_mode === 'wilds' ? 'wilds' : (_mode === 'monster' ? ('floor_' + (_stg.tier ?? 0)) : (_mode === 'guild' ? (_stg.guildId || 'guild') : _rId)));
        out.uiState = {
          zone: _zone,
          mode: _mode || '',
          classicUiMode: Boolean(st.classicUiMode),
          activeTab: st.activeTab || 'map',
          classicRightTab: st.classicRightTab || '',
          classicViewportTab: st.classicViewportTab || null
        };
        if (do2d) {
          const dupIds = [];
          const seenId = new Map();
          document.querySelectorAll('[id]').forEach(el => {
            const id = el.id;
            if (!id) return;
            const c = (seenId.get(id) || 0) + 1;
            seenId.set(id, c);
            if (c === 2) dupIds.push(id);
          });
          const clipped = [];
          const offscreen = [];
          const deadControls = [];
          const visControls = [];
          const nodes = document.querySelectorAll('button, [role="button"], a, input, select, main, section, aside, .card, .panel, .modal, .deck, #classicBottomChatbox');
          for (let i = 0; i < nodes.length; i++) {
            const el = nodes[i];
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0 || (!el.offsetParent && cs.position !== 'fixed')) continue;
            const rect = el.getBoundingClientRect();
            const isCtrl = /^(?:BUTTON|A|INPUT|SELECT)$/.test(el.tagName) || el.getAttribute('role') === 'button';
            const tag = el.tagName.toLowerCase() + (el.id ? ('#' + el.id) : (el.className && typeof el.className === 'string' ? ('.' + el.className.trim().split(/\s+/).slice(0, 2).join('.')) : ''));
            if (rect.width <= 0 || rect.height <= 0) {
              if (isCtrl && deadControls.length < 12) deadControls.push({ tag, w: r(rect.width), h: r(rect.height), label: String(el.textContent || '').trim().slice(0, 24) });
              continue;
            }
            if ((el.scrollWidth > el.clientWidth + 4 && cs.overflowX === 'hidden') || (el.scrollHeight > el.clientHeight + 4 && cs.overflowY === 'hidden')) {
              if (clipped.length < 14) clipped.push({ tag, cw: el.clientWidth, sw: el.scrollWidth, ch: el.clientHeight, sh: el.scrollHeight });
            }
            if (rect.right > window.innerWidth + 4 || rect.left < -4) {
              if (offscreen.length < 12) offscreen.push({ tag, x: r(rect.left), right: r(rect.right), vw: window.innerWidth });
            }
            if (isCtrl && visControls.length < 60 && rect.width >= 8 && rect.height >= 8 && rect.bottom > 0 && rect.top < window.innerHeight) {
              visControls.push({ tag, label: String(el.textContent || '').trim().slice(0, 20), l: rect.left, t: rect.top, r: rect.right, b: rect.bottom, z: cs.zIndex });
            }
          }
          const overlaps = [];
          for (let i = 0; i < visControls.length && overlaps.length < 10; i++) {
            const a = visControls[i];
            for (let j = i + 1; j < visControls.length && overlaps.length < 10; j++) {
              const b = visControls[j];
              const ox = Math.min(a.r, b.r) - Math.max(a.l, b.l);
              const oy = Math.min(a.b, b.b) - Math.max(a.t, b.t);
              if (ox > 6 && oy > 6) {
                overlaps.push({ a: a.tag, b: b.tag, ox: r(ox), oy: r(oy), az: a.z, bz: b.z });
              }
            }
          }
          out.dom2d = {
            dupIds: dupIds.slice(0, 12),
            clipped,
            offscreen,
            deadControls,
            overlaps,
            visibleControlCount: visControls.length
          };
        }
        if (do3d) {
          const eng = window._rs25d || window.RS25D || window.rs25d || null;
          const scene = (eng && eng.scene) || window.rs25dScene || null;
          const rend = (eng && eng.renderer) || window.rs25dRenderer || null;
          const cam = (eng && eng.camera) || window.rs25dCamera || null;
          const cvs = document.querySelector('canvas');
          const cRect = cvs ? cvs.getBoundingClientRect() : null;
          const s3 = {
            active: Boolean(eng || scene || rend),
            canvas: cRect ? { w: r(cRect.width), h: r(cRect.height), x: r(cRect.left), y: r(cRect.top) } : null,
            drawCalls: (rend && rend.info && rend.info.render) ? rend.info.render.calls : null,
            triangles: (rend && rend.info && rend.info.render) ? rend.info.render.triangles : null,
            camera: (cam && cam.position) ? { x: r(cam.position.x), y: r(cam.position.y), z: r(cam.position.z) } : null,
            player: (st.stage && st.stage.playerTile && typeof st.stage.playerTile.x === 'number') ? { x: r(st.stage.playerTile.x), y: r(st.stage.playerTile.y) } : null,
            groups: 0, meshes: 0, hidden: 0, nanTransforms: [], floatWarnings: []
          };
          if (scene && Array.isArray(scene.children)) {
            const stack = scene.children.slice(0, 200);
            let visited = 0;
            while (stack.length && visited < 450) {
              const o = stack.pop();
              if (!o) continue;
              visited++;
              if (!o.visible) { s3.hidden++; continue; }
              if (o.isMesh) s3.meshes++; else s3.groups++;
              const p = o.position, sc = o.scale;
              if (p && (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z))) {
                if (s3.nanTransforms.length < 8) s3.nanTransforms.push(o.name || o.type || 'node');
              }
              if (sc && (!Number.isFinite(sc.x) || !Number.isFinite(sc.y) || !Number.isFinite(sc.z))) {
                if (s3.nanTransforms.length < 8) s3.nanTransforms.push((o.name || o.type || 'node') + ':scale');
              }
              if (p && p.y > 0.35 && o.parent === scene && o.isMesh && s3.floatWarnings.length < 8) {
                s3.floatWarnings.push({ name: o.name || o.type || 'mesh', x: r(p.x), y: r(p.y), z: r(p.z) });
              }
              if (Array.isArray(o.children) && o.children.length) {
                for (let k = 0; k < Math.min(o.children.length, 40); k++) stack.push(o.children[k]);
              }
            }
            s3.visited = visited;
          }
          out.scene3d = s3;
        }
        return out;
      }
    }).catch(e => [{ result: { ok: false, error: String(e && e.message || e) } }]), 10000, [{ result: { ok: false, error: 'X-ray probe timed out.' } }]);
    const res = (execRes && execRes[0] && execRes[0].result) || { ok: false, error: 'No result from xray script.' };
    if (!res.ok) return { ok: false, error: res.error || 'X-ray failed.' };
    const wantMap = /\b(?:map|overhead|blueprint|collision)\b/.test(spec);
    const wantBounds = /\b(?:bounds|bbox|clip|ground)\b/.test(spec);
    const imgs = [];
    if (wantMap || wantBounds) {
      const ex2 = await withTimeout(chrome.scripting.executeScript({
        target: { tabId: gameTab.id }, world: 'MAIN',
        args: [Boolean(wantMap), Boolean(wantBounds)],
        func: (doMap, doBounds) => {
          const r = (n) => Math.round((Number(n) || 0) * 10) / 10;
          const st = window.state || {};
          const _stg = st.stage || {};
          const _mode = _stg.mode;
          const _rId = _stg.estateBiome || _stg.kingdomId || (st.identity && st.identity.biome) || 'whitecrag';
          const _zone = _mode === 'calderon' ? 'calderon' : (_mode === 'wilds' ? 'wilds' : (_mode === 'monster' ? ('floor_' + (_stg.tier || 0)) : (_mode === 'guild' ? (_stg.guildId || 'guild') : _rId)));
          const extra = {};
          if (doBounds) {
            const engB = window._rs25d || window.RS25D || window.rs25d || null;
            const sceneB = (engB && engB.scene) || window.rs25dScene || null;
            const T = window.THREE || null;
            const bRes = { checked: 0, floating: [], sunk: [], outOfBounds: [], overlaps: [], heroGrounding: null, blockedDoorways: [], supported: Boolean(sceneB && T && typeof T.Box3 === 'function') };
            if (bRes.supported && Array.isArray(sceneB.children)) {
              const box = new T.Box3(), ctr = new T.Vector3(), sz = new T.Vector3();
              const solidBoxes = [];
              const stack = sceneB.children.slice(0, 120);
              let visited = 0;
              while (stack.length && visited < 400 && bRes.checked < 180) {
                const obj = stack.pop();
                if (!obj || !obj.visible || obj.isLight || obj.isCamera) continue;
                visited++;
                if (obj.isMesh) {
                  try {
                    box.setFromObject(obj);
                    if (!box.isEmpty()) {
                      box.getCenter(ctr); box.getSize(sz);
                      if (Number.isFinite(ctr.x) && Number.isFinite(ctr.y) && Number.isFinite(ctr.z)) {
                        bRes.checked++;
                        const nm = String(obj.name || obj.type || 'mesh').slice(0, 32);
                        if (box.min.y > 0.35 && bRes.floating.length < 12) bRes.floating.push({ name: nm, minY: r(box.min.y), x: r(ctr.x), z: r(ctr.z) });
                        if (box.max.y < -0.5 && bRes.sunk.length < 12) bRes.sunk.push({ name: nm, maxY: r(box.max.y), x: r(ctr.x), z: r(ctr.z) });
                        if ((Math.abs(ctr.x) > 220 || Math.abs(ctr.z) > 220) && bRes.outOfBounds.length < 12) bRes.outOfBounds.push({ name: nm, x: r(ctr.x), z: r(ctr.z) });
                        if (solidBoxes.length < 60 && sz.y >= 0.35 && sz.x >= 0.8 && sz.z >= 0.8 && sz.x < 40 && sz.z < 40) {
                          solidBoxes.push({ name: nm, box: box.clone(), parent: obj.parent });
                        }
                      }
                    }
                  } catch (_) {}
                } else if (Array.isArray(obj.children) && obj.children.length) {
                  for (let k = 0; k < Math.min(obj.children.length, 60); k++) stack.push(obj.children[k]);
                }
              }
              for (let i = 0; i < solidBoxes.length && bRes.overlaps.length < 12; i++) {
                for (let j = i + 1; j < solidBoxes.length && bRes.overlaps.length < 12; j++) {
                  if (solidBoxes[i].parent && solidBoxes[i].parent === solidBoxes[j].parent) continue;
                  if (solidBoxes[i].box.intersectsBox(solidBoxes[j].box)) {
                    bRes.overlaps.push({ a: solidBoxes[i].name, b: solidBoxes[j].name });
                  }
                }
              }
              if (engB && engB.heroGroup) {
                try {
                  const hb = new T.Box3().setFromObject(engB.heroGroup);
                  if (!hb.isEmpty()) bRes.heroGrounding = { minY: r(hb.min.y), maxY: r(hb.max.y), grounded: Math.abs(hb.min.y) <= 0.25 };
                } catch (_) {}
              }
              if (typeof window.getStageBuildingSignposts === 'function' && typeof window.isStageTileBlocked === 'function') {
                const sgs = window.getStageBuildingSignposts() || [];
                for (let i = 0; i < sgs.length && bRes.blockedDoorways.length < 12; i++) {
                  const sg = sgs[i];
                  if (!sg || typeof sg.gx !== 'number' || typeof sg.gy !== 'number') continue;
                  const dirs = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
                  const open = dirs.some(([dx, dy]) => !window.isStageTileBlocked(sg.gx + dx, sg.gy + dy, 0.2));
                  if (!open) bRes.blockedDoorways.push(sg.id || sg.label || 'door_' + i);
                }
              }
            }
            extra.bounds3d = bRes;
          }
          if (doMap) {
            const isCal = _zone === 'calderon', gw = isCal ? 128 : 64, gh = isCal ? 128 : 48, step = isCal ? 2 : 1;
            const cvs = document.createElement('canvas'); cvs.width = 768; cvs.height = 512;
            const ctx = cvs.getContext('2d'), cw = cvs.width / (gw / step), ch = (cvs.height - 28) / (gh / step);
            let blockedCount = 0, walkableCount = 0, blockedSigns = 0;
            const hasBlk = typeof window.isStageTileBlocked === 'function';
            ctx.fillStyle = '#0f1216'; ctx.fillRect(0, 0, cvs.width, cvs.height);
            for (let gy = 0; gy < gh; gy += step) {
              for (let gx = 0; gx < gw; gx += step) {
                const blk = hasBlk ? Boolean(window.isStageTileBlocked(gx, gy, 0.25)) : false;
                if (blk) blockedCount++; else walkableCount++;
                ctx.fillStyle = blk ? '#2d3440' : '#d8d2c5';
                ctx.fillRect((gx / step) * cw, (gy / step) * ch, Math.ceil(cw), Math.ceil(ch));
              }
            }
            const lms = (isCal && window.CALDERON_CAPITAL_LAYOUT && Array.isArray(window.CALDERON_CAPITAL_LAYOUT.landmarks)) ? window.CALDERON_CAPITAL_LAYOUT.landmarks : [];
            ctx.font = 'bold 10px monospace';
            for (let i = 0; i < lms.length; i++) {
              const lm = lms[i]; if (!lm || typeof lm.gx !== 'number' || typeof lm.gy !== 'number') continue;
              const px = (lm.gx / gw) * cvs.width, py = (lm.gy / gh) * (cvs.height - 28);
              ctx.fillStyle = '#3b82f6'; ctx.fillRect(px - 3, py - 3, 6, 6);
              ctx.fillStyle = '#111827'; ctx.fillText(String(lm.label || lm.name || lm.id || '').slice(0, 14), px + 5, py + 3);
            }
            const signs = typeof window.getStageBuildingSignposts === 'function' ? window.getStageBuildingSignposts() : [];
            for (let i = 0; i < signs.length; i++) {
              const sg = signs[i]; if (!sg || typeof sg.gx !== 'number' || typeof sg.gy !== 'number') continue;
              const sBlk = hasBlk && Boolean(window.isStageTileBlocked(sg.gx, sg.gy, 0.2)); if (sBlk) blockedSigns++;
              const px = (sg.gx / gw) * cvs.width, py = (sg.gy / gh) * (cvs.height - 28);
              ctx.fillStyle = sBlk ? '#ef4444' : '#f59e0b';
              ctx.beginPath(); ctx.moveTo(px, py - 5); ctx.lineTo(px + 5, py); ctx.lineTo(px, py + 5); ctx.lineTo(px - 5, py); ctx.closePath(); ctx.fill();
            }
            const pt = _stg.playerTile;
            if (pt && typeof pt.x === 'number' && typeof pt.y === 'number') {
              const px = (pt.x / gw) * cvs.width, py = (pt.y / gh) * (cvs.height - 28);
              ctx.strokeStyle = '#10b981'; ctx.lineWidth = 2;
              ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.stroke();
              ctx.beginPath(); ctx.moveTo(px - 10, py); ctx.lineTo(px + 10, py); ctx.moveTo(px, py - 10); ctx.lineTo(px, py + 10); ctx.stroke();
            }
            ctx.fillStyle = '#0b0e12'; ctx.fillRect(0, cvs.height - 28, cvs.width, 28);
            ctx.fillStyle = '#e5e7eb'; ctx.font = '12px monospace';
            ctx.fillText('ZONE:' + _zone + ' WALK:' + walkableCount + ' BLK:' + blockedCount + ' SIGNS:' + signs.length + '(BLK:' + blockedSigns + ') PLAYER:' + (pt ? (r(pt.x) + ',' + r(pt.y)) : 'n/a'), 10, cvs.height - 10);
            extra.mapMeta = { zone: _zone, gridW: gw, gridH: gh, sampleStep: step, walkable: walkableCount, blocked: blockedCount, landmarks: lms.length, signposts: signs.length, blockedSignposts: blockedSigns };
            try { extra.mapImage = cvs.toDataURL('image/png'); } catch (_) {}
          }
          return extra;
        }
      }).catch(() => null), 12000, null);
      const exObj = ex2 && ex2[0] && ex2[0].result;
      if (exObj) {
        if (exObj.bounds3d) res.bounds3d = exObj.bounds3d;
        if (exObj.mapMeta) res.mapMeta = exObj.mapMeta;
        if (exObj.mapImage) imgs.push(exObj.mapImage);
      }
    }
    return { ok: true, result: res, images: imgs, formatted: '[HANS X-RAY REPORT]\n' + JSON.stringify(res, null, 2).slice(0, 6000) };
  }

  async function runUiParityCheck() {
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) return { ok: false, error: 'Chrome scripting API unavailable.' };
    let gameTab = null;
    try {
      const allTabs = await chrome.tabs.query({ currentWindow: true });
      const cands = allTabs.filter(t => t && t.id && !/^(?:chrome(?:-extension)?:|devtools:|about:|edge:)|gemini\.google\.com/i.test(String(t.url || '')))
        .sort((a, b) => Number(/runestone|index\.html|127\.0\.0\.1|localhost|^file:/i.test(String(b.url || '') + ' ' + String(b.title || ''))) - Number(/runestone|index\.html|127\.0\.0\.1|localhost|^file:/i.test(String(a.url || '') + ' ' + String(a.title || ''))));
      for (const t of cands.slice(0, 8)) {
        const p = await withTimeout(chrome.scripting.executeScript({ target: { tabId: t.id }, world: 'MAIN', func: () => Boolean(document.readyState === 'complete' && window.state && typeof window.switchMainTab === 'function') }).catch(() => null), 1800, null);
        if (p && p[0] && p[0].result) { gameTab = t; break; }
      }
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
    if (!gameTab) return { ok: false, error: 'No live RuneStone game tab found.' };
    const ex = await withTimeout(chrome.scripting.executeScript({
      target: { tabId: gameTab.id }, world: 'MAIN',
      func: () => {
        const st = window.state, ta = document.getElementById('tabContentArea');
        if (!st || !ta || typeof window.switchMainTab !== 'function') return { ok: false, error: 'Game UI not ready.' };
        const snap = { classicUiMode: Boolean(st.classicUiMode), activeTab: st.activeTab || 'map', classicRightTab: st.classicRightTab || 'bag', classicViewportTab: st.classicViewportTab || null, classicBagSubView: st.classicBagSubView || 'bag', bagEquipPane: st.bagEquipPane || 'gear', stdMenuCollapsed: Boolean(st.stdMenuCollapsed) };
        const tabs = ['map', 'bag', 'bank', 'loadout', 'skills', 'quests', 'market', 'clan', 'wiki'];
        const scanMode = () => {
          const out = {};
          for (let i = 0; i < tabs.length; i++) {
            const tid = tabs[i];
            window.switchMainTab(tid);
            const vpEl = (st.classicUiMode && st.classicViewportTab === tid) ? document.getElementById('classicViewportModal') : null;
            const root = (vpEl && String(vpEl.textContent || '').trim().length > 0) ? vpEl : ta;
            const txt = String(root.textContent || '').trim();
            const btns = root.querySelectorAll('button').length;
            const issues = [];
            if (txt.length < 25) issues.push('empty_or_short:' + txt.length);
            if (/repeating-linear-gradient/i.test(root.innerHTML || '')) issues.push('forbidden_hatch_css');
            if (/\b(?:NaN|undefined)\b|\[object Object\]/.test(txt)) issues.push('raw_js_token');
            if (tid === 'skills' && /\brites\b/i.test([...root.querySelectorAll('button')].map(b => b.textContent).join(' '))) issues.push('forbidden_rites_tab');
            if (tid === 'bag' && root.querySelectorAll('.osrs-slot, [data-bag-idx], [ondrop*="onBagDropSlot"]').length < 28) issues.push('bag_cells_lt_28');
            if (tid === 'loadout' && root.querySelectorAll('[onclick*="switchStyleLoadoutSlot"], [onclick*="switchBaseWeaponStyle"], [onclick*="switchClassicalBaseStyle"]').length < 3) issues.push('loadout_presets_lt_3');
            out[tid] = { len: txt.length, btns, issues, src: root === vpEl ? 'classicViewportModal' : 'tabContentArea' };
          }
          return out;
        };
        let std = {}, cls = {};
        try {
          if (st.classicUiMode && typeof window.syncClassicUiLayout === 'function') window.syncClassicUiLayout('TOGGLE');
          std = scanMode();
          if (typeof window.syncClassicUiLayout === 'function') {
            window.syncClassicUiLayout('TOGGLE');
            cls = scanMode();
          }
        } finally {
          if (Boolean(st.classicUiMode) !== snap.classicUiMode && typeof window.syncClassicUiLayout === 'function') window.syncClassicUiLayout('TOGGLE');
          if (st.classicUiMode && !snap.classicViewportTab && typeof window.syncClassicUiLayout === 'function') window.syncClassicUiLayout('CLOSE_VIEWPORT');
          st.bagEquipPane = snap.bagEquipPane; st.classicBagSubView = snap.classicBagSubView; st.classicRightTab = snap.classicRightTab; st.classicViewportTab = snap.classicViewportTab; st.activeTab = snap.activeTab;
          if (typeof window.renderActiveTab === 'function') window.renderActiveTab();
          if (typeof window.updateHud === 'function') window.updateHud();
        }
        const diffs = [];
        for (let i = 0; i < tabs.length; i++) {
          const tid = tabs[i], s = std[tid] || {}, c = cls[tid] || {};
          if ((s.issues && s.issues.length) || (c.issues && c.issues.length) || (typeof c.btns === 'number' && Math.abs(s.btns - c.btns) > 8)) {
            diffs.push({ tab: tid, stdBtns: s.btns, clsBtns: c.btns, stdIssues: s.issues || [], clsIssues: c.issues || [] });
          }
        }
        return { ok: true, classicChecked: Object.keys(cls).length > 0, tabsChecked: tabs.length, issueTabs: diffs.length, diffs };
      }
    }).catch(e => [{ result: { ok: false, error: String(e && e.message || e) } }]), 15000, [{ result: { ok: false, error: 'UI parity check timed out.' } }]);
    const res = (ex && ex[0] && ex[0].result) || { ok: false, error: 'No parity result.' };
    if (!res.ok) return { ok: false, error: res.error || 'UI parity failed.' };
    return { ok: true, result: res, formatted: '[HANS UI PARITY REPORT]\n' + JSON.stringify(res, null, 2).slice(0, 5000) };
  }

  async function runUiSweep(rawSpec) {
    const spec = String(rawSpec || '').trim().toLowerCase();
    const allVps = [
      { id: 'mobile', w: 390, h: 844 },
      { id: 'tablet', w: 768, h: 1024 },
      { id: 'desktop', w: 1280, h: 800 }
    ];
    const reqVps = (!spec || /\ball\b/.test(spec)) ? allVps : allVps.filter(v => spec.includes(v.id));
    const viewports = reqVps.length ? reqVps : allVps;
    return await withSilentQaGameTab(async (gameTab, meta) => {
    const ex = await withTimeout(chrome.scripting.executeScript({
      target: { tabId: gameTab.id }, world: 'MAIN',
      args: [viewports],
      func: async (vps) => {
        const auditDoc = (doc, vp) => {
          const de = doc.documentElement;
          const hOverflow = Math.max(0, Math.round((de.scrollWidth || 0) - (de.clientWidth || vp.w)));
          const clippedButtons = [];
          const inScrollX = (el) => {
            let p = el.parentElement;
            while (p && p !== doc.documentElement) {
              const pcs = doc.defaultView ? doc.defaultView.getComputedStyle(p) : null;
              if (pcs && (pcs.overflowX === 'auto' || pcs.overflowX === 'scroll') && p.scrollWidth > p.clientWidth + 2) return true;
              p = p.parentElement;
            }
            return false;
          };
          const btns = doc.querySelectorAll('button');
          for (let i = 0; i < btns.length && clippedButtons.length < 15; i++) {
            const b = btns[i], r = b.getBoundingClientRect();
            if (!r || r.width < 2 || r.height < 2) continue;
            const cs = doc.defaultView ? doc.defaultView.getComputedStyle(b) : null;
            if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0)) continue;
            if ((r.right > vp.w + 2 || r.left < -2) && !inScrollX(b)) {
              clippedButtons.push({ text: String(b.textContent || b.id || '').trim().slice(0, 32), left: Math.round(r.left), right: Math.round(r.right), vpW: vp.w });
            }
          }
          const modals = [...doc.querySelectorAll('[role="dialog"], .modal, #classicViewportModal, [id$="Modal"]')].filter(el => {
            const r = el.getBoundingClientRect();
            const cs = doc.defaultView ? doc.defaultView.getComputedStyle(el) : null;
            return r.width > 40 && r.height > 40 && (!cs || (cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0));
          });
          const overlappingModals = [];
          for (let i = 0; i < modals.length; i++) {
            for (let j = i + 1; j < modals.length; j++) {
              const a = modals[i], b = modals[j];
              if (a.contains(b) || b.contains(a)) continue;
              const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
              const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
              const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
              if (ox > 4 && oy > 4) overlappingModals.push([a.id || a.className.slice(0, 20), b.id || b.className.slice(0, 20)]);
            }
          }
          return { viewport: vp.id, size: vp.w + 'x' + vp.h, hOverflow, clippedButtonsCount: clippedButtons.length, clippedButtons: clippedButtons.slice(0, 6), overlappingModalsCount: overlappingModals.length, overlappingModals: overlappingModals.slice(0, 4) };
        };
        const results = [];
        let ifr = null;
        try {
          if (!/^file:/i.test(location.href)) {
            ifr = document.createElement('iframe');
            ifr.style.cssText = 'position:fixed;left:-9999px;top:-9999px;border:0;visibility:hidden;pointer-events:none;';
            document.body.appendChild(ifr);
            for (const vp of vps) {
              ifr.style.width = vp.w + 'px';
              ifr.style.height = vp.h + 'px';
              await new Promise((res) => {
                let done = false;
                const fin = () => { if (!done) { done = true; res(); } };
                ifr.onload = fin; ifr.onerror = fin;
                setTimeout(fin, 2200);
                ifr.src = location.href;
              });
              let doc = null;
              try { doc = ifr.contentDocument; } catch (_) {}
              if (doc && doc.documentElement) {
                results.push(Object.assign({ mode: 'iframe' }, auditDoc(doc, vp)));
              } else {
                results.push({ viewport: vp.id, size: vp.w + 'x' + vp.h, mode: 'iframe_blocked' });
              }
            }
          }
        } catch (_) {}
        finally { if (ifr && ifr.parentNode) ifr.parentNode.removeChild(ifr); }
        if (!results.length || results.every(r => r.mode === 'iframe_blocked')) {
          results.length = 0;
          const de = document.documentElement;
          const origW = de.style.width, origMax = de.style.maxWidth;
          try {
            for (const vp of vps) {
              de.style.width = vp.w + 'px';
              de.style.maxWidth = vp.w + 'px';
              results.push(Object.assign({ mode: 'constrained_dom' }, auditDoc(document, vp)));
            }
          } finally {
            de.style.width = origW;
            de.style.maxWidth = origMax;
          }
        }
        const totalIssues = results.reduce((s, r) => s + ((r.hOverflow > 2 ? 1 : 0) + (r.clippedButtonsCount || 0) + (r.overlappingModalsCount || 0)), 0);
        return { ok: true, viewportsChecked: results.length, totalIssues, results };
      }
    }).catch(e => [{ result: { ok: false, error: String(e && e.message || e) } }]), 18000, [{ result: { ok: false, error: 'ui_sweep timed out.' } }]);
    const res = (ex && ex[0] && ex[0].result) || { ok: false, error: 'No ui_sweep result.' };
    if (!res.ok) return { ok: false, error: res.error || 'ui_sweep failed.' };
    res.ephemeralTab = Boolean(meta && meta.ephemeral);
    return { ok: true, result: res, formatted: '[HANS UI SWEEP REPORT]\n' + JSON.stringify(res, null, 2).slice(0, 5000) };
    });
  }

  async function runActionProbe(rawSpec) {
    const spec = String(rawSpec || '').trim();
    if (!spec) return { ok: false, error: 'Empty probe spec. Use tab:<id>, classic:on|off|toggle, loadout:<style>, click:<selector>, or move:<dx>,<dy>.' };
    return await withSilentQaGameTab(async (gameTab, meta) => {
    const ex = await withTimeout(chrome.scripting.executeScript({
      target: { tabId: gameTab.id }, world: 'MAIN', args: [spec],
      func: (raw) => {
        const st = window.state, ta = document.getElementById('tabContentArea');
        if (!st) return { ok: false, error: 'Game state missing.' };
        const snap = () => {
          const _s = st.stage || {}, pt = _s.playerTile || {};
          return {
            activeTab: st.activeTab || 'map',
            classicUiMode: Boolean(st.classicUiMode),
            mode: _s.mode || '',
            player: (typeof pt.x === 'number') ? [Math.round(pt.x * 10) / 10, Math.round(pt.y * 10) / 10] : null,
            activeStyle: (st.loadout && (st.loadout.activeStyle || st.loadout.style)) || '',
            bagUsed: (st.bagSlots || []).filter(Boolean).length,
            gold: Math.round(Number(st.gold || 0)),
            tabLen: ta ? String(ta.textContent || '').trim().length : 0,
            errCount: Array.isArray(window._rsRuntimeErrors) ? window._rsRuntimeErrors.length : 0
          };
        };
        const before = snap();
        let actionDesc = 'none';
        try {
          if (/^tab\s*:/i.test(raw)) {
            const tid = raw.replace(/^tab\s*:/i, '').trim().toLowerCase();
            if (typeof window.switchMainTab !== 'function') return { ok: false, error: 'switchMainTab unavailable.' };
            window.switchMainTab(tid); actionDesc = 'switchMainTab(' + tid + ')';
          } else if (/^classic\s*:/i.test(raw)) {
            const want = raw.replace(/^classic\s*:/i, '').trim().toLowerCase();
            if (typeof window.syncClassicUiLayout !== 'function') return { ok: false, error: 'syncClassicUiLayout unavailable.' };
            if (want === 'toggle' || (want === 'on' && !st.classicUiMode) || (want === 'off' && st.classicUiMode)) window.syncClassicUiLayout('TOGGLE');
            actionDesc = 'classic:' + want;
          } else if (/^loadout\s*:/i.test(raw)) {
            const sty = raw.replace(/^loadout\s*:/i, '').trim().toLowerCase();
            if (typeof window.switchStyleLoadoutSlot === 'function') { window.switchStyleLoadoutSlot(sty); actionDesc = 'switchStyleLoadoutSlot(' + sty + ')'; }
            else return { ok: false, error: 'switchStyleLoadoutSlot unavailable.' };
          } else if (/^click\s*:/i.test(raw)) {
            const sel = raw.replace(/^click\s*:/i, '').trim();
            const el = document.querySelector(sel);
            if (!el) return { ok: false, error: 'Selector not found: ' + sel };
            el.click(); actionDesc = 'click(' + sel + ')';
          } else if (/^move\s*:/i.test(raw)) {
            const parts = raw.replace(/^move\s*:/i, '').split(',').map(Number);
            const pt = st.stage && st.stage.playerTile;
            if (!pt || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) return { ok: false, error: 'Invalid move coords.' };
            pt.x += parts[0]; pt.y += parts[1]; actionDesc = 'move(' + parts[0] + ',' + parts[1] + ')';
          } else if (/^(?:v2|kill|infuse|bank|tick(?:\s*:\s*\d+)?)$/i.test(raw)) {
            const mode = raw.toLowerCase();
            const origState = window.state;
            const origSave = window.saveState;
            const origRender = window.renderAll;
            let clone;
            try { clone = JSON.parse(JSON.stringify(origState)); } catch (e) { return { ok: false, error: 'State clone failed: ' + String(e && e.message || e) }; }
            const report = {};
            try {
              window.state = clone;
              window.saveState = () => {};
              if (typeof window.renderAll === 'function') window.renderAll = () => {};
              const tel = typeof window.computeTelemetry === 'function' ? window.computeTelemetry() : {};
              const gold0 = Number(clone.gold || 0);
              const bag0 = (clone.bagSlots || []).filter(Boolean).length;
              const xpSum = (o) => Object.values((o && o.skills) || {}).reduce((s, sk) => s + Number((sk && sk.xp) || sk || 0), 0);
              const xp0 = xpSum(clone);
              if (mode === 'v2' || mode === 'kill') {
                if (typeof window.handleMonsterKill === 'function') {
                  window.handleMonsterKill(tel);
                  report.kill = { ok: true, goldDelta: Math.round(Number(clone.gold || 0) - gold0), xpDelta: Math.round(xpSum(clone) - xp0), bagDelta: (clone.bagSlots || []).filter(Boolean).length - bag0 };
                } else { report.kill = { ok: false, error: 'handleMonsterKill missing' }; }
              }
              if (mode === 'v2' || mode === 'infuse') {
                const idx = (clone.bagSlots || []).findIndex(b => b && b.kind !== 'consumable');
                if (idx >= 0 && typeof window.infuseOrPromoteBagStone === 'function') {
                  const gBefore = Number(clone.gold || 0);
                  window.infuseOrPromoteBagStone(idx, '1', false);
                  report.infuse = { ok: true, slot: idx, goldSpent: Math.round(gBefore - Number(clone.gold || 0)) };
                } else { report.infuse = { ok: false, skipped: idx < 0 ? 'no_stone_in_bag' : 'infuseOrPromoteBagStone missing' }; }
              }
              if (mode === 'v2' || mode === 'bank') {
                if (typeof window.depositItemToUnifiedBank === 'function') {
                  const probeItem = { id: 'hans_probe_ore', name: 'Probe Ore', kind: 'resource', qty: 1 };
                  const resDep = window.depositItemToUnifiedBank(probeItem);
                  report.bank = { ok: resDep !== false, returned: typeof resDep };
                } else { report.bank = { ok: false, error: 'depositItemToUnifiedBank missing' }; }
              }
              if (mode === 'v2' || /^tick\b/.test(mode)) {
                const n = /^tick\s*:\s*(\d+)/.test(mode) ? Math.min(50, Math.max(1, Number(mode.split(':')[1]))) : 5;
                if (typeof window.runGameTick === 'function') {
                  for (let ti = 0; ti < n; ti++) window.runGameTick(1);
                  report.ticks = { ok: true, n, goldDelta: Math.round(Number(clone.gold || 0) - gold0), xpDelta: Math.round(xpSum(clone) - xp0), nanGold: Number.isNaN(Number(clone.gold)) };
                } else { report.ticks = { ok: false, error: 'runGameTick missing' }; }
              }
              actionDesc = 'sandbox:' + mode;
              return { ok: true, action: actionDesc, sandboxed: true, liveSaveUntouched: true, report, changedKeys: Object.keys(report) };
            } finally {
              window.state = origState;
              window.saveState = origSave;
              if (typeof origRender === 'function') window.renderAll = origRender;
            }
          } else {
            return { ok: false, error: 'Unsupported probe action: ' + raw };
          }
        } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
        const after = snap(), diff = {};
        for (const k of Object.keys(before)) {
          if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) diff[k] = { from: before[k], to: after[k] };
        }
        return { ok: true, action: actionDesc, changedKeys: Object.keys(diff), diff, before, after };
      }
    }).catch(e => [{ result: { ok: false, error: String(e && e.message || e) } }]), 10000, [{ result: { ok: false, error: 'Probe timed out.' } }]);
    const res = (ex && ex[0] && ex[0].result) || { ok: false, error: 'No probe result.' };
    if (!res.ok) return { ok: false, error: res.error || 'Probe failed.' };
    res.ephemeralTab = Boolean(meta && meta.ephemeral);
    return { ok: true, result: res, formatted: '[HANS ACTION PROBE]\n' + JSON.stringify(res, null, 2).slice(0, 5000) };
    });
  }

  async function runXrayTour() {
    return await withSilentQaGameTab(async (gameTab, meta) => {
    const ex = await withTimeout(chrome.scripting.executeScript({
      target: { tabId: gameTab.id }, world: 'MAIN',
      func: () => {
        const st = window.state, _stg = (st && st.stage) || {};
        const hasBlk = typeof window.isStageTileBlocked === 'function';
        const hasSyncReach = typeof window.syncReachStationLayout === 'function';
        const saved = {
          mode: _stg.mode, estateBiome: _stg.estateBiome, kingdomId: _stg.kingdomId,
          tier: _stg.tier, guildId: _stg.guildId,
          px: _stg.playerTile ? _stg.playerTile.x : 0, py: _stg.playerTile ? _stg.playerTile.y : 0
        };
        const targets = [
          { zone: 'calderon', mode: 'calderon' },
          { zone: 'whitecrag', mode: 'home', estateBiome: 'whitecrag' },
          { zone: 'seerwood', mode: 'home', estateBiome: 'seerwood' },
          { zone: 'frosthold', mode: 'home', estateBiome: 'frosthold' },
          { zone: 'mariners_port', mode: 'home', estateBiome: 'mariners_port' },
          { zone: 'riftway', mode: 'home', estateBiome: 'riftway' },
          { zone: 'dark_brethren', mode: 'guild', guildId: 'dark_brethren' },
          { zone: 'sewers_fl0', mode: 'monster', tier: 0 },
          { zone: 'wilds', mode: 'wilds' }
        ];
        const zones = [];
        try {
          for (let ti = 0; ti < targets.length; ti++) {
            const zt = targets[ti];
            _stg.mode = zt.mode;
            if (zt.estateBiome) { _stg.estateBiome = zt.estateBiome; _stg.kingdomId = zt.estateBiome; if (hasSyncReach) try { window.syncReachStationLayout(zt.estateBiome); } catch (e) {} }
            if (zt.guildId) _stg.guildId = zt.guildId;
            if (typeof zt.tier === 'number') _stg.tier = zt.tier;
            const api3d = window.RS25D;
            const rInfo = (api3d && api3d.renderer && api3d.renderer.info && api3d.renderer.info.render) || {};
            const mapMod = window.RS25D_MAP;
            const dressKey = mapMod ? String(mapMod._setDressMapId || '') : '';
            const dressKids = (mapMod && mapMod.setDressGroup && Array.isArray(mapMod.setDressGroup.children)) ? mapMod.setDressGroup.children.length : -1;
            const signs = typeof window.getStageBuildingSignposts === 'function' ? window.getStageBuildingSignposts() : [];
            const blockedSigns = signs.filter(sg => hasBlk && window.isStageTileBlocked(sg.gx, sg.gy, 0.2)).map(sg => sg.id || sg.label || 'sign');
            const isCal = zt.zone === 'calderon', gw = isCal ? 128 : 64, gh = isCal ? 128 : 48, step = isCal ? 2 : 1;
            let walkable = 0, blocked = 0;
            const visited = new Set(), key = (x, y) => x + ',' + y;
            let sx = isCal ? 64 : 18, sy = isCal ? 64 : 10;
            if (hasBlk && window.isStageTileBlocked(sx, sy, 0.25)) {
              for (let fy = 4; fy < gh - 4; fy += step) {
                let found = false;
                for (let fx = 4; fx < gw - 4; fx += step) {
                  if (!window.isStageTileBlocked(fx, fy, 0.25)) { sx = fx; sy = fy; found = true; break; }
                }
                if (found) break;
              }
            }
            const q = [[sx, sy]]; visited.add(key(sx, sy));
            for (let gy = 0; gy < gh; gy += step) {
              for (let gx = 0; gx < gw; gx += step) {
                if (hasBlk && window.isStageTileBlocked(gx, gy, 0.25)) blocked++; else walkable++;
              }
            }
            while (q.length && visited.size < 4500) {
              const [cx, cy] = q.shift();
              const nbrs = [[cx + step, cy], [cx - step, cy], [cx, cy + step], [cx, cy - step]];
              for (let i = 0; i < nbrs.length; i++) {
                const nx = nbrs[i][0], ny = nbrs[i][1];
                if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
                const k = key(nx, ny);
                if (visited.has(k) || (hasBlk && window.isStageTileBlocked(nx, ny, 0.25))) continue;
                visited.add(k); q.push([nx, ny]);
              }
            }
            const unreachableSigns = signs.filter(sg => {
              const gx = Math.round((sg.gx || 0) / step) * step, gy = Math.round((sg.gy || 0) / step) * step;
              return !visited.has(key(gx, gy)) && !visited.has(key(gx + step, gy)) && !visited.has(key(gx - step, gy)) && !visited.has(key(gx, gy + step)) && !visited.has(key(gx, gy - step));
            }).map(sg => sg.id || sg.label || 'sign');
            const unreachableSample = [];
            if (walkable > visited.size) {
              for (let gy = 0; gy < gh && unreachableSample.length < 8; gy += step) {
                for (let gx = 0; gx < gw && unreachableSample.length < 8; gx += step) {
                  if (!(hasBlk && window.isStageTileBlocked(gx, gy, 0.25)) && !visited.has(key(gx, gy))) unreachableSample.push([gx, gy]);
                }
              }
            }
            zones.push({
              zone: zt.zone, mode: zt.mode, dc: Number(rInfo.calls || 0), tris: Number(rInfo.triangles || 0),
              dressKey, dressKids,
              walkable, blocked, reachableTiles: visited.size,
              unreachableCount: Math.max(0, walkable - visited.size),
              unreachableSample,
              signposts: signs.length, blockedSigns, unreachableSigns,
              errs: Array.isArray(window._rsRuntimeErrors) ? window._rsRuntimeErrors.length : 0
            });
          }
        } finally {
          _stg.mode = saved.mode;
          _stg.estateBiome = saved.estateBiome;
          _stg.kingdomId = saved.kingdomId;
          _stg.tier = saved.tier;
          _stg.guildId = saved.guildId;
          if (_stg.playerTile) { _stg.playerTile.x = saved.px; _stg.playerTile.y = saved.py; }
          if (saved.mode === 'home' && saved.estateBiome && hasSyncReach) try { window.syncReachStationLayout(saved.estateBiome); } catch (e) {}
        }
        return { ok: true, zones };
      }
    }).catch(e => [{ result: { ok: false, error: String(e && e.message || e) } }]), 10000, [{ result: { ok: false, error: 'In-place xray tour timed out.' } }]);
    const res = (ex && ex[0] && ex[0].result) || { ok: false, error: 'No tour result.' };
    if (!res.ok) return { ok: false, error: res.error || 'Tour failed.' };
    res.ephemeralTab = Boolean(meta && meta.ephemeral);
    return { ok: true, result: res, formatted: '[HANS X-RAY TOUR + NAV]\n' + JSON.stringify(res.zones, null, 2).slice(0, 5000) };
    }, { requireRenderer: true });
  }

  async function runRuntimeTool(kind, rawArg) {
    const mode = String(kind || '').trim().toLowerCase();
    const arg = String(rawArg || '').trim().toLowerCase();
    if (mode === 'cloud' && /\bdiscord\b|\bbot\b|\bwispbyte\b/.test(arg)) {
      const core = window.HansIdeCore;
      const files = (core && core.state && core.state.files) || {};
      const botPaths = Object.keys(files).filter(f => /^discord_bot\/.*\.py$/i.test(f)).sort();
      const fnv = (s) => {
        let h = 2166136261;
        for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
        return (h >>> 0).toString(16).padStart(8, '0');
      };
      const localHashes = Object.fromEntries(botPaths.map(p => [p.replace(/^discord_bot\//i, ''), { bytes: String(files[p] || '').length, hash: fnv(String(files[p] || '')) }]));
      let statusRes = null;
      if (core && typeof core.daemonCall === 'function') {
        statusRes = await withTimeout(core.daemonCall('/discord/status', 'GET', null, 8000).catch(e => ({ ok: false, error: String(e && e.message || e) })), 9000, { ok: false, error: 'daemon_timeout_9s' });
      } else {
        statusRes = { ok: false, error: 'daemonCall_unavailable' };
      }
      const remoteHashes = (statusRes && statusRes.data && statusRes.data.file_hashes) || (statusRes && statusRes.file_hashes) || null;
      const hashDiff = remoteHashes ? Object.keys(localHashes).filter(k => !remoteHashes[k] || remoteHashes[k] !== localHashes[k].hash) : null;
      const report = {
        daemonStatusOk: Boolean(statusRes && statusRes.ok),
        status: statusRes && (statusRes.data || statusRes),
        localBotFiles: botPaths.length,
        localHashes,
        deployedHashDiff: hashDiff === null ? 'unavailable_on_remote_health' : hashDiff
      };
      return { ok: Boolean(statusRes && statusRes.ok), result: report, formatted: '[RS CLOUD DISCORD HEALTH]\n' + JSON.stringify(report, null, 2).slice(0, 4500) };
    }
    if (mode === 'cloud' && /\bdb\b|\bsupabase\b/.test(arg)) {
      const core = window.HansIdeCore;
      const files = (core && core.state && core.state.files) || {};
      const sql = String(files['cloudflare_worker/supabase_schema.mjs'] || '');
      const worker = String(files['cloudflare_worker/worker.mjs'] || '');
      const tables = {};
      const tRe = /create\s+table\s+if\s+not\s+exists\s+public\.([a-z0-9_]+)\s*\(([\s\S]*?)\)\s*;/gi;
      let tm;
      while ((tm = tRe.exec(sql)) !== null) {
        const tName = tm[1];
        const cols = tm[2].split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('--'))
          .map(l => l.split(/\s+/)[0]).filter(c => /^[a-z_][a-z0-9_]*$/i.test(c) && !/^(?:primary|unique|check|foreign|constraint)$/i.test(c));
        tables[tName] = cols;
      }
      const tableNames = Object.keys(tables);
      const rlsSet = new Set([...sql.matchAll(/alter\s+table\s+public\.([a-z0-9_]+)\s+enable\s+row\s+level\s+security/gi)].map(m => m[1]));
      const pubSelectSet = new Set([...sql.matchAll(/create\s+policy\s+"[^"]*"\s+on\s+public\.([a-z0-9_]+)\s+for\s+select\s+using\s*\(\s*true\s*\)/gi)].map(m => m[1]));
      const sensitiveTables = ['rs_accounts', 'rs_profiles', 'rs_clans'];
      const rlsMissing = tableNames.filter(t => !rlsSet.has(t));
      const publicLeaks = sensitiveTables.filter(t => pubSelectSet.has(t));
      const workerTableRefs = [...new Set([...worker.matchAll(/\b(rs_[a-z0-9_]+)\b/gi)].map(m => m[1]))].filter(t => t !== 'rs_metrics');
      const unknownTables = workerTableRefs.filter(t => !tables[t] && /^rs_(?:accounts|profiles|room_actors|market_offers|clans|hiscores)/i.test(t));
      const unusedTables = tableNames.filter(t => !workerTableRefs.includes(t));
      const base = 'https://runestone-live-world.tyler-helton.workers.dev';
      const probes = await Promise.all([
        { path: '/api/hiscores', expectPublic: true },
        { path: '/api/world/state', expectPublic: true },
        { path: '/api/save', expectPublic: false },
        { path: '/api/auth', expectPublic: false }
      ].map(async ({ path, expectPublic }) => {
        const t0 = Date.now();
        try {
          const r = await withTimeout(fetch(base + path, { method: 'GET', cache: 'no-store' }), 7000, null);
          if (!r) return { path, expectPublic, ok: false, error: 'timeout_7s' };
          const boundaryOk = expectPublic ? r.ok : (!r.ok || r.status === 401 || r.status === 403 || r.status === 404 || r.status === 405);
          return { path, expectPublic, status: r.status, latencyMs: Date.now() - t0, boundaryOk };
        } catch (e) {
          return { path, expectPublic, ok: false, error: String(e && e.message || e) };
        }
      }));
      const report = {
        schemaLoaded: sql.length > 0,
        workerLoaded: worker.length > 0,
        tableCount: tableNames.length,
        tables: Object.fromEntries(tableNames.map(t => [t, { cols: tables[t].length, rls: rlsSet.has(t), publicSelect: pubSelectSet.has(t) }])),
        rlsMissing,
        publicLeaks,
        workerTableRefs,
        unknownTables,
        unusedTables,
        probes
      };
      const allOk = sql.length > 0 && rlsMissing.length === 0 && publicLeaks.length === 0 && unknownTables.length === 0 && probes.every(p => p.boundaryOk !== false);
      return { ok: allOk, result: report, formatted: '[RS CLOUD DB & RLS AUDIT]\n' + JSON.stringify(report, null, 2) };
    }
    if (mode === 'cloud') {
      const base = 'https://runestone-live-world.tyler-helton.workers.dev';
      const paths = ['/api/hans/public-status', '/api/world/state', '/api/hiscores', '/'];
      const probeOne = async (p) => {
        const url = base + p, t0 = Date.now();
        try {
          const res = await withTimeout(fetch(url, { method: 'GET', cache: 'no-store' }), 7000, null);
          if (!res) return { path: p, ok: false, error: 'timeout_7s' };
          const ms = Date.now() - t0;
          const ct = String(res.headers.get('content-type') || '').split(';')[0] || 'unknown';
          const raw = (ct.includes('json') || ct.includes('text')) ? String(await res.text().catch(() => '')).slice(0, 1200) : '';
          let jsonKeys = null, sample = null;
          if (ct.includes('json') && raw) {
            try {
              const j = JSON.parse(raw);
              jsonKeys = Object.keys(j).slice(0, 12);
              sample = { ok: j.ok, online: j.online ?? j.peers ?? j.playerCount, rooms: Array.isArray(j.rooms) ? j.rooms.length : undefined, err: j.error };
            } catch (e) {}
          }
          return { path: p, status: res.status, ok: res.ok, authBlocked: res.status === 401 || res.status === 403, latencyMs: ms, ct, jsonKeys, sample };
        } catch (e) {
          return { path: p, ok: false, error: String(e && e.message || e) };
        }
      };
      const results = await Promise.all(paths.map(probeOne));
      const allOk = results.some(r => r.ok);
      return { ok: allOk, result: { base, endpoints: results }, formatted: '[RS CLOUD WORKER HEALTH]\n' + JSON.stringify(results, null, 2) };
    }
    if ((mode === 'smoke' || mode === 'cloud') && /\bgate\b|\brelease\b|\bpreflight\b/i.test(arg)) {
      const core = window.HansIdeCore;
      const [prodRes, workerRes, discordRes] = await Promise.all([
        runRuntimeTool('smoke', 'prod').catch(e => ({ ok: false, error: String((e && e.message) || e) })),
        runRuntimeTool('cloud', 'worker').catch(e => ({ ok: false, error: String((e && e.message) || e) })),
        runRuntimeTool('cloud', 'discord').catch(e => ({ ok: false, error: String((e && e.message) || e) }))
      ]);
      const st = typeof runHansSelfTest === 'function' ? runHansSelfTest() : { ok: false, passed: 0, total: 0 };
      const prod = (prodRes && prodRes.result) || {};
      const endpoints = (workerRes && workerRes.result && Array.isArray(workerRes.result.endpoints)) ? workerRes.result.endpoints : [];
      const hiscores = endpoints.find(e => e && e.path === '/api/hiscores') || null;
      const discordStatus = (discordRes && discordRes.result && discordRes.result.status) || {};
      const discordOnline = Boolean(discordStatus.online);
      const blockers = [];
      const warnings = [];
      if (!st.ok) blockers.push('SELFTEST_FAIL:' + st.passed + '/' + st.total);
      if (!prodRes.ok || !prod.ok) blockers.push('PROD_SITE_DOWN');
      if (Array.isArray(prod.brokenAssets) && prod.brokenAssets.length) blockers.push('BROKEN_ASSETS:' + prod.brokenAssets.join(','));
      if (hiscores && !hiscores.ok) blockers.push('HISCORES_' + (hiscores.status || 'ERR'));
      if (Array.isArray(prod.driftedAssets) && prod.driftedAssets.length) warnings.push('UNPUSHED_DRIFT:' + prod.driftedAssets.join(','));
      if (!discordOnline) warnings.push('DISCORD_BOT_OFFLINE');
      const health = (core && core.state && core.state.health) || {};
      const gate = {
        verdict: blockers.length === 0 ? 'GO' : 'HOLD',
        blockers,
        warnings,
        selftest: { ok: Boolean(st.ok), passed: st.passed, total: st.total },
        prod: { ok: Boolean(prod.ok), htmlMatch: prod.htmlMatch, driftedAssets: prod.driftedAssets || [], brokenAssets: prod.brokenAssets || [] },
        workerEndpoints: endpoints.map(e => ({ path: e.path, status: e.status, ok: Boolean(e.ok) })),
        discord: { daemonStatusOk: Boolean(discordRes && discordRes.result && discordRes.result.daemonStatusOk), online: discordOnline },
        health: { ipcRetries: health.ipcRetries || 0, lastIpcRetry: health.lastIpcRetry || '', writeErrors: health.writeErrors || 0, patchFails: health.patchFails || 0, rollbacks: health.rollbacks || 0 }
      };
      return { ok: true, result: gate, formatted: '[RS PRE-PUSH RELEASE GATE: ' + gate.verdict + ']\n' + JSON.stringify(gate, null, 2) };
    }
    if (mode === 'smoke') {
      const targetUrl = 'https://runestone.club/';
      const label = '[RS PROD SMOKE CHECK]';
      const t0 = Date.now();
      try {
        const res = await withTimeout(fetch(targetUrl, { method: 'GET', cache: 'no-store' }), 7000, null);
        if (!res) return { ok: false, error: label + ' Timed out after 7s: ' + targetUrl };
        const ms = Date.now() - t0;
        const ct = String(res.headers.get('content-type') || '');
        const fullBody = ct.includes('json') || ct.includes('text') ? String(await res.text().catch(() => '')) : '';
        const norm = (s) => String(s || '').replace(/\r\n/g, '\n');
        const fnv = (s) => {
          let h = 2166136261;
          for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
          return (h >>> 0).toString(16).padStart(8, '0');
        };
        const core = window.HansIdeCore;
        const files = (core && core.state && core.state.files) || {};
        const localIdx = norm(files['index.html'] || '');
        const prodIdx = norm(fullBody);
        const prodHash = prodIdx ? fnv(prodIdx) : null;
        const localHash = localIdx ? fnv(localIdx) : null;
        const scriptRefs = [...new Set([...fullBody.matchAll(/<script[^>]+src=["']([^"'?#]+)(?:[?#][^"']*)?["']/gi)].map(m => m[1]))]
          .filter(s => !/^https?:|^\/\//i.test(s)).slice(0, 6);
        const assetChecks = await Promise.all(scriptRefs.map(async (src) => {
          const clean = src.replace(/^\.?\//, '');
          const a0 = Date.now();
          try {
            const ar = await withTimeout(fetch(targetUrl + clean, { method: 'GET', cache: 'no-store' }), 5000, null);
            if (!ar) return { src: clean, ok: false, error: 'timeout_5s' };
            const txt = ar.ok ? norm(await ar.text().catch(() => '')) : '';
            const lTxt = files[clean] ? norm(files[clean]) : '';
            const pH = txt ? fnv(txt) : null, lH = lTxt ? fnv(lTxt) : null;
            return { src: clean, status: ar.status, ok: ar.ok, ms: Date.now() - a0, prodBytes: txt.length, localBytes: lTxt.length || undefined, hashMatch: (pH && lH) ? (pH === lH) : null, prodHash: pH, localHash: lH };
          } catch (e) {
            return { src: clean, ok: false, error: String(e && e.message || e) };
          }
        }));
        const hasErr = /\b(?:error|exception|not found)\b/i.test(res.status >= 400 ? fullBody.slice(0, 600) : '');
        const driftedAssets = assetChecks.filter(a => a.hashMatch === false).map(a => a.src);
        const brokenAssets = assetChecks.filter(a => !a.ok).map(a => a.src);
        const info = {
          url: targetUrl, status: res.status, ok: res.ok, latencyMs: ms,
          contentType: ct.split(';')[0] || 'unknown',
          prodBytes: fullBody.length, localBytes: localIdx.length || undefined,
          prodHtmlHash: prodHash, localHtmlHash: localHash,
          htmlMatch: (prodHash && localHash) ? (prodHash === localHash) : null,
          title: (fullBody.match(/<title>([^<]{1,80})<\/title>/i) || [null, ''])[1] || undefined,
          healthErr: hasErr,
          assetChecks,
          driftedAssets,
          brokenAssets
        };
        return { ok: true, result: info, formatted: label + '\n' + JSON.stringify(info, null, 2).slice(0, 5000) };
      } catch (e) {
        return { ok: false, error: label + ' ' + String(e && e.message || e) };
      }
    }
    if (mode === 'sim' && /\brelay\b|\bws\b|\bpeer\b/.test(arg)) {
      const wsBase = 'wss://runestone-live-world.tyler-helton.workers.dev/ws';
      const connectPeer = (name) => new Promise((resolve) => {
        let ws = null, settled = false;
        const t0 = Date.now(), msgs = [];
        const fin = (res) => { if (!settled) { settled = true; resolve(Object.assign({ peer: name, latencyMs: Date.now() - t0, msgs }, res)); } };
        const timer = setTimeout(() => { try { if (ws) ws.close(); } catch (_) {} fin({ ok: false, error: 'timeout_6s' }); }, 6000);
        try {
          ws = new WebSocket(wsBase + '?user=' + encodeURIComponent(name) + '&room=hans_selftest');
          ws.onopen = () => { clearTimeout(timer); fin({ ok: true, state: 'open', ws }); };
          ws.onmessage = (ev) => { msgs.push({ at: Date.now(), raw: String(ev.data || '').slice(0, 240) }); };
          ws.onerror = () => { clearTimeout(timer); fin({ ok: false, error: 'ws_error' }); };
          ws.onclose = (ev) => { if (!settled) { clearTimeout(timer); fin({ ok: false, error: 'closed_' + ev.code }); } };
        } catch (e) { clearTimeout(timer); fin({ ok: false, error: String(e && e.message || e) }); }
      });
      const [pA, pB] = await Promise.all([connectPeer('__hans_sim_a'), connectPeer('__hans_sim_b')]);
      const probeTs = Date.now();
      const probeNonce = 'rs_' + probeTs + '_' + Math.floor(Math.random() * 1e6);
      let pingOk = false, pongReceived = false, pongRttMs = null, peerSyncReceived = false, peerSyncMs = null;
      const parseSafe = (s) => { try { return JSON.parse(s); } catch (_) { return null; } };
      try {
        if (pA.ws && pA.ws.readyState === 1) {
          pA.ws.send(JSON.stringify({ type: 'PING', ts: probeTs, nonce: probeNonce }));
          pingOk = true;
        }
        const deadline = Date.now() + 2000;
        while (Date.now() < deadline && !(pongReceived && peerSyncReceived)) {
          for (const m of pA.msgs) {
            const j = parseSafe(m.raw);
            if (j && j.type === 'PONG' && j.ts === probeTs) {
              pongReceived = true;
              pongRttMs = m.at - probeTs;
            }
          }
          for (const m of pB.msgs) {
            const j = parseSafe(m.raw);
            if (j && j.type === 'PING' && j.nonce === probeNonce) {
              peerSyncReceived = true;
              peerSyncMs = m.at - probeTs;
            }
          }
          if (pongReceived && peerSyncReceived) break;
          await new Promise(r => setTimeout(r, 80));
        }
      } finally {
        try { if (pA.ws) pA.ws.close(1000, 'hans_test_done'); } catch (_) {}
        try { if (pB.ws) pB.ws.close(1000, 'hans_test_done'); } catch (_) {}
      }
      const clean = (p) => ({ peer: p.peer, ok: p.ok, latencyMs: p.latencyMs, msgsCount: p.msgs.length, error: p.error || undefined });
      const bothConnected = Boolean(pA.ok && pB.ok);
      const report = {
        endpoint: wsBase,
        room: 'hans_selftest',
        peerA: clean(pA),
        peerB: clean(pB),
        bothConnected,
        pingSent: pingOk,
        pongReceived,
        pongRttMs,
        peerSyncReceived,
        peerSyncMs
      };
      const allOk = bothConnected && pongReceived && peerSyncReceived;
      return { ok: allOk, result: report, formatted: '[RS RELAY SIM AUDIT]\n' + JSON.stringify(report, null, 2) };
    }
    if (mode === 'sim' && /(?:fuzz|migrat|corrupt)/i.test(arg)) {
      return await withSilentQaGameTab(async (gameTab, meta) => {
        const ex = await withTimeout(chrome.scripting.executeScript({
          target: { tabId: gameTab.id }, world: 'MAIN',
          func: () => {
            if (typeof window.loadGameStateFromStorage !== 'function' || !window.state) {
              return { ok: false, error: 'loadGameStateFromStorage or window.state missing.' };
            }
            const KEY = 'runestone_save_v2';
            const origRaw = localStorage.getItem(KEY);
            const origStateJson = JSON.stringify(window.state);
            const cases = [
              { id: 'missing', raw: null, expect: (ret) => ret === false },
              { id: 'corrupt_json', raw: '{bad json', expect: (ret) => ret === false },
              { id: 'array_json', raw: '[1,2,3]', expect: (ret) => ret === false },
              { id: 'primitive_json', raw: '42', expect: (ret) => ret === false },
              {
                id: 'poisoned_numbers',
                raw: JSON.stringify({ gold: -999, stageHeightVh: 99999, stageZoom: -5, dust: { weapon: -10, armor: 'NaN' }, skills: { mining: { xp: -50, level: 0 } }, arenaRank: 999, selectedBossFloor: -3, unlockedBossFloors: [-1, 0, 999, 'bad', 5] }),
                expect: (ret, st) => ret === true && Number.isFinite(st.gold) && st.gold >= 0 && st.stageHeightVh <= 85 && st.stage.zoom >= 0.55 && st.arenaRank <= 50 && st.selectedBossFloor >= 1 && Array.isArray(st.unlockedBossFloors) && st.unlockedBossFloors.length === 1 && st.unlockedBossFloors[0] === 5 && Number.isFinite(st.dust.weapon) && Number.isFinite(st.dust.armor)
              },
              {
                id: 'retired_portal_rift',
                raw: JSON.stringify({ stageLocation: { mode: 'portal_rift', x: 5, y: 5 } }),
                expect: (ret, st) => ret === true && st.stage && st.stage.mode === 'crypt' && st.stage.guildId === 'dark_brethren'
              },
              {
                id: 'arena_exit',
                raw: JSON.stringify({ stageLocation: { mode: 'arena', x: 5, y: 5 } }),
                expect: (ret, st) => ret === true && st.stage && st.stage.mode === 'calderon'
              },
              {
                id: 'fake_clan_and_potions',
                raw: JSON.stringify({ clan: { joined: true, name: 'Obsidian Dreadnoughts', roster: [{ name: 'vanguard_kael' }] }, potionTimers: { str: 120, bad: -5 } }),
                expect: (ret, st) => ret === true && st.clan && st.clan.joined === false && Array.isArray(st.clan.roster) && st.clan.roster.length === 0 && st.potionTimers && st.potionTimers.str && st.potionTimers.str.activeSec === 120 && st.potionTimers.bad && st.potionTimers.bad.activeSec === 0
              }
            ];
            const results = [];
            try {
              for (const c of cases) {
                try {
                  if (c.raw === null) localStorage.removeItem(KEY);
                  else localStorage.setItem(KEY, c.raw);
                  const base = JSON.parse(origStateJson);
                  Object.keys(window.state).forEach(k => delete window.state[k]);
                  Object.assign(window.state, base);
                  const ret = window.loadGameStateFromStorage();
                  const pass = Boolean(c.expect(ret, window.state));
                  results.push({ id: c.id, pass, ret: Boolean(ret), snapshot: pass ? undefined : { gold: window.state.gold, mode: window.state.stage && window.state.stage.mode, clanJoined: window.state.clan && window.state.clan.joined } });
                } catch (e) {
                  results.push({ id: c.id, pass: false, error: String((e && e.message) || e) });
                }
              }
            } finally {
              if (origRaw === null) localStorage.removeItem(KEY);
              else localStorage.setItem(KEY, origRaw);
              try {
                const restore = JSON.parse(origStateJson);
                Object.keys(window.state).forEach(k => delete window.state[k]);
                Object.assign(window.state, restore);
              } catch (_) {}
            }
            const passed = results.filter(r => r.pass).length;
            return { ok: passed === results.length, passed, total: results.length, results };
          }
        }).catch(e => [{ result: { ok: false, error: String((e && e.message) || e) } }]), 12000, [{ result: { ok: false, error: 'save_fuzz timed out.' } }]);
        const res = (ex && ex[0] && ex[0].result) || { ok: false, error: 'No save_fuzz result.' };
        res.ephemeralTab = Boolean(meta && meta.ephemeral);
        return { ok: Boolean(res.ok), result: res, formatted: '[RS SAVE MIGRATION & CORRUPTION FUZZER]\n' + JSON.stringify(res, null, 2) };
      });
    }
    if (mode === 'sim' && /\b(?:soak|economy|progression)\b/i.test(arg)) {
      return await withSilentQaGameTab(async (gameTab, meta) => {
        const ex = await withTimeout(chrome.scripting.executeScript({
          target: { tabId: gameTab.id }, world: 'MAIN', args: [arg],
          func: (sub) => {
            if (!window.state || typeof window.runGameTick !== 'function') {
              return { ok: false, error: 'window.state or runGameTick missing.' };
            }
            const tickM = /\bticks?\s*=\s*(\d+)/i.exec(String(sub || ''));
            const ticks = tickM ? Math.min(250, Math.max(10, Number(tickM[1]))) : 100;
            const origState = window.state;
            const baseJson = JSON.stringify(origState);
            const origSave = window.saveState, origRender = window.renderAll;
            const origToast = window.showToast, origLog = window.addLog;
            const xpSum = (o) => Object.values((o && o.skills) || {}).reduce((s, sk) => s + Number((sk && sk.xp) || sk || 0), 0);
            const dustSum = (o) => Object.values((o && o.dust) || {}).reduce((s, v) => s + Number(v || 0), 0);
            const walkNan = (root) => {
              let nanCount = 0; const nanPaths = [];
              const walk = (obj, path, depth) => {
                if (depth > 4 || !obj || typeof obj !== 'object') return;
                const keys = Object.keys(obj);
                for (let i = 0; i < keys.length && nanCount < 10; i++) {
                  const k = keys[i], v = obj[k];
                  if (typeof v === 'number' && !Number.isFinite(v)) { nanCount++; nanPaths.push(path + '.' + k); }
                  else if (v && typeof v === 'object') walk(v, path + '.' + k, depth + 1);
                }
              };
              walk(root, 'state', 0);
              return { nanCount, nanPaths };
            };
            const tiers = [
              { id: 'early', gold: 250, floor: 1 },
              { id: 'mid', gold: 250000, floor: 25 },
              { id: 'endgame', gold: 50000000, floor: 90 }
            ];
            const runs = [];
            try {
              window.saveState = () => {};
              if (typeof window.renderAll === 'function') window.renderAll = () => {};
              if (typeof window.showToast === 'function') window.showToast = () => {};
              if (typeof window.addLog === 'function') window.addLog = () => {};
              for (const t of tiers) {
                const detachedClone = JSON.parse(baseJson);
                detachedClone.charCreated = true;
                detachedClone.gold = t.gold;
                detachedClone.floor = t.floor;
                if (detachedClone.stage) { detachedClone.stage.mode = 'monster'; detachedClone.stage.tier = t.floor; }
                window.state = detachedClone;
                if (typeof window.setupStageEnemy === 'function') {
                  try { window.setupStageEnemy(); } catch (_) {}
                }
                const g0 = Number(detachedClone.gold || 0), d0 = dustSum(detachedClone), x0 = xpSum(detachedClone);
                const e0 = Array.isArray(window._rsRuntimeErrors) ? window._rsRuntimeErrors.length : 0;
                let tickOk = true, tickErr = '', ticksRun = 0;
                for (let i = 0; i < ticks; i++) {
                  try { window.runGameTick(); ticksRun++; } catch (e) { tickOk = false; tickErr = String((e && e.message) || e); break; }
                }
                let tel = null;
                if (typeof window.computeTelemetry === 'function') {
                  try { tel = window.computeTelemetry(); } catch (_) { tel = null; }
                }
                let killsRun = 0, killErr = '';
                const killM = /\bkills?\s*=\s*(\d+)/i.exec(String(sub || ''));
                const killTarget = killM ? Math.min(50, Math.max(1, Number(killM[1]))) : 10;
                if (typeof window.handleMonsterKill === 'function' && tel) {
                  for (let k = 0; k < killTarget; k++) {
                    try {
                      if (detachedClone.combat) detachedClone.combat.enemyHp = 0;
                      window.handleMonsterKill(tel);
                      killsRun++;
                    } catch (e) {
                      tickOk = false;
                      killErr = String((e && e.message) || e);
                      break;
                    }
                  }
                }
                const g1 = Number(detachedClone.gold || 0), d1 = dustSum(detachedClone), x1 = xpSum(detachedClone);
                const nanInfo = walkNan(detachedClone);
                const negGold = g1 < 0 || !Number.isFinite(g1);
                const negDust = Object.values((detachedClone && detachedClone.dust) || {}).some(v => Number(v) < 0 || !Number.isFinite(Number(v)));
                const bag = Array.isArray(detachedClone.bagSlots) ? detachedClone.bagSlots : (Array.isArray(detachedClone.bag) ? detachedClone.bag : []);
                runs.push({
                  tier: t.id, floor: t.floor, ticksRun, killsRun, tickOk,
                  tickErr: tickErr || killErr || undefined,
                  goldDelta: Math.round(g1 - g0), dustDelta: Math.round(d1 - d0), xpDelta: Math.round(x1 - x0),
                  goldPerKill: killsRun ? Number(((g1 - g0) / killsRun).toFixed(2)) : 0,
                  xpPerKill: killsRun ? Number(((x1 - x0) / killsRun).toFixed(2)) : 0,
                  negGold, negDust, bagUsed: bag.filter(Boolean).length,
                  nanCount: nanInfo.nanCount, nanPaths: nanInfo.nanPaths,
                  teleOk: Boolean(tel && typeof tel === 'object'),
                  newErrors: (Array.isArray(window._rsRuntimeErrors) ? window._rsRuntimeErrors.length : 0) - e0
                });
              }
            } catch (outerErr) {
              return { ok: false, error: 'soak_throw: ' + String((outerErr && outerErr.stack || outerErr && outerErr.message) || outerErr).slice(0, 500), runs };
            } finally {
              window.state = origState;
              window.saveState = origSave;
              window.renderAll = origRender;
              window.showToast = origToast;
              window.addLog = origLog;
            }
            const ok = runs.every(r => r.tickOk && r.nanCount === 0 && !r.negGold && !r.negDust && r.newErrors === 0);
            return { ok, ticksPerTier: ticks, liveSaveUntouched: true, runs };
          }
        }).catch(e => [{ result: { ok: false, error: String((e && e.message) || e) } }]), 15000, [{ result: { ok: false, error: 'soak timed out.' } }]);
        const res = (ex && ex[0] && ex[0].result) || { ok: false, error: 'No soak result.' };
        res.ephemeralTab = Boolean(meta && meta.ephemeral);
        const failDetail = res.ok ? undefined : (res.error || ('soak_failed:' + JSON.stringify(res.runs || []).slice(0, 600)));
        return { ok: Boolean(res.ok), error: failDetail, result: res, formatted: '[RS PROGRESSION & ECONOMY SOAK]\n' + JSON.stringify(res, null, 2) };
      });
    }
    if (mode === 'sim') {
      if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) return { ok: false, error: 'Chrome scripting API unavailable.' };
      let gameTab = null;
      try {
        const allTabs = await chrome.tabs.query({ currentWindow: true });
        const cands = allTabs.filter(t => t && t.id && !/^(?:chrome(?:-extension)?:|devtools:|about:|edge:)|gemini\.google\.com/i.test(String(t.url || '')))
          .sort((a, b) => Number(/runestone|index\.html|127\.0\.0\.1|localhost|^file:/i.test(String(b.url || '') + ' ' + String(b.title || ''))) - Number(/runestone|index\.html|127\.0\.0\.1|localhost|^file:/i.test(String(a.url || '') + ' ' + String(a.title || ''))));
        for (const t of cands.slice(0, 8)) {
          const p = await withTimeout(chrome.scripting.executeScript({ target: { tabId: t.id }, world: 'MAIN', func: () => Boolean(document.readyState === 'complete' && window.state) }).catch(() => null), 1800, null);
          if (p && p[0] && p[0].result) { gameTab = t; break; }
        }
      } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
      if (!gameTab) return { ok: false, error: 'No live RuneStone game tab found.' };
      const ex = await withTimeout(chrome.scripting.executeScript({
        target: { tabId: gameTab.id }, world: 'MAIN', args: [arg],
        func: (sub) => {
          const origState = window.state;
          if (!origState) return { ok: false, error: 'window.state missing.' };
          const baseJson = JSON.stringify(origState);
          const tickM = /\bticks?\s*=\s*(\d+)/i.exec(String(sub || ''));
          const tickN = tickM ? Math.min(30, Math.max(1, Number(tickM[1]))) : 5;
          const req = String(sub || 'save').toLowerCase().replace(/\bticks?\s*=\s*\d+/gi, '').trim() || 'save';
          const wantAll = req === 'all';
          const fixNames = wantAll ? ['current', 'early', 'mid', 'endgame', 'encumbered', 'rebirth'] : [req === 'save' ? 'current' : req];
          const xpSum = (o) => Object.values((o && o.skills) || {}).reduce((s, sk) => s + Number((sk && sk.xp) || sk || 0), 0);
          const walkNan = (root) => {
            let nanCount = 0; const nanPaths = [];
            const walk = (obj, path, depth) => {
              if (depth > 4 || !obj || typeof obj !== 'object') return;
              const keys = Object.keys(obj);
              for (let i = 0; i < keys.length && nanCount < 10; i++) {
                const k = keys[i], v = obj[k];
                if (typeof v === 'number' && !Number.isFinite(v)) { nanCount++; nanPaths.push(path + '.' + k); }
                else if (v && typeof v === 'object') walk(v, path + '.' + k, depth + 1);
              }
            };
            walk(root, 'state', 0);
            return { nanCount, nanPaths };
          };
          const applyFixture = (cl, name) => {
            if (name === 'early') { cl.gold = 250; cl.floor = 1; if (cl.stage) { cl.stage.mode = 'monster'; cl.stage.tier = 1; } }
            else if (name === 'mid') { cl.gold = 250000; cl.floor = 25; if (cl.stage) { cl.stage.mode = 'monster'; cl.stage.tier = 25; } }
            else if (name === 'endgame') { cl.gold = 50000000; cl.floor = 90; if (cl.stage) { cl.stage.mode = 'monster'; cl.stage.tier = 90; } }
            else if (name === 'encumbered') {
              cl.bagSlots = Array.from({ length: 28 }, (_, i) => ({ id: 'sim_ore_' + i, name: 'Sim Ore ' + i, kind: 'resource', qty: 1 }));
            } else if (name === 'rebirth') {
              cl.floor = 99;
              if (cl.identity) cl.identity.vocation = 'sovereign';
              if (cl.stage) { cl.stage.mode = 'monster'; cl.stage.tier = 99; }
            }
          };
          const origSave = window.saveState, origRender = window.renderAll;
          const errBase = Array.isArray(window._rsRuntimeErrors) ? window._rsRuntimeErrors.length : 0;
          const runs = [];
          try {
            window.saveState = () => {};
            if (typeof window.renderAll === 'function') window.renderAll = () => {};
            for (const fname of fixNames) {
              const cl = JSON.parse(baseJson);
              applyFixture(cl, fname);
              window.state = cl;
              const g0 = Number(cl.gold || 0), x0 = xpSum(cl), e0 = Array.isArray(window._rsRuntimeErrors) ? window._rsRuntimeErrors.length : 0;
              let tickOk = true, tickErr = '';
              if (typeof window.runGameTick === 'function') {
                for (let ti = 0; ti < tickN; ti++) {
                  try { window.runGameTick(); } catch (e) { tickOk = false; tickErr = String(e && e.message || e); break; }
                }
              }
              let teleOk = false, teleSample = null;
              if (typeof window.computeTelemetry === 'function') {
                try {
                  const tel = window.computeTelemetry();
                  teleOk = Boolean(tel && typeof tel === 'object');
                  if (teleOk) teleSample = { dps: tel.dps, hp: tel.maxHp, floor: cl.floor, level: tel.combatLevel };
                } catch (e) { teleOk = false; }
              }
              const bag = Array.isArray(cl.bagSlots) ? cl.bagSlots : (Array.isArray(cl.bag) ? cl.bag : []);
              const nanInfo = walkNan(cl);
              runs.push({
                fixture: fname, ticks: tickN, tickOk, tickErr: tickErr || undefined,
                goldDelta: Math.round(Number(cl.gold || 0) - g0), xpDelta: Math.round(xpSum(cl) - x0),
                bagLen: bag.length, bagUsed: bag.filter(Boolean).length,
                nanCount: nanInfo.nanCount, nanPaths: nanInfo.nanPaths,
                teleOk, teleSample,
                newErrors: (Array.isArray(window._rsRuntimeErrors) ? window._rsRuntimeErrors.length : 0) - e0
              });
            }
            const first = runs[0] || {};
            return {
              ok: runs.every(r => r.tickOk && r.nanCount === 0 && r.newErrors === 0),
              mode: req, saveBytes: baseJson.length, liveSaveUntouched: true,
              bagLen: first.bagLen || 0, bagUsed: first.bagUsed || 0,
              teleOk: Boolean(first.teleOk), teleSample: first.teleSample || null,
              nanCount: runs.reduce((s, r) => s + r.nanCount, 0),
              errors: (Array.isArray(window._rsRuntimeErrors) ? window._rsRuntimeErrors.length : 0) - errBase,
              fixtures: runs
            };
          } finally {
            window.state = origState;
            window.saveState = origSave;
            if (typeof origRender === 'function') window.renderAll = origRender;
          }
        }
      }).catch(e => [{ result: { ok: false, error: String(e && e.message || e) } }]), 10000, [{ result: { ok: false, error: 'Save simulation timed out.' } }]);
      const res = (ex && ex[0] && ex[0].result) || { ok: false, error: 'No sim result.' };
      if (!res.ok) return { ok: false, error: res.error || 'Sim failed.' };
      return { ok: true, result: res, formatted: '[RS SAVE + TELEMETRY SIM]\n' + JSON.stringify(res, null, 2) };
    }
    return { ok: false, error: 'Unknown runtime tool: ' + mode };
  }

  async function runXrayMap3d(rawSpec) {
    const spec = String(rawSpec || '').trim();
    return await withSilentQaGameTab(async (gameTab, meta) => {
    const altM = /\balt\s*=\s*(-?\d+(?:\.\d+)?)/i.exec(spec);
    const gxM = /\bgx\s*=\s*(-?\d+(?:\.\d+)?)/i.exec(spec);
    const gyM = /\bgy\s*=\s*(-?\d+(?:\.\d+)?)/i.exec(spec);
    const yawM = /\byaw\s*=\s*(-?\d+(?:\.\d+)?)/i.exec(spec);
    const distM = /\bdist\s*=\s*(\d+(?:\.\d+)?)/i.exec(spec);
    const lookYM = /\blooky\s*=\s*(-?\d+(?:\.\d+)?)/i.exec(spec);
    const isQuad = /\b(?:quad|sheet|angles|multi)\b/i.test(spec);
    const hideRoofs = !/\broofs?\s*=\s*(?:1|true|show|on)/i.test(spec);
    const showCol = !isQuad && !/\bcol(?:lision)?\s*=\s*(?:0|false|off)/i.test(spec);
    const opt = {
      alt: altM ? Math.max(2, Math.min(260, Number(altM[1]))) : (isQuad ? 48 : 95),
      gx: gxM ? Number(gxM[1]) : null,
      gy: gyM ? Number(gyM[1]) : null,
      yaw: yawM ? Number(yawM[1]) : null,
      dist: distM ? Math.max(2, Math.min(120, Number(distM[1]))) : 22,
      lookY: lookYM ? Number(lookYM[1]) : 2.2,
      isQuad,
      hideRoofs,
      showCol
    };
    const ex = await withTimeout(chrome.scripting.executeScript({
      target: { tabId: gameTab.id }, world: 'MAIN', args: [opt],
      func: (o) => {
        const api = window.RS25D;
        if (!api || !api.renderer || !api.scene || !api.camera || !api.renderer.domElement) return { ok: false, error: 'RS25D renderer/scene/camera not ready.' };
        const st = window.state || {};
        const _stg = st.stage || {};
        const pt = _stg.playerTile || { x: 0, y: 0 };
        const tGx = o.gx != null ? o.gx : Number(pt.x || 0);
        const tGy = o.gy != null ? o.gy : Number(pt.y || 0);
        const tw = typeof api.tileToWorld === 'function' ? api.tileToWorld(tGx, tGy) : { x: tGx * 2.0, z: tGy * 3.5901 };
        const prevOv = window._hansCamOverride;
        const prevPos = { x: api.camera.position.x, y: api.camera.position.y, z: api.camera.position.z };
        const prevQuat = { x: api.camera.quaternion.x, y: api.camera.quaternion.y, z: api.camera.quaternion.z, w: api.camera.quaternion.w };
        let savedRoofs = null;
        try {
          if (o.hideRoofs && window.RS25D_MAP && Array.isArray(window.RS25D_MAP._calderonSectorRoofs)) {
            savedRoofs = window.RS25D_MAP._calderonSectorRoofs.map(sr => [sr, sr && sr.roofG ? sr.roofG.visible : true]);
            window.RS25D_MAP._calderonSectorRoofs.forEach(sr => { if (sr && sr.roofG) sr.roofG.visible = false; });
          }
          const src = api.renderer.domElement;
          const placeAndRender = (altVal, yawDeg, distVal, lookYVal) => {
            const ov = { active: true, gx: tGx, gy: tGy, alt: altVal, tiltZ: 0.6, lookY: lookYVal, hideRoofs: o.hideRoofs };
            let ox = 0, oz = 0.6;
            if (yawDeg != null && Number.isFinite(yawDeg)) {
              const rad = Number(yawDeg) * (Math.PI / 180);
              ox = Math.sin(rad) * distVal;
              oz = Math.cos(rad) * distVal;
              ov.yaw = Number(yawDeg);
              ov.dist = distVal;
            }
            window._hansCamOverride = ov;
            api.camera.position.set(tw.x + ox, altVal, tw.z + oz);
            api.camera.lookAt(tw.x, lookYVal, tw.z);
            api.renderer.render(api.scene, api.camera);
          };
          let dataUrl = '', blockedSample = 0;
          if (o.isQuad) {
            const pw = 480, ph = 270;
            const c = document.createElement('canvas');
            c.width = pw * 2; c.height = ph * 2;
            const ctx = c.getContext('2d');
            const views = [
              { label: 'TOPDOWN', col: 0, row: 0, alt: o.alt, yaw: null, dist: 0.6, lookY: 0.2 },
              { label: 'FRONT LOW', col: 1, row: 0, alt: 4.5, yaw: 0, dist: o.dist, lookY: o.lookY },
              { label: 'ORBIT -45', col: 0, row: 1, alt: 11, yaw: -45, dist: o.dist, lookY: o.lookY },
              { label: 'ORBIT +45', col: 1, row: 1, alt: 11, yaw: 45, dist: o.dist, lookY: o.lookY }
            ];
            for (let i = 0; i < views.length; i++) {
              const v = views[i];
              placeAndRender(v.alt, v.yaw, v.dist, v.lookY);
              ctx.drawImage(src, v.col * pw, v.row * ph, pw, ph);
              ctx.fillStyle = 'rgba(10,12,18,0.78)';
              ctx.fillRect(v.col * pw + 6, v.row * ph + 6, 128, 22);
              ctx.fillStyle = '#ffd166';
              ctx.font = 'bold 12px monospace';
              ctx.fillText(v.label + ' (' + Math.round(tGx) + ',' + Math.round(tGy) + ')', v.col * pw + 12, v.row * ph + 21);
            }
            dataUrl = c.toDataURL('image/jpeg', 0.78);
          } else {
            placeAndRender(o.alt, o.yaw, o.dist, o.lookY);
            const cw = Math.min(768, Math.max(256, src.width || 640));
            const ch = Math.max(180, Math.round(cw * ((src.height || 360) / Math.max(1, src.width || 640))));
            const c = document.createElement('canvas');
            c.width = cw; c.height = ch;
            const ctx = c.getContext('2d');
            ctx.drawImage(src, 0, 0, cw, ch);
            if (o.showCol && typeof window.isStageTileBlocked === 'function') {
              ctx.fillStyle = 'rgba(255,48,48,0.28)';
              const r = 10, cols = r * 2 + 1, rows = r * 2 + 1;
              const cellW = cw / cols, cellH = ch / rows;
              for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                  if (window.isStageTileBlocked(Math.round(tGx) + dx, Math.round(tGy) + dy, 0.25)) {
                    blockedSample++;
                    ctx.fillRect((dx + r) * cellW, (dy + r) * cellH, Math.ceil(cellW), Math.ceil(cellH));
                  }
                }
              }
            }
            dataUrl = c.toDataURL('image/jpeg', 0.72);
          }
          const rInfo = (api.renderer.info && api.renderer.info.render) || {};
          return {
            ok: true,
            zone: _stg.mode === 'home' ? (_stg.estateBiome || _stg.kingdomId || 'home') : (_stg.mode || 'unknown'),
            centerTile: [Math.round(tGx), Math.round(tGy)],
            alt: o.alt,
            hideRoofs: o.hideRoofs,
            isQuad: o.isQuad,
            blockedSample,
            dc: Number(rInfo.calls || 0),
            tris: Number(rInfo.triangles || 0),
            dataUrl
          };
        } finally {
          window._hansCamOverride = prevOv;
          api.camera.position.set(prevPos.x, prevPos.y, prevPos.z);
          api.camera.quaternion.set(prevQuat.x, prevQuat.y, prevQuat.z, prevQuat.w);
          if (savedRoofs) savedRoofs.forEach(([sr, vis]) => { if (sr && sr.roofG) sr.roofG.visible = vis; });
          try { api.renderer.render(api.scene, api.camera); } catch (e) {}
        }
      }
    }).catch(e => [{ result: { ok: false, error: String(e && e.message || e) } }]), 10000, [{ result: { ok: false, error: 'xray: map_3d timed out.' } }]);
    const res = (ex && ex[0] && ex[0].result) || { ok: false, error: 'No map_3d result.' };
    if (!res.ok) return { ok: false, error: res.error || 'map_3d failed.' };
    const mapImgObj = res.dataUrl ? { name: 'hans_xray_' + (res.zone || 'map') + '_' + (res.centerTile ? res.centerTile.join('_') : '0_0') + (res.isQuad ? '_quad' : '') + '.jpg', mime: 'image/jpeg', base64: res.dataUrl } : null;
    const mapImgs = mapImgObj ? [mapImgObj] : [];
    const outMeta = { zone: res.zone, centerTile: res.centerTile, alt: res.alt, hideRoofs: res.hideRoofs, isQuad: Boolean(res.isQuad), imgLen: res.dataUrl ? res.dataUrl.length : 0, blockedSample: res.blockedSample, dc: res.dc, tris: res.tris, ephemeralTab: Boolean(meta && meta.ephemeral) };
    return { ok: true, result: res, images: mapImgs, imgs: mapImgs, formatted: '[HANS X-RAY MAP_3D]\n' + JSON.stringify(outMeta, null, 2) };
    }, { requireRenderer: true });
  }

  async function runXrayFullScan() {
    return await withSilentQaGameTab(async (tab, meta) => {
      const ex = await withTimeout(chrome.scripting.executeScript({
        target: { tabId: tab.id },
        world: 'MAIN',
        func: () => {
          const api = window.RS25D, props = window.RS25D_PROPS, THREE_REF = window.THREE;
          if (!api || !api.scene || !THREE_REF) return { ok: false, error: 'RS25D scene or THREE unavailable.' };
          const st = window.state && window.state.stage ? window.state.stage : {};
          const zone = String(st.mode || 'unknown') + (st.kingdomId ? (':' + st.kingdomId) : (st.estateBiome ? (':' + st.estateBiome) : ''));
          const surfY = (gx, gy) => (typeof window.getRS25DSurfaceY === 'function') ? Number(window.getRS25DSurfaceY(gx, gy) || 0) : 0;
          const isBlk = (gx, gy, r) => (typeof window.isStageTileBlocked === 'function') ? Boolean(window.isStageTileBlocked(gx, gy, r || 0.2)) : false;
          const r2 = (n) => Math.round(Number(n || 0) * 100) / 100;
          const findings = [];
          const pushF = (sev, kind, target, detail, gx, gy) => {
            findings.push({ sev, kind, target: String(target || ''), gx: Number.isFinite(gx) ? r2(gx) : null, gy: Number.isFinite(gy) ? r2(gy) : null, detail: String(detail || '') });
          };
          const propBoxes = [];
          const nowMs = Date.now();
          let poolSize = 0;
          if (props && props.pool && typeof props.pool.forEach === 'function') {
            poolSize = props.pool.size || 0;
            props.pool.forEach((ent, key) => {
              if (!ent || !ent.mesh) return;
              if (!ent.mesh.visible && ent.lastSeenMs && (nowMs - ent.lastSeenMs) > 6000) return;
              try {
                ent.mesh.updateWorldMatrix(true, true);
                const box = new THREE_REF.Box3().setFromObject(ent.mesh);
                if (box.isEmpty()) return;
                const gY = surfY(ent.gx, ent.gy);
                const dy = box.min.y - gY;
                const entRole = (ent.mesh && ent.mesh.userData && ent.mesh.userData.role) || '';
                if (dy > 0.14 && entRole !== 'trim_wall_plaque') pushF('WARN', 'FLOATING', key, 'minY=' + r2(box.min.y) + ' groundY=' + r2(gY) + ' delta=+' + r2(dy), ent.gx, ent.gy);
                else if (dy < -0.45 && ent.arch !== 'wall' && ent.arch !== 'pillar' && ent.arch !== 'tree') pushF('WARN', 'SUNK', key, 'minY=' + r2(box.min.y) + ' groundY=' + r2(gY) + ' delta=' + r2(dy), ent.gx, ent.gy);
                const sz = new THREE_REF.Vector3();
                box.getSize(sz);
                if (sz.x > 0.2 && sz.x < 18 && sz.z > 0.2 && sz.z < 18 && sz.y > 0.25 && sz.y < 18) {
                  propBoxes.push({ key, arch: ent.arch || '', gx: ent.gx, gy: ent.gy, box });
                }
              } catch (e) { pushF('CRIT', 'MESH_SANITY', key, 'box3_error:' + (e && e.message || e), ent.gx, ent.gy); }
            });
          }
          for (let i = 0; i < propBoxes.length; i++) {
            const a = propBoxes[i];
            for (let j = i + 1; j < propBoxes.length; j++) {
              const b = propBoxes[j];
              if (a.arch === 'floor' || b.arch === 'floor') continue;
              if (!a.box.intersectsBox(b.box)) continue;
              const ox = Math.min(a.box.max.x, b.box.max.x) - Math.max(a.box.min.x, b.box.min.x);
              const oy = Math.min(a.box.max.y, b.box.max.y) - Math.max(a.box.min.y, b.box.min.y);
              const oz = Math.min(a.box.max.z, b.box.max.z) - Math.max(a.box.min.z, b.box.min.z);
              if (ox > 0.35 && oy > 0.35 && oz > 0.35) {
                pushF('WARN', 'CLIP_OVERLAP', a.key + ' <-> ' + b.key, 'overlap=' + r2(ox) + 'x' + r2(oy) + 'x' + r2(oz), a.gx, a.gy);
              }
            }
          }
          const caldLay = window.CALDERON_CAPITAL_LAYOUT;
          if (typeof window.getStageBuildingSignposts === 'function') {
            const sgs = window.getStageBuildingSignposts() || [];
            for (let i = 0; i < sgs.length; i++) {
              const sg = sgs[i];
              if (!sg) continue;
              if (!Number.isFinite(sg.gx) || !Number.isFinite(sg.gy)) { pushF('CRIT', 'DATA_ANCHOR', sg.id || 'sign', 'non_finite_coords', null, null); continue; }
              if (isBlk(sg.gx, sg.gy, 0.2)) pushF('CRIT', 'SIGNPOST_BLOCKED', sg.id, 'signpost_on_blocked_tile', sg.gx, sg.gy);
              if (Number.isFinite(sg.walkX) && Number.isFinite(sg.walkY)) {
                const dist = Math.hypot(sg.gx - sg.walkX, sg.gy - sg.walkY);
                if (dist > 5.5) pushF('CRIT', 'SIGNPOST_FAR', sg.id, 'dist_to_walk=' + r2(dist) + ' walk=(' + r2(sg.walkX) + ',' + r2(sg.walkY) + ')', sg.gx, sg.gy);
              }
              if ((st.mode === 'calderon' || st.kingdomId === 'calderon') && caldLay && Number.isFinite(caldLay.marketRingR)) {
                const rPlaza = Math.hypot(sg.gx - (caldLay.cx || 66), sg.gy - (caldLay.cy || 66));
                if (rPlaza < caldLay.marketRingR) pushF('CRIT', 'SIGNPOST_IN_PLAZA', sg.id, 'r=' + r2(rPlaza) + ' < marketRingR=' + r2(caldLay.marketRingR), sg.gx, sg.gy);
              }
            }
          }
          let scannedMeshes = 0;
          api.scene.traverse((obj) => {
            if (scannedMeshes >= 2000 || !obj || !obj.isMesh || !obj.visible) return;
            scannedMeshes++;
            const p = obj.position, s = obj.scale;
            if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z) || !Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isFinite(s.z)) {
              pushF('CRIT', 'MESH_SANITY', obj.name || 'mesh', 'nan_transform', null, null);
            } else if (Math.abs(s.x) < 1e-4 || Math.abs(s.y) < 1e-4 || Math.abs(s.z) < 1e-4) {
              pushF('WARN', 'MESH_SANITY', obj.name || 'mesh', 'zero_scale=' + r2(s.x) + ',' + r2(s.y) + ',' + r2(s.z), null, null);
            }
          });
          const checkList = (label, arr) => {
            if (!Array.isArray(arr)) return;
            const seenIds = new Set();
            for (let i = 0; i < arr.length; i++) {
              const it = arr[i];
              if (!it) continue;
              const itId = String(it.id || i);
              if (seenIds.has(itId)) pushF('WARN', 'DUPLICATE_ID', label + ':' + itId, 'duplicate_anchor_id', it.gx, it.gy);
              seenIds.add(itId);
              if (!Number.isFinite(it.gx) || !Number.isFinite(it.gy)) { pushF('CRIT', 'DATA_ANCHOR', label + ':' + itId, 'non_finite_coords', null, null); continue; }
              if (it.kind === 'lodge_seat') continue;
              for (let j = i + 1; j < arr.length; j++) {
                const it2 = arr[j];
                if (!it2 || it2.kind === 'lodge_seat' || !Number.isFinite(it2.gx) || !Number.isFinite(it2.gy)) continue;
                const d = Math.hypot(it.gx - it2.gx, it.gy - it2.gy);
                if (d < 0.75) pushF('WARN', 'ANCHOR_STACKED', label + ':' + itId + '<->' + String(it2.id || j), 'dist=' + r2(d), it.gx, it.gy);
              }
            }
          };
          checkList('calderon', caldLay && caldLay.landmarks);
          const outerLay = window.OUTER_MARCHES_LAYOUT || null;
          if (outerLay) {
            checkList('outer:gates', outerLay.calderonGates);
            checkList('outer:entrances', outerLay.reachEntrances);
            checkList('outer:wayshrines', outerLay.wayshrines);
          }
          const reaches = window.FIVE_REACHES_LAYOUTS || {};
          Object.keys(reaches).forEach((rk) => {
            if (rk.charAt(0) === '_') return;
            const rLay = reaches[rk];
            if (!rLay || typeof rLay !== 'object') return;
            checkList('reach:' + rk, rLay.portals);
            checkList('reach:' + rk + ':nodes', rLay.activeNodes);
          });
          if (typeof window.getOrMutateStudioTownSnapshot === 'function') {
            try {
              const auditRes = window.getOrMutateStudioTownSnapshot('AUDIT_ALL');
              const auditRep = (auditRes && Array.isArray(auditRes.report)) ? auditRes.report : [];
              const blocked = [];
              auditRep.forEach((r) => {
                if (!r || !Array.isArray(r.blocked)) return;
                r.blocked.forEach((b) => { if (b) blocked.push({ zone: r.zoneId || '?', id: b.label || b.id, gx: b.gx, gy: b.gy, tile: b.tile }); });
              });
              for (let bi = 0; bi < Math.min(blocked.length, 30); bi++) {
                const b = blocked[bi];
                pushF('WARN', 'BLOCKED_ANCHOR', String(b.zone || '?') + ':' + String(b.id || bi), 'non_walkable' + (b.tile ? '@' + b.tile : ''), b.gx, b.gy);
              }
            } catch (auditErr) {
              pushF('WARN', 'AUDIT_ALL_ERR', 'studio_snapshot', String((auditErr && auditErr.message) || auditErr), null, null);
            }
          }
          const byKind = {};
          findings.forEach((f) => { byKind[f.kind] = (byKind[f.kind] || 0) + 1; });
          const sevRank = { CRIT: 0, WARN: 1, INFO: 2 };
          findings.sort((a, b) => (sevRank[a.sev] || 9) - (sevRank[b.sev] || 9));
          const groupChildren = (props && props.group && Array.isArray(props.group.children)) ? props.group.children.length : -1;
          const poolSample = [];
          if (props && props.pool && typeof props.pool.forEach === 'function') {
            props.pool.forEach((ev, ek) => {
              if (poolSample.length < 8) poolSample.push(String(ek) + (ev && ev.mesh ? (ev.mesh.visible ? ':vis' : ':hid') : ':nomesh'));
            });
          }
          const sceneTree = [];
          if (Array.isArray(api.scene.children)) {
            api.scene.children.forEach((ch) => {
              if (!ch) return;
              sceneTree.push((ch.name || ch.type || 'obj') + ':' + (Array.isArray(ch.children) ? ch.children.length : 0) + (ch.visible === false ? ':hid' : ''));
            });
          }
          const mapGrp = window.RS25D_MAP && window.RS25D_MAP.setDressGroup;
          const mapDressChildren = (mapGrp && Array.isArray(mapGrp.children)) ? mapGrp.children.length : -1;
          const mapDressSummary = [];
          if (mapGrp && typeof mapGrp.traverse === 'function') {
            let shaderHits = 0;
            mapGrp.traverse((obj) => {
              if (!obj || !obj.isMesh || !obj.material || shaderHits >= 15) return;
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (let mi = 0; mi < mats.length && shaderHits < 15; mi++) {
                const mat = mats[mi];
                if (!mat || mat.type !== 'MeshStandardMaterial') continue;
                const rg = Number(mat.roughness);
                const mt = Number(mat.metalness);
                if ((Number.isFinite(rg) && rg < 0.90) || (Number.isFinite(mt) && mt > 0.05)) {
                  shaderHits++;
                  pushF('WARN', 'SHADER_DRIFT', String(obj.name || (obj.userData && obj.userData._rsOwner) || 'mesh'), 'rough=' + r2(rg) + ',metal=' + r2(mt), null, null);
                }
              }
            });
            const dynCounts = {};
            const countDyn = (grp, tag) => {
              if (!grp || !Array.isArray(grp.children)) return;
              grp.children.forEach((ch) => {
                if (!ch) return;
                const ow = (ch.userData && ch.userData._rsOwner) ? String(ch.userData._rsOwner).split(':')[0] : ((ch.userData && ch.userData.role) ? String(ch.userData.role) : tag);
                dynCounts[ow] = (dynCounts[ow] || 0) + 1;
              });
            };
            countDyn(props && props.group, 'prop_untagged');
            if (Array.isArray(mapGrp.children)) {
              mapGrp.children.forEach((ch) => {
                if (!ch || !ch.userData || !ch.userData._rsOwner) return;
                const ow = String(ch.userData._rsOwner);
                if (ow.indexOf('cutaway_') === 0) { const k = ow.split(':')[0]; dynCounts[k] = (dynCounts[k] || 0) + 1; }
              });
            }
            const dynKeys = Object.keys(dynCounts).sort();
            if (dynKeys.length > 0) {
              pushF('INFO', 'CUTAWAY_MANIFEST', 'dynamic_groups', dynKeys.map((k) => k + ':' + dynCounts[k]).join(','), null, null);
            }
          }
          if (props && props.pool && typeof props.pool.forEach === 'function' && api && typeof api.tileToWorld === 'function') {
            let driftHits = 0;
            let untaggedProps = 0;
            props.pool.forEach((ev, ek) => {
              if (!ev || !ev.mesh || !ev.mesh.position) return;
              if (!ev.mesh.userData || !ev.mesh.userData._rsOwner) untaggedProps++;
              if (Number.isFinite(ev.gx) && Number.isFinite(ev.gy) && driftHits < 15) {
                const exp = api.tileToWorld(ev.gx, ev.gy);
                if (exp && Number.isFinite(exp.x) && Number.isFinite(exp.z)) {
                  const dx = ev.mesh.position.x - exp.x;
                  const dz = ev.mesh.position.z - exp.z;
                  const dist = Math.hypot(dx, dz);
                  if (dist > 0.75) {
                    driftHits++;
                    pushF('WARN', 'HITBOX_DRIFT', String(ek), 'drift=' + r2(dist) + ' wu', ev.gx, ev.gy);
                  }
                }
              }
            });
            if (untaggedProps > 0) {
              pushF('WARN', 'PROP_UNTAGGED', 'props.pool', 'missing _rsOwner=' + untaggedProps, null, null);
            }
          }
          if (api && api.renderer && api.renderer.info && api.renderer.info.render) {
            const dcNow = Number(api.renderer.info.render.calls) || 0;
            const triNow = Number(api.renderer.info.render.triangles) || 0;
            if (dcNow > 45 || triNow > 110000) {
              pushF('WARN', 'BUDGET_REGRESSION', 'webgl_render', 'DC=' + dcNow + '/45 TRI=' + triNow + '/110000', null, null);
            }
          }
          const preBatchParts = (mapGrp && mapGrp.userData && Array.isArray(mapGrp.userData._rsParts)) ? mapGrp.userData._rsParts : [];
          if (preBatchParts.length > 0) {
            const byRole = {};
            const grid = new Map();
            const cellSz = 4;
            const addCell = (cx, cz, idx) => {
              const k = cx + ',' + cz;
              let arr = grid.get(k);
              if (!arr) { arr = []; grid.set(k, arr); }
              arr.push(idx);
            };
            for (let pi = 0; pi < preBatchParts.length; pi++) {
              const p = preBatchParts[pi];
              if (!p || !Number.isFinite(p.minY) || !Number.isFinite(p.maxY) || !Number.isFinite(p.x0) || !Number.isFinite(p.x1) || !Number.isFinite(p.z0) || !Number.isFinite(p.z1)) continue;
              const rl = String(p.role || 'unknown');
              byRole[rl] = (byRole[rl] || 0) + 1;
              if (p.owner) { const ow = 'own:' + p.owner; byRole[ow] = (byRole[ow] || 0) + 1; }
              const c0x = Math.floor(p.x0 / cellSz);
              const c1x = Math.floor(p.x1 / cellSz);
              const c0z = Math.floor(p.z0 / cellSz);
              const c1z = Math.floor(p.z1 / cellSz);
              if ((c1x - c0x) <= 6 && (c1z - c0z) <= 6) {
                for (let cx = c0x; cx <= c1x; cx++) {
                  for (let cz = c0z; cz <= c1z; cz++) addCell(cx, cz, pi);
                }
              }
            }
            const roleTxt = Object.keys(byRole).sort().map((k) => k + ':' + byRole[k]).join(',');
            pushF('INFO', 'PREBATCH_MANIFEST', 'setDress:_rsParts', 'count=' + preBatchParts.length + ' roles=' + roleTxt, null, null);
            let floatCnt = 0;
            let sunkCnt = 0;
            let clipCnt = 0;
            let zFightCnt = 0;
            const seenPairs = new Set();
            const isExemptRole = (r) => /floor|ground|path|rug|carpet|water|roof|trim|arch|lintel|beam|window|sky|glow|decal|portcullis|banner|parapet/i.test(r || '');
            for (let pi = 0; pi < preBatchParts.length; pi++) {
              const p = preBatchParts[pi];
              if (!p || !Number.isFinite(p.minY) || !Number.isFinite(p.maxY)) continue;
              const pRole = String(p.role || 'part');
              const pOwn = p.owner ? ('[' + p.owner + ']') : '';
              const isFlat = p.sy < 0.08 && p.minY <= 0.15 && p.minY >= -0.25;
              const loc = (Number.isFinite(p.gx) && Number.isFinite(p.gy)) ? ('@' + r2(p.gx) + ',' + r2(p.gy)) : ('@' + r2((p.x0 + p.x1) * 0.5) + ',' + r2((p.z0 + p.z1) * 0.5));
              if (!isFlat && sunkCnt < 25 && (p.maxY < -0.05 || (p.minY < -0.85 && p.sy < 1.2))) {
                sunkCnt++;
                pushF('WARN', 'SUNK', pRole + pOwn + '#' + pi + loc, 'minY=' + r2(p.minY) + ' maxY=' + r2(p.maxY) + ' sz=' + r2(p.sx) + 'x' + r2(p.sy) + 'x' + r2(p.sz), p.gx, p.gy);
              }
              const c0x = Math.floor(p.x0 / cellSz);
              const c1x = Math.floor(p.x1 / cellSz);
              const c0z = Math.floor(p.z0 / cellSz);
              const c1z = Math.floor(p.z1 / cellSz);
              let supported = (p.minY <= 0.22);
              const solidP = !isFlat && !isExemptRole(pRole) && p.sx >= 0.12 && p.sy >= 0.12 && p.sz >= 0.12;
              if ((!supported || (solidP && clipCnt < 25) || (isFlat && zFightCnt < 20)) && (c1x - c0x) <= 6 && (c1z - c0z) <= 6) {
                for (let cx = c0x; cx <= c1x; cx++) {
                  for (let cz = c0z; cz <= c1z; cz++) {
                    const bucket = grid.get(cx + ',' + cz);
                    if (!bucket) continue;
                    for (let bi = 0; bi < bucket.length; bi++) {
                      const qi = bucket[bi];
                      if (qi === pi) continue;
                      const q = preBatchParts[qi];
                      if (!q) continue;
                      const ox = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0);
                      const oz = Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0);
                      if (ox <= -0.05 || oz <= -0.05) continue;
                      if (!supported && q.maxY >= p.minY - 0.18 && q.maxY <= p.minY + 0.35) {
                        supported = true;
                      }
                      if (isFlat && zFightCnt < 20 && qi > pi && ox > 0.25 && oz > 0.25) {
                        const qFlat = q.sy < 0.08 && q.minY <= 0.15 && q.minY >= -0.25;
                        const dyTop = Math.abs(p.maxY - q.maxY);
                        if (qFlat && dyTop <= 0.005) {
                          const zpk = 'z:' + pi + ':' + qi;
                          if (!seenPairs.has(zpk)) {
                            seenPairs.add(zpk);
                            zFightCnt++;
                            pushF('WARN', 'Z_FIGHT', pRole + '#' + pi + '+' + String(q.role || 'part') + '#' + qi + loc, 'dy=' + dyTop.toFixed(4) + ' ox=' + r2(ox) + ' oz=' + r2(oz) + ' y=' + r2(p.maxY), p.gx, p.gy);
                          }
                        }
                      }
                      if (solidP && clipCnt < 25 && qi > pi && ox > 0.35 && oz > 0.35) {
                        const qRole = String(q.role || 'part');
                        const oy = Math.min(p.maxY, q.maxY) - Math.max(p.minY, q.minY);
                        if (oy > 0.35 && !isExemptRole(qRole) && q.sx >= 0.12 && q.sy >= 0.12 && q.sz >= 0.12) {
                          const pk = pi + ':' + qi;
                          if (!seenPairs.has(pk)) {
                            seenPairs.add(pk);
                            clipCnt++;
                            pushF('WARN', 'CLIP_OVERLAP', pRole + '#' + pi + '+' + qRole + '#' + qi + loc, 'ov=' + r2(ox) + 'x' + r2(oy) + 'x' + r2(oz) + ' yA=' + r2(p.minY) + '..' + r2(p.maxY) + ' yB=' + r2(q.minY) + '..' + r2(q.maxY), p.gx, p.gy);
                          }
                        }
                      }
                    }
                  }
                }
              }
              if (!supported && !isFlat && !isExemptRole(pRole) && floatCnt < 25 && p.minY > 0.22) {
                floatCnt++;
                pushF('WARN', 'FLOATING', pRole + pOwn + '#' + pi + loc, 'minY=' + r2(p.minY) + ' maxY=' + r2(p.maxY) + ' sz=' + r2(p.sx) + 'x' + r2(p.sy) + 'x' + r2(p.sz) + ' geo=' + (p.geoType || '?'), p.gx, p.gy);
              }
            }
          }
          if (mapGrp && Array.isArray(mapGrp.children)) {
            const tv = new THREE_REF.Vector3();
            for (let mi = 0; mi < mapGrp.children.length; mi++) {
              const mc = mapGrp.children[mi];
              if (!mc) continue;
              let meshCnt = 0;
              mc.traverse((sub) => { if (sub && sub.isMesh) meshCnt++; });
              try {
                mc.updateWorldMatrix(true, true);
                const mb = new THREE_REF.Box3().setFromObject(mc);
                if (mb.isEmpty()) continue;
                mb.getSize(tv);
                const label = (mc.name || mc.type || 'grp') + '#' + mi;
                if (!Number.isFinite(mb.min.y) || !Number.isFinite(mb.max.y) || !Number.isFinite(tv.x)) {
                  pushF('CRIT', 'MESH_SANITY', 'setDress:' + label, 'non_finite_box3', null, null);
                } else if (tv.x < 1e-3 && tv.y < 1e-3 && tv.z < 1e-3) {
                  pushF('WARN', 'MESH_SANITY', 'setDress:' + label, 'degenerate_zero_size', null, null);
                } else if (mb.min.y > 0.45 && mc.visible !== false) {
                  pushF('INFO', 'ELEVATED_GROUP', 'setDress:' + label, 'minY=' + r2(mb.min.y) + ' maxY=' + r2(mb.max.y) + ' sz=' + r2(tv.x) + 'x' + r2(tv.y) + 'x' + r2(tv.z), null, null);
                }
                if (mapDressSummary.length < 20) {
                  mapDressSummary.push(label + '(' + meshCnt + 'm,y=' + r2(mb.min.y) + '..' + r2(mb.max.y) + ',sz=' + r2(tv.x) + 'x' + r2(tv.y) + 'x' + r2(tv.z) + (mc.visible === false ? ',hid' : '') + ')');
                }
              } catch (e) { pushF('CRIT', 'MESH_SANITY', 'setDress#' + mi, 'box3_err:' + (e && e.message || e), null, null); }
            }
          }
          const byKind2 = {};
          const byOwner = {};
          findings.forEach((f) => {
            byKind2[f.kind] = (byKind2[f.kind] || 0) + 1;
            const m = /\[([^\]]+)\]/.exec(String(f.target || ''));
            const ok = m ? m[1] : String(f.target || 'unknown').split(/[#@+]/)[0];
            byOwner[ok] = (byOwner[ok] || 0) + 1;
          });
          findings.sort((a, b) => (sevRank[a.sev] || 9) - (sevRank[b.sev] || 9));
          return {
            ok: true,
            zone,
            scannedMeshes,
            poolSize,
            groupChildren,
            mapDressChildren,
            mapDressSummary,
            sceneTree: sceneTree.slice(0, 14),
            poolSample,
            pooledProps: propBoxes.length,
            totalFindings: findings.length,
            byKind: byKind2,
            byOwner,
            findings: findings.slice(0, 120),
            truncated: findings.length > 120
          };
        }
      }).catch(e => [{ result: { ok: false, error: String(e && e.message || e) } }]), 10000, [{ result: { ok: false, error: 'xray: full_scan timed out.' } }]);
      const res = (ex && ex[0] && ex[0].result) || { ok: false, error: 'No full_scan result.' };
      if (!res.ok) return { ok: false, error: res.error || 'full_scan failed.' };
      res.ephemeralTab = Boolean(meta && meta.ephemeral);
      return { ok: true, result: res, formatted: '[HANS FULL_SCAN]\n' + JSON.stringify(res, null, 2) };
    }, { requireRenderer: true });
  }

  async function captureGameCanvasFrame(focusOpts) {
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) return { ok: false, reason: 'NO_CHROME_API' };
    let gameTab = null;
    try {
      const allTabs = await chrome.tabs.query({ currentWindow: true });
      const cands = allTabs.filter(t => t && t.id && !/^(?:chrome(?:-extension)?:|devtools:|about:|edge:)|gemini\.google\.com/i.test(String(t.url || '')))
        .sort((a, b) => Number(/runestone|index\.html|127\.0\.0\.1|localhost|^file:/i.test(String(b.url || '') + ' ' + String(b.title || ''))) - Number(/runestone|index\.html|127\.0\.0\.1|localhost|^file:/i.test(String(a.url || '') + ' ' + String(a.title || ''))));
      for (const t of cands.slice(0, 8)) {
        const p = await withTimeout(chrome.scripting.executeScript({ target: { tabId: t.id }, world: 'MAIN', func: () => Boolean(document.readyState === 'complete' && window.state && document.querySelector('canvas')) }).catch(() => null), 1500, null);
        if (p && p[0] && p[0].result) { gameTab = t; break; }
      }
    } catch (e) { return { ok: false, reason: String(e && e.message || e) }; }
    if (!gameTab) return { ok: false, reason: 'NO_GAME_TAB' };
    const safeFocus = (focusOpts && Number.isFinite(Number(focusOpts.gx)) && Number.isFinite(Number(focusOpts.gy)))
      ? { gx: Number(focusOpts.gx), gy: Number(focusOpts.gy), height: Number(focusOpts.height) || 12, back: Number(focusOpts.back) || 14 }
      : null;
    const ex = await withTimeout(chrome.scripting.executeScript({
      target: { tabId: gameTab.id }, world: 'MAIN',
      args: [safeFocus],
      func: (focus) => {
        try {
          const api = window.RS25D;
          let prevPos = null, prevQuat = null;
          if (api && api.renderer && api.scene && api.camera) {
            if (focus && api.camera.position && typeof api.camera.lookAt === 'function') {
              const tw = (typeof TILE_W === 'number' && TILE_W > 0) ? TILE_W : 2.0;
              const tz = (typeof TILE_Z === 'number' && TILE_Z > 0) ? TILE_Z : 3.5901;
              const tx = focus.gx * tw, ty = 1.5, tzW = focus.gy * tz;
              prevPos = api.camera.position.clone();
              prevQuat = api.camera.quaternion ? api.camera.quaternion.clone() : null;
              api.camera.position.set(tx, ty + focus.height, tzW + focus.back);
              api.camera.lookAt(tx, ty, tzW);
              if (typeof api.camera.updateMatrixWorld === 'function') api.camera.updateMatrixWorld(true);
            }
            try { api.renderer.render(api.scene, api.camera); } catch (_) { /* render best effort */ }
            if (prevPos) {
              api.camera.position.copy(prevPos);
              if (prevQuat && api.camera.quaternion) api.camera.quaternion.copy(prevQuat);
              if (typeof api.camera.updateMatrixWorld === 'function') api.camera.updateMatrixWorld(true);
            }
          }
          const src = (api && api.renderer && api.renderer.domElement) || Array.from(document.querySelectorAll('canvas')).sort((a, b) => (b.width * b.height) - (a.width * a.height))[0];
          if (!src || !src.width || !src.height) return { ok: false, reason: 'NO_CANVAS' };
          return { ok: true, focused: Boolean(focus), focus: focus || null, dataUrl: src.toDataURL('image/jpeg', 0.55), width: src.width, height: src.height, zone: (window.state && (window.state.activeZone || window.state.zone || window.state.currentZone)) || 'unknown' };
        } catch (e) { return { ok: false, reason: String(e && e.message || e) }; }
      }
    }).catch(e => [{ result: { ok: false, reason: String(e && e.message || e) } }]), 5000, [{ result: { ok: false, reason: 'CAPTURE_TIMEOUT' } }]);
    return (ex && ex[0] && ex[0].result) || { ok: false, reason: 'CAPTURE_EMPTY' };
  }

  async function computeVisualFrameDiff(beforeDataUrl, afterDataUrl, opts) {
    if (!beforeDataUrl || !afterDataUrl) return { ok: false, error: 'missing_frame_data' };
    const threshold = Number((opts && opts.threshold) || 18);
    const W = Number((opts && opts.width) || 160), H = Number((opts && opts.height) || 90);
    const loadImg = (url) => withTimeout(new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = url;
    }), 2500, null);
    const [bImg, aImg] = await Promise.all([loadImg(beforeDataUrl), loadImg(afterDataUrl)]);
    if (!bImg || !aImg) return { ok: false, error: 'frame_decode_failed' };
    const grab = (im) => {
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true }) || c.getContext('2d');
      g.drawImage(im, 0, 0, W, H);
      return g.getImageData(0, 0, W, H).data;
    };
    const bd = grab(bImg), ad = grab(aImg);
    const total = W * H;
    let changed = 0, minX = W, minY = H, maxX = -1, maxY = -1;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const delta = Math.max(Math.abs(ad[i] - bd[i]), Math.abs(ad[i + 1] - bd[i + 1]), Math.abs(ad[i + 2] - bd[i + 2]));
        if (delta > threshold) {
          changed++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const changedPct = Number(((changed / Math.max(1, total)) * 100).toFixed(2));
    const bbox = changed > 0
      ? { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, xPct: Number(((minX / W) * 100).toFixed(1)), yPct: Number(((minY / H) * 100).toFixed(1)), wPct: Number((((maxX - minX + 1) / W) * 100).toFixed(1)), hPct: Number((((maxY - minY + 1) / H) * 100).toFixed(1)) }
      : null;
    return { ok: true, width: W, height: H, threshold, changedPixels: changed, totalPixels: total, changedPct, bbox };
  }

  async function withSilentQaGameTab(fn, opts) {
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) {
      return { ok: false, error: 'Chrome scripting API unavailable.' };
    }
    const requireRenderer = Boolean(opts && opts.requireRenderer);
    const waitMs = Math.min(30000, Math.max(5000, Number((opts && opts.waitMs) || 18000)));
    const isReadyProbe = async (tabId) => {
      const ex = await withTimeout(chrome.scripting.executeScript({
        target: { tabId }, world: 'MAIN', args: [requireRenderer],
        func: (needR) => Boolean(document.readyState === 'complete' && window.state && typeof window.switchMainTab === 'function' && (!needR || (window.RS25D && window.RS25D.renderer)))
      }).catch(() => null), 1800, null);
      return Boolean(ex && ex[0] && ex[0].result);
    };
    const scoreQaTab = (t) => {
      const u = String((t && t.url) || '');
      const ttl = String((t && t.title) || '');
      if (/runestone_ide\.html/i.test(u)) return -1;
      if (/^https?:\/\/(?:127\.0\.0\.1|localhost|penguin\.linux\.test)(?::\d+)?\/index\.html(?:[?#]|$)/i.test(u)) return 5;
      if (/^(?:https?:\/\/(?:127\.0\.0\.1|localhost|penguin\.linux\.test)(?::\d+)?\/|file:\/\/)/i.test(u) && (/runestone|index\.html/i.test(u + ' ' + ttl) || /\/(?:[?#]|$)/.test(u))) return 3;
      if (/runestone\.club/i.test(u)) return 1;
      if (/runestone|index\.html/i.test(u + ' ' + ttl)) return 1;
      return 0;
    };
    const remoteCandidateTabs = [];
    if (!(opts && opts.url)) {
      try {
        const allTabs = await chrome.tabs.query({});
        const cands = allTabs.filter(t => t && t.id && !/^(?:chrome(?:-extension)?:|devtools:|about:|edge:)|gemini\.google\.com/i.test(String(t.url || '')) && scoreQaTab(t) >= 0)
          .sort((a, b) => scoreQaTab(b) - scoreQaTab(a));
        for (const t of cands.slice(0, 8)) {
          if (scoreQaTab(t) >= 3) {
            if (await isReadyProbe(t.id)) {
              return await fn(t, { ephemeral: false, tabUrl: t.url || '' });
            }
          } else {
            remoteCandidateTabs.push(t);
          }
        }
      } catch (_) {}
    }
    let liveLocalUrl = '';
    if (!(opts && opts.url)) {
      const liveBase = String((window.__hansLiveCoreState && window.__hansLiveCoreState.activeBase) || '').replace(/\/+$/, '');
      const probeBases = [...new Set([liveBase, 'http://127.0.0.1:18991', 'http://localhost:18991', 'http://penguin.linux.test:18991', 'http://127.0.0.1:8085', 'http://penguin.linux.test:8085', 'http://127.0.0.1:8888', 'http://127.0.0.1:8080'].filter(b => /^https?:\/\//i.test(b)))];
      const ctrls = [];
      const probeOne = async (base) => {
        const ctrl = new AbortController();
        ctrls.push(ctrl);
        const tid = setTimeout(() => ctrl.abort(), 950);
        try {
          const r = await fetch(base + '/ping', { method: 'GET', cache: 'no-store', signal: ctrl.signal });
          if (!r || !r.ok) throw new Error('bad_ping');
          return base + '/index.html';
        } finally {
          clearTimeout(tid);
        }
      };
      try {
        liveLocalUrl = await Promise.any(probeBases.map(probeOne)).catch(() => '');
      } finally {
        ctrls.forEach(c => { try { c.abort(); } catch (_) {} });
      }
    }
    if (!liveLocalUrl && !(opts && opts.url)) {
      for (const rt of remoteCandidateTabs) {
        if (await isReadyProbe(rt.id)) {
          return await fn(rt, { ephemeral: false, tabUrl: rt.url || '' });
        }
      }
    }
    let savedQaUrl = '';
    try { savedQaUrl = String(localStorage.getItem('rs_hans_qa_url_v1') || '').trim(); } catch (_) {}
    const nonClubSaved = (savedQaUrl && !/runestone\.club/i.test(savedQaUrl)) ? savedQaUrl : '';
    const targetUrl = String((opts && opts.url) || liveLocalUrl || nonClubSaved || savedQaUrl || 'https://runestone.club/').trim();
    if (!/^(?:https?:\/\/|file:\/\/)/i.test(targetUrl)) {
      return { ok: false, error: 'INVALID_QA_TAB_URL' };
    }
    let createdTab = null;
    try {
      createdTab = await chrome.tabs.create({ url: targetUrl, active: false });
      if (!createdTab || !createdTab.id) return { ok: false, error: 'QA_TAB_CREATE_FAILED' };
      const deadline = Date.now() + waitMs;
      let ready = false;
      while (Date.now() < deadline) {
        if (await isReadyProbe(createdTab.id)) { ready = true; break; }
        await new Promise(r => setTimeout(r, 700));
      }
      if (!ready) {
        for (const rt of remoteCandidateTabs) {
          if (await isReadyProbe(rt.id)) {
            try { await chrome.tabs.remove(createdTab.id); createdTab = null; } catch (_) {}
            return await fn(rt, { ephemeral: false, tabUrl: rt.url || '' });
          }
        }
        return { ok: false, error: 'QA_TAB_READY_TIMEOUT (' + targetUrl + ')', tabUrl: targetUrl };
      }
      return await fn(createdTab, { ephemeral: true, tabUrl: targetUrl });
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    } finally {
      if (createdTab && createdTab.id) {
        try { await chrome.tabs.remove(createdTab.id); } catch (_) {}
      }
    }
  }

  window.HansIdeDiag = {
    fastSyntaxCheck, readFileLines, buildWorkspaceIndex, buildTargetedContextPacket, buildDiagnosticReceipt,
    buildAuditPacket, buildCleanupPacket, buildGameBalanceAudit, buildDomainAudit, buildExtendedAudit, buildSaveCompatAudit, buildEconomySimAudit, analyzePatchImpact, verifyStaticWorkspaceGates, buildFullTestSuite, runHansSelfTest,
    loadPerfBaselines, updateAndComparePerfBaselines, formatPerfBaselines, runPerfDeep,
    probeLiveGameTab, waitForLiveGameReady, withSilentQaGameTab, runLivePlaytest, captureCharacterVisualSheet, captureGameCanvasFrame, computeVisualFrameDiff, runBrowserTabAction, runXrayProbe, runUiParityCheck, runUiSweep, runActionProbe, runXrayTour, runXrayMap3d, runXrayFullScan, runRuntimeTool, recordLiveConsole,
    getLatestReceipt: () => latestReceipt,
    getLatestPacket: () => latestPacket
  };
})();
