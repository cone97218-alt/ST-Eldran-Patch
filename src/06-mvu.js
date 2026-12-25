/* ================= 补丁 5：MVU 变量解析（接管 MVU 原生「额外模型解析」） ================= */
const MVU_PREF_KEY = 'th_unique_check.MVU变量框架';
const LS_MVU_BACKUP = 'st-eldran-patch:mvu-backup:v1';
const PROMPT_STRIP_ID = 'st-eldran-patch-strip-tags';
const PROMPT_STRIP_NAME = '艾尔德兰补丁·主对话剔除标记';

const mvuState = { appliedSig: '' };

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

function getMvuSettingsObj() {
  try {
    const st = hostWin.SillyTavern;
    if (!st) return null;
    if (!st.extensionSettings || typeof st.extensionSettings !== 'object') st.extensionSettings = {};
    const es = st.extensionSettings;
    if (!es.mvu_settings || typeof es.mvu_settings !== 'object' || Array.isArray(es.mvu_settings)) es.mvu_settings = {};
    return es.mvu_settings;
  } catch (e) {
    return null;
  }
}

function saveMvuSettings() {
  try {
    if (hostWin.SillyTavern && typeof hostWin.SillyTavern.saveSettingsDebounced === 'function') hostWin.SillyTavern.saveSettingsDebounced();
  } catch (e) {}
}

function thApi(name) {
  try {
    if (name === 'getScriptTrees' && typeof getScriptTrees === 'function') return getScriptTrees;
  } catch (e) {}
  try {
    if (name === 'eventEmit' && typeof eventEmit === 'function') return eventEmit;
  } catch (e) {}
  try {
    const T = window.TavernHelper;
    if (T && typeof T[name] === 'function') return T[name].bind(T);
  } catch (e) {}
  try {
    const T = hostWin.TavernHelper;
    if (T && typeof T[name] === 'function') return T[name].bind(T);
  } catch (e) {}
  return null;
}

function findMvuScriptId() {
  const hitRe = /MagVarUpdate|mvu_variable_update|MVU变量框架/i;
  const collect = (root, hits) => {
    const seen = [];
    const walk = (nodes, depth) => {
      if (!nodes || depth > 6) return;
      const arr = Array.isArray(nodes) ? nodes : null;
      if (!arr) {
        if (typeof nodes !== 'object') return;
        if (nodes.id && typeof nodes.content === 'string' && hitRe.test(nodes.content)) hits.push(String(nodes.id));
        Object.keys(nodes).forEach((k) => {
          const v = nodes[k];
          if (v && typeof v === 'object' && seen.indexOf(v) < 0) {
            seen.push(v);
            walk(v, depth + 1);
          }
        });
        return;
      }
      arr.forEach((n) => {
        if (!n || typeof n !== 'object') return;
        if (n.id && typeof n.content === 'string' && hitRe.test(n.content)) hits.push(String(n.id));
        if (Array.isArray(n.scripts)) walk(n.scripts, depth + 1);
        if (Array.isArray(n.children)) walk(n.children, depth + 1);
      });
    };
    walk(root, 0);
  };
  const hits = [];
  try {
    const getTrees = thApi('getScriptTrees');
    if (getTrees) {
      collect(getTrees({ type: 'character' }) || [], hits);
      if (!hits.length) collect(getTrees({ type: 'global' }) || [], hits);
    }
  } catch (e) {}
  if (!hits.length) {
    try {
      const es = hostWin.SillyTavern && hostWin.SillyTavern.extensionSettings;
      if (es) {
        ['tavern_helper', 'JS-Slash-Runner', 'TavernHelper'].forEach((k) => {
          if (es[k] && typeof es[k] === 'object') collect(es[k], hits);
        });
      }
    } catch (e) {}
  }
  return hits.length ? hits[hits.length - 1] : '';
}

/* 触发 MVU 重新读取 extensionSettings.mvu_settings（MVU 通过 listenPreferenceState 的偏好事件刷新内存设置） */
function reloadMvuSettings() {
  try {
    const emit = thApi('eventEmit');
    if (!emit) return false;
    const id = findMvuScriptId();
    if (!id) return false;
    emit(MVU_PREF_KEY, id);
    later(() => {
      try {
        emit(MVU_PREF_KEY, '');
      } catch (e) {}
    }, 150);
    return true;
  } catch (e) {
    return false;
  }
}

function stripApiUrl(raw) {
  let u = String(raw || '').trim().replace(/\/+$/, '');
  u = u.replace(/\/chat\/completions$/i, '');
  return u;
}

function mvuEffectiveModel(profile) {
  return String(settings.mvuModel || '').trim() || profile.model || (profile.models && profile.models[0]) || '';
}

function computeMvuApplyValues(profile) {
  return {
    更新方式: '额外模型解析',
    额外模型解析配置: {
      启用自动请求: true,
      模型来源: '自定义',
      api地址: stripApiUrl(profile.url),
      密钥: profile.key || '',
      模型名称: mvuEffectiveModel(profile),
      应答格式: '聊天消息',
      破限方案: '使用内置破限',
      触发标签: String(settings.mvuTrigger || '').trim(),
      最小请求字数: Math.max(0, parseInt(String(settings.mvuMinChars || '0'), 10) || 0),
    },
    兼容性: { 额外模型解析非阻塞: !!settings.mvuNonBlocking },
  };
}

function readMvuBackup() {
  try {
    const raw = hostWin.localStorage.getItem(LS_MVU_BACKUP);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function writeMvuBackup(b) {
  try {
    if (b) hostWin.localStorage.setItem(LS_MVU_BACKUP, JSON.stringify(b));
    else hostWin.localStorage.removeItem(LS_MVU_BACKUP);
  } catch (e) {}
}

function applyMvuTakeover() {
  const ms = getMvuSettingsObj();
  if (!ms) return;
  const profile = listStApiProfiles().find((p) => p.id === settings.mvuChannel);
  if (!profile || !profile.url) {
    if (mvuState.appliedSig !== 'warned') {
      mvuState.appliedSig = 'warned';
      toast('warning', 'MVU 变量解析：请先在面板里选择可用的 ST-API 副 API 渠道');
    }
    return;
  }
  const vals = computeMvuApplyValues(profile);
  let sig = '';
  try {
    sig = JSON.stringify(vals);
  } catch (e) {
    sig = String(Date.now());
  }
  if (mvuState.appliedSig === sig) return;
  if (!readMvuBackup()) {
    const cfg = ms.额外模型解析配置 && typeof ms.额外模型解析配置 === 'object' ? ms.额外模型解析配置 : {};
    const compat = ms.兼容性 && typeof ms.兼容性 === 'object' ? ms.兼容性 : {};
    writeMvuBackup({
      更新方式: typeof ms.更新方式 === 'string' ? ms.更新方式 : '随AI输出',
      额外模型解析配置: {
        启用自动请求: cfg.启用自动请求 !== false,
        模型来源: cfg.模型来源 || '与插头相同',
        api地址: cfg.api地址 || '',
        密钥: cfg.密钥 || '',
        模型名称: cfg.模型名称 || '',
        应答格式: cfg.应答格式 || '聊天消息',
        破限方案: cfg.破限方案 || '使用内置破限',
        触发标签: cfg.触发标签 || '',
        最小请求字数: Number(cfg.最小请求字数) || 0,
      },
      兼容性: { 额外模型解析非阻塞: compat.额外模型解析非阻塞 === true },
    });
  }
  const cfg = Object.assign({}, ms.额外模型解析配置 && typeof ms.额外模型解析配置 === 'object' ? ms.额外模型解析配置 : {}, vals.额外模型解析配置);
  const compat = Object.assign({}, ms.兼容性 && typeof ms.兼容性 === 'object' ? ms.兼容性 : {}, vals.兼容性);
  ms.更新方式 = vals.更新方式;
  ms.额外模型解析配置 = cfg;
  ms.兼容性 = compat;
  saveMvuSettings();
  const ok = reloadMvuSettings();
  mvuState.appliedSig = sig;
  toast(ok ? 'success' : 'info', ok ? '已写入 MVU 设置：额外模型解析 → 副 API' : '已写入 MVU 设置，如未生效请刷新一次页面');
}

function restoreMvuTakeover() {
  mvuState.appliedSig = '';
  const bk = readMvuBackup();
  if (!bk) return;
  const ms = getMvuSettingsObj();
  if (ms) {
    if (typeof bk.更新方式 === 'string' && bk.更新方式) ms.更新方式 = bk.更新方式;
    if (bk.额外模型解析配置 && typeof bk.额外模型解析配置 === 'object') {
      ms.额外模型解析配置 = Object.assign({}, ms.额外模型解析配置 && typeof ms.额外模型解析配置 === 'object' ? ms.额外模型解析配置 : {}, bk.额外模型解析配置);
    }
    if (bk.兼容性 && typeof bk.兼容性 === 'object') {
      ms.兼容性 = Object.assign({}, ms.兼容性 && typeof ms.兼容性 === 'object' ? ms.兼容性 : {}, bk.兼容性);
    }
    saveMvuSettings();
    reloadMvuSettings();
  }
  writeMvuBackup(null);
  toast('info', '已还原 MVU 变量解析设置');
}

/* 清理旧版本（0.3.x）留下的 promptOnly 剔除正则，改由 MVU 原生机制处理 */
function cleanupLegacyMvuRegex() {
  try {
    if (typeof updateTavernRegexesWith !== 'function' || typeof getTavernRegexes !== 'function') return;
    const list = getCharRegexes();
    const cur = list.find((r) => r && (r.id === PROMPT_STRIP_ID || r.script_name === PROMPT_STRIP_NAME));
    if (cur) {
      Promise.resolve(enqueueRegexUpdate(() => updateTavernRegexesWith((l) => l.filter((r) => !(r && (r.id === PROMPT_STRIP_ID || r.script_name === PROMPT_STRIP_NAME))), { type: 'character', name: 'current' }))).catch(() => {});
    }
  } catch (e) {}
}

function applyMvuSetting() {
  cleanupLegacyMvuRegex();
  if (settings.mvuTakeover) applyMvuTakeover();
  else if (mvuState.appliedSig || readMvuBackup()) restoreMvuTakeover();
}

/* 看门狗：开启接管后如果主 AI 仍在输出 <UpdateVariable>，说明 MVU 内存设置还是旧的，再触发一次重载并提醒刷新 */
function initMvu() {
  hookTavernEvent('MESSAGE_RECEIVED', (messageId) => {
    if (!settings.mvuTakeover) return;
    let id = typeof messageId === 'number' ? messageId : -1;
    if (id < 0) {
      try {
        id = getLastMessageId();
      } catch (e) {
        return;
      }
    }
    later(() => {
      if (!settings.mvuTakeover || disposed) return;
      try {
        const msgs = getChatMessages(id) || [];
        const raw = String((msgs[0] && msgs[0].message) || '');
        if (/<UpdateVariable\b/i.test(raw)) {
          mvuState.appliedSig = '';
          applyMvuTakeover();
          toast('warning', 'MVU 仍按「随 AI 输出」运行：主 AI 还在输出变量更新，请刷新一次页面让 MVU 加载新设置');
        }
      } catch (e) {}
    }, 900);
  });
}

/* ================= 变量自查与重跑（状态栏标题左侧小图标） ================= */
const mvuCheckState = { busy: false, lastUndo: null };

function mvuClone(v) {
  try {
    if (typeof _ !== 'undefined' && _ && typeof _.cloneDeep === 'function') return _.cloneDeep(v);
  } catch (e) {}
  try {
    return JSON.parse(JSON.stringify(v));
  } catch (e) {
    return null;
  }
}

function mvuPathKeys(p) {
  return String(p || '').split('/').slice(1).map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'));
}

function mvuGetAt(obj, keys) {
  let cur = obj;
  for (let i = 0; i < keys.length; i++) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[keys[i]];
  }
  return cur;
}

function mvuHasAt(obj, keys) {
  let cur = obj;
  for (let i = 0; i < keys.length; i++) {
    if (cur == null || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, keys[i])) return false;
    cur = cur[keys[i]];
  }
  return true;
}

function mvuSetAt(obj, keys, val) {
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i];
    if (cur[k] == null || typeof cur[k] !== 'object') cur[k] = {};
    cur = cur[k];
  }
  cur[keys[keys.length - 1]] = val;
}

function mvuUnsetAt(obj, keys) {
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (cur == null || typeof cur !== 'object') return;
    cur = cur[keys[i]];
  }
  if (cur && typeof cur === 'object') delete cur[keys[keys.length - 1]];
}

function mvuDeepEqual(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== typeof b) return false;
  if (typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!mvuDeepEqual(a[i], b[i])) return false;
    return true;
  }
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (let i = 0; i < ka.length; i++) {
    const k = ka[i];
    if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
    if (!mvuDeepEqual(a[k], b[k])) return false;
  }
  return true;
}

function mvuShort(v, max) {
  const lim = max || 70;
  if (v === undefined) return '（无）';
  let s = '';
  try {
    s = typeof v === 'string' ? JSON.stringify(v) : JSON.stringify(v);
  } catch (e) {
    s = String(v);
  }
  if (s === undefined) s = String(v);
  return s.length > lim ? s.slice(0, lim) + '…' : s;
}

function mvuDiff(before, after, limit) {
  const out = [];
  const cap = limit || 60;
  const walk = (a, b, path) => {
    if (out.length >= cap) return;
    if (a === b) return;
    const aObj = a && typeof a === 'object' && !Array.isArray(a);
    const bObj = b && typeof b === 'object' && !Array.isArray(b);
    if (aObj && bObj) {
      const keys = Object.keys(a);
      Object.keys(b).forEach((k) => {
        if (keys.indexOf(k) < 0) keys.push(k);
      });
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        walk(a[k], b[k], path + '/' + String(k).replace(/~/g, '~0').replace(/\//g, '~1'));
        if (out.length >= cap) return;
      }
      return;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      const n = Math.max(a.length, b.length);
      for (let i = 0; i < n; i++) {
        walk(a[i], b[i], path + '/' + i);
        if (out.length >= cap) return;
      }
      return;
    }
    out.push({ path: path || '/', before: a, after: b });
  };
  walk(before, after, '');
  return out;
}

function mvuFloorData(id) {
  const addr = { type: 'message', message_id: id };
  let d = null;
  try {
    if (typeof Mvu !== 'undefined' && Mvu && typeof Mvu.getMvuData === 'function') d = Mvu.getMvuData(addr);
  } catch (e) {}
  if (!d || !d.stat_data) {
    try {
      d = getVariables(addr);
    } catch (e) {}
  }
  if (d && d.stat_data && typeof d.stat_data === 'object') return mvuClone(d);
  return null;
}

function mvuPrevFloorData(t) {
  for (let i = t - 1; i >= 0; i--) {
    const d = mvuFloorData(i);
    if (d && d.stat_data && Object.keys(d.stat_data).length) return d;
  }
  return null;
}

function mvuExtractRepairOps(text) {
  const raw = String(text || '').trim();
  if (!raw) return { error: '副 API 返回为空' };
  const blocks = [];
  const re = /<JSONPatch>([\s\S]*?)<\/JSONPatch>/gi;
  let m;
  while ((m = re.exec(raw))) blocks.push(m[1]);
  if (!blocks.length) {
    if (/^\[[\s\S]*\]$/.test(raw)) blocks.push(raw);
    else return { error: '返回内容里没有找到 <JSONPatch> 块', raw: raw.slice(0, 600) };
  }
  const ops = [];
  for (let i = 0; i < blocks.length; i++) {
    let arr = null;
    try {
      arr = JSON.parse(blocks[i].trim());
    } catch (e) {
      return { error: 'JSONPatch 不是合法 JSON：' + ((e && e.message) || e), raw: raw.slice(0, 600) };
    }
    if (!Array.isArray(arr)) return { error: 'JSONPatch 不是数组', raw: raw.slice(0, 600) };
    for (let j = 0; j < arr.length; j++) {
      const op = arr[j];
      if (!op || typeof op !== 'object' || typeof op.op !== 'string' || typeof op.path !== 'string') {
        return { error: 'JSONPatch 第 ' + (j + 1) + ' 条格式不正确', raw: raw.slice(0, 600) };
      }
      ops.push(op);
    }
  }
  return { ops: ops, raw: raw.slice(0, 600) };
}

function mvuApplyOpsSim(stat, ops) {
  const data = mvuClone(stat) || {};
  const issues = [];
  ops.forEach((op, i) => {
    const label = '#' + (i + 1) + ' ' + op.op + ' ' + op.path;
    const p = String(op.path || '');
    if (p.charAt(0) !== '/') {
      issues.push(label + '：路径必须以 / 开头');
      return;
    }
    const keys = mvuPathKeys(p);
    const kind = String(op.op);
    if (kind === 'replace') {
      if (!mvuHasAt(data, keys)) {
        issues.push(label + '：目标字段不存在（replace 只能修改已有字段）');
        return;
      }
      mvuSetAt(data, keys, op.value);
    } else if (kind === 'delta') {
      const curV = mvuGetAt(data, keys);
      const dv = Number(op.value);
      if (typeof curV !== 'number' || !isFinite(curV)) {
        issues.push(label + '：原值不是数字，无法 delta');
        return;
      }
      if (!isFinite(dv)) {
        issues.push(label + '：增量不是有效数字');
        return;
      }
      mvuSetAt(data, keys, curV + dv);
    } else if (kind === 'insert') {
      if (keys[keys.length - 1] === '-') {
        const parent = mvuGetAt(data, keys.slice(0, -1));
        if (!Array.isArray(parent)) {
          issues.push(label + '：父级不是数组，无法追加');
          return;
        }
        parent.push(op.value);
      } else {
        mvuSetAt(data, keys, op.value);
      }
    } else if (kind === 'remove') {
      if (!mvuHasAt(data, keys)) {
        issues.push(label + '：要删除的字段不存在');
        return;
      }
      mvuUnsetAt(data, keys);
    } else {
      issues.push(label + '：不支持的操作类型');
    }
  });
  return { data: data, issues: issues };
}

function mvuValidateStat(next, cur) {
  const issues = [];
  if (!next || typeof next !== 'object' || Array.isArray(next)) return ['变量结构损坏'];
  ['世界', '资产', '监护人', '孩子'].forEach((k) => {
    if (cur && cur[k] !== undefined && (next[k] === null || typeof next[k] !== 'object' || Array.isArray(next[k]))) {
      issues.push('核心对象「' + k + '」被破坏');
    }
  });
  const c0 = (cur && cur.孩子) || {};
  const c1 = next.孩子 || {};
  const w0 = (cur && cur.世界) || {};
  const w = next.世界 || {};
  const a0 = (cur && cur.资产) || {};
  const a = next.资产 || {};
  const validText = (v) => typeof v === 'string' && v.trim() !== '' && v.trim() !== '待定' && v.trim() !== '未知' && v.trim() !== '未定';
  if (validText(c0.姓名) && !validText(c1.姓名)) issues.push('孩子姓名被清空或改回待定');
  if (typeof c0.年龄 === 'number' && (typeof c1.年龄 !== 'number' || !isFinite(c1.年龄) || c1.年龄 < 0)) issues.push('孩子年龄变成无效值');
  if (validText(w0.日期) && !validText(w.日期)) issues.push('世界日期被清空或改回待定');
  if (validText(w0.位置) && !validText(w.位置)) issues.push('世界位置被清空或改回待定');
  if (typeof a0.金币 === 'number' && (typeof a.金币 !== 'number' || !isFinite(a.金币))) issues.push('资产金币变成无效值');
  let bad = '';
  const scan = (v, path) => {
    if (bad) return;
    if (typeof v === 'number' && !isFinite(v)) {
      bad = path || '/';
      return;
    }
    if (v && typeof v === 'object') {
      if (Array.isArray(v)) v.forEach((x, i) => scan(x, path + '/' + i));
      else Object.keys(v).forEach((k) => scan(v[k], path + '/' + k));
    }
  };
  scan(next, '');
  if (bad) issues.push('存在非法数字（NaN/Infinity）：' + bad);
  return issues;
}

function mvuMergeRepairText(msgText, repairText) {
  const raw = String(msgText || '');
  let n = String(repairText || '').trim();
  if (!n) return raw;
  const outer = n.match(/^<UpdateVariable>([\s\S]*)<\/UpdateVariable>$/i);
  if (outer) n = outer[1].trim();
  const re = /<UpdateVariable>([\s\S]*?)<\/UpdateVariable>/gi;
  let last = null;
  let m;
  while ((m = re.exec(raw))) last = { end: m.index + m[0].length };
  if (last) {
    const closeLen = '</UpdateVariable>'.length;
    const pos = last.end - closeLen;
    return raw.slice(0, pos) + '\n' + n + '\n' + raw.slice(pos);
  }
  return raw + '\n\n<UpdateVariable>' + n + '</UpdateVariable>';
}

function mvuCheckModal(title, bodyHtml, buttons, cancelValue) {
  showEldranDialog({
    title: title,
    icon: '✦',
    bodyHtml: bodyHtml,
    buttons: buttons || [{ label: '知道了', value: true, primary: true }],
    cancelValue: cancelValue,
  });
}

function mvuIssuesHtml(intro, issues, raw) {
  let h = '<div class="st-epc-msg">' + escHtml(intro) + '</div><ul class="st-epc-issues">';
  issues.forEach((x) => {
    h += '<li>' + escHtml(x) + '</li>';
  });
  h += '</ul>';
  if (raw) h += '<pre class="st-epc-raw">' + escHtml(String(raw).slice(0, 600)) + '</pre>';
  return h;
}

async function mvuUndoLastRepair() {
  const u = mvuCheckState.lastUndo;
  if (!u) return;
  mvuCheckState.lastUndo = null;
  try {
    const M = (typeof Mvu !== 'undefined' && Mvu) || (hostWin && hostWin.Mvu);
    if (typeof setChatMessages === 'function') {
      await setChatMessages([{ message_id: u.messageId, message: u.prevMessage }], { refresh: 'none' });
    }
    if (M && typeof M.replaceMvuData === 'function') {
      await M.replaceMvuData({ type: 'message', message_id: u.messageId }, u.prevData);
    }
    if (typeof setChatMessages === 'function') {
      try {
        await setChatMessages([{ message_id: u.messageId }], { refresh: 'affected' });
      } catch (e) {}
    }
    scheduleStatusRefresh(300);
    toast('info', '已撤销本次变量修正');
  } catch (e) {
    toast('error', '撤销失败：' + ((e && e.message) || e));
  }
}

async function runMvuSelfCheck() {
  if (mvuCheckState.busy) {
    toast('info', '变量自查正在进行中…');
    return;
  }
  const M = (typeof Mvu !== 'undefined' && Mvu) || (hostWin && hostWin.Mvu);
  if (!M || typeof M.invokeExtraModelWithStrategy !== 'function') {
    mvuCheckModal('变量自查与重跑', '<div class="st-epc-msg">当前环境没有可用的 MVU 接口（Mvu.invokeExtraModelWithStrategy），无法重跑变量。</div>');
    return;
  }
  const ms = getMvuSettingsObj();
  const cfg = ms && ms.额外模型解析配置 && typeof ms.额外模型解析配置 === 'object' ? ms.额外模型解析配置 : null;
  const extraReady = !!(ms && ms.更新方式 === '额外模型解析' && cfg && cfg.启用自动请求 !== false && cfg.api地址 && cfg.模型名称);
  if (!extraReady) {
    mvuCheckModal(
      '变量自查与重跑',
      '<div class="st-epc-msg">副 API 还没有配置好。请先在「艾尔德兰补丁」设置里开启 <b>MVU 变量解析（副 API 接管）</b>，并选择 ST-API 渠道。</div>'
    );
    return;
  }
  const t = lastAiMessageId();
  if (!(t >= 1)) {
    mvuCheckModal('变量自查与重跑', '<div class="st-epc-msg">当前没有可用于重跑的 AI 楼层（需要一楼正文 + 上一楼变量）。</div>');
    return;
  }
  const msgs = (() => {
    try {
      return getChatMessages(t) || [];
    } catch (e) {
      return [];
    }
  })();
  const msg = msgs[0];
  if (!msg || msg.role === 'user' || msg.is_user || !String(msg.message || '').trim()) {
    mvuCheckModal('变量自查与重跑', '<div class="st-epc-msg">最新一楼不是 AI 回复，无法重跑变量。</div>');
    return;
  }
  const curData = mvuFloorData(t);
  if (!curData) {
    mvuCheckModal('变量自查与重跑', '<div class="st-epc-msg">本楼还没有 MVU 变量数据，无法自查。</div>');
    return;
  }
  const prevData = mvuPrevFloorData(t);
  if (!prevData) {
    mvuCheckModal('变量自查与重跑', '<div class="st-epc-msg">找不到上一楼的变量快照，无法从上一楼重放核对。</div>');
    return;
  }

  mvuCheckState.busy = true;
  setRerunBusy(true);
  toast('info', '正在用副 API 重新核对本楼变量…');
  try {
    const curStat = curData.stat_data;
    const baseData = mvuClone(prevData);
    const landed = mvuDiff(prevData.stat_data || {}, curStat, 120);
    const landedText = landed.length
      ? landed.map((d) => d.path + ': ' + mvuShort(d.before, 60) + ' -> ' + mvuShort(d.after, 60)).join('\n')
      : '（本楼尚无已落地变化）';
    const task =
      '<must>\n<variable_self_check_directive>\n' +
      '本次是对本楼已落地变量更新的自查与增量校正，不是完整重算。\n' +
      '输入解释：\n' +
      '- 当前变量状态是本轮剧情结束且原更新已执行后的结果，不是剧情发生前的状态。\n' +
      '- 下方清单只用于识别本楼已经落地的变化。\n' +
      '- 变量规则与已注入的世界书仍是最终依据。\n\n' +
      '执行边界：\n' +
      '- 仅补充遗漏，或纠正与最新剧情、变量规则明确冲突的错误；已经正确的变化禁止重复输出，禁止再次叠加数值。\n' +
      '- 所有修正都以当前状态为基准；不得重算或覆盖整份变量。\n' +
      '- 仅在规则允许新增字段时使用 insert；确认属于错误字段时才使用 remove；证据不足则保持不变。\n' +
      '- 没有需要修正的内容时输出空 JSONPatch 数组。\n\n' +
      '输出契约：\n' +
      '- 只输出一个 <UpdateVariable><JSONPatch>...</JSONPatch></UpdateVariable>，不要输出剧情正文或解释。\n' +
      '</variable_self_check_directive>\n<landed_changes>\n' + landedText + '\n</landed_changes>\n</must>';
    const focus =
      '<variable_self_check_final>\n' +
      '请对照最新剧情与变量规则自查当前变量：只保留针对当前状态的必要增量操作，不重复已有更新，不整表重算。\n' +
      '严格只输出一个 <UpdateVariable><JSONPatch>...</JSONPatch></UpdateVariable>。\n' +
      '</variable_self_check_final>';

    let repairText = null;
    try {
      repairText = await M.invokeExtraModelWithStrategy({ task: task, user_input: focus });
    } catch (e) {
      const em = (e && e.message) || String(e);
      mvuCheckModal('变量自查未完成', '<div class="st-epc-msg">副 API 请求失败：' + escHtml(em) + '</div>');
      return;
    }
    if (!repairText) {
      mvuCheckModal('变量自查未完成', '<div class="st-epc-msg">副 API 没有返回结果（可能已有一次解析正在进行，或请求被中止）。请稍后再试。</div>');
      return;
    }
    const parsed = mvuExtractRepairOps(repairText);
    if (parsed.error) {
      mvuCheckModal('变量自查未通过', mvuIssuesHtml('副 API 返回的补丁无法使用，未写入变量：' + parsed.error, [], parsed.raw));
      return;
    }
    const ops = parsed.ops || [];
    if (!ops.length) {
      mvuCheckModal('变量自查完成', '<div class="st-epc-msg">未发现需要修正的内容，变量保持原样。</div>');
      return;
    }
    const sim = mvuApplyOpsSim(curStat, ops);
    if (sim.issues.length) {
      mvuCheckModal('变量自查未通过', mvuIssuesHtml('副 API 提出的修正没有通过自查，未写入变量：', sim.issues, parsed.raw));
      return;
    }
    const vIssues = mvuValidateStat(sim.data, curStat);
    if (vIssues.length) {
      mvuCheckModal('变量自查未通过', mvuIssuesHtml('修正后的变量结构校验不通过，未写入变量：', vIssues, parsed.raw));
      return;
    }
    const changes = mvuDiff(curStat, sim.data, 40);
    if (!changes.length) {
      mvuCheckModal('变量自查完成', '<div class="st-epc-msg">副 API 的修正没有产生实际变化，变量保持原样。</div>');
      return;
    }

    const merged = mvuMergeRepairText(String(msg.message || ''), repairText);
    let newData = null;
    try {
      newData = await M.parseMessage(merged, baseData);
    } catch (e) {
      mvuCheckModal('变量自查未通过', '<div class="st-epc-msg">MVU 重放本楼变量失败，未写入：' + escHtml((e && e.message) || e) + '</div>');
      return;
    }
    if (!newData || !newData.stat_data) {
      mvuCheckModal('变量自查未通过', '<div class="st-epc-msg">MVU 重放没有返回变量，未写入。</div>');
      return;
    }
    if (!mvuDeepEqual(newData.stat_data, sim.data)) {
      const realDiff = mvuDiff(sim.data, newData.stat_data, 8);
      const lines = realDiff.map((d) => d.path + '：' + mvuShort(d.before, 40) + ' → ' + mvuShort(d.after, 40));
      mvuCheckModal(
        '变量自查未通过',
        mvuIssuesHtml('MVU 实际重放结果与本地自查结果不一致，已放弃写入（可能是补丁里有 MVU 不支持的操作）：', lines.length ? lines : ['未知差异'], parsed.raw)
      );
      return;
    }

    if (typeof setChatMessages === 'function') {
      await setChatMessages([{ message_id: t, message: merged }], { refresh: 'none' });
    }
    if (typeof M.replaceMvuData === 'function') {
      await M.replaceMvuData({ type: 'message', message_id: t }, newData);
    }
    try {
      if (ms && ms.兼容性 && ms.兼容性.更新到聊天变量 && typeof updateVariablesWith === 'function') {
        await updateVariablesWith((v) => {
          if (!v || typeof v !== 'object') return v;
          ['initialized_lorebooks', 'stat_data', 'schema', 'display_data', 'delta_data'].forEach((k) => {
            if (newData[k] !== undefined) v[k] = mvuClone(newData[k]);
            else delete v[k];
          });
          return v;
        }, { type: 'chat' });
      }
    } catch (e) {}
    if (typeof setChatMessages === 'function') {
      try {
        await setChatMessages([{ message_id: t }], { refresh: 'affected' });
      } catch (e) {}
    }
    scheduleStatusRefresh(300);
    mvuCheckState.lastUndo = {
      messageId: t,
      prevMessage: String(msg.message || ''),
      prevData: mvuClone(curData),
    };

    let listHtml = '';
    changes.slice(0, 20).forEach((d) => {
      listHtml += '<li><code>' + escHtml(d.path) + '</code>：' + escHtml(mvuShort(d.before, 50)) + ' → ' + escHtml(mvuShort(d.after, 50)) + '</li>';
    });
    const more = changes.length > 20 ? '<div class="st-epc-msg">…另有 ' + (changes.length - 20) + ' 项变化</div>' : '';
    showEldranDialog({
      title: '变量自查完成',
      icon: '✦',
      bodyHtml: '<div class="st-epc-msg">已用副 API 重新核对本楼变量，并应用了 <b>' + changes.length + '</b> 项修正：</div><ol class="st-epc-list">' + listHtml + '</ol>' + more,
      buttons: [
        { label: '撤销本次修正', value: 'undo' },
        { label: '完成', value: 'done', primary: true },
      ],
      cancelValue: 'done',
    }).then((choice) => {
      if (choice === 'undo') mvuUndoLastRepair();
    });
  } finally {
    mvuCheckState.busy = false;
    setRerunBusy(false);
  }
}
