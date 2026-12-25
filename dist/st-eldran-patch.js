/*! ST-Eldran-Patch v0.1.0 | 艾尔德兰角色卡补丁 | built 2026-12-25T14:19:20.370Z */
(function () {
'use strict';
const VERSION = "0.1.0";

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

function getChatLength() {
  try {
    const ctx = hostWin.SillyTavern && typeof hostWin.SillyTavern.getContext === 'function'
      ? hostWin.SillyTavern.getContext()
      : null;
    if (ctx && Array.isArray(ctx.chat)) return ctx.chat.length;
  } catch (e) {}
  try {
    return hostDoc.querySelectorAll('#chat .mes').length;
  } catch (e) {}
  return 0;
}

/* ================= 01-settings.js ================= */
/* ================= 设置存取 ================= */
const DEFAULT_SETTINGS = { dialogue: true, opening: true };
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
  settings.dialogue = settings.dialogue !== false;
  settings.opening = settings.opening !== false;
  return settings;
}

function saveSettings() {
  try {
    hostWin.localStorage.setItem(LS_KEY, JSON.stringify({ dialogue: !!settings.dialogue, opening: !!settings.opening }));
  } catch (e) {}
}

function setSetting(key, value) {
  if (key !== 'dialogue' && key !== 'opening') return;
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
/* ================= 补丁 2：开场白全屏弹层 ================= */
const OPENING_HOST_CSS = `
/* ===== 补丁：开场白全屏弹层（宿主页样式） ===== */
html.eldran-patch-opening-on.eldran-patch-opening-expanded { overflow: hidden !important; }
html.eldran-patch-opening-on.eldran-patch-opening-expanded body { overflow: hidden !important; }
html.eldran-patch-opening-on.eldran-patch-opening-expanded .eldran-patch-opening-fs { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; height: 100dvh !important; max-width: none !important; max-height: none !important; min-width: 0 !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; background: #0d0a07 !important; display: block !important; overflow: hidden !important; z-index: 2147483000 !important; transform: none !important; }
html.eldran-patch-opening-on.eldran-patch-opening-expanded .eldran-patch-opening-fs iframe { display: block !important; width: 100% !important; height: 100% !important; max-width: none !important; max-height: none !important; min-width: 0 !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; background: #0d0a07 !important; }
#st-eldran-patch-opening-bar { position: fixed; top: 12px; right: 12px; z-index: 2147483002; align-items: center; gap: 8px; padding: 6px 8px 6px 12px; background: rgba(24,19,13,.86); border: 1px solid rgba(190,160,105,.55); border-radius: 999px; box-shadow: 0 6px 20px rgba(0,0,0,.45); color: #f0e3c8; font: 12px/1.2 "Noto Serif SC","Songti SC","PingFang SC",serif; letter-spacing: .5px; backdrop-filter: blur(6px); }
#st-eldran-patch-opening-bar .st-ep-bar-title { opacity: .88; white-space: nowrap; }
#st-eldran-patch-opening-bar button { border: 1px solid rgba(190,160,105,.5); background: rgba(240,227,200,.1); color: #f4e8cf; border-radius: 999px; padding: 4px 12px; font: inherit; font-size: 12px; cursor: pointer; white-space: nowrap; }
#st-eldran-patch-opening-bar button:hover { background: rgba(240,227,200,.2); }
#st-eldran-patch-opening-pill { position: fixed; right: 12px; bottom: 16px; z-index: 2147483001; align-items: center; gap: 6px; padding: 8px 14px; background: linear-gradient(180deg,#3b5142,#2e4136); border: 1px solid #9b8458; border-radius: 999px; color: #f4ebd6; font: 12px/1.2 "Noto Serif SC","Songti SC","PingFang SC",serif; letter-spacing: .5px; box-shadow: 0 6px 18px rgba(0,0,0,.4); cursor: pointer; white-space: nowrap; }
`;

const OPENING_INNER_CSS = `
/* ===== 补丁：开场白全屏弹层（iframe 内部样式，仅在展开时生效） ===== */
html.eldran-patch-opening-doc, html.eldran-patch-opening-doc body { margin: 0 !important; padding: 0 !important; }
html.eldran-patch-opening-doc { background: #0d0a07 !important; }
html.eldran-patch-opening-doc body { min-height: 100vh !important; box-sizing: border-box !important; background: radial-gradient(ellipse at 50% 0%, #1d160f 0%, #0d0a07 58%, #060403 100%) !important; display: flex !important; flex-direction: column !important; padding: 14px 10px 18px !important; overflow-x: hidden !important; }
html.eldran-patch-opening-doc body > #eldran-prologue-stage { margin: auto !important; flex: none !important; width: min(100%, 960px) !important; min-height: clamp(490px, 70vh, 680px) !important; }
html.eldran-patch-opening-doc body > #fantasy-game { margin: auto !important; }
`;

const opening = {
  iframe: null,
  container: null,
  expanded: false,
  done: false,
  userCollapsed: false,
  bar: null,
  pill: null,
};

let openingObserver = null;
let openingScanTimer = 0;
const watchedFrames = new WeakSet();
const tavernHandlers = [];

function ensureOpeningUi() {
  if (!opening.bar) {
    const bar = hostDoc.createElement('div');
    bar.id = 'st-eldran-patch-opening-bar';
    bar.innerHTML = '<span class="st-ep-bar-title">开场白 · 全屏</span><button type="button" data-act="collapse">收起</button>';
    bar.style.display = 'none';
    bar.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('button[data-act="collapse"]') : null;
      if (!btn) return;
      opening.userCollapsed = true;
      setOpeningExpanded(false);
    });
    (hostDoc.body || hostDoc.documentElement).appendChild(bar);
    opening.bar = bar;
  }
  if (!opening.pill) {
    const pill = hostDoc.createElement('button');
    pill.id = 'st-eldran-patch-opening-pill';
    pill.type = 'button';
    pill.textContent = '📜 展开开场白';
    pill.style.display = 'none';
    pill.addEventListener('click', () => {
      opening.userCollapsed = false;
      opening.done = false;
      setOpeningExpanded(true);
    });
    (hostDoc.body || hostDoc.documentElement).appendChild(pill);
    opening.pill = pill;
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

function syncOpeningUi() {
  ensureOpeningUi();
  const showBar = opening.expanded;
  const showPill = !!settings.opening && !opening.expanded && !opening.done && !!opening.iframe && opening.iframe.isConnected;
  if (opening.bar) opening.bar.style.display = showBar ? 'flex' : 'none';
  if (opening.pill) opening.pill.style.display = showPill ? 'inline-flex' : 'none';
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

function hookTavernEvent(name, fn) {
  try {
    if (typeof eventOn !== 'function' || typeof tavern_events === 'undefined') return;
    const ev = tavern_events[name];
    if (!ev) return;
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

function initOpening() {
  ensureOpeningUi();
  try {
    const Obs = hostWin.MutationObserver || MutationObserver;
    if (Obs && hostDoc.body) {
      openingObserver = new Obs(() => scheduleOpeningScan(240));
      openingObserver.observe(hostDoc.body, { childList: true, subtree: true });
    }
  } catch (e) {}
  const onSent = () => {
    if (opening.expanded) {
      opening.done = true;
      setOpeningExpanded(false);
    }
  };
  const onRecv = () => {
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
  hookTavernEvent('MESSAGE_SENT', onSent);
  hookTavernEvent('MESSAGE_RECEIVED', onRecv);
  hookTavernEvent('CHAT_CHANGED', onChat);
}

function applyOpeningSetting() {
  try {
    hostDoc.documentElement.classList.toggle('eldran-patch-opening-on', !!settings.opening);
  } catch (e) {}
  if (!settings.opening) setOpeningExpanded(false);
  else scheduleOpeningScan(60);
}

function toggleOpeningFullscreen() {
  if (!opening.iframe || !opening.iframe.isConnected) {
    toast('info', '当前聊天没有开场白界面');
    return;
  }
  if (!settings.opening) {
    setSetting('opening', true);
    return;
  }
  opening.userCollapsed = false;
  if (opening.expanded) {
    opening.userCollapsed = true;
    setOpeningExpanded(false);
  } else {
    opening.done = false;
    setOpeningExpanded(true);
  }
}

/* ================= 04-panel.js ================= */
/* ================= 设置面板 + 魔法棒入口 ================= */
const PANEL_CSS = `
/* ===== 设置面板 ===== */
#st-eldran-patch-panel { position: fixed; inset: 0; z-index: 2147483600; display: none; align-items: center; justify-content: center; padding: 16px; background: rgba(10,8,6,.55); backdrop-filter: blur(3px); font-family: "Noto Serif SC","Songti SC","PingFang SC","Microsoft YaHei",serif; }
#st-eldran-patch-panel.show { display: flex; }
#st-eldran-patch-panel .st-ep-card { width: min(100%, 360px); max-height: 86vh; overflow: auto; background: #f4ecd9; color: #3c3224; border: 1px solid #a78a57; border-radius: 6px; box-shadow: 0 18px 50px rgba(0,0,0,.5), inset 0 0 0 3px rgba(255,255,255,.35); }
#st-eldran-patch-panel .st-ep-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 11px 14px; background: linear-gradient(90deg,#30473a,#47634f 52%,#334a3c); color: #f4ebd6; border-bottom: 1px solid #9b8458; }
#st-eldran-patch-panel .st-ep-title { font-size: 14px; font-weight: 700; letter-spacing: 1px; display: flex; align-items: baseline; gap: 8px; }
#st-eldran-patch-panel .st-ep-ver { font-size: 11px; font-weight: 400; opacity: .75; font-family: ui-monospace,Consolas,monospace; letter-spacing: 0; }
#st-eldran-patch-panel .st-ep-x { border: 0; background: transparent; color: #f4ebd6; font-size: 20px; line-height: 1; cursor: pointer; padding: 0 4px; }
#st-eldran-patch-panel .st-ep-body { padding: 4px 14px 2px; }
#st-eldran-patch-panel .st-ep-row { display: flex; align-items: center; gap: 12px; padding: 11px 0; border-bottom: 1px dashed #cfba8f; }
#st-eldran-patch-panel .st-ep-row:last-child { border-bottom: 0; }
#st-eldran-patch-panel .st-ep-info { flex: 1 1 auto; min-width: 0; }
#st-eldran-patch-panel .st-ep-name { font-size: 13.5px; font-weight: 700; color: #33463a; }
#st-eldran-patch-panel .st-ep-desc { margin-top: 3px; font-size: 11.5px; line-height: 1.55; color: #746348; }
#st-eldran-patch-panel .st-ep-sw { position: relative; flex: 0 0 42px; width: 42px; height: 24px; border-radius: 999px; border: 1px solid #b39a6b; background: #d8c8a6; cursor: pointer; transition: background .16s ease, border-color .16s ease; padding: 0; }
#st-eldran-patch-panel .st-ep-sw::after { content: ""; position: absolute; top: 2px; left: 2px; width: 18px; height: 18px; border-radius: 50%; background: #faf4e6; box-shadow: 0 1px 3px rgba(0,0,0,.35); transition: transform .16s ease; }
#st-eldran-patch-panel .st-ep-sw.on { background: #3d5a48; border-color: #2e4536; }
#st-eldran-patch-panel .st-ep-sw.on::after { transform: translateX(18px); }
#st-eldran-patch-panel .st-ep-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 14px 13px; }
#st-eldran-patch-panel .st-ep-btn { border: 1px solid #b39a6b; background: #faf4e6; color: #3c3224; border-radius: 4px; padding: 6px 14px; font: inherit; font-size: 12.5px; cursor: pointer; }
#st-eldran-patch-panel .st-ep-btn.primary { background: #3d5a48; border-color: #2e4536; color: #f4ebd6; }
#st-eldran-patch-panel .st-ep-btn:disabled { opacity: .6; cursor: default; }
`;

const MENU_ITEM_ID = 'st-eldran-patch-menu-item';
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
    '<div class="st-ep-card" role="dialog" aria-modal="true" aria-label="艾尔德兰补丁">' +
      '<div class="st-ep-head">' +
        '<div class="st-ep-title">艾尔德兰补丁 <span class="st-ep-ver">v' + VERSION + '</span></div>' +
        '<button type="button" class="st-ep-x" data-act="close" aria-label="关闭">×</button>' +
      '</div>' +
      '<div class="st-ep-body">' +
        '<div class="st-ep-row">' +
          '<div class="st-ep-info">' +
            '<div class="st-ep-name">对话框布局补丁</div>' +
            '<div class="st-ep-desc">头像与名牌同一行、文本框通栏加宽。只接管显示样式，不改原正则与变量。</div>' +
          '</div>' +
          '<button type="button" class="st-ep-sw" data-key="dialogue" role="switch" aria-label="对话框布局补丁"></button>' +
        '</div>' +
        '<div class="st-ep-row">' +
          '<div class="st-ep-info">' +
            '<div class="st-ep-name">开场白全屏</div>' +
            '<div class="st-ep-desc">开场白以全屏弹层展示；发出开局消息后自动收起，可随时再展开。</div>' +
          '</div>' +
          '<button type="button" class="st-ep-sw" data-key="opening" role="switch" aria-label="开场白全屏"></button>' +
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
  panelEl.querySelectorAll('.st-ep-sw').forEach((sw) => {
    const k = sw.getAttribute('data-key');
    const on = !!settings[k];
    sw.classList.toggle('on', on);
    sw.setAttribute('aria-checked', on ? 'true' : 'false');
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

function mountMenuEntry() {
  const ensure = () => {
    const menu = hostDoc.getElementById('extensionsMenu');
    if (!menu) return false;
    if (hostDoc.getElementById(MENU_ITEM_ID)) return true;
    const item = hostDoc.createElement('div');
    item.id = MENU_ITEM_ID;
    item.className = 'list-group-item flex-container flexGap5 interactable';
    item.tabIndex = 0;
    item.setAttribute('role', 'button');
    item.innerHTML = '<i class="fa-solid fa-scroll extensionsMenuExtensionButton"></i><span>艾尔德兰补丁</span>';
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
    if (menu.firstChild) menu.insertBefore(item, menu.firstChild);
    else menu.appendChild(item);
    return true;
  };
  ensure();
  try {
    const Obs = hostWin.MutationObserver || MutationObserver;
    if (Obs && hostDoc.body) {
      menuObserver = new Obs(() => {
        if (!hostDoc.getElementById(MENU_ITEM_ID) && hostDoc.getElementById('extensionsMenu')) ensure();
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

/* ================= 05-main.js ================= */
/* ================= 启动 / 销毁 ================= */
let apiRef = null;

function ensureHostStyle() {
  let el = hostDoc.getElementById(STYLE_ID);
  if (!el) {
    el = hostDoc.createElement('style');
    el.id = STYLE_ID;
    (hostDoc.head || hostDoc.documentElement).appendChild(el);
  }
  el.textContent = DIALOGUE_CSS + OPENING_HOST_CSS + PANEL_CSS;
}

function applyAll() {
  applyDialogue();
  applyOpeningSetting();
  syncOpeningUi();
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
    toggleOpeningFullscreen,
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
  try {
    if (typeof eventRemoveListener === 'function') {
      tavernHandlers.forEach(([ev, fn]) => eventRemoveListener(ev, fn));
    }
  } catch (e) {}
  try {
    hostDoc.removeEventListener('keydown', onPanelKey, true);
  } catch (e) {}
  try {
    hostDoc.documentElement.classList.remove('eldran-patch-dialogue-on', 'eldran-patch-opening-on', 'eldran-patch-opening-expanded');
    hostDoc.querySelectorAll('.eldran-patch-opening-fs').forEach((el) => el.classList.remove('eldran-patch-opening-fs'));
    hostDoc.querySelectorAll('.eldran-patch-opening-doc').forEach((el) => el.classList.remove('eldran-patch-opening-doc'));
    [STYLE_ID, 'st-eldran-patch-panel', 'st-eldran-patch-opening-bar', 'st-eldran-patch-opening-pill', MENU_ITEM_ID].forEach((id) => {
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
  mountMenuEntry();
  ensurePanel();
  applyAll();
  apiRef = exposeApi();
  try {
    hostWin.__ST_ELDRAN_PATCH_DISPOSE__ = dispose;
  } catch (e) {}
  later(() => scheduleOpeningScan(120), 260);
  later(() => scanOpening(), 1200);
  console.info('[ST-Eldran-Patch] v' + VERSION + ' 已启动');
})();

})();
