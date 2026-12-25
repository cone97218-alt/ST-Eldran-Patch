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

function findMvuScriptId() {
  try {
    if (typeof getScriptTrees !== 'function') return '';
    const hits = [];
    const walk = (nodes) => {
      (nodes || []).forEach((n) => {
        if (!n || typeof n !== 'object') return;
        const content = String(n.content || '');
        if (content && /MagVarUpdate|mvu_variable_update|MVU变量框架/i.test(content)) {
          if (n.id) hits.push(String(n.id));
        }
        if (Array.isArray(n.scripts)) walk(n.scripts);
        if (Array.isArray(n.children)) walk(n.children);
      });
    };
    walk(getScriptTrees({ type: 'character' }) || []);
    if (!hits.length) walk(getScriptTrees({ type: 'global' }) || []);
    return hits.length ? hits[hits.length - 1] : '';
  } catch (e) {
    return '';
  }
}

/* 触发 MVU 重新读取 extensionSettings.mvu_settings（MVU 通过 listenPreferenceState 的偏好事件刷新内存设置） */
function reloadMvuSettings() {
  try {
    if (typeof eventEmit !== 'function') return false;
    const id = findMvuScriptId();
    if (!id) return false;
    eventEmit(MVU_PREF_KEY, id);
    later(() => {
      try {
        eventEmit(MVU_PREF_KEY, '');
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
      Promise.resolve(updateTavernRegexesWith((l) => l.filter((r) => !(r && (r.id === PROMPT_STRIP_ID || r.script_name === PROMPT_STRIP_NAME))), { type: 'character', name: 'current' })).catch(() => {});
    }
  } catch (e) {}
}

function applyMvuSetting() {
  cleanupLegacyMvuRegex();
  if (settings.mvuTakeover) applyMvuTakeover();
  else if (mvuState.appliedSig || readMvuBackup()) restoreMvuTakeover();
}
