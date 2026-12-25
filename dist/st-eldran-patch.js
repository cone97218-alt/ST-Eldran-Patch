/*! ST-Eldran-Patch v0.2.0 | 艾尔德兰角色卡补丁 | built 2026-12-25T14:39:17.462Z */
(function () {
'use strict';
const VERSION = "0.2.0";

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
        fn.apply(null, arguments);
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
  opening: true,
  statusPanel: true,
  statusMode: 'sidebar',
  statusSize: 'window',
  mapModal: true,
};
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
  ['dialogue', 'opening', 'statusPanel', 'mapModal'].forEach((k) => {
    settings[k] = settings[k] !== false;
  });
  if (settings.statusMode !== 'sidebar' && settings.statusMode !== 'command') settings.statusMode = 'sidebar';
  if (settings.statusSize !== 'window' && settings.statusSize !== 'fullscreen') settings.statusSize = 'window';
  return settings;
}

function saveSettings() {
  try {
    hostWin.localStorage.setItem(LS_KEY, JSON.stringify({
      dialogue: !!settings.dialogue,
      opening: !!settings.opening,
      statusPanel: !!settings.statusPanel,
      statusMode: settings.statusMode,
      statusSize: settings.statusSize,
      mapModal: !!settings.mapModal,
    }));
  } catch (e) {}
}

function setSetting(key, value) {
  if (!(key in DEFAULT_SETTINGS)) return;
  settings[key] = !!value;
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

/* ================= 03-opening.js ================= */
/* ================= 补丁 2：开场白全屏 ================= */
const OPENING_HOST_CSS = `
/* ===== 补丁：开场白全屏（宿主页样式） ===== */
html.eldran-patch-opening-on.eldran-patch-opening-expanded { overflow: hidden !important; }
html.eldran-patch-opening-on.eldran-patch-opening-expanded body { overflow: hidden !important; }
html.eldran-patch-opening-on.eldran-patch-opening-expanded #top-settings-holder,
html.eldran-patch-opening-on.eldran-patch-opening-expanded #top-bar,
html.eldran-patch-opening-on.eldran-patch-opening-expanded #send_form,
html.eldran-patch-opening-on.eldran-patch-opening-expanded #form_sheld,
html.eldran-patch-opening-on.eldran-patch-opening-expanded #qr--bar,
html.eldran-patch-opening-on.eldran-patch-opening-expanded #left-nav-panel,
html.eldran-patch-opening-on.eldran-patch-opening-expanded #right-nav-panel { display: none !important; }
html.eldran-patch-opening-on.eldran-patch-opening-expanded .eldran-patch-opening-fs { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; height: 100dvh !important; max-width: none !important; max-height: none !important; min-width: 0 !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; background: #0d0a07 !important; display: block !important; overflow: hidden !important; z-index: 2147483000 !important; transform: none !important; }
html.eldran-patch-opening-on.eldran-patch-opening-expanded .eldran-patch-opening-fs iframe { display: block !important; width: 100% !important; height: 100% !important; max-width: none !important; max-height: none !important; min-width: 0 !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; background: #0d0a07 !important; }
#st-eldran-patch-opening-exit { position: fixed; top: 12px; right: 12px; z-index: 2147483003; width: 34px; height: 34px; padding: 0; border-radius: 50%; border: 1px solid rgba(214,190,140,.55); background: rgba(20,16,11,.62); color: #f2e6cb; font: 16px/1 system-ui,sans-serif; cursor: pointer; display: none; align-items: center; justify-content: center; box-shadow: 0 4px 14px rgba(0,0,0,.4); backdrop-filter: blur(4px); }
#st-eldran-patch-opening-exit:hover { background: rgba(40,32,22,.85); }
`;

const OPENING_INNER_CSS = `
/* ===== 补丁：开场白全屏（iframe 内部样式，仅在展开时生效） ===== */
html.eldran-patch-opening-doc, html.eldran-patch-opening-doc body { margin: 0 !important; padding: 0 !important; }
html.eldran-patch-opening-doc { background: #0d0a07 !important; }
html.eldran-patch-opening-doc body { min-height: 100vh !important; box-sizing: border-box !important; background: radial-gradient(ellipse at 50% 0%, #1d160f 0%, #0d0a07 58%, #060403 100%) !important; display: flex !important; flex-direction: column !important; overflow-x: hidden !important; }
html.eldran-patch-opening-doc body > #eldran-prologue-stage { margin: 0 !important; flex: 1 1 auto !important; width: 100% !important; max-width: none !important; min-height: 100vh !important; height: 100vh !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; }
html.eldran-patch-opening-doc body > #fantasy-game { margin: auto !important; padding: 16px 10px 22px !important; box-sizing: border-box !important; }
`;

const opening = {
  iframe: null,
  container: null,
  expanded: false,
  done: false,
  userCollapsed: false,
  exitBtn: null,
};

let openingObserver = null;
let openingScanTimer = 0;
const watchedFrames = new WeakSet();

function ensureOpeningUi() {
  if (!opening.exitBtn) {
    const btn = hostDoc.createElement('button');
    btn.id = 'st-eldran-patch-opening-exit';
    btn.type = 'button';
    btn.title = '退出全屏';
    btn.setAttribute('aria-label', '退出全屏');
    btn.textContent = '✕';
    btn.style.display = 'none';
    btn.addEventListener('click', () => {
      opening.userCollapsed = true;
      setOpeningExpanded(false);
    });
    (hostDoc.body || hostDoc.documentElement).appendChild(btn);
    opening.exitBtn = btn;
  }
}

function isOpeningDoc(d) {
  try {
    return !!(d && (d.getElementById('eldran-prologue-stage') || d.getElementById('fantasy-game')));
  } catch (e) {
    return false;
  }
}

function getFrameDoc(frame) {
  try {
    return frame ? frame.contentDocument : null;
  } catch (e) {
    return null;
  }
}

function findOpeningIframe() {
  let frames;
  try {
    frames = hostDoc.querySelectorAll('#chat iframe, .mes_text iframe');
  } catch (e) {
    return null;
  }
  for (const f of frames) {
    if (isOpeningDoc(getFrameDoc(f))) return f;
  }
  return null;
}

function watchIframes() {
  let frames;
  try {
    frames = hostDoc.querySelectorAll('#chat iframe, .mes_text iframe');
  } catch (e) {
    return;
  }
  for (const f of frames) {
    if (watchedFrames.has(f)) continue;
    watchedFrames.add(f);
    try {
      f.addEventListener('load', () => scheduleOpeningScan(60));
    } catch (e) {}
  }
}

function ensureContainer(iframe) {
  if (!iframe || !iframe.parentElement) return null;
  let c = iframe.parentElement;
  if (!c.classList.contains('TH-render') && !c.classList.contains('eldran-patch-opening-fs')) {
    if (c.classList.contains('mes_text') || c === hostDoc.body || c.id === 'chat') {
      const wrap = hostDoc.createElement('div');
      wrap.className = 'eldran-patch-opening-fs';
      c.insertBefore(wrap, iframe);
      wrap.appendChild(iframe);
      c = wrap;
    }
  }
  c.classList.add('eldran-patch-opening-fs');
  return c;
}

function hookOpeningDoc(iframe) {
  const d = getFrameDoc(iframe);
  if (!isOpeningDoc(d)) return false;
  try {
    if (!d.getElementById('st-eldran-patch-opening-inner-style')) {
      const st = d.createElement('style');
      st.id = 'st-eldran-patch-opening-inner-style';
      st.textContent = OPENING_INNER_CSS;
      (d.head || d.documentElement).appendChild(st);
    }
  } catch (e) {}
  return true;
}

function syncOpeningUi() {
  ensureOpeningUi();
  if (opening.exitBtn) opening.exitBtn.style.display = opening.expanded ? 'flex' : 'none';
}

function setOpeningExpanded(next) {
  const iframe = opening.iframe;
  const can = !!next && !!settings.opening && !!iframe && iframe.isConnected;
  opening.expanded = can;
  try {
    if (can) {
      hookOpeningDoc(iframe);
      const d = getFrameDoc(iframe);
      if (d && d.documentElement) d.documentElement.classList.add('eldran-patch-opening-doc');
      hostDoc.documentElement.classList.add('eldran-patch-opening-expanded');
    } else {
      hostDoc.documentElement.classList.remove('eldran-patch-opening-expanded');
      const d = getFrameDoc(iframe);
      if (d && d.documentElement) d.documentElement.classList.remove('eldran-patch-opening-doc');
    }
  } catch (e) {}
  syncOpeningUi();
}

function scheduleOpeningScan(delay) {
  if (disposed || openingScanTimer) return;
  openingScanTimer = later(() => {
    openingScanTimer = 0;
    scanOpening();
  }, typeof delay === 'number' ? delay : 220);
}

function scanOpening() {
  if (disposed) return;
  watchIframes();
  if (!settings.opening) {
    if (opening.expanded) setOpeningExpanded(false);
    if (opening.container) {
      try {
        opening.container.classList.remove('eldran-patch-opening-fs');
      } catch (e) {}
    }
    opening.iframe = null;
    opening.container = null;
    syncOpeningUi();
    return;
  }
  const iframe = findOpeningIframe();
  if (iframe !== opening.iframe) {
    opening.iframe = iframe;
    opening.container = iframe ? ensureContainer(iframe) : null;
    if (iframe) hookOpeningDoc(iframe);
  }
  if (!iframe) {
    if (opening.expanded) setOpeningExpanded(false);
    syncOpeningUi();
    return;
  }
  opening.container = ensureContainer(iframe) || opening.container;
  const atStart = getChatLength() <= 1;
  if (atStart) {
    if (!opening.expanded && !opening.userCollapsed && isOpeningDoc(getFrameDoc(iframe))) {
      setOpeningExpanded(true);
    }
  } else {
    opening.done = true;
    if (opening.expanded) setOpeningExpanded(false);
  }
  syncOpeningUi();
}

function initOpening() {
  ensureOpeningUi();
  try {
    const Obs = hostWin.MutationObserver || MutationObserver;
    if (Obs && hostDoc.body) {
      openingObserver = new Obs(() => scheduleOpeningScan(240));
      openingObserver.observe(hostDoc.body, { childList: true, subtree: true });
    }
  } catch (e) {}
  const collapseOnDone = () => {
    if (opening.expanded) {
      opening.done = true;
      setOpeningExpanded(false);
    }
  };
  const onChat = () => {
    opening.done = false;
    opening.userCollapsed = false;
    opening.expanded = false;
    try {
      hostDoc.documentElement.classList.remove('eldran-patch-opening-expanded');
    } catch (e) {}
    scheduleOpeningScan(350);
    later(() => scanOpening(), 1200);
  };
  hookTavernEvent('MESSAGE_SENT', collapseOnDone);
  hookTavernEvent('MESSAGE_RECEIVED', collapseOnDone);
  hookTavernEvent('CHAT_CHANGED', onChat);
}

function applyOpeningSetting() {
  try {
    hostDoc.documentElement.classList.toggle('eldran-patch-opening-on', !!settings.opening);
  } catch (e) {}
  if (!settings.opening) {
    setOpeningExpanded(false);
  } else {
    opening.userCollapsed = false;
    opening.done = false;
    scheduleOpeningScan(60);
  }
}

/* ================= 04-panel.js ================= */
/* ================= 魔法棒菜单 + 补丁设置面板 ================= */
const PANEL_CSS = `
/* ===== 设置面板 ===== */
#st-eldran-patch-panel { position: fixed; inset: 0; z-index: 2147483600; display: none; align-items: center; justify-content: center; padding: 16px; background: rgba(10,8,6,.55); backdrop-filter: blur(3px); font-family: "Noto Serif SC","Songti SC","PingFang SC","Microsoft YaHei",serif; }
#st-eldran-patch-panel.show { display: flex; }
#st-eldran-patch-panel .st-ep-card { width: min(100%, 380px); max-height: 86vh; overflow: auto; background: #f4ecd9; color: #3c3224; border: 1px solid #a78a57; border-radius: 6px; box-shadow: 0 18px 50px rgba(0,0,0,.5), inset 0 0 0 3px rgba(255,255,255,.35); }
#st-eldran-patch-panel .st-ep-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 11px 14px; background: linear-gradient(90deg,#30473a,#47634f 52%,#334a3c); color: #f4ebd6; border-bottom: 1px solid #9b8458; }
#st-eldran-patch-panel .st-ep-title { font-size: 14px; font-weight: 700; letter-spacing: 1px; display: flex; align-items: baseline; gap: 8px; }
#st-eldran-patch-panel .st-ep-ver { font-size: 11px; font-weight: 400; opacity: .75; font-family: ui-monospace,Consolas,monospace; letter-spacing: 0; }
#st-eldran-patch-panel .st-ep-x { border: 0; background: transparent; color: #f4ebd6; font-size: 20px; line-height: 1; cursor: pointer; padding: 0 4px; }
#st-eldran-patch-panel .st-ep-body { padding: 4px 14px 2px; }
#st-eldran-patch-panel .st-ep-row { padding: 11px 0; border-bottom: 1px dashed #cfba8f; }
#st-eldran-patch-panel .st-ep-row:last-child { border-bottom: 0; }
#st-eldran-patch-panel .st-ep-name { font-size: 13.5px; font-weight: 700; color: #33463a; }
#st-eldran-patch-panel .st-ep-desc { margin-top: 3px; font-size: 11.5px; line-height: 1.55; color: #746348; }
#st-eldran-patch-panel .st-ep-seg { display: inline-flex; margin-top: 7px; border: 1px solid #b39a6b; border-radius: 5px; overflow: hidden; background: #faf4e6; }
#st-eldran-patch-panel .st-ep-seg button { border: 0; border-right: 1px solid #d4c19a; background: transparent; color: #4d4130; font: inherit; font-size: 12.5px; padding: 6px 16px; cursor: pointer; }
#st-eldran-patch-panel .st-ep-seg button:last-child { border-right: 0; }
#st-eldran-patch-panel .st-ep-seg button.on { background: #3d5a48; color: #f4ebd6; }
#st-eldran-patch-panel .st-ep-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 14px 13px; }
#st-eldran-patch-panel .st-ep-btn { border: 1px solid #b39a6b; background: #faf4e6; color: #3c3224; border-radius: 4px; padding: 6px 14px; font: inherit; font-size: 12.5px; cursor: pointer; }
#st-eldran-patch-panel .st-ep-btn.primary { background: #3d5a48; border-color: #2e4536; color: #f4ebd6; }
#st-eldran-patch-panel .st-ep-btn:disabled { opacity: .6; cursor: default; }
`;

const MENU_DEFS = [
  { id: 'st-eldran-patch-menu-opening', key: 'opening', label: '开场白全屏' },
  { id: 'st-eldran-patch-menu-dialogue', key: 'dialogue', label: '对白·心理布局修正' },
  { id: 'st-eldran-patch-menu-status', key: 'statusPanel', label: '状态栏独立面板' },
  { id: 'st-eldran-patch-menu-map', key: 'mapModal', label: '地图弹窗' },
];
const MENU_SETTINGS_ID = 'st-eldran-patch-menu-settings';
const MENU_IDS = MENU_DEFS.map((d) => d.id).concat([MENU_SETTINGS_ID]);

let panelEl = null;
let menuObserver = null;
let menuRetry = 0;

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
          '<div class="st-ep-name">状态栏调出方式</div>' +
          '<div class="st-ep-seg">' +
            '<button type="button" data-opt="statusMode" data-val="sidebar">侧边栏</button>' +
            '<button type="button" data-opt="statusMode" data-val="command">快捷命令</button>' +
          '</div>' +
          '<div class="st-ep-desc">侧边栏：屏幕左边缘的小标签，默认贴边隐藏，点一下展开。<br>快捷命令：在输入框发送 <b>/成长日志</b> 调出状态栏面板。</div>' +
        '</div>' +
        '<div class="st-ep-row">' +
          '<div class="st-ep-name">状态栏面板尺寸</div>' +
          '<div class="st-ep-seg">' +
            '<button type="button" data-opt="statusSize" data-val="window">窗口</button>' +
            '<button type="button" data-opt="statusSize" data-val="fullscreen">全屏</button>' +
          '</div>' +
          '<div class="st-ep-desc">各补丁开关直接在魔法棒菜单里点选；这里只放需要选择的选项与更新。</div>' +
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
  (hostDoc.body || hostDoc.documentElement).appendChild(el);
  panelEl = el;
  try {
    hostDoc.addEventListener('keydown', onPanelKey, true);
  } catch (e) {}
  return el;
}

function syncPanel() {
  if (!panelEl) return;
  panelEl.querySelectorAll('.st-ep-seg button').forEach((btn) => {
    const opt = btn.getAttribute('data-opt');
    const val = btn.getAttribute('data-val');
    btn.classList.toggle('on', settings[opt] === val);
  });
}

function openPanel() {
  ensurePanel();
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

function syncMenu() {
  MENU_DEFS.forEach((def) => {
    const item = hostDoc.getElementById(def.id);
    if (!item) return;
    const on = !!settings[def.key];
    const icon = item.querySelector('i');
    if (icon) icon.className = 'fa-solid ' + (on ? 'fa-square-check' : 'fa-square') + ' extensionsMenuExtensionButton';
    item.setAttribute('aria-checked', on ? 'true' : 'false');
    item.title = def.label + '：' + (on ? '开' : '关');
  });
}

function mountMenuEntry() {
  const ensure = () => {
    const menu = hostDoc.getElementById('extensionsMenu');
    if (!menu) return false;
    let allThere = true;
    const defs = MENU_DEFS.concat([{ id: MENU_SETTINGS_ID, label: '补丁设置…', type: 'panel' }]);
    defs.forEach((def) => {
      if (hostDoc.getElementById(def.id)) return;
      allThere = false;
      const item = hostDoc.createElement('div');
      item.id = def.id;
      item.className = 'list-group-item flex-container flexGap5 interactable';
      item.tabIndex = 0;
      item.setAttribute('role', def.key ? 'menuitemcheckbox' : 'button');
      if (def.key) {
        item.innerHTML = '<i class="fa-solid fa-square extensionsMenuExtensionButton"></i><span>' + def.label + '</span>';
        const toggle = (e) => {
          if (e) {
            e.preventDefault();
            e.stopPropagation();
          }
          setSetting(def.key, !settings[def.key]);
        };
        item.addEventListener('click', toggle);
        item.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') toggle(e);
        });
      } else {
        item.innerHTML = '<i class="fa-solid fa-sliders extensionsMenuExtensionButton"></i><span>' + def.label + '</span>';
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
      }
      menu.insertBefore(item, menu.firstChild);
    });
    if (!allThere) syncMenu();
    syncMenu();
    return true;
  };
  ensure();
  try {
    const Obs = hostWin.MutationObserver || MutationObserver;
    if (Obs && hostDoc.body) {
      menuObserver = new Obs(() => {
        if (!MENU_IDS.every((id) => hostDoc.getElementById(id)) && hostDoc.getElementById('extensionsMenu')) ensure();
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

/* ================= 05-status.js ================= */
/* ================= 补丁 3：状态栏独立面板 ================= */
const STATUS_REGEX_NAME = '状态栏（MVU）';
const HIDE_REGEX_ID = 'st-eldran-patch-hide-placeholder';
const HIDE_REGEX_NAME = '艾尔德兰补丁·隐藏状态栏占位符';
const STATUS_SLASH = '成长日志';

const STATUS_CSS = `
/* ===== 补丁：状态栏独立面板 ===== */
#st-eldran-patch-status-tab { position: fixed; left: 0; top: 50%; transform: translateY(-50%); z-index: 2147483200; display: none; flex-direction: column; align-items: center; gap: 6px; width: 30px; padding: 10px 0 12px; border: 1px solid #9b8458; border-left: 0; border-radius: 0 10px 10px 0; background: linear-gradient(180deg,#3b5142,#2a3c31); color: #f2e6cb; font: 12px/1.1 "Noto Serif SC","Songti SC",serif; letter-spacing: 2px; writing-mode: vertical-rl; text-orientation: upright; cursor: pointer; box-shadow: 2px 4px 14px rgba(0,0,0,.45); user-select: none; }
#st-eldran-patch-status-tab.show { display: flex; }
#st-eldran-patch-status-tab .st-sp-tab-ico { writing-mode: horizontal-tb; color: #d8b56c; font-size: 13px; letter-spacing: 0; }
#st-eldran-patch-status-scrim { position: fixed; inset: 0; z-index: 2147483250; background: rgba(8,6,4,.55); display: none; }
#st-eldran-patch-status-scrim.show { display: block; }
#st-eldran-patch-status-panel { position: fixed; z-index: 2147483260; display: none; flex-direction: column; background: #17140f; color: #e8dcc4; border: 1px solid #9b8458; box-shadow: 0 14px 44px rgba(0,0,0,.55); overflow: hidden; font-family: "Noto Serif SC","Songti SC",serif; }
#st-eldran-patch-status-panel.st-sp-off { display: none !important; }
#st-eldran-patch-status-panel.st-sp-dock { display: flex; left: 0; top: 0; bottom: 0; width: min(430px, 92vw); border-left: 0; border-top: 0; border-bottom: 0; border-radius: 0 12px 12px 0; transform: translateX(-104%); transition: transform .22s ease; }
#st-eldran-patch-status-panel.st-sp-dock.show { transform: translateX(0); }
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
};

function ensureStatusDom() {
  if (!statusState.tab) {
    const tab = hostDoc.createElement('button');
    tab.id = 'st-eldran-patch-status-tab';
    tab.type = 'button';
    tab.title = '展开成长日志';
    tab.innerHTML = '<span class="st-sp-tab-ico">✦</span><span>成长日志</span>';
    tab.addEventListener('click', () => openStatusPanel());
    (hostDoc.body || hostDoc.documentElement).appendChild(tab);
    statusState.tab = tab;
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
}

function syncStatusUi() {
  ensureStatusDom();
  const enabled = !!settings.statusPanel;
  const dock = settings.statusMode === 'sidebar';
  const full = settings.statusSize === 'fullscreen';
  const open = enabled && statusState.open;
  const panel = statusState.panel;
  if (panel) {
    panel.classList.toggle('st-sp-off', !enabled);
    panel.classList.toggle('st-sp-dock', dock);
    panel.classList.toggle('st-sp-float', !dock);
    panel.classList.toggle('st-sp-full', full);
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

/* ================= 06-map.js ================= */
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
  el.textContent = DIALOGUE_CSS + OPENING_HOST_CSS + PANEL_CSS + STATUS_CSS + MAP_CSS;
}

function applyAll() {
  applyDialogue();
  applyOpeningSetting();
  applyStatusSetting();
  applyMapSetting();
  syncMenu();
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
    openPanel,
    closePanel,
    toggleDialogue(v) {
      setSetting('dialogue', v === undefined ? !settings.dialogue : v);
    },
    toggleOpening(v) {
      setSetting('opening', v === undefined ? !settings.opening : v);
    },
    toggleStatusPanel(v) {
      setSetting('statusPanel', v === undefined ? !settings.statusPanel : v);
    },
    toggleMapModal(v) {
      setSetting('mapModal', v === undefined ? !settings.mapModal : v);
    },
    openStatusPanel,
    closeStatusPanel,
    toggleStatusPanel,
    openMapModal,
    closeMapModal,
    rescan: scanOpening,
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
    if (openingObserver) openingObserver.disconnect();
  } catch (e) {}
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
    if (mapState.keyHandler) hostDoc.removeEventListener('keydown', mapState.keyHandler, true);
  } catch (e) {}
  try {
    hostDoc.removeEventListener('keydown', onPanelKey, true);
  } catch (e) {}
  try {
    unregisterStatusCommand();
  } catch (e) {}
  try {
    hostDoc.documentElement.classList.remove('eldran-patch-dialogue-on', 'eldran-patch-opening-on', 'eldran-patch-opening-expanded');
    hostDoc.querySelectorAll('.eldran-patch-opening-fs').forEach((el) => el.classList.remove('eldran-patch-opening-fs'));
    hostDoc.querySelectorAll('.eldran-patch-opening-doc').forEach((el) => el.classList.remove('eldran-patch-opening-doc'));
    [STYLE_ID, 'st-eldran-patch-panel', 'st-eldran-patch-opening-exit', 'st-eldran-patch-status-panel', 'st-eldran-patch-status-scrim', 'st-eldran-patch-status-tab', 'st-eldran-patch-map-modal']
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
  initOpening();
  initStatus();
  mountMenuEntry();
  ensurePanel();
  applyAll();
  apiRef = exposeApi();
  try {
    hostWin.__ST_ELDRAN_PATCH_DISPOSE__ = dispose;
  } catch (e) {}
  later(() => scheduleOpeningScan(120), 260);
  later(() => scanOpening(), 1200);
  later(() => {
    if (statusState.open) ensureStatusFrame(false);
  }, 900);
  console.info('[ST-Eldran-Patch] v' + VERSION + ' 已启动');
})();

})();
