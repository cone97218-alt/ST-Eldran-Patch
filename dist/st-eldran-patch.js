/*! ST-Eldran-Patch v0.3.0 | 艾尔德兰角色卡补丁 | built 2026-12-25T14:49:49.592Z */
(function () {
'use strict';
const VERSION = "0.3.0";

/* ================= 00-base.js ================= */
/* ================= 基础环境 ================= */
const SLUG = 'ST-Eldran-Patch';
const STYLE_ID = 'st-eldran-patch-style';
const LS_KEY = 'st-eldran-patch:settings:v1';

const hostWin = (() => {
  try {
    if (window.parent && window.parent !== window && window.parent.document) return window.parent;
  } catch (e) {}
  return window;
})();
const hostDoc = hostWin.document;

let disposed = false;
const timers = new Set();

function later(fn, ms) {
  const t = hostWin.setTimeout(() => {
    timers.delete(t);
    if (!disposed) fn();
  }, ms);
  timers.add(t);
  return t;
}

function clearLater(t) {
  try {
    hostWin.clearTimeout(t);
  } catch (e) {}
  timers.delete(t);
}

function toast(type, msg) {
  try {
    const bag = hostWin.toastr;
    if (!bag) return;
    const fn = bag[type] || bag.info;
    if (typeof fn === 'function') fn.call(bag, String(msg), '艾尔德兰补丁');
  } catch (e) {}
}

function getCtx() {
  try {
    const st = hostWin.SillyTavern;
    return st && typeof st.getContext === 'function' ? st.getContext() : null;
  } catch (e) {
    return null;
  }
}

function getChatLength() {
  try {
    const ctx = getCtx();
    if (ctx && Array.isArray(ctx.chat)) return ctx.chat.length;
  } catch (e) {}
  try {
    return hostDoc.querySelectorAll('#chat .mes').length;
  } catch (e) {}
  return 0;
}

function lastAiMessageId() {
  try {
    const ctx = getCtx();
    if (ctx && Array.isArray(ctx.chat)) {
      for (let i = ctx.chat.length - 1; i >= 0; i--) {
        const m = ctx.chat[i];
        if (m && !m.is_user) return i;
      }
      if (ctx.chat.length) return ctx.chat.length - 1;
    }
  } catch (e) {}
  try {
    return getLastMessageId();
  } catch (e) {
    return -1;
  }
}

const tavernHandlers = [];
function hookTavernEvent(name, fn) {
  try {
    if (typeof eventOn !== 'function') return;
    let ev = name;
    if (typeof tavern_events !== 'undefined' && tavern_events && tavern_events[name]) ev = tavern_events[name];
    const wrapped = function () {
      if (disposed) return;
      try {
        return fn.apply(null, arguments);
      } catch (e) {}
    };
    eventOn(ev, wrapped);
    tavernHandlers.push([ev, wrapped]);
  } catch (e) {}
}

function unhookTavernEvents() {
  try {
    if (typeof eventRemoveListener !== 'function') return;
    tavernHandlers.forEach(([ev, fn]) => eventRemoveListener(ev, fn));
  } catch (e) {}
  tavernHandlers.length = 0;
}

function getCharRegexes() {
  try {
    return getTavernRegexes({ type: 'character', name: 'current' }) || [];
  } catch (e) {
    return [];
  }
}

function extractRegexHtml(name) {
  const list = getCharRegexes();
  const r = list.find((x) => x && x.script_name === name);
  if (!r) return '';
  let s = String(r.replace_string || '');
  const m = s.match(/```html\s*([\s\S]*?)```\s*$/);
  if (m) s = m[1];
  return s.trim();
}

function applyMacros(html) {
  const ctx = getCtx();
  let charName = '';
  let userName = '';
  try {
    if (ctx) {
      userName = String(ctx.name2 || '');
      charName = String(ctx.name1 || (ctx.characters && ctx.characters[ctx.characterId] && ctx.characters[ctx.characterId].name) || '');
    }
  } catch (e) {}
  return String(html || '')
    .replace(/\{\{\s*char\s*\}\}/gi, charName)
    .replace(/\{\{\s*user\s*\}\}/gi, userName);
}

/* 通用 iframe 内桥接：快照读取 + triggerSlash 转发（postMessage） */
function buildBridgeShim(snapshot) {
  const S = JSON.stringify(snapshot).replace(/</g, '\\u003c');
  return '<script>(function(){' +
    'var S=' + S + ';' +
    'var pending={},seq=0;' +
    'window.addEventListener("message",function(ev){var d=ev.data;if(!d||d.__stEldranPatch!=="slash-result")return;var p=pending[d.id];if(!p)return;delete pending[d.id];if(d.ok)p.resolve(d.result);else p.reject(new Error(d.error||"slash failed"));});' +
    'window.getVariables=function(opt){opt=opt||{};if(opt.type==="chat")return S.chat||{};if(opt.type==="message")return S.latest||{};return S.all||{};};' +
    'window.getAllVariables=function(){return S.all||{};};' +
    'window.getCurrentMessageId=function(){return S.currentId;};' +
    'window.getLastMessageId=function(){return S.lastId;};' +
    'window.getChatMessages=function(){return [];};' +
    'window.setChatMessages=function(){return Promise.resolve();};' +
    'window.Mvu={events:{},getMvuData:function(opt){return window.getVariables(opt);},getCurrentMvuData:function(){return S.latest||{};}};' +
    'window.waitGlobalInitialized=function(){return Promise.resolve();};' +
    'window.triggerSlash=function(cmd){return new Promise(function(resolve,reject){var id="s"+(++seq);pending[id]={resolve:resolve,reject:reject};window.parent.postMessage({__stEldranPatch:"slash",id:id,cmd:String(cmd)},"*");});};' +
    '})();<\/script>';
}

function injectShim(html, snapshot) {
  const shim = buildBridgeShim(snapshot);
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => m + shim);
  return shim + html;
}

let slashBridgeInstalled = false;
let slashBridgeHandler = null;
function installSlashBridge() {
  if (slashBridgeInstalled) return;
  slashBridgeInstalled = true;
  slashBridgeHandler = function (ev) {
    const d = ev && ev.data;
    if (!d || d.__stEldranPatch !== 'slash') return;
    const src = ev.source;
    const id = d.id;
    const cmd = String(d.cmd || '');
    const reply = (ok, payload) => {
      try {
        if (src && src.postMessage) {
          src.postMessage({ __stEldranPatch: 'slash-result', id: id, ok: ok, result: ok ? payload : undefined, error: ok ? undefined : String(payload) }, '*');
        }
      } catch (e) {}
    };
    try {
      if (typeof triggerSlash !== 'function') {
        reply(false, 'triggerSlash 不可用');
        return;
      }
      Promise.resolve(triggerSlash(cmd)).then((res) => {
        reply(true, res);
        if (/^\s*\/(?:send|sendas|setinput)\b/i.test(cmd)) {
          closeMapModal();
          closeStatusPanel();
        }
      }, (err) => reply(false, (err && err.message) || err));
    } catch (e) {
      reply(false, (e && e.message) || e);
    }
  };
  try {
    hostWin.addEventListener('message', slashBridgeHandler);
  } catch (e) {}
}

/* ================= 01-settings.js ================= */
/* ================= 设置存取 ================= */
const DEFAULT_SETTINGS = {
  dialogue: true,
  statusPanel: true,
  statusMode: 'sidebar',
  statusSize: 'window',
  mapModal: true,
  mvuTakeover: false,
  mvuChannel: '',
  mvuModel: '',
  mvuStripTags: 'UpdateVariable',
  mvuExtraPrompt: '',
};
const BOOL_KEYS = ['dialogue', 'statusPanel', 'mapModal', 'mvuTakeover'];
const TEXT_KEYS = ['mvuChannel', 'mvuModel', 'mvuStripTags', 'mvuExtraPrompt'];
let settings = Object.assign({}, DEFAULT_SETTINGS);

function loadSettings() {
  let obj = null;
  try {
    const raw = hostWin.localStorage.getItem(LS_KEY);
    obj = raw ? JSON.parse(raw) : null;
  } catch (e) {
    obj = null;
  }
  settings = Object.assign({}, DEFAULT_SETTINGS, obj && typeof obj === 'object' ? obj : {});
  BOOL_KEYS.forEach((k) => {
    settings[k] = k === 'mvuTakeover' ? settings[k] === true : settings[k] !== false;
  });
  TEXT_KEYS.forEach((k) => {
    settings[k] = typeof settings[k] === 'string' ? settings[k] : String(DEFAULT_SETTINGS[k] || '');
  });
  if (settings.statusMode !== 'sidebar' && settings.statusMode !== 'command') settings.statusMode = 'sidebar';
  if (settings.statusSize !== 'window' && settings.statusSize !== 'fullscreen') settings.statusSize = 'window';
  return settings;
}

function saveSettings() {
  try {
    const out = {};
    BOOL_KEYS.concat(TEXT_KEYS).forEach((k) => {
      out[k] = settings[k];
    });
    out.statusMode = settings.statusMode;
    out.statusSize = settings.statusSize;
    hostWin.localStorage.setItem(LS_KEY, JSON.stringify(out));
  } catch (e) {}
}

function setSetting(key, value) {
  if (!(key in DEFAULT_SETTINGS)) return;
  settings[key] = !!value;
  saveSettings();
  applyAll();
}

function setSettingValue(key, value) {
  if (!(key in DEFAULT_SETTINGS)) return;
  settings[key] = String(value == null ? '' : value);
  saveSettings();
  applyAll();
}

/* ================= 02-dialogue.js ================= */
/* ================= 补丁 1：对话框布局（样式接管） ================= */
const DIALOGUE_CSS = `
/* ===== 补丁：对话框布局（头像与名牌同一行，文本框独占一行通栏加宽） ===== */
html.eldran-patch-dialogue-on .emo-psy-dialogue,
html.eldran-patch-dialogue-on .emo-dlg-dialogue { display: grid !important; grid-template-columns: 68px minmax(0, 1fr) !important; grid-template-areas: "avatar name" "text text" !important; align-items: center !important; column-gap: 12px !important; row-gap: 8px !important; width: 100% !important; max-width: 100% !important; }
html.eldran-patch-dialogue-on .emo-psy-content,
html.eldran-patch-dialogue-on .emo-dlg-content { display: contents !important; }
html.eldran-patch-dialogue-on .emo-psy-avatar-side,
html.eldran-patch-dialogue-on .emo-dlg-avatar-side { grid-area: avatar !important; flex: none !important; width: 68px !important; min-width: 68px !important; height: 68px !important; align-self: center !important; }
html.eldran-patch-dialogue-on .emo-psy-avatar-img,
html.eldran-patch-dialogue-on .emo-dlg-avatar-img { width: 68px !important; height: 68px !important; border-radius: 9px !important; }
html.eldran-patch-dialogue-on .emo-psy-face,
html.eldran-patch-dialogue-on .emo-dlg-face { position: absolute !important; left: 50% !important; top: 50% !important; width: 78px !important; height: 78px !important; margin: 0 !important; transform: translate(-50%, -50%) scale(.74) !important; transform-origin: center center !important; }
html.eldran-patch-dialogue-on .emo-psy-name-row,
html.eldran-patch-dialogue-on .emo-dlg-name-row { grid-area: name !important; display: flex !important; align-items: center !important; flex-wrap: wrap !important; gap: 8px !important; margin-bottom: 0 !important; min-width: 0 !important; max-width: 100% !important; }
html.eldran-patch-dialogue-on .emo-psy-name-plate,
html.eldran-patch-dialogue-on .emo-dlg-name-plate { min-height: 34px !important; padding: 0 12px !important; font-size: 14px !important; }
html.eldran-patch-dialogue-on .emo-psy-favor-plate,
html.eldran-patch-dialogue-on .emo-dlg-favor-plate { min-height: 34px !important; padding: 0 10px !important; margin-left: auto !important; }
html.eldran-patch-dialogue-on .emo-psy-favor-bar,
html.eldran-patch-dialogue-on .emo-dlg-favor-bar { width: 72px !important; height: 8px !important; }
html.eldran-patch-dialogue-on .emo-psy-text,
html.eldran-patch-dialogue-on .emo-dlg-text { grid-area: text !important; display: block !important; width: 100% !important; max-width: 100% !important; }
@media (max-width: 520px) {
  html.eldran-patch-dialogue-on .emo-psy-dialogue,
  html.eldran-patch-dialogue-on .emo-dlg-dialogue { grid-template-columns: 56px minmax(0, 1fr) !important; column-gap: 10px !important; row-gap: 7px !important; }
  html.eldran-patch-dialogue-on .emo-psy-avatar-side,
  html.eldran-patch-dialogue-on .emo-dlg-avatar-side { width: 56px !important; min-width: 56px !important; height: 56px !important; }
  html.eldran-patch-dialogue-on .emo-psy-avatar-img,
  html.eldran-patch-dialogue-on .emo-dlg-avatar-img { width: 56px !important; height: 56px !important; }
  html.eldran-patch-dialogue-on .emo-psy-face,
  html.eldran-patch-dialogue-on .emo-dlg-face { transform: translate(-50%, -50%) scale(.62) !important; }
  html.eldran-patch-dialogue-on .emo-psy-name-plate,
  html.eldran-patch-dialogue-on .emo-dlg-name-plate { min-height: 30px !important; padding: 0 9px !important; font-size: 13px !important; letter-spacing: 1.5px !important; }
  html.eldran-patch-dialogue-on .emo-psy-favor-plate,
  html.eldran-patch-dialogue-on .emo-dlg-favor-plate { min-height: 30px !important; padding: 0 8px !important; }
  html.eldran-patch-dialogue-on .emo-psy-favor-bar,
  html.eldran-patch-dialogue-on .emo-dlg-favor-bar { width: 56px !important; height: 7px !important; }
  html.eldran-patch-dialogue-on .emo-psy-text,
  html.eldran-patch-dialogue-on .emo-dlg-text { padding: 10px 12px 11px !important; }
}
`;

function applyDialogue() {
  try {
    hostDoc.documentElement.classList.toggle('eldran-patch-dialogue-on', !!settings.dialogue);
  } catch (e) {}
}

/* ================= 03-panel.js ================= */
/* ================= 魔法棒菜单（单入口）+ 补丁设置面板 ================= */
const PANEL_CSS = `
/* ===== 设置面板 ===== */
#st-eldran-patch-panel { position: fixed; inset: 0; z-index: 2147483600; display: none; align-items: center; justify-content: center; padding: 14px; background: rgba(10,8,6,.55); backdrop-filter: blur(3px); font-family: "Noto Serif SC","Songti SC","PingFang SC","Microsoft YaHei",serif; }
#st-eldran-patch-panel.show { display: flex; }
#st-eldran-patch-panel .st-ep-card { width: min(100%, 420px); max-height: 88vh; overflow: auto; background: #f4ecd9; color: #3c3224; border: 1px solid #a78a57; border-radius: 6px; box-shadow: 0 18px 50px rgba(0,0,0,.5), inset 0 0 0 3px rgba(255,255,255,.35); }
#st-eldran-patch-panel .st-ep-head { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 11px 14px; background: linear-gradient(90deg,#30473a,#47634f 52%,#334a3c); color: #f4ebd6; border-bottom: 1px solid #9b8458; }
#st-eldran-patch-panel .st-ep-title { font-size: 14px; font-weight: 700; letter-spacing: 1px; display: flex; align-items: baseline; gap: 8px; }
#st-eldran-patch-panel .st-ep-ver { font-size: 11px; font-weight: 400; opacity: .75; font-family: ui-monospace,Consolas,monospace; letter-spacing: 0; }
#st-eldran-patch-panel .st-ep-x { border: 0; background: transparent; color: #f4ebd6; font-size: 20px; line-height: 1; cursor: pointer; padding: 0 4px; }
#st-eldran-patch-panel .st-ep-body { padding: 4px 14px 2px; }
#st-eldran-patch-panel .st-ep-row { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px dashed #cfba8f; }
#st-eldran-patch-panel .st-ep-info { flex: 1 1 auto; min-width: 0; }
#st-eldran-patch-panel .st-ep-name { font-size: 13.5px; font-weight: 700; color: #33463a; }
#st-eldran-patch-panel .st-ep-desc { margin-top: 3px; font-size: 11.5px; line-height: 1.55; color: #746348; }
#st-eldran-patch-panel .st-ep-sw { position: relative; flex: 0 0 42px; width: 42px; height: 24px; border-radius: 999px; border: 1px solid #b39a6b; background: #d8c8a6; cursor: pointer; transition: background .16s ease, border-color .16s ease; padding: 0; }
#st-eldran-patch-panel .st-ep-sw::after { content: ""; position: absolute; top: 2px; left: 2px; width: 18px; height: 18px; border-radius: 50%; background: #faf4e6; box-shadow: 0 1px 3px rgba(0,0,0,.35); transition: transform .16s ease; }
#st-eldran-patch-panel .st-ep-sw.on { background: #3d5a48; border-color: #2e4536; }
#st-eldran-patch-panel .st-ep-sw.on::after { transform: translateX(18px); }
#st-eldran-patch-panel .st-ep-seg { display: inline-flex; margin-top: 7px; border: 1px solid #b39a6b; border-radius: 5px; overflow: hidden; background: #faf4e6; }
#st-eldran-patch-panel .st-ep-seg button { border: 0; border-right: 1px solid #d4c19a; background: transparent; color: #4d4130; font: inherit; font-size: 12.5px; padding: 6px 16px; cursor: pointer; }
#st-eldran-patch-panel .st-ep-seg button:last-child { border-right: 0; }
#st-eldran-patch-panel .st-ep-seg button.on { background: #3d5a48; color: #f4ebd6; }
#st-eldran-patch-panel .st-ep-block { padding: 10px 0; border-bottom: 1px dashed #cfba8f; }
#st-eldran-patch-panel .st-ep-block:last-child { border-bottom: 0; }
#st-eldran-patch-panel .st-ep-label { display: block; font-size: 12.5px; font-weight: 700; color: #33463a; margin-bottom: 5px; }
#st-eldran-patch-panel select, #st-eldran-patch-panel textarea, #st-eldran-patch-panel input[type=text] { width: 100%; box-sizing: border-box; border: 1px solid #b39a6b; border-radius: 4px; background: #faf4e6; color: #3c3224; font: inherit; font-size: 12.5px; padding: 6px 8px; }
#st-eldran-patch-panel textarea { min-height: 52px; resize: vertical; line-height: 1.5; }
#st-eldran-patch-panel .st-ep-mvu { display: none; }
#st-eldran-patch-panel .st-ep-mvu.show { display: block; }
#st-eldran-patch-panel .st-ep-hint { font-size: 11px; line-height: 1.6; color: #746348; margin-top: 4px; }
#st-eldran-patch-panel .st-ep-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 14px 13px; }
#st-eldran-patch-panel .st-ep-btn { border: 1px solid #b39a6b; background: #faf4e6; color: #3c3224; border-radius: 4px; padding: 6px 14px; font: inherit; font-size: 12.5px; cursor: pointer; }
#st-eldran-patch-panel .st-ep-btn.primary { background: #3d5a48; border-color: #2e4536; color: #f4ebd6; }
#st-eldran-patch-panel .st-ep-btn:disabled { opacity: .6; cursor: default; }
`;

const MENU_SETTINGS_ID = 'st-eldran-patch-menu-settings';
const MENU_IDS = [MENU_SETTINGS_ID];

let panelEl = null;
let menuObserver = null;
let menuRetry = 0;

function escHtml(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function onPanelKey(e) {
  if (e && e.key === 'Escape' && panelEl && panelEl.classList.contains('show')) closePanel();
}

function ensurePanel() {
  if (panelEl && panelEl.isConnected) return panelEl;
  const el = hostDoc.createElement('div');
  el.id = 'st-eldran-patch-panel';
  el.innerHTML =
    '<div class="st-ep-card" role="dialog" aria-modal="true" aria-label="艾尔德兰补丁设置">' +
      '<div class="st-ep-head">' +
        '<div class="st-ep-title">艾尔德兰补丁 <span class="st-ep-ver">v' + VERSION + '</span></div>' +
        '<button type="button" class="st-ep-x" data-act="close" aria-label="关闭">×</button>' +
      '</div>' +
      '<div class="st-ep-body">' +
        '<div class="st-ep-row">' +
          '<div class="st-ep-info"><div class="st-ep-name">对白·心理布局修正</div><div class="st-ep-desc">头像与名牌同一行、文本框通栏加宽。只接管显示样式，不改原正则与变量。</div></div>' +
          '<button type="button" class="st-ep-sw" data-key="dialogue" role="switch" aria-label="对白·心理布局修正"></button>' +
        '</div>' +
        '<div class="st-ep-row">' +
          '<div class="st-ep-info"><div class="st-ep-name">状态栏独立面板</div><div class="st-ep-desc">停用原「状态栏（MVU）」正则，改为独立面板显示最新一楼数据（功能不变）。关闭补丁会恢复原正则。</div></div>' +
          '<button type="button" class="st-ep-sw" data-key="statusPanel" role="switch" aria-label="状态栏独立面板"></button>' +
        '</div>' +
        '<div class="st-ep-block">' +
          '<div class="st-ep-label">状态栏调出方式</div>' +
          '<div class="st-ep-seg">' +
            '<button type="button" data-opt="statusMode" data-val="sidebar">侧边栏</button>' +
            '<button type="button" data-opt="statusMode" data-val="command">快捷命令</button>' +
          '</div>' +
          '<div class="st-ep-hint">侧边栏：屏幕边缘的可拖拽小标签（默认贴左边隐藏，点一下展开，可拖到左/右边缘或其他位置）。<br>快捷命令：输入框发 <b>/成长日志</b> 调出/收起面板。</div>' +
          '<div class="st-ep-label" style="margin-top:10px">状态栏面板尺寸</div>' +
          '<div class="st-ep-seg">' +
            '<button type="button" data-opt="statusSize" data-val="window">窗口</button>' +
            '<button type="button" data-opt="statusSize" data-val="fullscreen">全屏</button>' +
          '</div>' +
        '</div>' +
        '<div class="st-ep-row">' +
          '<div class="st-ep-info"><div class="st-ep-name">地图弹窗</div><div class="st-ep-desc">点状态栏里的「地图」不再发消息生成新楼层，直接弹出地图浮层。</div></div>' +
          '<button type="button" class="st-ep-sw" data-key="mapModal" role="switch" aria-label="地图弹窗"></button>' +
        '</div>' +
        '<div class="st-ep-row">' +
          '<div class="st-ep-info"><div class="st-ep-name">MVU 变量解析（副 API 异步接管）</div><div class="st-ep-desc">主 AI 回复里的标记块会被剔除、不发给主 AI；变量更新只由副 API 在后台异步解析并写入 MVU。</div></div>' +
          '<button type="button" class="st-ep-sw" data-key="mvuTakeover" role="switch" aria-label="MVU 变量解析"></button>' +
        '</div>' +
        '<div class="st-ep-mvu" id="st-ep-mvu-box">' +
          '<div class="st-ep-block">' +
            '<label class="st-ep-label" for="st-ep-mvu-channel">副 API 渠道（ST-API）</label>' +
            '<select id="st-ep-mvu-channel"></select>' +
          '</div>' +
          '<div class="st-ep-block">' +
            '<label class="st-ep-label" for="st-ep-mvu-model">模型</label>' +
            '<select id="st-ep-mvu-model"></select>' +
          '</div>' +
          '<div class="st-ep-block">' +
            '<label class="st-ep-label" for="st-ep-mvu-tags">不进入主对话的标记（每行一个标签名）</label>' +
            '<textarea id="st-ep-mvu-tags" placeholder="UpdateVariable"></textarea>' +
            '<div class="st-ep-hint">这些 &lt;标签&gt;…&lt;/标签&gt; 块（或 &lt;标签/&gt;）会从主 AI 回复中剔除：不留在楼层、不发给主 AI，也不会被 MVU 当轮解析。</div>' +
          '</div>' +
          '<div class="st-ep-block">' +
            '<label class="st-ep-label" for="st-ep-mvu-extra">附加要求（可选，追加给副 API）</label>' +
            '<textarea id="st-ep-mvu-extra" placeholder="例如：只更新与本次剧情直接相关的字段"></textarea>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="st-ep-foot">' +
        '<button type="button" class="st-ep-btn" data-act="update">检查更新</button>' +
        '<button type="button" class="st-ep-btn primary" data-act="close">完成</button>' +
      '</div>' +
    '</div>';
  el.addEventListener('click', (e) => {
    const t = e.target;
    if (t === el) {
      closePanel();
      return;
    }
    const sw = t && t.closest ? t.closest('.st-ep-sw') : null;
    if (sw) {
      const k = sw.getAttribute('data-key');
      setSetting(k, !settings[k]);
      return;
    }
    const seg = t && t.closest ? t.closest('.st-ep-seg button') : null;
    if (seg) {
      const opt = seg.getAttribute('data-opt');
      const val = seg.getAttribute('data-val');
      if (opt && val && settings[opt] !== val) {
        settings[opt] = val;
        saveSettings();
        applyAll();
      }
      return;
    }
    const btn = t && t.closest ? t.closest('[data-act]') : null;
    if (!btn) return;
    const act = btn.getAttribute('data-act');
    if (act === 'close') closePanel();
    else if (act === 'update') doCheckUpdate(btn);
  });
  const channelSel = el.querySelector('#st-ep-mvu-channel');
  if (channelSel) {
    channelSel.addEventListener('change', () => {
      settings.mvuChannel = channelSel.value || '';
      settings.mvuModel = '';
      saveSettings();
      populateMvuChannels();
      applyAll();
    });
  }
  const modelSel = el.querySelector('#st-ep-mvu-model');
  if (modelSel) {
    modelSel.addEventListener('change', () => {
      settings.mvuModel = modelSel.value || '';
      saveSettings();
    });
  }
  const tagsTa = el.querySelector('#st-ep-mvu-tags');
  if (tagsTa) {
    tagsTa.addEventListener('change', () => {
      settings.mvuStripTags = tagsTa.value || '';
      saveSettings();
      applyMvuSetting();
    });
  }
  const extraTa = el.querySelector('#st-ep-mvu-extra');
  if (extraTa) {
    extraTa.addEventListener('change', () => {
      settings.mvuExtraPrompt = extraTa.value || '';
      saveSettings();
    });
  }
  (hostDoc.body || hostDoc.documentElement).appendChild(el);
  panelEl = el;
  try {
    hostDoc.addEventListener('keydown', onPanelKey, true);
  } catch (e) {}
  return el;
}

function populateMvuChannels() {
  if (!panelEl) return;
  const sel = panelEl.querySelector('#st-ep-mvu-channel');
  const modSel = panelEl.querySelector('#st-ep-mvu-model');
  if (!sel || !modSel) return;
  const profiles = listStApiProfiles();
  let html = '<option value="">（未选择：请先在 ST-API 里配置渠道）</option>';
  profiles.forEach((p) => {
    html += '<option value="' + escHtml(p.id) + '">' + escHtml(p.name) + (p.model ? ' · ' + escHtml(p.model) : '') + '</option>';
  });
  if (settings.mvuChannel && !profiles.some((p) => p.id === settings.mvuChannel)) {
    html += '<option value="' + escHtml(settings.mvuChannel) + '">' + escHtml(settings.mvuChannel) + '（ST-API 里未找到）</option>';
  }
  sel.innerHTML = html;
  sel.value = settings.mvuChannel || '';
  const cur = profiles.find((p) => p.id === settings.mvuChannel);
  const models = cur && Array.isArray(cur.models) ? cur.models.slice() : [];
  if (cur && cur.model && models.indexOf(cur.model) < 0) models.unshift(cur.model);
  let mh = '<option value="">默认（' + escHtml((cur && cur.model) || '渠道默认模型') + '）</option>';
  models.forEach((m) => {
    mh += '<option value="' + escHtml(m) + '">' + escHtml(m) + '</option>';
  });
  modSel.innerHTML = mh;
  modSel.value = settings.mvuModel || '';
  if (modSel.value !== (settings.mvuModel || '')) modSel.value = '';
}

function syncPanel() {
  if (!panelEl) return;
  panelEl.querySelectorAll('.st-ep-sw').forEach((sw) => {
    const k = sw.getAttribute('data-key');
    const on = !!settings[k];
    sw.classList.toggle('on', on);
    sw.setAttribute('aria-checked', on ? 'true' : 'false');
  });
  panelEl.querySelectorAll('.st-ep-seg button').forEach((btn) => {
    const opt = btn.getAttribute('data-opt');
    const val = btn.getAttribute('data-val');
    btn.classList.toggle('on', settings[opt] === val);
  });
  const box = panelEl.querySelector('#st-ep-mvu-box');
  if (box) box.classList.toggle('show', !!settings.mvuTakeover);
  const tagsTa = panelEl.querySelector('#st-ep-mvu-tags');
  if (tagsTa && hostDoc.activeElement !== tagsTa) tagsTa.value = settings.mvuStripTags || '';
  const extraTa = panelEl.querySelector('#st-ep-mvu-extra');
  if (extraTa && hostDoc.activeElement !== extraTa) extraTa.value = settings.mvuExtraPrompt || '';
}

function openPanel() {
  ensurePanel();
  populateMvuChannels();
  panelEl.classList.add('show');
  syncPanel();
}

function closePanel() {
  if (panelEl) panelEl.classList.remove('show');
}

async function doCheckUpdate(btn) {
  const hub = hostWin.__ST_HUB_RELOAD__ && hostWin.__ST_HUB_RELOAD__[SLUG];
  const loader = hostWin.__ST_ELDRAN_PATCH_LOADER__;
  const fn = typeof hub === 'function'
    ? hub
    : (loader && typeof loader.forceUpdate === 'function' ? loader.forceUpdate : null);
  if (!fn) {
    toast('warning', '未通过热更新 Loader 加载，无法刷新');
    return;
  }
  try {
    if (btn) btn.disabled = true;
    toast('info', '正在检查更新…');
    const changed = await fn(true);
    toast(changed ? 'success' : 'info', changed ? '已更新到最新版' : '已是最新版本');
  } catch (e) {
    toast('error', '更新失败：' + ((e && e.message) || e));
  } finally {
    if (btn) btn.disabled = false;
  }
}

function mountMenuEntry() {
  const ensure = () => {
    const menu = hostDoc.getElementById('extensionsMenu');
    if (!menu) return false;
    if (hostDoc.getElementById(MENU_SETTINGS_ID)) return true;
    const item = hostDoc.createElement('div');
    item.id = MENU_SETTINGS_ID;
    item.className = 'list-group-item flex-container flexGap5 interactable';
    item.tabIndex = 0;
    item.setAttribute('role', 'button');
    item.title = '艾尔德兰补丁设置';
    item.innerHTML = '<i class="fa-solid fa-sliders extensionsMenuExtensionButton"></i><span>艾尔德兰补丁</span>';
    const open = (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      try {
        menu.style.display = 'none';
      } catch (err) {}
      openPanel();
    };
    item.addEventListener('click', open);
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') open(e);
    });
    menu.insertBefore(item, menu.firstChild);
    return true;
  };
  ensure();
  try {
    const Obs = hostWin.MutationObserver || MutationObserver;
    if (Obs && hostDoc.body) {
      menuObserver = new Obs(() => {
        if (!hostDoc.getElementById(MENU_SETTINGS_ID) && hostDoc.getElementById('extensionsMenu')) ensure();
      });
      menuObserver.observe(hostDoc.body, { childList: true, subtree: true });
    }
  } catch (e) {}
  menuRetry = hostWin.setInterval(() => {
    if (disposed || ensure()) {
      try {
        hostWin.clearInterval(menuRetry);
      } catch (e) {}
      menuRetry = 0;
    }
  }, 900);
}

/* ================= 04-status.js ================= */
/* ================= 补丁 3：状态栏独立面板（侧边栏标签可拖拽 / 斜杠命令） ================= */
const STATUS_REGEX_NAME = '状态栏（MVU）';
const HIDE_REGEX_ID = 'st-eldran-patch-hide-placeholder';
const HIDE_REGEX_NAME = '艾尔德兰补丁·隐藏状态栏占位符';
const STATUS_SLASH = '成长日志';
const LS_STATUS_TAB = 'st-eldran-patch:status-tab:v1';

const STATUS_CSS = `
/* ===== 补丁：状态栏独立面板 ===== */
#st-eldran-patch-status-tab { position: fixed; left: 0; top: 50%; transform: translateY(-50%); z-index: 2147483200; display: none; flex-direction: column; align-items: center; gap: 6px; width: 30px; padding: 10px 0 12px; border: 1px solid #9b8458; border-left: 0; border-radius: 0 10px 10px 0; background: linear-gradient(180deg,#3b5142,#2a3c31); color: #f2e6cb; font: 12px/1.1 "Noto Serif SC","Songti SC",serif; letter-spacing: 2px; writing-mode: vertical-rl; text-orientation: upright; cursor: grab; box-shadow: 2px 4px 14px rgba(0,0,0,.45); user-select: none; touch-action: none; }
#st-eldran-patch-status-tab.show { display: flex; }
#st-eldran-patch-status-tab.dragging { cursor: grabbing; opacity: .92; }
#st-eldran-patch-status-tab .st-sp-tab-ico { writing-mode: horizontal-tb; color: #d8b56c; font-size: 13px; letter-spacing: 0; }
#st-eldran-patch-status-scrim { position: fixed; inset: 0; z-index: 2147483250; background: rgba(8,6,4,.55); display: none; }
#st-eldran-patch-status-scrim.show { display: block; }
#st-eldran-patch-status-panel { position: fixed; z-index: 2147483260; display: none; flex-direction: column; background: #17140f; color: #e8dcc4; border: 1px solid #9b8458; box-shadow: 0 14px 44px rgba(0,0,0,.55); overflow: hidden; font-family: "Noto Serif SC","Songti SC",serif; }
#st-eldran-patch-status-panel.st-sp-off { display: none !important; }
#st-eldran-patch-status-panel.st-sp-dock { display: flex; left: 0; top: 0; bottom: 0; width: min(430px, 92vw); border-left: 0; border-top: 0; border-bottom: 0; border-radius: 0 12px 12px 0; transform: translateX(-104%); transition: transform .22s ease; }
#st-eldran-patch-status-panel.st-sp-dock.show { transform: translateX(0); }
#st-eldran-patch-status-panel.st-sp-dock.st-sp-right { left: auto; right: 0; border-left: 1px solid #9b8458; border-right: 0; border-radius: 12px 0 0 12px; transform: translateX(104%); }
#st-eldran-patch-status-panel.st-sp-dock.st-sp-right.show { transform: translateX(0); }
#st-eldran-patch-status-panel.st-sp-dock.st-sp-full { width: 100vw; max-width: none; border-radius: 0; border: 0; }
#st-eldran-patch-status-panel.st-sp-float { left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(780px, 95vw); height: min(90vh, 900px); border-radius: 10px; }
#st-eldran-patch-status-panel.st-sp-float.show { display: flex; }
#st-eldran-patch-status-panel.st-sp-float.st-sp-full { left: 0; top: 0; transform: none; width: 100vw; height: 100vh; height: 100dvh; max-width: none; border-radius: 0; border: 0; }
#st-eldran-patch-status-panel .st-sp-head { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px 8px 14px; background: linear-gradient(90deg,#30473a,#47634f 52%,#334a3c); border-bottom: 1px solid #9b8458; color: #f4ebd6; }
#st-eldran-patch-status-panel .st-sp-title { font-size: 13.5px; font-weight: 700; letter-spacing: 1.5px; }
#st-eldran-patch-status-panel .st-sp-close { width: 28px; height: 28px; border-radius: 50%; border: 1px solid rgba(214,190,140,.5); background: rgba(20,16,11,.4); color: #f4ebd6; font: 14px/1 system-ui,sans-serif; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; padding: 0; }
#st-eldran-patch-status-panel .st-sp-close:hover { background: rgba(20,16,11,.75); }
#st-eldran-patch-status-panel .st-sp-body { flex: 1 1 auto; min-height: 0; position: relative; background: #17140f; }
#st-eldran-patch-status-panel .st-sp-frame { display: block; width: 100%; height: 100%; border: 0; background: #17140f; }
#st-eldran-patch-status-panel .st-sp-empty { padding: 18px 16px; font-size: 13px; line-height: 1.7; color: #d9cdb4; }
`;

const statusState = {
  open: false,
  tab: null,
  scrim: null,
  panel: null,
  body: null,
  frame: null,
  hookedDoc: null,
  sig: '',
  refreshTimer: 0,
  slashRegistered: false,
  slashParser: null,
  keyHandler: null,
  resizeHandler: null,
  tabPos: null,
  dragMoved: false,
  dragSuppressClick: false,
};

function loadTabPos() {
  try {
    const raw = hostWin.localStorage.getItem(LS_STATUS_TAB);
    const o = raw ? JSON.parse(raw) : null;
    if (o && typeof o.x === 'number' && typeof o.y === 'number' && isFinite(o.x) && isFinite(o.y)) return { x: o.x, y: o.y };
  } catch (e) {}
  return null;
}

function saveTabPos() {
  try {
    if (statusState.tabPos) hostWin.localStorage.setItem(LS_STATUS_TAB, JSON.stringify(statusState.tabPos));
    else hostWin.localStorage.removeItem(LS_STATUS_TAB);
  } catch (e) {}
}

function applyTabPosition() {
  const tab = statusState.tab;
  if (!tab) return;
  const pos = statusState.tabPos;
  if (!pos) {
    tab.style.left = '0px';
    tab.style.top = '50%';
    tab.style.right = 'auto';
    tab.style.transform = 'translateY(-50%)';
    return;
  }
  const w = tab.offsetWidth || 30;
  const h = tab.offsetHeight || 96;
  const vw = hostWin.innerWidth || 375;
  const vh = hostWin.innerHeight || 667;
  const x = Math.max(0, Math.min(vw - w, pos.x));
  const y = Math.max(4, Math.min(vh - h - 4, pos.y));
  tab.style.left = x + 'px';
  tab.style.top = y + 'px';
  tab.style.right = 'auto';
  tab.style.transform = 'none';
}

function tabDockSide() {
  const pos = statusState.tabPos;
  if (!pos) return 'left';
  const tab = statusState.tab;
  const w = tab ? (tab.offsetWidth || 30) : 30;
  const vw = hostWin.innerWidth || 375;
  return (pos.x + w / 2) >= vw / 2 ? 'right' : 'left';
}

function installTabDrag(tab) {
  let dragging = false;
  let startX = 0, startY = 0, origX = 0, origY = 0, moved = false;
  const point = (e) => {
    if (e.touches && e.touches[0]) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
    return { x: e.clientX, y: e.clientY };
  };
  const down = (e) => {
    if (e.button !== undefined && e.button !== 0 && !(e.touches)) return;
    const p = point(e);
    const r = tab.getBoundingClientRect();
    dragging = true;
    moved = false;
    startX = p.x;
    startY = p.y;
    origX = r.left;
    origY = r.top;
    tab.classList.add('dragging');
    try {
      if (tab.setPointerCapture && e.pointerId !== undefined) tab.setPointerCapture(e.pointerId);
    } catch (err) {}
    try {
      e.preventDefault();
    } catch (err) {}
  };
  const move = (e) => {
    if (!dragging) return;
    const p = point(e);
    const dx = p.x - startX;
    const dy = p.y - startY;
    if (!moved && Math.abs(dx) + Math.abs(dy) < 6) return;
    moved = true;
    const w = tab.offsetWidth || 30;
    const h = tab.offsetHeight || 96;
    const vw = hostWin.innerWidth || 375;
    const vh = hostWin.innerHeight || 667;
    const nx = Math.max(0, Math.min(vw - w, origX + dx));
    const ny = Math.max(4, Math.min(vh - h - 4, origY + dy));
    statusState.tabPos = { x: Math.round(nx), y: Math.round(ny) };
    applyTabPosition();
    try {
      e.preventDefault();
    } catch (err) {}
  };
  const up = () => {
    if (!dragging) return;
    dragging = false;
    tab.classList.remove('dragging');
    if (moved) {
      statusState.dragSuppressClick = true;
      later(() => {
        statusState.dragSuppressClick = false;
      }, 60);
      const pos = statusState.tabPos;
      if (pos) {
        const w = tab.offsetWidth || 30;
        const h = tab.offsetHeight || 96;
        const vw = hostWin.innerWidth || 375;
        const vh = hostWin.innerHeight || 667;
        let x = pos.x;
        if (x <= 28) x = 0;
        else if (x + w >= vw - 28) x = vw - w;
        let y = Math.max(4, Math.min(vh - h - 4, pos.y));
        statusState.tabPos = { x: Math.round(x), y: Math.round(y) };
        applyTabPosition();
        saveTabPos();
        syncStatusUi();
      }
    }
  };
  tab.addEventListener('pointerdown', down);
  tab.addEventListener('pointermove', move);
  tab.addEventListener('pointerup', up);
  tab.addEventListener('pointercancel', up);
  tab.addEventListener('pointerleave', (e) => {
    if (dragging && e.buttons === 0) up();
  });
}

function ensureStatusDom() {
  if (!statusState.tab) {
    statusState.tabPos = loadTabPos();
    const tab = hostDoc.createElement('button');
    tab.id = 'st-eldran-patch-status-tab';
    tab.type = 'button';
    tab.title = '展开成长日志（可拖动到其他位置）';
    tab.innerHTML = '<span class="st-sp-tab-ico">✦</span><span>成长日志</span>';
    tab.addEventListener('click', (e) => {
      if (statusState.dragSuppressClick) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      openStatusPanel();
    });
    (hostDoc.body || hostDoc.documentElement).appendChild(tab);
    statusState.tab = tab;
    installTabDrag(tab);
    applyTabPosition();
  }
  if (!statusState.scrim) {
    const scrim = hostDoc.createElement('div');
    scrim.id = 'st-eldran-patch-status-scrim';
    scrim.addEventListener('click', () => closeStatusPanel());
    (hostDoc.body || hostDoc.documentElement).appendChild(scrim);
    statusState.scrim = scrim;
  }
  if (!statusState.panel) {
    const panel = hostDoc.createElement('div');
    panel.id = 'st-eldran-patch-status-panel';
    panel.innerHTML =
      '<div class="st-sp-head"><span class="st-sp-title">✦ 成长日志</span>' +
      '<button type="button" class="st-sp-close" title="关闭" aria-label="关闭">✕</button></div>' +
      '<div class="st-sp-body"></div>';
    panel.querySelector('.st-sp-close').addEventListener('click', () => closeStatusPanel());
    (hostDoc.body || hostDoc.documentElement).appendChild(panel);
    statusState.panel = panel;
    statusState.body = panel.querySelector('.st-sp-body');
  }
  if (!statusState.keyHandler) {
    statusState.keyHandler = (e) => {
      if (e && e.key === 'Escape' && statusState.open) closeStatusPanel();
    };
    try {
      hostDoc.addEventListener('keydown', statusState.keyHandler, true);
    } catch (e) {}
  }
  if (!statusState.resizeHandler) {
    statusState.resizeHandler = () => {
      if (statusState.tabPos) {
        const w = statusState.tab ? (statusState.tab.offsetWidth || 30) : 30;
        const h = statusState.tab ? (statusState.tab.offsetHeight || 96) : 96;
        const vw = hostWin.innerWidth || 375;
        const vh = hostWin.innerHeight || 667;
        statusState.tabPos = {
          x: Math.max(0, Math.min(vw - w, statusState.tabPos.x)),
          y: Math.max(4, Math.min(vh - h - 4, statusState.tabPos.y)),
        };
        applyTabPosition();
        saveTabPos();
        syncStatusUi();
      }
    };
    try {
      hostWin.addEventListener('resize', statusState.resizeHandler);
    } catch (e) {}
  }
}

function syncStatusUi() {
  ensureStatusDom();
  const enabled = !!settings.statusPanel;
  const dock = settings.statusMode === 'sidebar';
  const full = settings.statusSize === 'fullscreen';
  const open = enabled && statusState.open;
  const panel = statusState.panel;
  const side = tabDockSide();
  if (panel) {
    panel.classList.toggle('st-sp-off', !enabled);
    panel.classList.toggle('st-sp-dock', dock);
    panel.classList.toggle('st-sp-float', !dock);
    panel.classList.toggle('st-sp-full', full);
    panel.classList.toggle('st-sp-right', dock && side === 'right');
    panel.classList.toggle('show', open);
  }
  if (statusState.scrim) {
    statusState.scrim.classList.toggle('show', open && !dock && !full);
  }
  if (statusState.tab) {
    statusState.tab.classList.toggle('show', enabled && dock && !open);
  }
}

function buildStatusSnapshot() {
  const id = lastAiMessageId();
  const addr = { type: 'message', message_id: id };
  let latest = null;
  try {
    if (typeof Mvu !== 'undefined' && Mvu && typeof Mvu.getMvuData === 'function') latest = Mvu.getMvuData(addr);
  } catch (e) {}
  if (!latest || !latest.stat_data) {
    try {
      latest = getVariables(addr);
    } catch (e) {}
  }
  if (!latest || !latest.stat_data) {
    try {
      latest = getAllVariables();
    } catch (e) {}
  }
  let all = null;
  try {
    all = getAllVariables();
  } catch (e) {}
  if (!all || !all.stat_data) all = latest || {};
  let chat = null;
  try {
    chat = getVariables({ type: 'chat' });
  } catch (e) {}
  return { currentId: id, lastId: id, latest: latest || {}, all: all || {}, chat: chat || {} };
}

function hookStatusFrame() {
  const f = statusState.frame;
  if (!f) return;
  let d = null;
  try {
    d = f.contentDocument;
  } catch (e) {}
  if (!d || statusState.hookedDoc === d) return;
  statusState.hookedDoc = d;
  try {
    d.addEventListener('click', (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      if (settings.mapModal && t.closest('[data-go="map"]')) {
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        openMapModal();
      }
    }, true);
  } catch (e) {}
}

function ensureStatusFrame(force) {
  ensureStatusDom();
  if (!statusState.body) return;
  const snap = buildStatusSnapshot();
  let sig = '';
  try {
    sig = JSON.stringify(snap.latest && snap.latest.stat_data) + '|' + snap.currentId;
  } catch (e) {
    sig = 't' + Date.now();
  }
  if (!force && statusState.sig === sig && statusState.frame) return;
  statusState.sig = sig;
  const raw = extractRegexHtml(STATUS_REGEX_NAME);
  if (!raw) {
    if (statusState.frame) {
      try {
        statusState.frame.remove();
      } catch (e) {}
      statusState.frame = null;
    }
    statusState.body.innerHTML = '<div class="st-sp-empty">未找到角色卡正则「状态栏（MVU）」，请确认当前角色卡与正则未被删除。</div>';
    return;
  }
  if (!statusState.frame || !statusState.frame.isConnected) {
    statusState.body.innerHTML = '';
    const f = hostDoc.createElement('iframe');
    f.className = 'st-sp-frame';
    f.addEventListener('load', () => hookStatusFrame());
    statusState.body.appendChild(f);
    statusState.frame = f;
  }
  statusState.hookedDoc = null;
  statusState.frame.srcdoc = injectShim(applyMacros(raw), snap);
}

function scheduleStatusRefresh(delay) {
  if (disposed) return;
  if (statusState.refreshTimer) clearLater(statusState.refreshTimer);
  statusState.refreshTimer = later(() => {
    statusState.refreshTimer = 0;
    if (statusState.open && settings.statusPanel) ensureStatusFrame(false);
  }, typeof delay === 'number' ? delay : 450);
}

function openStatusPanel() {
  if (!settings.statusPanel) {
    toast('info', '状态栏独立面板补丁未开启');
    return;
  }
  ensureStatusDom();
  statusState.open = true;
  syncStatusUi();
  ensureStatusFrame(false);
}

function closeStatusPanel() {
  if (!statusState.open) return;
  statusState.open = false;
  syncStatusUi();
}

function toggleStatusPanel() {
  if (statusState.open) closeStatusPanel();
  else openStatusPanel();
}

/* ---- 正则接管：停用原「状态栏（MVU）」，正文里不再显示；补丁关闭时恢复 ---- */
function makeHideRegex() {
  return {
    id: HIDE_REGEX_ID,
    script_name: HIDE_REGEX_NAME,
    enabled: true,
    find_regex: '/<StatusPlaceHolderImpl\\s*\\/>/gi',
    replace_string: '',
    trim_strings: [],
    source: { ai_output: true, user_input: false, slash_command: false, world_info: false, reasoning: false },
    destination: { display: true, prompt: false },
    run_on_edit: true,
    min_depth: null,
    max_depth: null,
  };
}

function statusTakeoverNeeded(on) {
  const list = getCharRegexes();
  const r = list.find((x) => x && x.script_name === STATUS_REGEX_NAME);
  const hide = list.some((x) => x && (x.id === HIDE_REGEX_ID || x.script_name === HIDE_REGEX_NAME));
  if (on) return !!(r && r.enabled) || !hide;
  return hide || !!(r && !r.enabled);
}

async function setStatusTakeover(on) {
  try {
    if (typeof updateTavernRegexesWith !== 'function' || typeof getTavernRegexes !== 'function') return;
    if (!statusTakeoverNeeded(on)) return;
    await updateTavernRegexesWith((list) => {
      const next = list.slice();
      const idx = next.findIndex((r) => r && r.script_name === STATUS_REGEX_NAME);
      if (on) {
        if (idx >= 0 && next[idx].enabled) next[idx] = Object.assign({}, next[idx], { enabled: false });
        if (!next.some((r) => r && (r.id === HIDE_REGEX_ID || r.script_name === HIDE_REGEX_NAME))) next.push(makeHideRegex());
      } else {
        if (idx >= 0 && !next[idx].enabled) next[idx] = Object.assign({}, next[idx], { enabled: true });
        const hi = next.findIndex((r) => r && (r.id === HIDE_REGEX_ID || r.script_name === HIDE_REGEX_NAME));
        if (hi >= 0) next.splice(hi, 1);
      }
      return next;
    }, { type: 'character', name: 'current' });
  } catch (e) {
    console.warn('[ST-Eldran-Patch] 状态栏正则接管失败', e);
  }
}

/* ---- 斜杠命令 /成长日志 ---- */
function registerStatusCommand() {
  if (statusState.slashRegistered) return;
  const ctx = getCtx();
  const parser = ctx && ctx.SlashCommandParser;
  const Cmd = ctx && ctx.SlashCommand;
  if (!parser || !Cmd) return;
  try {
    const callback = async () => {
      if (!settings.statusPanel) {
        toast('info', '状态栏独立面板补丁未开启');
        return '';
      }
      toggleStatusPanel();
      return '';
    };
    let cmd = null;
    if (typeof Cmd.fromProps === 'function') {
      cmd = Cmd.fromProps({
        name: STATUS_SLASH,
        callback: callback,
        unnamedArgumentList: [],
        namedArgumentList: [],
        helpString: '调出/收起艾尔德兰成长日志状态栏面板',
        returns: 'nothing',
      });
    } else {
      cmd = new Cmd(STATUS_SLASH, callback, [], [], '调出/收起艾尔德兰成长日志状态栏面板', 'nothing');
    }
    if (typeof parser.addCommandObject === 'function') parser.addCommandObject(cmd);
    statusState.slashRegistered = true;
    statusState.slashParser = parser;
  } catch (e) {
    console.warn('[ST-Eldran-Patch] 注册斜杠命令失败', e);
  }
}

function unregisterStatusCommand() {
  const parser = statusState.slashParser || (getCtx() && getCtx().SlashCommandParser);
  if (!statusState.slashRegistered || !parser) return;
  try {
    if (typeof parser.removeCommandObject === 'function') parser.removeCommandObject(STATUS_SLASH);
    else if (parser.commands && typeof parser.commands.delete === 'function') parser.commands.delete(STATUS_SLASH);
  } catch (e) {}
  statusState.slashRegistered = false;
}

function initStatus() {
  const refresh = () => scheduleStatusRefresh(500);
  hookTavernEvent('MESSAGE_RECEIVED', refresh);
  hookTavernEvent('MESSAGE_EDITED', refresh);
  hookTavernEvent('MESSAGE_SWIPED', refresh);
  hookTavernEvent('MESSAGE_DELETED', refresh);
  hookTavernEvent('mag_variable_update_ended', refresh);
  hookTavernEvent('CHAT_CHANGED', () => {
    closeStatusPanel();
    scheduleStatusRefresh(600);
  });
}

function applyStatusSetting() {
  if (settings.statusPanel) {
    ensureStatusDom();
    installSlashBridge();
    setStatusTakeover(true);
    registerStatusCommand();
  } else {
    closeStatusPanel();
    setStatusTakeover(false);
    unregisterStatusCommand();
  }
  syncStatusUi();
}

/* ================= 05-map.js ================= */
/* ================= 补丁 4：地图弹窗（不产生新楼层） ================= */
const MAP_REGEX_NAME = '世界地图';

const MAP_CSS = `
/* ===== 补丁：地图弹窗 ===== */
#st-eldran-patch-map-modal { position: fixed; inset: 0; z-index: 2147483400; display: none; align-items: center; justify-content: center; padding: 12px; background: rgba(8,6,4,.72); backdrop-filter: blur(3px); }
#st-eldran-patch-map-modal.show { display: flex; }
#st-eldran-patch-map-modal .st-map-win { position: relative; width: min(1040px, 96vw); height: min(90vh, 940px); background: #17140f; border: 1px solid #9b8458; border-radius: 10px; overflow: hidden; box-shadow: 0 18px 60px rgba(0,0,0,.6); }
#st-eldran-patch-map-modal .st-map-frame { display: block; width: 100%; height: 100%; border: 0; background: #17140f; }
#st-eldran-patch-map-modal .st-map-close { position: absolute; top: 8px; right: 8px; z-index: 5; width: 32px; height: 32px; border-radius: 50%; border: 1px solid rgba(214,190,140,.55); background: rgba(20,16,11,.72); color: #f2e6cb; font: 14px/1 system-ui,sans-serif; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; padding: 0; }
#st-eldran-patch-map-modal .st-map-close:hover { background: rgba(40,32,22,.9); }
`;

const MAP_INNER_CSS = `
html, body { margin: 0 !important; padding: 0 !important; background: #17140f !important; }
body { padding: 10px 8px 14px !important; box-sizing: border-box !important; overflow-x: hidden !important; }
#eldran-map { margin: 0 auto !important; }
`;

const mapState = { el: null, win: null, frame: null, open: false, keyHandler: null };

function ensureMapDom() {
  if (mapState.el && mapState.el.isConnected) return;
  const el = hostDoc.createElement('div');
  el.id = 'st-eldran-patch-map-modal';
  el.innerHTML = '<div class="st-map-win"><button type="button" class="st-map-close" title="关闭" aria-label="关闭">✕</button><iframe class="st-map-frame"></iframe></div>';
  el.addEventListener('click', (e) => {
    if (e.target === el) closeMapModal();
  });
  el.querySelector('.st-map-close').addEventListener('click', () => closeMapModal());
  (hostDoc.body || hostDoc.documentElement).appendChild(el);
  mapState.el = el;
  mapState.win = el.querySelector('.st-map-win');
  mapState.frame = el.querySelector('.st-map-frame');
  if (!mapState.keyHandler) {
    mapState.keyHandler = (e) => {
      if (e && e.key === 'Escape' && mapState.open) closeMapModal();
    };
    try {
      hostDoc.addEventListener('keydown', mapState.keyHandler, true);
    } catch (e) {}
  }
}

function buildMapSnapshot() {
  const id = lastAiMessageId();
  const addr = { type: 'message', message_id: id };
  let latest = null;
  try {
    if (typeof Mvu !== 'undefined' && Mvu && typeof Mvu.getMvuData === 'function') latest = Mvu.getMvuData(addr);
  } catch (e) {}
  if (!latest || !latest.stat_data) {
    try {
      latest = getVariables(addr);
    } catch (e) {}
  }
  let all = null;
  try {
    all = getAllVariables();
  } catch (e) {}
  if (!all || !all.stat_data) all = latest || {};
  let chat = null;
  try {
    chat = getVariables({ type: 'chat' });
  } catch (e) {}
  return { currentId: id, lastId: id, latest: latest || {}, all: all || {}, chat: chat || {} };
}

function openMapModal() {
  if (!settings.mapModal) return;
  ensureMapDom();
  installSlashBridge();
  mapState.el.classList.add('show');
  mapState.open = true;
  const raw = extractRegexHtml(MAP_REGEX_NAME);
  if (!raw) {
    mapState.frame.srcdoc = '<!DOCTYPE html><html lang="zh-CN"><body style="margin:0;background:#17140f;color:#d9cdb4;font:14px/1.7 serif;padding:20px">未找到角色卡正则「世界地图」，请确认当前角色卡与正则未被删除。</body></html>';
    return;
  }
  let html = applyMacros(raw);
  const styleTag = '<style>' + MAP_INNER_CSS + '</style>';
  if (/<head[^>]*>/i.test(html)) html = html.replace(/<head[^>]*>/i, (m) => m + styleTag);
  else html = styleTag + html;
  mapState.frame.srcdoc = injectShim(html, buildMapSnapshot());
}

function closeMapModal() {
  if (!mapState.el || !mapState.open) return;
  mapState.open = false;
  mapState.el.classList.remove('show');
  try {
    mapState.frame.srcdoc = '<!DOCTYPE html><html lang="zh-CN"><body style="margin:0;background:#17140f"></body></html>';
  } catch (e) {}
}

function applyMapSetting() {
  if (!settings.mapModal) closeMapModal();
}

/* ================= 06-mvu.js ================= */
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

/* ================= 07-main.js ================= */
/* ================= 启动 / 销毁 ================= */
let apiRef = null;

function ensureHostStyle() {
  let el = hostDoc.getElementById(STYLE_ID);
  if (!el) {
    el = hostDoc.createElement('style');
    el.id = STYLE_ID;
    (hostDoc.head || hostDoc.documentElement).appendChild(el);
  }
  el.textContent = DIALOGUE_CSS + PANEL_CSS + STATUS_CSS + MAP_CSS;
}

function applyAll() {
  applyDialogue();
  applyStatusSetting();
  applyMapSetting();
  applyMvuSetting();
  syncPanel();
}

function exposeApi() {
  const api = {
    version: VERSION,
    slug: SLUG,
    get settings() {
      return Object.assign({}, settings);
    },
    setSetting,
    setSettingValue,
    openPanel,
    closePanel,
    toggleDialogue(v) {
      setSetting('dialogue', v === undefined ? !settings.dialogue : v);
    },
    toggleStatusPanel(v) {
      setSetting('statusPanel', v === undefined ? !settings.statusPanel : v);
    },
    toggleMapModal(v) {
      setSetting('mapModal', v === undefined ? !settings.mapModal : v);
    },
    toggleMvuTakeover(v) {
      setSetting('mvuTakeover', v === undefined ? !settings.mvuTakeover : v);
    },
    openStatusPanel,
    closeStatusPanel,
    toggleStatusPanel,
    openMapModal,
    closeMapModal,
    listStApiProfiles,
    parseMvuNow(messageId) {
      const id = typeof messageId === 'number' ? messageId : lastAiMessageId();
      const msgs = (() => {
        try {
          return getChatMessages(id) || [];
        } catch (e) {
          return [];
        }
      })();
      const raw = String((msgs[0] && msgs[0].message) || '');
      if (!raw) return;
      enqueueMvuTask(id, stripMarkedBlocks(raw).text);
    },
  };
  hostWin.__ST_ELDRAN_PATCH__ = api;
  return api;
}

function dispose() {
  if (disposed) return;
  disposed = true;
  timers.forEach((t) => {
    try {
      hostWin.clearTimeout(t);
    } catch (e) {}
  });
  timers.clear();
  if (menuRetry) {
    try {
      hostWin.clearInterval(menuRetry);
    } catch (e) {}
    menuRetry = 0;
  }
  try {
    if (menuObserver) menuObserver.disconnect();
  } catch (e) {}
  unhookTavernEvents();
  try {
    if (slashBridgeHandler) hostWin.removeEventListener('message', slashBridgeHandler);
  } catch (e) {}
  slashBridgeInstalled = false;
  slashBridgeHandler = null;
  try {
    if (statusState.keyHandler) hostDoc.removeEventListener('keydown', statusState.keyHandler, true);
  } catch (e) {}
  try {
    if (statusState.resizeHandler) hostWin.removeEventListener('resize', statusState.resizeHandler);
  } catch (e) {}
  try {
    if (mapState.keyHandler) hostDoc.removeEventListener('keydown', mapState.keyHandler, true);
  } catch (e) {}
  try {
    hostDoc.removeEventListener('keydown', onPanelKey, true);
  } catch (e) {}
  try {
    unregisterStatusCommand();
  } catch (e) {}
  try {
    hostDoc.documentElement.classList.remove('eldran-patch-dialogue-on');
    [STYLE_ID, 'st-eldran-patch-panel', 'st-eldran-patch-status-panel', 'st-eldran-patch-status-scrim', 'st-eldran-patch-status-tab', 'st-eldran-patch-map-modal']
      .concat(MENU_IDS)
      .forEach((id) => {
        const n = hostDoc.getElementById(id);
        if (n) n.remove();
      });
  } catch (e) {}
  try {
    if (hostWin.__ST_ELDRAN_PATCH_DISPOSE__ === dispose) delete hostWin.__ST_ELDRAN_PATCH_DISPOSE__;
  } catch (e) {}
  try {
    if (hostWin.__ST_ELDRAN_PATCH__ === apiRef) delete hostWin.__ST_ELDRAN_PATCH__;
  } catch (e) {}
}

(function boot() {
  try {
    const prev = hostWin.__ST_ELDRAN_PATCH_DISPOSE__;
    if (typeof prev === 'function') {
      try {
        prev();
      } catch (e) {}
    }
  } catch (e) {}
  loadSettings();
  ensureHostStyle();
  initStatus();
  initMvu();
  mountMenuEntry();
  ensurePanel();
  applyAll();
  apiRef = exposeApi();
  try {
    hostWin.__ST_ELDRAN_PATCH_DISPOSE__ = dispose;
  } catch (e) {}
  later(() => {
    if (statusState.open) ensureStatusFrame(false);
  }, 900);
  console.info('[ST-Eldran-Patch] v' + VERSION + ' 已启动');
})();

})();
