/* ================= 补丁 5：MVU 变量解析（副 API 异步接管） ================= */
const PROMPT_STRIP_ID = 'st-eldran-patch-strip-tags';
const PROMPT_STRIP_NAME = '艾尔德兰补丁·主对话剔除标记';

const mvuState = {
  running: false,
  pending: null,
  rulesCache: '',
};

function listStApiProfiles() {
  try {
    const ctx = getCtx();
    const raw = ctx && ctx.extensionSettings && ctx.extensionSettings.apiVault && ctx.extensionSettings.apiVault.profiles;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((p) => p && p.id)
      .map((p) => ({
        id: String(p.id),
        name: String(p.name || p.url || '未命名渠道'),
        url: String(p.url || '').trim(),
        model: String(p.model || '').trim(),
        models: Array.isArray(p.models) ? p.models.map(String).filter(Boolean) : [],
        key: typeof p.key === 'string' ? p.key : '',
      }));
  } catch (e) {
    return [];
  }
}

function getStripTags() {
  const raw = String(settings.mvuStripTags || '')
    .split(/[\s,，、;；]+/)
    .map((s) => s.trim().replace(/^<+|>+$/g, ''))
    .filter((s) => /^[A-Za-z_][\w.-]*$/.test(s));
  const seen = {};
  const out = [];
  raw.forEach((t) => {
    const k = t.toLowerCase();
    if (!seen[k]) {
      seen[k] = 1;
      out.push(t);
    }
  });
  return out;
}

function stripMarkedBlocks(text) {
  let out = String(text || '');
  let removed = false;
  getStripTags().forEach((tag) => {
    const paired = new RegExp('<' + tag + '\\b[^>]*>[\\s\\S]*?<\\/' + tag + '\\s*>', 'gi');
    const self = new RegExp('<' + tag + '\\b[^>]*\\/>', 'gi');
    const before = out;
    out = out.replace(paired, '').replace(self, '');
    if (out !== before) removed = true;
  });
  return { text: out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(), removed: removed };
}

function buildPromptStripFindRegex() {
  const tags = getStripTags();
  if (!tags.length) return '';
  const alts = tags.join('|');
  return '/<(?:' + alts + ')\\b[^>]*\\/>|<(' + alts + ')\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>/gi';
}

function makePromptStripRegex(findRegex) {
  return {
    id: PROMPT_STRIP_ID,
    script_name: PROMPT_STRIP_NAME,
    enabled: true,
    find_regex: findRegex,
    replace_string: '',
    trim_strings: [],
    source: { ai_output: true, user_input: true, slash_command: false, world_info: false, reasoning: false },
    destination: { display: false, prompt: true },
    run_on_edit: true,
    min_depth: null,
    max_depth: null,
  };
}

async function updatePromptStripRegex() {
  try {
    if (typeof updateTavernRegexesWith !== 'function' || typeof getTavernRegexes !== 'function') return;
    const want = settings.mvuTakeover ? buildPromptStripFindRegex() : '';
    const list = getCharRegexes();
    const cur = list.find((r) => r && (r.id === PROMPT_STRIP_ID || r.script_name === PROMPT_STRIP_NAME));
    if (!want) {
      if (cur) {
        await updateTavernRegexesWith((l) => l.filter((r) => !(r && (r.id === PROMPT_STRIP_ID || r.script_name === PROMPT_STRIP_NAME))), { type: 'character', name: 'current' });
      }
      return;
    }
    if (cur && cur.find_regex === want && cur.enabled) return;
    await updateTavernRegexesWith((l) => {
      const next = l.filter((r) => !(r && (r.id === PROMPT_STRIP_ID || r.script_name === PROMPT_STRIP_NAME)));
      next.push(makePromptStripRegex(want));
      return next;
    }, { type: 'character', name: 'current' });
  } catch (e) {
    console.warn('[ST-Eldran-Patch] 更新主对话剔除正则失败', e);
  }
}

/* ---- 副 API 请求（ST-API 渠道） ---- */
function buildChatCompletionsUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed;
  if (/\/v1$/i.test(trimmed)) return trimmed + '/chat/completions';
  return trimmed + '/v1/chat/completions';
}

async function callSideChat(profile, system, user) {
  const endpoint = buildChatCompletionsUrl(profile.url);
  const model = String(settings.mvuModel || '').trim() || profile.model || (profile.models && profile.models[0]) || '';
  if (!endpoint || !model) throw new Error('副 API 渠道缺少地址或模型');
  const headers = { 'Content-Type': 'application/json' };
  if (profile.key) headers.Authorization = 'Bearer ' + profile.key;
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? hostWin.setTimeout(() => {
    try {
      ctrl.abort();
    } catch (e) {}
  }, 120000) : 0;
  try {
    const res = await hostWin.fetch(endpoint, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({
        model: model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        temperature: 0.3,
        stream: false,
      }),
      signal: ctrl ? ctrl.signal : undefined,
    });
    if (!res.ok) {
      let t = '';
      try {
        t = await res.text();
      } catch (e) {}
      throw new Error('副 API HTTP ' + res.status + (t ? '：' + t.slice(0, 120) : ''));
    }
    const data = await res.json();
    const msg = data && data.choices && data.choices[0] && data.choices[0].message;
    let content = '';
    if (msg) {
      if (typeof msg.content === 'string') content = msg.content;
      else if (Array.isArray(msg.content)) content = msg.content.map((x) => (x && x.text) || '').join('');
    }
    if (!content && data && data.choices && data.choices[0] && typeof data.choices[0].text === 'string') content = data.choices[0].text;
    if (!content || !String(content).trim()) throw new Error('副 API 返回内容为空');
    return String(content);
  } finally {
    if (timer) {
      try {
        hostWin.clearTimeout(timer);
      } catch (e) {}
    }
  }
}

/* ---- 变量更新规则（从角色卡 [mvu_update] 世界书条目读取，私有使用） ---- */
async function collectMvuUpdateRules() {
  if (mvuState.rulesCache) return mvuState.rulesCache;
  try {
    if (typeof getCharWorldbookNames !== 'function' || typeof getWorldbook !== 'function') return '';
    const books = getCharWorldbookNames('current');
    const primary = books && books.primary;
    if (!primary) return '';
    const entries = (await getWorldbook(primary)) || [];
    const parts = [];
    entries.forEach((en) => {
      const c = String((en && en.comment) || '');
      if (/\[mvu_update\]/i.test(c)) parts.push(String((en && en.content) || ''));
    });
    let text = parts.join('\n\n');
    if (!text) return '';
    if (text.indexOf('<%') >= 0) {
      const eng = (() => {
        try {
          if (hostWin.EjsTemplate && typeof hostWin.EjsTemplate.evalTemplate === 'function') return hostWin.EjsTemplate;
        } catch (e) {}
        try {
          if (window.EjsTemplate && typeof window.EjsTemplate.evalTemplate === 'function') return window.EjsTemplate;
        } catch (e) {}
        return null;
      })();
      if (eng) {
        try {
          const rendered = await Promise.race([
            eng.evalTemplate(text, null, { logging: false }),
            new Promise((_, rej) => hostWin.setTimeout(() => rej(new Error('timeout')), 1500)),
          ]);
          if (rendered != null && String(rendered).trim()) text = String(rendered);
        } catch (e) {}
      }
      if (text.indexOf('<%') >= 0) text = text.replace(/<%[\s\S]*?%>/g, '').replace(/<%_[\s\S]*?_%>/g, '');
    }
    mvuState.rulesCache = text.trim().slice(0, 9000);
    return mvuState.rulesCache;
  } catch (e) {
    return '';
  }
}

function buildMvuSystemPrompt(rules) {
  const lines = [];
  lines.push('你是角色扮演游戏的「变量更新解析器」。你只负责根据【当前变量】与【本轮剧情】输出 JSONPatch 变量更新，不写任何剧情、解释或多余文字。');
  lines.push('');
  lines.push('输出格式必须严格为：');
  lines.push('<UpdateVariable>');
  lines.push('<JSONPatch>');
  lines.push('[ { "op": "replace", "path": "/世界/日期", "value": "1年・6月21日" }, ... ]');
  lines.push('</JSONPatch>');
  lines.push('</UpdateVariable>');
  lines.push('');
  lines.push('硬性规则：');
  lines.push('1. path 使用 JSON Pointer：以 / 开头、用 / 分隔层级（如 /世界/日期、/孩子/好感）。');
  lines.push('2. replace 只能用于已存在的键；delta 只能用于数值字段（value 为增减量）；insert 用于新增键或数组追加（数组末尾用 /-）；remove 用于删除键。');
  lines.push('3. 禁止修改以下划线 _ 开头的键；禁止修改未在【当前变量】里出现的顶层字段。');
  lines.push('4. 只根据【本轮剧情】里实际发生的变化更新，不要凭空新增剧情；没有变化就输出空数组 []。');
  lines.push('5. 输出必须是合法 JSON（双引号、无注释、无尾逗号），整段 JSONPatch 直接放在 <JSONPatch> 标签内，不要包代码块。');
  if (rules) {
    lines.push('');
    lines.push('【角色卡变量更新规则（节选）】');
    lines.push(rules);
  }
  if (settings.mvuExtraPrompt && String(settings.mvuExtraPrompt).trim()) {
    lines.push('');
    lines.push('【附加要求】');
    lines.push(String(settings.mvuExtraPrompt).trim());
  }
  return lines.join('\n');
}

function buildMvuUserPrompt(statData, storyText) {
  let json = '{}';
  try {
    json = JSON.stringify(statData, null, 1);
  } catch (e) {}
  if (json.length > 14000) json = json.slice(0, 14000) + '\n...（已截断）';
  const story = String(storyText || '').trim();
  const storyOut = story.length > 9000 ? story.slice(-9000) : story;
  return '【当前变量（stat_data）】\n' + json + '\n\n【本轮剧情（AI 最新回复）】\n' + storyOut;
}

function extractUpdateText(text) {
  let s = String(text || '').replace(/<(think|thinking|reasoning|analysis|analyze)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '').trim();
  let patch = '';
  const m = s.match(/<JSONPatch>([\s\S]*?)<\/JSONPatch>/i);
  if (m) patch = m[1].trim();
  else {
    const start = s.indexOf('[');
    if (start >= 0) {
      let depth = 0, inStr = false, esc = false, end = -1;
      for (let i = start; i < s.length; i++) {
        const ch = s[i];
        if (inStr) {
          if (esc) esc = false;
          else if (ch === '\\') esc = true;
          else if (ch === '"') inStr = false;
          continue;
        }
        if (ch === '"') inStr = true;
        else if (ch === '[') depth++;
        else if (ch === ']') {
          depth--;
          if (depth === 0) {
            end = i;
            break;
          }
        }
      }
      if (end > start) patch = s.slice(start, end + 1);
    }
  }
  if (!patch) return '';
  patch = patch.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  let arr;
  try {
    arr = JSON.parse(patch);
  } catch (e) {
    try {
      arr = new Function('return (' + patch + ');')();
    } catch (e2) {
      return '';
    }
  }
  if (!Array.isArray(arr)) return '';
  return '<UpdateVariable>\n<JSONPatch>\n' + JSON.stringify(arr) + '\n</JSONPatch>\n</UpdateVariable>';
}

function getMessageVars(messageId) {
  try {
    const v = getVariables({ type: 'message', message_id: messageId });
    if (v && v.stat_data) return v;
  } catch (e) {}
  try {
    if (typeof Mvu !== 'undefined' && Mvu && typeof Mvu.getMvuData === 'function') {
      const v = Mvu.getMvuData({ type: 'message', message_id: messageId });
      if (v && v.stat_data) return v;
    }
  } catch (e) {}
  return null;
}

function findPrevMvuData(messageId) {
  for (let i = messageId - 1; i >= 0; i--) {
    const v = getMessageVars(i);
    if (v) return v;
  }
  return null;
}

function briefStat(sd) {
  const g = (p) => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), sd || {});
  const bits = [];
  const d = g('世界.日期');
  if (d != null && d !== '') bits.push('日期 ' + d);
  const n = g('孩子.姓名');
  if (n != null && n !== '') bits.push('姓名 ' + n);
  const gold = g('资产.金币');
  if (gold != null) bits.push('金币 ' + gold);
  return bits.join('，') || '已写入';
}

async function processMvuTask(messageId, storyText) {
  if (!settings.mvuTakeover || disposed) return;
  const profile = listStApiProfiles().find((p) => p.id === settings.mvuChannel);
  if (!profile || !profile.url) {
    toast('warning', 'MVU 变量解析：请先在「艾尔德兰补丁 → 补丁设置」里选择 ST-API 副 API 渠道');
    return;
  }
  if (typeof Mvu === 'undefined' || !Mvu || typeof Mvu.parseMessage !== 'function' || typeof Mvu.replaceMvuData !== 'function') {
    toast('warning', 'MVU 变量解析：MVU 接口不可用');
    return;
  }
  const prev = findPrevMvuData(messageId);
  const cur = getMessageVars(messageId);
  if (cur && prev) {
    try {
      if (JSON.stringify(cur.stat_data) !== JSON.stringify(prev.stat_data)) {
        toast('info', '检测到主模型已直接更新变量，本次副 API 解析已跳过');
        return;
      }
    } catch (e) {}
  }
  const base = prev || cur;
  if (!base || !base.stat_data) {
    toast('warning', 'MVU 变量解析：读不到当前变量数据');
    return;
  }
  toast('info', '副 API 正在后台解析变量更新…');
  const rules = await collectMvuUpdateRules();
  const sys = buildMvuSystemPrompt(rules);
  const user = buildMvuUserPrompt(base.stat_data, storyText);
  const reply = await callSideChat(profile, sys, user);
  const updateText = extractUpdateText(reply);
  if (!updateText) throw new Error('副 API 返回中没有可用的 JSONPatch');
  const clone = JSON.parse(JSON.stringify(base));
  const next = await Mvu.parseMessage(updateText, clone);
  await Mvu.replaceMvuData({ type: 'message', message_id: messageId }, next);
  toast('success', '副 API 已写入变量更新（' + briefStat(next && next.stat_data) + '）');
  try {
    scheduleStatusRefresh(350);
  } catch (e) {}
}

function enqueueMvuTask(messageId, storyText) {
  mvuState.pending = { messageId: messageId, storyText: storyText };
  if (mvuState.running) return;
  later(runMvuQueue, 60);
}

async function runMvuQueue() {
  if (mvuState.running || disposed) return;
  mvuState.running = true;
  try {
    while (mvuState.pending && !disposed) {
      const task = mvuState.pending;
      mvuState.pending = null;
      try {
        await processMvuTask(task.messageId, task.storyText);
      } catch (e) {
        console.warn('[ST-Eldran-Patch] MVU 副 API 解析失败', e);
        toast('warning', '副 API 变量解析失败：' + ((e && e.message) || e));
      }
    }
  } finally {
    mvuState.running = false;
  }
}

function onMvuMessageReceived(messageId) {
  if (!settings.mvuTakeover) return;
  let id = typeof messageId === 'number' ? messageId : -1;
  if (id < 0) {
    try {
      id = getLastMessageId();
    } catch (e) {
      return;
    }
  }
  if (id < 0) return;
  let msgs = [];
  try {
    msgs = getChatMessages(id) || [];
  } catch (e) {
    msgs = [];
  }
  const m = msgs[0];
  if (!m) return;
  if (m.role === 'user' || m.is_user) return;
  const raw = String(m.message || '');
  if (!raw) return;
  const res = stripMarkedBlocks(raw);
  const finish = () => enqueueMvuTask(id, res.text);
  if (res.removed) {
    try {
      return Promise.resolve(setChatMessages([{ message_id: id, message: res.text }], { refresh: 'none' })).then(finish, finish);
    } catch (e) {
      finish();
      return;
    }
  }
  finish();
}

function initMvu() {
  hookTavernEvent('MESSAGE_RECEIVED', onMvuMessageReceived);
  hookTavernEvent('CHAT_CHANGED', () => {
    mvuState.pending = null;
    mvuState.rulesCache = '';
  });
}

function applyMvuSetting() {
  updatePromptStripRegex();
  if (!settings.mvuTakeover) {
    mvuState.pending = null;
  }
}
