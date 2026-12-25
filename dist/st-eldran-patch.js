/*! ST-Eldran-Patch v0.9.0 | 艾尔德兰角色卡补丁 | built 2026-12-25T18:34:40.259Z */
(function () {
'use strict';
const VERSION = "0.9.0";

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

let regexUpdateChain = Promise.resolve();
/* 串行化角色卡正则更新，避免多个补丁同时 read-modify-write 互相覆盖 */
function enqueueRegexUpdate(fn) {
  const run = regexUpdateChain.then(fn, fn);
  regexUpdateChain = run.catch(() => {});
  return run;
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
    'window.__stEldranPatchSetSnapshot=function(n){S=n||{};};' +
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
  dialogueFont: '14',
  psySkin: 'classic',
  dlgSkin: 'classic',
  bilingual: false,
  ruby: false,
  statusPanel: true,
  statusMode: 'sidebar',
  statusSize: 'window',
  mapModal: true,
  giftIcon: true,
};
const BOOL_KEYS = ['dialogue', 'statusPanel', 'mapModal', 'giftIcon', 'bilingual', 'ruby'];
const TEXT_KEYS = ['dialogueFont', 'psySkin', 'dlgSkin'];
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
    settings[k] = settings[k] !== false;
  });
  TEXT_KEYS.forEach((k) => {
    settings[k] = typeof settings[k] === 'string' ? settings[k] : String(DEFAULT_SETTINGS[k] || '');
  });
  const validSkin = (v) => (v === 'original' || v === 'classic' || v === 'pixel' ? v : 'classic');
  settings.psySkin = validSkin(settings.psySkin);
  settings.dlgSkin = validSkin(settings.dlgSkin);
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

/* ================= 01b-skins.js ================= */
/* ================= 内置对话框样式包（不导入正则，脚本内切换） ================= */
const DLG_ORIG_FIND = {
  psy: "/([^【】\\n]+)【([^】\\n]+)】（(-?\\d+(?:\\.\\d+)?)）：\\*([^*\\n]+)\\*/gs",
  dlg: "/([^【】「」『』“”：\\r\\n]+?)[ \\t]*【([^】\\r\\n]+)】[ \\t]*（(-?\\d+(?:\\.\\d+)?)）[ \\t]*：[ \\t]*[“「『]((?<=“)[^”\\r\\n]+(?=”)|(?<=「)[^」\\r\\n]+(?=」)|(?<=『)[^』\\r\\n]+(?=』))[”」』]/g",
};

/* 双语模式用的扩展 findRegex（在原版基础上多捕获末尾可选「（译文）」为 $5） */
const DLG_PSY_FIND_BILINGUAL = '/([^【】\\n]+)【([^】\\n]+)】（(-?\\d+(?:\\.\\d+)?)）：\\*([^*\\n]+)\\*(?:（([^）\\n]+)）)?/gs';
const DLG_DLG_FIND_BILINGUAL = '/([^【】「」『』“”：\\r\\n]+?)[ \\t]*【([^】\\r\\n]+)】[ \\t]*（(-?\\d+(?:\\.\\d+)?)）[ \\t]*：[ \\t]*[“「『]((?<=“)[^”\\r\\n]+(?=”)|(?<=「)[^」\\r\\n]+(?=」)|(?<=『)[^』\\r\\n]+(?=』))[”」』](?:[ \\t]*（([^）\\r\\n]+)）)?/g';
/* 像素心理样式在关闭双语时使用的 findRegex（不带 $5 捕获，末尾括号会原样留在框外） */
const DLG_PIXEL_PSY_FIND_PLAIN = '/([^*：【】\\n]+) *【([^】\\n]+)】 *（(-?\\d+(?:\\.\\d+)?)） *： *\\*([^*\\n]+)\\*/g';

/* 原卡「对话框·心理 / 对话框·对白」的原始 replaceString（兜底还原用，仅在前端备份丢失时使用） */
const DLG_CLASSIC_FALLBACK = {
  psy: "<div class=\"emo-psy-dialogue\" data-char=\"$1\" data-mood=\"$2\">\n  <div class=\"emo-psy-avatar-side\">\n    <div class=\"emo-psy-avatar-img\">\n      <div class=\"emo-psy-avatar-photo\"></div>\n      <div class=\"emo-psy-face\">\n        <div class=\"emo-psy-eye emo-psy-eye-l\"></div>\n        <div class=\"emo-psy-eye emo-psy-eye-r\"></div>\n        <div class=\"emo-psy-mouth\"></div>\n        <div class=\"emo-psy-sweat\"></div>\n        <div class=\"emo-psy-tear emo-psy-tear-l\"></div>\n        <div class=\"emo-psy-tear emo-psy-tear-r\"></div>\n        <div class=\"emo-psy-blush emo-psy-blush-l\"></div>\n        <div class=\"emo-psy-blush emo-psy-blush-r\"></div>\n      </div>\n    </div>\n  </div>\n\n  <div class=\"emo-psy-content\">\n    <div class=\"emo-psy-name-row\">\n      <div class=\"emo-psy-name-plate\">$1</div>\n      <div class=\"emo-psy-favor-plate\" data-favor=\"$3\">\n        <span class=\"emo-psy-favor-bar\">\n          <span class=\"emo-psy-favor-fill\" style=\"width:calc(max($3, -1 * $3) * 1%);\"></span>\n        </span>\n      </div>\n    </div>\n\n    <div class=\"emo-psy-text\">\n      <span class=\"emo-psy-corner emo-psy-corner-tl\"></span>\n      <span class=\"emo-psy-corner emo-psy-corner-tr\"></span>\n      <span class=\"emo-psy-corner emo-psy-corner-bl\"></span>\n      <span class=\"emo-psy-corner emo-psy-corner-br\"></span>\n\n      <div class=\"emo-psy-cn\">$4</div>\n    </div>\n  </div>\n</div>\n\n<style>\n@import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500;600;700&family=Noto+Serif+SC:wght@400;500;600;700&display=swap');\n\n.emo-psy-dialogue {\n  --mood: 196,170,116;\n  --ink: #d9d0bd;\n  --ink-dim: #a89e88;\n  --edge: #6b5a3e;\n  --edge-soft: rgba(160,138,95,.28);\n  display: flex;\n  align-items: flex-start;\n  gap: 12px;\n  width: fit-content;\n  max-width: 100%;\n  margin: 10px 0;\n  clear: both;\n  color: var(--ink);\n  font-family: 'Noto Serif SC', serif;\n  font-size: 14px;\n  line-height: 1.55;\n}\n\n.emo-psy-dialogue * {\n  box-sizing: border-box;\n  font-family: inherit;\n}\n\n.emo-psy-avatar-side {\n  flex: 0 0 104px;\n  width: 104px;\n  min-width: 104px;\n  height: 104px;\n}\n\n.emo-psy-avatar-img {\n  position: relative;\n  width: 104px;\n  height: 104px;\n  overflow: hidden;\n  background:\n    radial-gradient(circle at 50% 36%, rgba(var(--mood),.14), transparent 58%),\n    repeating-linear-gradient(0deg,rgba(255,255,255,.015) 0,rgba(255,255,255,.015) 1px,transparent 1px,transparent 4px),\n    linear-gradient(160deg,#2e2b24 0%,#262319 55%,#1e1b14 100%);\n  border: 1px solid #5c4e36;\n  border-radius: 10px;\n  box-shadow:\n    inset 0 0 0 3px rgba(255,255,255,.04),\n    inset 0 0 14px rgba(0,0,0,.5),\n    0 2px 6px rgba(0,0,0,.45);\n}\n\n.emo-psy-avatar-img::before {\n  content: \"\";\n  position: absolute;\n  inset: 4px;\n  z-index: 1;\n  border: 1px solid rgba(160,138,95,.22);\n  border-radius: 7px;\n  pointer-events: none;\n}\n\n.emo-psy-avatar-photo {\n  position: absolute;\n  inset: 0;\n  z-index: 4;\n  display: none;\n  background-size: cover;\n  background-position: center top;\n  background-repeat: no-repeat;\n  border-radius: 9px;\n}\n\n.emo-psy-face {\n  position: relative;\n  width: 78px;\n  height: 78px;\n  margin: 13px auto 0;\n  z-index: 3;\n}\n\n.emo-psy-eye {\n  position: absolute;\n  top: 25px;\n  width: 11px;\n  height: 11px;\n  border-radius: 50%;\n  background: rgb(var(--mood));\n}\n\n.emo-psy-eye-l { left: 11px; }\n.emo-psy-eye-r { right: 11px; }\n\n.emo-psy-mouth {\n  position: absolute;\n  left: 50%;\n  top: 49px;\n  width: 25px;\n  height: 11px;\n  transform: translateX(-50%);\n  border-bottom: 2px solid rgb(var(--mood));\n  border-radius: 0 0 25px 25px;\n}\n\n.emo-psy-sweat {\n  position: absolute;\n  top: 8px;\n  right: 8px;\n  width: 6px;\n  height: 10px;\n  background: rgb(var(--mood));\n  border-radius: 50%;\n  opacity: 0;\n  transform: rotate(15deg);\n}\n\n.emo-psy-tear {\n  position: absolute;\n  top: 38px;\n  width: 5px;\n  height: 12px;\n  background: rgb(var(--mood));\n  border-radius: 50%;\n  opacity: 0;\n}\n\n.emo-psy-tear-l { left: 13px; }\n.emo-psy-tear-r { right: 13px; }\n\n.emo-psy-blush {\n  position: absolute;\n  top: 39px;\n  width: 14px;\n  height: 8px;\n  border-radius: 50%;\n  background: rgba(var(--mood),.45);\n  opacity: 0;\n}\n\n.emo-psy-blush-l { left: 4px; }\n.emo-psy-blush-r { right: 4px; }\n\n.emo-psy-content {\n  display: inline-flex;\n  flex-direction: column;\n  align-items: flex-start;\n  min-width: 0;\n  max-width: 100%;\n}\n\n.emo-psy-name-row {\n  display: inline-flex;\n  align-items: stretch;\n  gap: 6px;\n  max-width: 100%;\n  margin-bottom: 5px;\n}\n\n.emo-psy-name-plate {\n  position: relative;\n  display: inline-flex;\n  align-items: center;\n  min-height: 27px;\n  padding: 0 9px;\n  color: #e8d6a8;\n  background: linear-gradient(90deg,#241f16,#33301f 55%,#221e15);\n  border: 1px solid #6b5a3e;\n  border-radius: 3px;\n  font-size: 13px;\n  font-weight: 700;\n  letter-spacing: 2px;\n  line-height: 1;\n  box-shadow: inset 0 1px rgba(255,255,255,.06), 0 1px 3px rgba(0,0,0,.5);\n}\n\n.emo-psy-name-plate::before,\n.emo-psy-name-plate::after {\n  content: \"❖\";\n  font-size: 9px;\n  color: #9b8455;\n}\n\n.emo-psy-name-plate::before { margin-right: 6px; }\n.emo-psy-name-plate::after { margin-left: 6px; }\n\n.emo-psy-favor-plate {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  min-height: 27px;\n  padding: 0 8px;\n  background: linear-gradient(180deg,#2c2820,#23201a);\n  border: 1px solid #5c4e36;\n  border-radius: 3px;\n  box-shadow: inset 0 1px rgba(255,255,255,.05), 0 1px 3px rgba(0,0,0,.45);\n  white-space: nowrap;\n}\n\n.emo-psy-favor-plate[data-favor=\"0\"] { display: none; }\n\n.emo-psy-favor-bar {\n  position: relative;\n  display: inline-block;\n  width: 53px;\n  height: 7px;\n  overflow: hidden;\n  background: #1c1912;\n  border: 1px solid #4a3f2c;\n  border-radius: 2px;\n  box-shadow: inset 0 1px 2px rgba(0,0,0,.6);\n}\n\n.emo-psy-favor-fill {\n  display: block;\n  height: 100%;\n  border-radius: 1px;\n  background: linear-gradient(90deg,#6f8259,#b3c48a);\n  box-shadow: inset 0 1px rgba(255,255,255,.18);\n}\n\n.emo-psy-favor-plate[data-favor^=\"-\"] .emo-psy-favor-bar {\n  display: flex;\n  flex-direction: row-reverse;\n}\n\n.emo-psy-favor-plate[data-favor^=\"-\"] .emo-psy-favor-fill {\n  background: linear-gradient(90deg,#7d3f39,#c07a6b);\n  box-shadow: inset 0 1px rgba(255,255,255,.15);\n}\n\n.emo-psy-text {\n  position: relative;\n  display: inline-block;\n  min-width: 70px;\n  max-width: 100%;\n  padding: 11px 16px 12px;\n  color: var(--ink);\n  background:\n    radial-gradient(circle at 6% 0%, rgba(196,170,116,.06), transparent 38%),\n    radial-gradient(circle at 100% 100%, rgba(160,120,80,.06), transparent 40%),\n    repeating-linear-gradient(0deg,rgba(255,255,255,.012) 0,rgba(255,255,255,.012) 1px,transparent 1px,transparent 4px),\n    rgba(32,29,23,.94);\n  border: 1px solid #5c4e36;\n  border-radius: 4px;\n  line-height: 1.55;\n  box-shadow: inset 0 0 0 2px rgba(255,255,255,.03), 0 2px 8px rgba(0,0,0,.45);\n}\n\n.emo-psy-text::before {\n  content: \"\";\n  position: absolute;\n  inset: 4px;\n  border: 1px solid rgba(160,138,95,.14);\n  border-radius: 2px;\n  pointer-events: none;\n}\n\n.emo-psy-text::after {\n  content: \"\";\n  position: absolute;\n  left: 22px;\n  right: 22px;\n  top: -1px;\n  height: 1px;\n  background: linear-gradient(90deg,transparent,rgba(155,132,85,.7),transparent);\n}\n\n.emo-psy-corner {\n  position: absolute;\n  width: 9px;\n  height: 9px;\n  z-index: 2;\n  pointer-events: none;\n}\n\n.emo-psy-corner-tl { left: 5px; top: 5px; border-left: 1px solid #9b8455; border-top: 1px solid #9b8455; }\n.emo-psy-corner-tr { right: 5px; top: 5px; border-right: 1px solid #9b8455; border-top: 1px solid #9b8455; }\n.emo-psy-corner-bl { left: 5px; bottom: 5px; border-left: 1px solid rgba(155,132,85,.45); border-bottom: 1px solid rgba(155,132,85,.45); }\n.emo-psy-corner-br { right: 5px; bottom: 5px; border-right: 1px solid rgba(155,132,85,.45); border-bottom: 1px solid rgba(155,132,85,.45); }\n\n.emo-psy-cn {\n  position: relative;\n  z-index: 3;\n  color: var(--ink);\n  font-size: 14px;\n  letter-spacing: .5px;\n  line-height: 1.6;\n  text-indent: 1em;\n  overflow-wrap: anywhere;\n}\n\n.emo-psy-dialogue[data-mood=\"高兴\"] { --mood: 214,176,88; }\n.emo-psy-dialogue[data-mood=\"不高兴\"] { --mood: 196,118,110; }\n.emo-psy-dialogue[data-mood=\"悲伤\"] { --mood: 128,158,198; }\n.emo-psy-dialogue[data-mood=\"惊讶\"] { --mood: 178,180,148; }\n.emo-psy-dialogue[data-mood=\"害羞\"] { --mood: 214,146,160; }\n.emo-psy-dialogue[data-mood=\"无语\"] { --mood: 172,158,198; }\n.emo-psy-dialogue[data-mood=\"平静\"] { --mood: 132,170,146; }\n\n.emo-psy-dialogue[data-mood=\"高兴\"] .emo-psy-eye {\n  top: 22px;\n  width: 15px;\n  height: 8px;\n  border-radius: 15px 15px 0 0;\n  background: transparent;\n  border-top: 3px solid rgb(var(--mood));\n}\n\n.emo-psy-dialogue[data-mood=\"高兴\"] .emo-psy-mouth {\n  top: 41px;\n  width: 34px;\n  height: 18px;\n  border: 0;\n  border-bottom: 3px solid rgb(var(--mood));\n  border-radius: 0 0 34px 34px;\n  background: transparent;\n}\n\n.emo-psy-dialogue[data-mood=\"不高兴\"] .emo-psy-eye {\n  width: 15px;\n  height: 8px;\n  border-radius: 0 0 8px 8px;\n  background: rgb(var(--mood));\n}\n\n.emo-psy-dialogue[data-mood=\"不高兴\"] .emo-psy-mouth {\n  width: 26px;\n  height: 10px;\n  border: 0;\n  border-top: 3px solid rgb(var(--mood));\n  border-radius: 26px 26px 0 0;\n}\n\n.emo-psy-dialogue[data-mood=\"悲伤\"] .emo-psy-eye {\n  width: 11px;\n  height: 13px;\n  border-radius: 50%;\n  background: rgb(var(--mood));\n}\n\n.emo-psy-dialogue[data-mood=\"悲伤\"] .emo-psy-mouth {\n  width: 22px;\n  height: 12px;\n  border: 0;\n  border-top: 2px solid rgb(var(--mood));\n  border-radius: 22px 22px 0 0;\n}\n\n.emo-psy-dialogue[data-mood=\"悲伤\"] .emo-psy-tear { opacity: 1; }\n\n.emo-psy-dialogue[data-mood=\"惊讶\"] .emo-psy-eye {\n  top: 21px;\n  width: 15px;\n  height: 15px;\n  background: rgb(var(--mood));\n}\n\n.emo-psy-dialogue[data-mood=\"惊讶\"] .emo-psy-mouth {\n  top: 45px;\n  width: 12px;\n  height: 20px;\n  border: 0;\n  border-radius: 50%;\n  background: rgb(var(--mood));\n}\n\n.emo-psy-dialogue[data-mood=\"害羞\"] .emo-psy-eye {\n  width: 14px;\n  height: 14px;\n  background: transparent;\n  border: 2px solid rgb(var(--mood));\n  border-radius: 50%;\n}\n\n.emo-psy-dialogue[data-mood=\"害羞\"] .emo-psy-mouth {\n  width: 12px;\n  height: 8px;\n  border: 0;\n  border-top: 2px solid rgb(var(--mood));\n  border-radius: 12px 12px 0 0;\n}\n\n.emo-psy-dialogue[data-mood=\"害羞\"] .emo-psy-blush { opacity: 1; }\n\n.emo-psy-dialogue[data-mood=\"无语\"] .emo-psy-eye {\n  width: 14px;\n  height: 4px;\n  border-radius: 0;\n  background: rgb(var(--mood));\n}\n\n.emo-psy-dialogue[data-mood=\"无语\"] .emo-psy-mouth {\n  width: 16px;\n  height: 0;\n  border: 0;\n  border-bottom: 2px solid rgb(var(--mood));\n}\n\n.emo-psy-dialogue[data-mood=\"平静\"] .emo-psy-eye {\n  width: 11px;\n  height: 11px;\n  background: rgb(var(--mood));\n  border-radius: 50%;\n}\n\n.emo-psy-dialogue[data-mood=\"平静\"] .emo-psy-mouth {\n  top: 51px;\n  width: 18px;\n  height: 6px;\n  border: 0;\n  border-bottom: 2px solid rgb(var(--mood));\n  border-radius: 0 0 18px 18px;\n}\n\n@media (max-width:520px) {\n  .emo-psy-dialogue { gap: 9px; }\n  .emo-psy-avatar-side,\n  .emo-psy-avatar-img { width: 84px; min-width: 84px; height: 84px; }\n  .emo-psy-face { transform: scale(.82); transform-origin: center; }\n  .emo-psy-text { padding: 9px 12px 10px; }\n  .emo-psy-name-plate { padding: 0 8px; letter-spacing: 1.5px; }\n  .emo-psy-favor-bar { width: 42px; }\n  .emo-psy-cn { font-size: 13px; }\n}\n</style>",
  dlg: "<div class=\"emo-dlg-dialogue\" data-char=\"$1\" data-mood=\"$2\">\n  <div class=\"emo-dlg-avatar-side\">\n    <div class=\"emo-dlg-avatar-img\">\n      <div class=\"emo-dlg-avatar-photo\"></div>\n      <div class=\"emo-dlg-face\">\n        <div class=\"emo-dlg-eye emo-dlg-eye-l\"></div>\n        <div class=\"emo-dlg-eye emo-dlg-eye-r\"></div>\n        <div class=\"emo-dlg-mouth\"></div>\n        <div class=\"emo-dlg-sweat\"></div>\n        <div class=\"emo-dlg-tear emo-dlg-tear-l\"></div>\n        <div class=\"emo-dlg-tear emo-dlg-tear-r\"></div>\n        <div class=\"emo-dlg-blush emo-dlg-blush-l\"></div>\n        <div class=\"emo-dlg-blush emo-dlg-blush-r\"></div>\n      </div>\n    </div>\n  </div>\n\n  <div class=\"emo-dlg-content\">\n    <div class=\"emo-dlg-name-row\">\n      <div class=\"emo-dlg-name-plate\">$1</div>\n      <div class=\"emo-dlg-favor-plate\" data-favor=\"$3\">\n        <span class=\"emo-dlg-favor-bar\">\n          <span class=\"emo-dlg-favor-fill\" style=\"width:calc(max($3, -1 * $3) * 1%);\"></span>\n        </span>\n      </div>\n    </div>\n\n    <div class=\"emo-dlg-text\">\n      <span class=\"emo-dlg-corner emo-dlg-corner-tl\"></span>\n      <span class=\"emo-dlg-corner emo-dlg-corner-tr\"></span>\n      <span class=\"emo-dlg-corner emo-dlg-corner-bl\"></span>\n      <span class=\"emo-dlg-corner emo-dlg-corner-br\"></span>\n\n      <div class=\"emo-dlg-cn\">$4</div>\n    </div>\n  </div>\n</div>\n\n<style>\n@import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500;600;700&family=Noto+Serif+SC:wght@400;500;600;700&display=swap');\n\n.emo-dlg-dialogue {\n  --mood: 167,138,87;\n  --paper:#eee5d2;\n  --green:#405b49;\n  --red:#844e49;\n  --gold:#a78a57;\n  --ink:#40392d;\n  display: flex;\n  align-items: flex-start;\n  gap: 12px;\n  width: fit-content;\n  max-width: 100%;\n  margin: 10px 0;\n  clear: both;\n  color: var(--ink);\n  font-family: 'Noto Serif SC', serif;\n  font-size: 14px;\n  line-height: 1.55;\n}\n\n.emo-dlg-dialogue * {\n  box-sizing: border-box;\n  font-family: inherit;\n}\n\n.emo-dlg-avatar-side {\n  flex: 0 0 104px;\n  width: 104px;\n  min-width: 104px;\n  height: 104px;\n}\n\n.emo-dlg-avatar-img {\n  position: relative;\n  width: 104px;\n  height: 104px;\n  overflow: hidden;\n  background:\n    radial-gradient(circle at 50% 36%, rgba(var(--mood),.16), transparent 58%),\n    repeating-linear-gradient(0deg,rgba(107,83,48,.02) 0,rgba(107,83,48,.02) 1px,transparent 1px,transparent 4px),\n    linear-gradient(160deg,#f6efdd 0%,#e9dfc7 55%,#dfd3b7 100%);\n  border: 1px solid #b59b6b;\n  border-radius: 10px;\n  box-shadow:\n    inset 0 0 0 3px rgba(255,255,255,.35),\n    inset 0 0 14px rgba(120,92,55,.12),\n    0 2px 5px rgba(80,65,40,.12);\n}\n\n.emo-dlg-avatar-img::before {\n  content: \"\";\n  position: absolute;\n  inset: 4px;\n  z-index: 1;\n  border: 1px solid rgba(146,117,73,.3);\n  border-radius: 7px;\n  pointer-events: none;\n}\n\n.emo-dlg-avatar-photo {\n  position: absolute;\n  inset: 0;\n  z-index: 4;\n  display: none;\n  background-size: cover;\n  background-position: center top;\n  background-repeat: no-repeat;\n  border-radius: 9px;\n}\n\n.emo-dlg-face {\n  position: relative;\n  width: 78px;\n  height: 78px;\n  margin: 13px auto 0;\n  z-index: 3;\n}\n\n.emo-dlg-eye {\n  position: absolute;\n  top: 25px;\n  width: 11px;\n  height: 11px;\n  border-radius: 50%;\n  background: rgb(var(--mood));\n}\n\n.emo-dlg-eye-l { left: 11px; }\n.emo-dlg-eye-r { right: 11px; }\n\n.emo-dlg-mouth {\n  position: absolute;\n  left: 50%;\n  top: 49px;\n  width: 25px;\n  height: 11px;\n  transform: translateX(-50%);\n  border-bottom: 2px solid rgb(var(--mood));\n  border-radius: 0 0 25px 25px;\n}\n\n.emo-dlg-sweat {\n  position: absolute;\n  top: 8px;\n  right: 8px;\n  width: 6px;\n  height: 10px;\n  background: rgb(var(--mood));\n  border-radius: 50%;\n  opacity: 0;\n  transform: rotate(15deg);\n}\n\n.emo-dlg-tear {\n  position: absolute;\n  top: 38px;\n  width: 5px;\n  height: 12px;\n  background: rgb(var(--mood));\n  border-radius: 50%;\n  opacity: 0;\n}\n\n.emo-dlg-tear-l { left: 13px; }\n.emo-dlg-tear-r { right: 13px; }\n\n.emo-dlg-blush {\n  position: absolute;\n  top: 39px;\n  width: 14px;\n  height: 8px;\n  border-radius: 50%;\n  background: rgba(var(--mood),.55);\n  opacity: 0;\n}\n\n.emo-dlg-blush-l { left: 4px; }\n.emo-dlg-blush-r { right: 4px; }\n\n.emo-dlg-content {\n  display: inline-flex;\n  flex-direction: column;\n  align-items: flex-start;\n  min-width: 0;\n  max-width: 100%;\n}\n\n.emo-dlg-name-row {\n  display: inline-flex;\n  align-items: stretch;\n  gap: 6px;\n  max-width: 100%;\n  margin-bottom: 5px;\n}\n\n.emo-dlg-name-plate {\n  position: relative;\n  display: inline-flex;\n  align-items: center;\n  min-height: 27px;\n  padding: 0 9px;\n  color: #f1e7d2;\n  background: linear-gradient(90deg,#30483a,#50674f 55%,#354c3d);\n  border: 1px solid #8f805c;\n  border-radius: 3px;\n  font-size: 13px;\n  font-weight: 700;\n  letter-spacing: 2px;\n  line-height: 1;\n  box-shadow: inset 0 1px rgba(255,255,255,.13), 0 1px 3px rgba(80,65,40,.14);\n}\n\n.emo-dlg-name-plate::before,\n.emo-dlg-name-plate::after {\n  content: \"❖\";\n  font-size: 9px;\n  color: #e2c58e;\n  text-shadow: 0 0 4px rgba(226,197,142,.5);\n}\n\n.emo-dlg-name-plate::before { margin-right: 6px; }\n.emo-dlg-name-plate::after { margin-left: 6px; }\n\n.emo-dlg-favor-plate {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  min-height: 27px;\n  padding: 0 8px;\n  background: linear-gradient(180deg,#f0e8d5,#e6dcc4);\n  border: 1px solid #c2ad83;\n  border-radius: 3px;\n  box-shadow: inset 0 1px rgba(255,255,255,.5), 0 1px 3px rgba(80,65,40,.1);\n  white-space: nowrap;\n}\n\n.emo-dlg-favor-plate[data-favor=\"0\"] { display: none; }\n\n.emo-dlg-favor-bar {\n  position: relative;\n  display: inline-block;\n  width: 53px;\n  height: 7px;\n  overflow: hidden;\n  background: #d8ceb8;\n  border: 1px solid #bdae8d;\n  border-radius: 2px;\n  box-shadow: inset 0 1px 2px rgba(71,57,34,.18);\n}\n\n.emo-dlg-favor-fill {\n  display: block;\n  height: 100%;\n  border-radius: 1px;\n  background: linear-gradient(90deg,#879477,#405b49);\n  box-shadow: inset 0 1px rgba(255,255,255,.35);\n}\n\n.emo-dlg-favor-plate[data-favor^=\"-\"] .emo-dlg-favor-bar {\n  display: flex;\n  flex-direction: row-reverse;\n}\n\n.emo-dlg-favor-plate[data-favor^=\"-\"] .emo-dlg-favor-fill {\n  background: linear-gradient(90deg,#844e49,#b07b70);\n  box-shadow: inset 0 1px rgba(255,255,255,.3);\n}\n\n.emo-dlg-text {\n  position: relative;\n  display: inline-block;\n  min-width: 70px;\n  max-width: 100%;\n  padding: 11px 16px 12px;\n  color: var(--ink);\n  background:\n    radial-gradient(circle at 6% 0%, rgba(171,140,92,.1), transparent 38%),\n    radial-gradient(circle at 100% 100%, rgba(147,106,71,.1), transparent 40%),\n    repeating-linear-gradient(0deg,rgba(107,83,48,.018) 0,rgba(107,83,48,.018) 1px,transparent 1px,transparent 4px),\n    rgba(249,244,231,.92);\n  border: 1px solid #c2ad83;\n  border-radius: 4px;\n  line-height: 1.55;\n  box-shadow: inset 0 0 0 2px rgba(255,255,255,.35), 0 1px 4px rgba(83,66,42,.1);\n}\n\n.emo-dlg-text::before {\n  content: \"\";\n  position: absolute;\n  inset: 4px;\n  border: 1px solid rgba(146,117,73,.18);\n  border-radius: 2px;\n  pointer-events: none;\n}\n\n.emo-dlg-text::after {\n  content: \"\";\n  position: absolute;\n  left: 22px;\n  right: 22px;\n  top: -1px;\n  height: 1px;\n  background: linear-gradient(90deg,transparent,rgba(167,138,87,.9),transparent);\n}\n\n.emo-dlg-corner {\n  position: absolute;\n  width: 9px;\n  height: 9px;\n  z-index: 2;\n  pointer-events: none;\n}\n\n.emo-dlg-corner-tl { left: 5px; top: 5px; border-left: 1px solid #a58a59; border-top: 1px solid #a58a59; }\n.emo-dlg-corner-tr { right: 5px; top: 5px; border-right: 1px solid #a58a59; border-top: 1px solid #a58a59; }\n.emo-dlg-corner-bl { left: 5px; bottom: 5px; border-left: 1px solid rgba(165,138,89,.55); border-bottom: 1px solid rgba(165,138,89,.55); }\n.emo-dlg-corner-br { right: 5px; bottom: 5px; border-right: 1px solid rgba(165,138,89,.55); border-bottom: 1px solid rgba(165,138,89,.55); }\n\n.emo-dlg-cn {\n  position: relative;\n  z-index: 3;\n  color: #40392d;\n  font-size: 14px;\n  letter-spacing: .5px;\n  line-height: 1.6;\n  text-indent: 1em;\n  overflow-wrap: anywhere;\n}\n\n.emo-dlg-dialogue[data-mood=\"高兴\"] { --mood: 176,138,60; }\n.emo-dlg-dialogue[data-mood=\"不高兴\"] { --mood: 132,78,73; }\n.emo-dlg-dialogue[data-mood=\"悲伤\"] { --mood: 84,110,140; }\n.emo-dlg-dialogue[data-mood=\"惊讶\"] { --mood: 122,124,104; }\n.emo-dlg-dialogue[data-mood=\"害羞\"] { --mood: 168,104,120; }\n.emo-dlg-dialogue[data-mood=\"无语\"] { --mood: 122,110,140; }\n.emo-dlg-dialogue[data-mood=\"平静\"] { --mood: 64,91,73; }\n\n.emo-dlg-dialogue[data-mood=\"高兴\"] .emo-dlg-eye {\n  top: 22px;\n  width: 15px;\n  height: 8px;\n  border-radius: 15px 15px 0 0;\n  background: transparent;\n  border-top: 3px solid rgb(var(--mood));\n}\n\n.emo-dlg-dialogue[data-mood=\"高兴\"] .emo-dlg-mouth {\n  top: 41px;\n  width: 34px;\n  height: 18px;\n  border: 0;\n  border-bottom: 3px solid rgb(var(--mood));\n  border-radius: 0 0 34px 34px;\n  background: transparent;\n}\n\n.emo-dlg-dialogue[data-mood=\"不高兴\"] .emo-dlg-eye {\n  width: 15px;\n  height: 8px;\n  border-radius: 0 0 8px 8px;\n  background: rgb(var(--mood));\n}\n\n.emo-dlg-dialogue[data-mood=\"不高兴\"] .emo-dlg-mouth {\n  width: 26px;\n  height: 10px;\n  border: 0;\n  border-top: 3px solid rgb(var(--mood));\n  border-radius: 26px 26px 0 0;\n}\n\n.emo-dlg-dialogue[data-mood=\"悲伤\"] .emo-dlg-eye {\n  width: 11px;\n  height: 13px;\n  border-radius: 50%;\n  background: rgb(var(--mood));\n}\n\n.emo-dlg-dialogue[data-mood=\"悲伤\"] .emo-dlg-mouth {\n  width: 22px;\n  height: 12px;\n  border: 0;\n  border-top: 2px solid rgb(var(--mood));\n  border-radius: 22px 22px 0 0;\n}\n\n.emo-dlg-dialogue[data-mood=\"悲伤\"] .emo-dlg-tear { opacity: 1; }\n\n.emo-dlg-dialogue[data-mood=\"惊讶\"] .emo-dlg-eye {\n  top: 21px;\n  width: 15px;\n  height: 15px;\n  background: rgb(var(--mood));\n}\n\n.emo-dlg-dialogue[data-mood=\"惊讶\"] .emo-dlg-mouth {\n  top: 45px;\n  width: 12px;\n  height: 20px;\n  border: 0;\n  border-radius: 50%;\n  background: rgb(var(--mood));\n}\n\n.emo-dlg-dialogue[data-mood=\"害羞\"] .emo-dlg-eye {\n  width: 14px;\n  height: 14px;\n  background: transparent;\n  border: 2px solid rgb(var(--mood));\n  border-radius: 50%;\n}\n\n.emo-dlg-dialogue[data-mood=\"害羞\"] .emo-dlg-mouth {\n  width: 12px;\n  height: 8px;\n  border: 0;\n  border-top: 2px solid rgb(var(--mood));\n  border-radius: 12px 12px 0 0;\n}\n\n.emo-dlg-dialogue[data-mood=\"害羞\"] .emo-dlg-blush { opacity: 1; }\n\n.emo-dlg-dialogue[data-mood=\"无语\"] .emo-dlg-eye {\n  width: 14px;\n  height: 4px;\n  border-radius: 0;\n  background: rgb(var(--mood));\n}\n\n.emo-dlg-dialogue[data-mood=\"无语\"] .emo-dlg-mouth {\n  width: 16px;\n  height: 0;\n  border: 0;\n  border-bottom: 2px solid rgb(var(--mood));\n}\n\n.emo-dlg-dialogue[data-mood=\"平静\"] .emo-dlg-eye {\n  width: 11px;\n  height: 11px;\n  background: rgb(var(--mood));\n  border-radius: 50%;\n}\n\n.emo-dlg-dialogue[data-mood=\"平静\"] .emo-dlg-mouth {\n  top: 51px;\n  width: 18px;\n  height: 6px;\n  border: 0;\n  border-bottom: 2px solid rgb(var(--mood));\n  border-radius: 0 0 18px 18px;\n}\n\n@media (max-width:520px) {\n  .emo-dlg-dialogue { gap: 9px; }\n  .emo-dlg-avatar-side,\n  .emo-dlg-avatar-img { width: 84px; min-width: 84px; height: 84px; }\n  .emo-dlg-face { transform: scale(.82); transform-origin: center; }\n  .emo-dlg-text { padding: 9px 12px 10px; }\n  .emo-dlg-name-plate { padding: 0 8px; letter-spacing: 1.5px; }\n  .emo-dlg-favor-bar { width: 42px; }\n  .emo-dlg-cn { font-size: 13px; }\n}\n</style>",
};

/* 内置像素样式：心理=暗黑像素（来源：🍟像薯对话框-心理）；对白=浅色羊皮纸像素（按原版对白配色重制） */
const DLG_PIXEL_SKIN = {
  label: '像素暗黑',
  psy: {
    find: "/([^*：【】\\n]+) *【([^】\\n]+)】 *（(-?\\d+(?:\\.\\d+)?)） *： *\\*([^*\\n]+)\\*(?: *（([^）\\n]+)）)?/g",
    replace: "<div class=\"emo-psy-dialogue\" data-char=\"$1\" data-mood=\"$2\">\n  <div class=\"emo-psy-avatar-side\">\n    <div class=\"emo-psy-avatar-img\">\n      <div class=\"emo-psy-avatar-photo\"></div>\n      <div class=\"emo-psy-face\">\n        <div class=\"emo-psy-eye emo-psy-eye-l\"></div>\n        <div class=\"emo-psy-eye emo-psy-eye-r\"></div>\n        <div class=\"emo-psy-mouth\"></div>\n        <div class=\"emo-psy-sweat\"></div>\n        <div class=\"emo-psy-tear emo-psy-tear-l\"></div>\n        <div class=\"emo-psy-tear emo-psy-tear-r\"></div>\n        <div class=\"emo-psy-blush emo-psy-blush-l\"></div>\n        <div class=\"emo-psy-blush emo-psy-blush-r\"></div>\n      </div>\n    </div>\n  </div>\n\n  <div class=\"emo-psy-content\">\n    <div class=\"emo-psy-name-row\">\n      <div class=\"emo-psy-name-plate\">$1</div>\n      <div class=\"emo-psy-favor-plate\" data-favor=\"$3\">\n        <span class=\"emo-psy-favor-bar\">\n          <span class=\"emo-psy-favor-fill\" style=\"width:calc(max($3, -1 * $3) * 1%);\"></span>\n        </span>\n      </div>\n    </div>\n\n    <div class=\"emo-psy-text\">\n      <span class=\"emo-psy-corner emo-psy-corner-tl\"></span>\n      <span class=\"emo-psy-corner emo-psy-corner-tr\"></span>\n      <span class=\"emo-psy-corner emo-psy-corner-bl\"></span>\n      <span class=\"emo-psy-corner emo-psy-corner-br\"></span>\n\n      <div class=\"emo-psy-cn\">$4</div>\n      <div class=\"emo-psy-cn emo-psy-trans\">$5</div>\n    </div>\n  </div>\n</div>\n\n<style>\n@font-face {\n  font-family: \"FusionPixelJP\";\n  src: url(\"https://fontpixel.com/downloads/fusion-pixel-monospaced-ja-12px-square.woff2\") format(\"woff2\");\n  font-style: normal;\n  font-weight: 400;\n  font-display: swap;\n}\n\n@font-face {\n  font-family: \"FusionPixelZH\";\n  src: url(\"https://fontpixel.com/downloads/fusion-pixel-monospaced-zh-Hans-12px-square.woff2\") format(\"woff2\");\n  font-style: normal;\n  font-weight: 400;\n  font-display: swap;\n}\n\n/* 01. 全局设置（暗黑心理独白版） */\n.emo-psy-dialogue {\n  --mood: 138,184,166;\n  --theme-accent: var(--SmartThemeQuoteColor, #65b9a7);\n  display: flex;\n  align-items: flex-start;\n  gap: 13px;\n  width: fit-content;\n  max-width: 100%;\n  margin: 10px 0;\n  clear: both;\n  font-family: \"FusionPixelJP\", \"FusionPixelZH\", monospace;\n  font-size: 16px;\n  font-weight: 400;\n  font-synthesis: none;\n  color: #e2e4dc;\n}\n\n.emo-psy-dialogue * {\n  box-sizing: border-box;\n  font-synthesis: none;\n}\n\n/* 02. 头像区域（暗色底板） */\n.emo-psy-avatar-side {\n  flex: 0 0 104px;\n  width: 104px;\n  min-width: 104px;\n  height: 104px;\n}\n\n.emo-psy-avatar-img {\n  position: relative;\n  width: 104px;\n  height: 104px;\n  overflow: hidden;\n  background: #242726;\n  border: 3px solid color-mix(in srgb, var(--theme-accent) 78%, #1a1c1b);\n  border-radius: 0;\n  box-shadow:\n    2px 2px 0 #121413,\n    inset 0 0 0 2px #363b39;\n}\n\n.emo-psy-avatar-photo {\n  position: absolute;\n  inset: 0;\n  z-index: 2;\n  display: none;\n  background-size: cover;\n  background-position: center top;\n  background-repeat: no-repeat;\n  border-radius: 0;\n}\n\n/* 03. 可爱像素表情基础结构（适配深色背景） */\n.emo-psy-face {\n  position: relative;\n  width: 78px;\n  height: 78px;\n  margin: 13px auto 0;\n  z-index: 3;\n  transform: translateY(1px);\n}\n\n.emo-psy-eye {\n  position: absolute;\n  top: 24px;\n  width: 9px;\n  height: 10px;\n  background: rgb(var(--mood));\n  border: 0;\n  border-radius: 0;\n  box-shadow: 2px 2px 0 rgba(0,0,0,.45);\n}\n\n.emo-psy-eye::after {\n  content: \"\";\n  position: absolute;\n  top: 1px;\n  left: 1px;\n  width: 3px;\n  height: 3px;\n  background: #ffffff;\n  display: block;\n}\n\n.emo-psy-eye-l { left: 12px; }\n.emo-psy-eye-r { right: 12px; }\n\n.emo-psy-mouth {\n  position: absolute;\n  left: 50%;\n  top: 47px;\n  width: 11px;\n  height: 7px;\n  transform: translateX(-50%);\n  border: 0;\n  border-bottom: 2px solid rgb(var(--mood));\n  border-radius: 0;\n  background: transparent;\n  box-shadow: none;\n}\n\n.emo-psy-sweat {\n  position: absolute;\n  top: 8px;\n  right: 8px;\n  width: 5px;\n  height: 8px;\n  background: #96d4f2;\n  border-radius: 0;\n  transform: rotate(15deg);\n  box-shadow: 2px 2px 0 #4f85a6;\n  opacity: 0;\n}\n\n.emo-psy-tear {\n  position: absolute;\n  top: 38px;\n  width: 5px;\n  height: 8px;\n  background: #96d4f2;\n  border-radius: 0;\n  box-shadow: 2px 2px 0 #4f85a6;\n  opacity: 0;\n}\n\n.emo-psy-tear-l { left: 13px; }\n.emo-psy-tear-r { right: 13px; }\n\n.emo-psy-blush {\n  position: absolute;\n  top: 39px;\n  width: 10px;\n  height: 5px;\n  background: #eb98a5;\n  opacity: 0;\n  border-radius: 0;\n  filter: none;\n  box-shadow: 2px 1px 0 rgba(0,0,0,.35);\n}\n\n.emo-psy-blush-l { left: 3px; }\n.emo-psy-blush-r { right: 3px; }\n\n/* 04. 内容与名称行布局 */\n.emo-psy-content {\n  display: inline-flex;\n  flex-direction: column;\n  align-items: flex-start;\n  min-width: 0;\n  max-width: 100%;\n}\n\n.emo-psy-name-row {\n  display: inline-flex;\n  align-items: stretch;\n  gap: 7px;\n  max-width: 100%;\n  margin-bottom: 5px;\n}\n\n/* 05. 人物名称标签（暗底高亮边框，区分心理状态） */\n.emo-psy-name-plate {\n  position: relative;\n  display: inline-flex;\n  align-items: center;\n  min-height: 29px;\n  padding: 0 8px;\n  background: color-mix(in srgb, var(--theme-accent) 24%, #1e2120);\n  border: 2px solid color-mix(in srgb, var(--theme-accent) 78%, #1a1c1b);\n  border-radius: 0;\n  color: color-mix(in srgb, var(--theme-accent) 45%, #ffffff) !important;\n  -webkit-text-stroke: 0;\n  font-family: \"FusionPixelZH\", \"FusionPixelJP\", monospace;\n  font-size: 16px;\n  font-weight: 400;\n  letter-spacing: 1px;\n  line-height: 1;\n  text-shadow: none !important;\n  box-shadow:\n    2px 2px 0 #121413,\n    inset 1px 1px 0 rgba(255,255,255,.08);\n}\n\n.emo-psy-name-plate::before,\n.emo-psy-name-plate::after {\n  content: \"◇\";\n  font-size: 10px;\n  color: var(--theme-accent);\n  -webkit-text-stroke: 0;\n  text-shadow: none !important;\n}\n\n.emo-psy-name-plate::before { margin-right: 6px; }\n.emo-psy-name-plate::after { margin-left: 6px; }\n\n/* 06. 好感度容器与进度条 */\n.emo-psy-favor-plate {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  min-height: 29px;\n  padding: 0 9px;\n  background: #242726;\n  border: 2px solid #495450;\n  border-radius: 0;\n  box-shadow: 2px 2px 0 #121413;\n  white-space: nowrap;\n}\n\n.emo-psy-favor-plate[data-favor=\"0\"] { display: none; }\n\n.emo-psy-favor-bar {\n  position: relative;\n  display: inline-block;\n  width: 53px;\n  height: 8px;\n  overflow: hidden;\n  background: #171918;\n  border: 1px solid #495450;\n  border-radius: 0;\n}\n\n.emo-psy-favor-fill {\n  display: block;\n  height: 100%;\n  border-radius: 0;\n  background: repeating-linear-gradient(\n    90deg,\n    var(--theme-accent) 0px,\n    var(--theme-accent) 4px,\n    color-mix(in srgb, var(--theme-accent) 68%, #171918) 4px,\n    color-mix(in srgb, var(--theme-accent) 68%, #171918) 6px\n  );\n}\n\n.emo-psy-favor-plate[data-favor^=\"-\"] .emo-psy-favor-bar {\n  display: flex;\n  flex-direction: row-reverse;\n}\n\n.emo-psy-favor-plate[data-favor^=\"-\"] .emo-psy-favor-fill {\n  background: repeating-linear-gradient(\n    90deg,\n    #df8b83 0px,\n    #df8b83 4px,\n    #a85652 4px,\n    #a85652 6px\n  );\n}\n\n/* 07. 暗色对话窗口与四角装饰 */\n.emo-psy-text {\n  position: relative;\n  display: inline-block;\n  min-width: 70px;\n  max-width: 100%;\n  padding: 12px 18px 13px;\n  background: #222524;\n  border: 2px solid color-mix(in srgb, var(--theme-accent) 75%, #1a1c1b);\n  border-radius: 0;\n  color: #e2e4dc;\n  line-height: 1.65;\n  box-shadow:\n    2px 2px 0 #121413,\n    inset 0 0 0 2px #2f3432;\n}\n\n.emo-psy-text::before {\n  content: \"\";\n  position: absolute;\n  inset: 4px;\n  border: 1px solid rgba(255,255,255,.07);\n  border-radius: 0;\n  pointer-events: none;\n}\n\n.emo-psy-text::after {\n  content: \"\";\n  position: absolute;\n  left: 24px;\n  right: 24px;\n  top: 0;\n  height: 2px;\n  background: color-mix(in srgb, var(--theme-accent) 80%, #1a1c1b);\n}\n\n.emo-psy-corner {\n  position: absolute;\n  width: 7px;\n  height: 7px;\n  z-index: 2;\n  pointer-events: none;\n}\n\n.emo-psy-corner-tl { left: 3px; top: 3px; border-left: 2px solid var(--theme-accent); border-top: 2px solid var(--theme-accent); }\n.emo-psy-corner-tr { right: 3px; top: 3px; border-right: 2px solid var(--theme-accent); border-top: 2px solid var(--theme-accent); }\n.emo-psy-corner-bl { left: 3px; bottom: 3px; border-left: 2px solid color-mix(in srgb, var(--theme-accent) 50%, #3a403e); border-bottom: 2px solid color-mix(in srgb, var(--theme-accent) 50%, #3a403e); }\n.emo-psy-corner-br { right: 3px; bottom: 3px; border-right: 2px solid color-mix(in srgb, var(--theme-accent) 50%, #3a403e); border-bottom: 2px solid color-mix(in srgb, var(--theme-accent) 50%, #3a403e); }\n\n/* 08. 原文与翻译 */\n.emo-psy-cn {\n  position: relative;\n  z-index: 3;\n  font-family: \"FusionPixelJP\", \"FusionPixelZH\", monospace;\n  color: #e2e4dc;\n  font-size: 16px;\n  font-weight: 400;\n  letter-spacing: 0;\n  line-height: 1.65;\n  text-indent: 1em;\n  text-shadow: none;\n}\n\n.emo-psy-trans {\n  font-family: \"FusionPixelZH\", \"FusionPixelJP\", monospace;\n  margin-top: 5px;\n  padding-top: 5px;\n  border-top: 1px dashed #424a47;\n  font-size: 14px;\n  font-weight: 400;\n  letter-spacing: 0;\n  line-height: 1.6;\n  text-indent: 1em;\n  opacity: 1;\n  color: #94a39c;\n}\n\n/* 09. 七种情绪配色（适配深色背景的高明度版） */\n.emo-psy-dialogue[data-mood=\"高兴\"] { --mood: 224,188,104; }\n.emo-psy-dialogue[data-mood=\"不高兴\"] { --mood: 214,126,118; }\n.emo-psy-dialogue[data-mood=\"悲伤\"] { --mood: 136,174,214; }\n.emo-psy-dialogue[data-mood=\"惊讶\"] { --mood: 184,198,196; }\n.emo-psy-dialogue[data-mood=\"害羞\"] { --mood: 228,158,170; }\n.emo-psy-dialogue[data-mood=\"无语\"] { --mood: 182,168,208; }\n.emo-psy-dialogue[data-mood=\"平静\"] { --mood: 138,184,166; }\n\n/* 10. 情绪表情变化 */\n.emo-psy-dialogue[data-mood=\"高兴\"] .emo-psy-eye {\n  top: 27px;\n  width: 12px;\n  height: 5px;\n  background: transparent;\n  border: 0;\n  border-bottom: 3px solid rgb(var(--mood));\n  box-shadow: none;\n}\n.emo-psy-dialogue[data-mood=\"高兴\"] .emo-psy-eye::after { display: none; }\n.emo-psy-dialogue[data-mood=\"高兴\"] .emo-psy-mouth {\n  top: 43px;\n  width: 15px;\n  height: 9px;\n  border-bottom: 3px solid rgb(var(--mood));\n  box-shadow:\n    -3px -2px 0 -1px rgb(var(--mood)),\n    3px -2px 0 -1px rgb(var(--mood));\n}\n.emo-psy-dialogue[data-mood=\"高兴\"] .emo-psy-blush { opacity: .75; }\n\n.emo-psy-dialogue[data-mood=\"不高兴\"] .emo-psy-eye {\n  top: 26px;\n  width: 10px;\n  height: 8px;\n  background: rgb(var(--mood));\n  box-shadow: none;\n}\n.emo-psy-dialogue[data-mood=\"不高兴\"] .emo-psy-eye::before {\n  content: \"\";\n  position: absolute;\n  top: -3px;\n  left: -1px;\n  width: 12px;\n  height: 2px;\n  background: rgb(var(--mood));\n}\n.emo-psy-dialogue[data-mood=\"不高兴\"] .emo-psy-mouth {\n  top: 50px;\n  width: 10px;\n  height: 5px;\n  border: 0;\n  border-top: 2px solid rgb(var(--mood));\n}\n.emo-psy-dialogue[data-mood=\"不高兴\"] .emo-psy-blush { opacity: .4; }\n\n.emo-psy-dialogue[data-mood=\"悲伤\"] .emo-psy-eye {\n  top: 22px;\n  width: 11px;\n  height: 14px;\n  background: rgb(var(--mood));\n  box-shadow: 2px 2px 0 rgba(0,0,0,.4);\n}\n.emo-psy-dialogue[data-mood=\"悲伤\"] .emo-psy-eye::after {\n  width: 4px;\n  height: 4px;\n  background: #fff;\n}\n.emo-psy-dialogue[data-mood=\"悲伤\"] .emo-psy-mouth {\n  top: 49px;\n  width: 11px;\n  height: 6px;\n  border: 0;\n  border-top: 2px solid rgb(var(--mood));\n}\n.emo-psy-dialogue[data-mood=\"悲伤\"] .emo-psy-tear { opacity: 1; top: 39px; }\n\n.emo-psy-dialogue[data-mood=\"惊讶\"] .emo-psy-eye {\n  top: 20px;\n  width: 13px;\n  height: 15px;\n  background: rgb(var(--mood));\n  box-shadow: 2px 2px 0 rgba(0,0,0,.4);\n}\n.emo-psy-dialogue[data-mood=\"惊讶\"] .emo-psy-eye::after {\n  width: 4px;\n  height: 4px;\n}\n.emo-psy-dialogue[data-mood=\"惊讶\"] .emo-psy-mouth {\n  top: 44px;\n  width: 9px;\n  height: 11px;\n  border: 2px solid rgb(var(--mood));\n  background: transparent;\n}\n.emo-psy-dialogue[data-mood=\"惊讶\"] .emo-psy-sweat { opacity: 1; }\n\n.emo-psy-dialogue[data-mood=\"害羞\"] .emo-psy-eye {\n  top: 25px;\n  width: 9px;\n  height: 9px;\n  background: rgb(var(--mood));\n  box-shadow: none;\n}\n.emo-psy-dialogue[data-mood=\"害羞\"] .emo-psy-eye::after { display: none; }\n.emo-psy-dialogue[data-mood=\"害羞\"] .emo-psy-mouth {\n  top: 47px;\n  width: 9px;\n  height: 6px;\n  border: 0;\n  border-bottom: 2px solid rgb(var(--mood));\n}\n.emo-psy-dialogue[data-mood=\"害羞\"] .emo-psy-blush {\n  opacity: 1;\n  width: 11px;\n  height: 6px;\n}\n\n.emo-psy-dialogue[data-mood=\"无语\"] .emo-psy-eye {\n  top: 28px;\n  width: 12px;\n  height: 5px;\n  background: rgb(var(--mood));\n  box-shadow: none;\n}\n.emo-psy-dialogue[data-mood=\"无语\"] .emo-psy-eye::after { display: none; }\n.emo-psy-dialogue[data-mood=\"无语\"] .emo-psy-mouth {\n  top: 48px;\n  width: 13px;\n  height: 0;\n  border: 0;\n  border-bottom: 2px solid rgb(var(--mood));\n}\n\n.emo-psy-dialogue[data-mood=\"平静\"] .emo-psy-eye {\n  top: 25px;\n  width: 8px;\n  height: 9px;\n  background: rgb(var(--mood));\n  box-shadow: 2px 2px 0 rgba(0,0,0,.4);\n}\n.emo-psy-dialogue[data-mood=\"平静\"] .emo-psy-mouth {\n  top: 46px;\n  width: 13px;\n  height: 7px;\n  border: 0;\n  border-bottom: 2px solid rgb(var(--mood));\n}\n\n/* 11. 手机端布局重构 */\n@media screen and (max-width: 520px) {\n  .emo-psy-dialogue {\n    display: grid !important;\n    grid-template-columns: 64px minmax(0, 1fr);\n    grid-template-areas:\n      \"avatar name\"\n      \"text text\";\n    width: 100% !important;\n    max-width: 100% !important;\n    min-width: 0;\n    gap: 9px 10px;\n    align-items: center;\n  }\n\n  .emo-psy-avatar-side {\n    grid-area: avatar;\n    width: 64px !important;\n    min-width: 64px !important;\n    height: 64px !important;\n  }\n\n  .emo-psy-avatar-img {\n    position: relative !important;\n    overflow: hidden;\n    width: 64px !important;\n    height: 64px !important;\n  }\n\n  .emo-psy-face {\n    position: absolute !important;\n    left: 50% !important;\n    top: 50% !important;\n    width: 78px !important;\n    height: 78px !important;\n    margin: 0 !important;\n    transform: translate(-50%, -50%) scale(.72) !important;\n    transform-origin: center center !important;\n    z-index: 3;\n  }\n\n  .emo-psy-content {\n    display: contents !important;\n  }\n\n  .emo-psy-name-row {\n    grid-area: name;\n    display: flex;\n    flex-wrap: wrap;\n    align-items: center;\n    min-width: 0;\n    max-width: 100%;\n    gap: 6px;\n    margin: 0 !important;\n  }\n\n  .emo-psy-name-plate {\n    min-height: 27px;\n    max-width: 100%;\n    padding: 0 6px;\n    font-size: 14px;\n  }\n\n  .emo-psy-favor-plate {\n    min-height: 27px;\n    padding: 0 6px;\n  }\n\n  .emo-psy-favor-bar {\n    width: 38px;\n  }\n\n  .emo-psy-text {\n    grid-area: text;\n    display: block !important;\n    width: 100% !important;\n    min-width: 0 !important;\n    max-width: 100% !important;\n    padding: 12px 14px 13px;\n    overflow-wrap: break-word;\n    word-break: normal;\n  }\n\n  .emo-psy-cn {\n    width: 100%;\n    max-width: 100%;\n    font-size: 15px;\n    line-height: 1.7;\n    overflow-wrap: anywhere;\n    word-break: normal;\n  }\n\n  .emo-psy-trans {\n    width: 100%;\n    max-width: 100%;\n    font-size: 13px;\n    line-height: 1.65;\n  }\n}\n\n@media screen and (max-width: 360px) {\n  .emo-psy-dialogue {\n    grid-template-columns: 56px minmax(0, 1fr);\n    gap: 8px;\n  }\n\n  .emo-psy-avatar-side,\n  .emo-psy-avatar-img {\n    width: 56px !important;\n    min-width: 56px !important;\n    height: 56px !important;\n  }\n\n  .emo-psy-face {\n    transform: translate(-50%, -50%) scale(.64) !important;\n  }\n\n  .emo-psy-text {\n    padding: 10px 11px;\n  }\n}\n</style>",
  },
  dlg: {
    find: "/([^【】「」『』“”：\\r\\n]+?)[ \\t]*【([^】\\r\\n]+)】[ \\t]*（(-?\\d+(?:\\.\\d+)?)）[ \\t]*：[ \\t]*[“「『]((?<=“)[^”\\r\\n]+(?=”)|(?<=「)[^」\\r\\n]+(?=」)|(?<=『)[^』\\r\\n]+(?=』))[”」』]/g",
    replace: "<div class=\"emo-dlg-dialogue\" data-char=\"$1\" data-mood=\"$2\">\n  <div class=\"emo-dlg-avatar-side\">\n    <div class=\"emo-dlg-avatar-img\">\n      <div class=\"emo-dlg-avatar-photo\"></div>\n      <div class=\"emo-dlg-face\">\n        <div class=\"emo-dlg-eye emo-dlg-eye-l\"></div>\n        <div class=\"emo-dlg-eye emo-dlg-eye-r\"></div>\n        <div class=\"emo-dlg-mouth\"></div>\n        <div class=\"emo-dlg-sweat\"></div>\n        <div class=\"emo-dlg-tear emo-dlg-tear-l\"></div>\n        <div class=\"emo-dlg-tear emo-dlg-tear-r\"></div>\n        <div class=\"emo-dlg-blush emo-dlg-blush-l\"></div>\n        <div class=\"emo-dlg-blush emo-dlg-blush-r\"></div>\n      </div>\n    </div>\n  </div>\n\n  <div class=\"emo-dlg-content\">\n    <div class=\"emo-dlg-name-row\">\n      <div class=\"emo-dlg-name-plate\">$1</div>\n      <div class=\"emo-dlg-favor-plate\" data-favor=\"$3\">\n        <span class=\"emo-dlg-favor-bar\">\n          <span class=\"emo-dlg-favor-fill\" style=\"width:calc(max($3, -1 * $3) * 1%);\"></span>\n        </span>\n      </div>\n    </div>\n\n    <div class=\"emo-dlg-text\">\n      <span class=\"emo-dlg-corner emo-dlg-corner-tl\"></span>\n      <span class=\"emo-dlg-corner emo-dlg-corner-tr\"></span>\n      <span class=\"emo-dlg-corner emo-dlg-corner-bl\"></span>\n      <span class=\"emo-dlg-corner emo-dlg-corner-br\"></span>\n\n      <div class=\"emo-dlg-cn\">$4</div>\n    </div>\n  </div>\n</div>\n\n<style>\n@font-face {\n  font-family: \"FusionPixelJP\";\n  src: url(\"https://fontpixel.com/downloads/fusion-pixel-monospaced-ja-12px-square.woff2\") format(\"woff2\");\n  font-style: normal;\n  font-weight: 400;\n  font-display: swap;\n}\n\n@font-face {\n  font-family: \"FusionPixelZH\";\n  src: url(\"https://fontpixel.com/downloads/fusion-pixel-monospaced-zh-Hans-12px-square.woff2\") format(\"woff2\");\n  font-style: normal;\n  font-weight: 400;\n  font-display: swap;\n}\n\n/* 01. 全局设置（暗黑心理独白版） */\n.emo-dlg-dialogue {\n  --mood: 167,138,87;\n  --theme-accent: var(--SmartThemeQuoteColor, #405b49);\n  display: flex;\n  align-items: flex-start;\n  gap: 13px;\n  width: fit-content;\n  max-width: 100%;\n  margin: 10px 0;\n  clear: both;\n  font-family: \"FusionPixelJP\", \"FusionPixelZH\", monospace;\n  font-size: 16px;\n  font-weight: 400;\n  font-synthesis: none;\n  color: #40392d;\n}\n\n.emo-dlg-dialogue * {\n  box-sizing: border-box;\n  font-synthesis: none;\n}\n\n/* 02. 头像区域（暗色底板） */\n.emo-dlg-avatar-side {\n  flex: 0 0 104px;\n  width: 104px;\n  min-width: 104px;\n  height: 104px;\n}\n\n.emo-dlg-avatar-img {\n  position: relative;\n  width: 104px;\n  height: 104px;\n  overflow: hidden;\n  background: #efe6d2;\n  border: 3px solid color-mix(in srgb, var(--theme-accent) 78%, #8f805c);\n  border-radius: 0;\n  box-shadow:\n    2px 2px 0 #b7a37c,\n    inset 0 0 0 2px #fbf6e9;\n}\n\n.emo-dlg-avatar-photo {\n  position: absolute;\n  inset: 0;\n  z-index: 2;\n  display: none;\n  background-size: cover;\n  background-position: center top;\n  background-repeat: no-repeat;\n  border-radius: 0;\n}\n\n/* 03. 可爱像素表情基础结构（适配深色背景） */\n.emo-dlg-face {\n  position: relative;\n  width: 78px;\n  height: 78px;\n  margin: 13px auto 0;\n  z-index: 3;\n  transform: translateY(1px);\n}\n\n.emo-dlg-eye {\n  position: absolute;\n  top: 24px;\n  width: 9px;\n  height: 10px;\n  background: rgb(var(--mood));\n  border: 0;\n  border-radius: 0;\n  box-shadow: 2px 2px 0 rgba(80,65,40,.28);\n}\n\n.emo-dlg-eye::after {\n  content: \"\";\n  position: absolute;\n  top: 1px;\n  left: 1px;\n  width: 3px;\n  height: 3px;\n  background: #ffffff;\n  display: block;\n}\n\n.emo-dlg-eye-l { left: 12px; }\n.emo-dlg-eye-r { right: 12px; }\n\n.emo-dlg-mouth {\n  position: absolute;\n  left: 50%;\n  top: 47px;\n  width: 11px;\n  height: 7px;\n  transform: translateX(-50%);\n  border: 0;\n  border-bottom: 2px solid rgb(var(--mood));\n  border-radius: 0;\n  background: transparent;\n  box-shadow: none;\n}\n\n.emo-dlg-sweat {\n  position: absolute;\n  top: 8px;\n  right: 8px;\n  width: 5px;\n  height: 8px;\n  background: #6fa8cc;\n  border-radius: 0;\n  transform: rotate(15deg);\n  box-shadow: 2px 2px 0 #3f6f8c;\n  opacity: 0;\n}\n\n.emo-dlg-tear {\n  position: absolute;\n  top: 38px;\n  width: 5px;\n  height: 8px;\n  background: #6fa8cc;\n  border-radius: 0;\n  box-shadow: 2px 2px 0 #3f6f8c;\n  opacity: 0;\n}\n\n.emo-dlg-tear-l { left: 13px; }\n.emo-dlg-tear-r { right: 13px; }\n\n.emo-dlg-blush {\n  position: absolute;\n  top: 39px;\n  width: 10px;\n  height: 5px;\n  background: #d98c98;\n  opacity: 0;\n  border-radius: 0;\n  filter: none;\n  box-shadow: 2px 1px 0 rgba(80,65,40,.22);\n}\n\n.emo-dlg-blush-l { left: 3px; }\n.emo-dlg-blush-r { right: 3px; }\n\n/* 04. 内容与名称行布局 */\n.emo-dlg-content {\n  display: inline-flex;\n  flex-direction: column;\n  align-items: flex-start;\n  min-width: 0;\n  max-width: 100%;\n}\n\n.emo-dlg-name-row {\n  display: inline-flex;\n  align-items: stretch;\n  gap: 7px;\n  max-width: 100%;\n  margin-bottom: 5px;\n}\n\n/* 05. 人物名称标签（暗底高亮边框，区分心理状态） */\n.emo-dlg-name-plate {\n  position: relative;\n  display: inline-flex;\n  align-items: center;\n  min-height: 29px;\n  padding: 0 8px;\n  background: color-mix(in srgb, var(--theme-accent) 24%, #e4d8be);\n  border: 2px solid color-mix(in srgb, var(--theme-accent) 78%, #8f805c);\n  border-radius: 0;\n  color: color-mix(in srgb, var(--theme-accent) 45%, #ffffff) !important;\n  -webkit-text-stroke: 0;\n  font-family: \"FusionPixelZH\", \"FusionPixelJP\", monospace;\n  font-size: 16px;\n  font-weight: 400;\n  letter-spacing: 1px;\n  line-height: 1;\n  text-shadow: none !important;\n  box-shadow:\n    2px 2px 0 #b7a37c,\n    inset 1px 1px 0 rgba(255,255,255,.5);\n}\n\n.emo-dlg-name-plate::before,\n.emo-dlg-name-plate::after {\n  content: \"◇\";\n  font-size: 10px;\n  color: var(--theme-accent);\n  -webkit-text-stroke: 0;\n  text-shadow: none !important;\n}\n\n.emo-dlg-name-plate::before { margin-right: 6px; }\n.emo-dlg-name-plate::after { margin-left: 6px; }\n\n/* 06. 好感度容器与进度条 */\n.emo-dlg-favor-plate {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  min-height: 29px;\n  padding: 0 9px;\n  background: #efe6d2;\n  border: 2px solid #b9a47a;\n  border-radius: 0;\n  box-shadow: 2px 2px 0 #b7a37c;\n  white-space: nowrap;\n}\n\n.emo-dlg-favor-plate[data-favor=\"0\"] { display: none; }\n\n.emo-dlg-favor-bar {\n  position: relative;\n  display: inline-block;\n  width: 53px;\n  height: 8px;\n  overflow: hidden;\n  background: #d8ceb8;\n  border: 1px solid #b9a47a;\n  border-radius: 0;\n}\n\n.emo-dlg-favor-fill {\n  display: block;\n  height: 100%;\n  border-radius: 0;\n  background: repeating-linear-gradient(\n    90deg,\n    var(--theme-accent) 0px,\n    var(--theme-accent) 4px,\n    color-mix(in srgb, var(--theme-accent) 68%, #d8ceb8) 4px,\n    color-mix(in srgb, var(--theme-accent) 68%, #d8ceb8) 6px\n  );\n}\n\n.emo-dlg-favor-plate[data-favor^=\"-\"] .emo-dlg-favor-bar {\n  display: flex;\n  flex-direction: row-reverse;\n}\n\n.emo-dlg-favor-plate[data-favor^=\"-\"] .emo-dlg-favor-fill {\n  background: repeating-linear-gradient(\n    90deg,\n    #df8b83 0px,\n    #df8b83 4px,\n    #a85652 4px,\n    #a85652 6px\n  );\n}\n\n/* 07. 暗色对话窗口与四角装饰 */\n.emo-dlg-text {\n  position: relative;\n  display: inline-block;\n  min-width: 70px;\n  max-width: 100%;\n  padding: 12px 18px 13px;\n  background: #f7f0e0;\n  border: 2px solid color-mix(in srgb, var(--theme-accent) 75%, #8f805c);\n  border-radius: 0;\n  color: #40392d;\n  line-height: 1.65;\n  box-shadow:\n    2px 2px 0 #b7a37c,\n    inset 0 0 0 2px #ece2cc;\n}\n\n.emo-dlg-text::before {\n  content: \"\";\n  position: absolute;\n  inset: 4px;\n  border: 1px solid rgba(120,92,55,.16);\n  border-radius: 0;\n  pointer-events: none;\n}\n\n.emo-dlg-text::after {\n  content: \"\";\n  position: absolute;\n  left: 24px;\n  right: 24px;\n  top: 0;\n  height: 2px;\n  background: color-mix(in srgb, var(--theme-accent) 80%, #8f805c);\n}\n\n.emo-dlg-corner {\n  position: absolute;\n  width: 7px;\n  height: 7px;\n  z-index: 2;\n  pointer-events: none;\n}\n\n.emo-dlg-corner-tl { left: 3px; top: 3px; border-left: 2px solid var(--theme-accent); border-top: 2px solid var(--theme-accent); }\n.emo-dlg-corner-tr { right: 3px; top: 3px; border-right: 2px solid var(--theme-accent); border-top: 2px solid var(--theme-accent); }\n.emo-dlg-corner-bl { left: 3px; bottom: 3px; border-left: 2px solid color-mix(in srgb, var(--theme-accent) 50%, #b9a47a); border-bottom: 2px solid color-mix(in srgb, var(--theme-accent) 50%, #b9a47a); }\n.emo-dlg-corner-br { right: 3px; bottom: 3px; border-right: 2px solid color-mix(in srgb, var(--theme-accent) 50%, #b9a47a); border-bottom: 2px solid color-mix(in srgb, var(--theme-accent) 50%, #b9a47a); }\n\n/* 08. 原文与翻译 */\n.emo-dlg-cn {\n  position: relative;\n  z-index: 3;\n  font-family: \"FusionPixelJP\", \"FusionPixelZH\", monospace;\n  color: #40392d;\n  font-size: 16px;\n  font-weight: 400;\n  letter-spacing: 0;\n  line-height: 1.65;\n  text-indent: 1em;\n  text-shadow: none;\n}\n\n.emo-dlg-trans {\n  font-family: \"FusionPixelZH\", \"FusionPixelJP\", monospace;\n  margin-top: 5px;\n  padding-top: 5px;\n  border-top: 1px dashed #c9b78f;\n  font-size: 14px;\n  font-weight: 400;\n  letter-spacing: 0;\n  line-height: 1.6;\n  text-indent: 1em;\n  opacity: 1;\n  color: #7a6a52;\n}\n\n/* 09. 七种情绪配色（适配深色背景的高明度版） */\n.emo-dlg-dialogue[data-mood=\"高兴\"] { --mood: 176,138,60; }\n.emo-dlg-dialogue[data-mood=\"不高兴\"] { --mood: 132,78,73; }\n.emo-dlg-dialogue[data-mood=\"悲伤\"] { --mood: 84,110,140; }\n.emo-dlg-dialogue[data-mood=\"惊讶\"] { --mood: 122,124,104; }\n.emo-dlg-dialogue[data-mood=\"害羞\"] { --mood: 168,104,120; }\n.emo-dlg-dialogue[data-mood=\"无语\"] { --mood: 122,110,140; }\n.emo-dlg-dialogue[data-mood=\"平静\"] { --mood: 64,91,73; }\n\n/* 10. 情绪表情变化 */\n.emo-dlg-dialogue[data-mood=\"高兴\"] .emo-dlg-eye {\n  top: 27px;\n  width: 12px;\n  height: 5px;\n  background: transparent;\n  border: 0;\n  border-bottom: 3px solid rgb(var(--mood));\n  box-shadow: none;\n}\n.emo-dlg-dialogue[data-mood=\"高兴\"] .emo-dlg-eye::after { display: none; }\n.emo-dlg-dialogue[data-mood=\"高兴\"] .emo-dlg-mouth {\n  top: 43px;\n  width: 15px;\n  height: 9px;\n  border-bottom: 3px solid rgb(var(--mood));\n  box-shadow:\n    -3px -2px 0 -1px rgb(var(--mood)),\n    3px -2px 0 -1px rgb(var(--mood));\n}\n.emo-dlg-dialogue[data-mood=\"高兴\"] .emo-dlg-blush { opacity: .75; }\n\n.emo-dlg-dialogue[data-mood=\"不高兴\"] .emo-dlg-eye {\n  top: 26px;\n  width: 10px;\n  height: 8px;\n  background: rgb(var(--mood));\n  box-shadow: none;\n}\n.emo-dlg-dialogue[data-mood=\"不高兴\"] .emo-dlg-eye::before {\n  content: \"\";\n  position: absolute;\n  top: -3px;\n  left: -1px;\n  width: 12px;\n  height: 2px;\n  background: rgb(var(--mood));\n}\n.emo-dlg-dialogue[data-mood=\"不高兴\"] .emo-dlg-mouth {\n  top: 50px;\n  width: 10px;\n  height: 5px;\n  border: 0;\n  border-top: 2px solid rgb(var(--mood));\n}\n.emo-dlg-dialogue[data-mood=\"不高兴\"] .emo-dlg-blush { opacity: .4; }\n\n.emo-dlg-dialogue[data-mood=\"悲伤\"] .emo-dlg-eye {\n  top: 22px;\n  width: 11px;\n  height: 14px;\n  background: rgb(var(--mood));\n  box-shadow: 2px 2px 0 rgba(80,65,40,.25);\n}\n.emo-dlg-dialogue[data-mood=\"悲伤\"] .emo-dlg-eye::after {\n  width: 4px;\n  height: 4px;\n  background: #fff;\n}\n.emo-dlg-dialogue[data-mood=\"悲伤\"] .emo-dlg-mouth {\n  top: 49px;\n  width: 11px;\n  height: 6px;\n  border: 0;\n  border-top: 2px solid rgb(var(--mood));\n}\n.emo-dlg-dialogue[data-mood=\"悲伤\"] .emo-dlg-tear { opacity: 1; top: 39px; }\n\n.emo-dlg-dialogue[data-mood=\"惊讶\"] .emo-dlg-eye {\n  top: 20px;\n  width: 13px;\n  height: 15px;\n  background: rgb(var(--mood));\n  box-shadow: 2px 2px 0 rgba(80,65,40,.25);\n}\n.emo-dlg-dialogue[data-mood=\"惊讶\"] .emo-dlg-eye::after {\n  width: 4px;\n  height: 4px;\n}\n.emo-dlg-dialogue[data-mood=\"惊讶\"] .emo-dlg-mouth {\n  top: 44px;\n  width: 9px;\n  height: 11px;\n  border: 2px solid rgb(var(--mood));\n  background: transparent;\n}\n.emo-dlg-dialogue[data-mood=\"惊讶\"] .emo-dlg-sweat { opacity: 1; }\n\n.emo-dlg-dialogue[data-mood=\"害羞\"] .emo-dlg-eye {\n  top: 25px;\n  width: 9px;\n  height: 9px;\n  background: rgb(var(--mood));\n  box-shadow: none;\n}\n.emo-dlg-dialogue[data-mood=\"害羞\"] .emo-dlg-eye::after { display: none; }\n.emo-dlg-dialogue[data-mood=\"害羞\"] .emo-dlg-mouth {\n  top: 47px;\n  width: 9px;\n  height: 6px;\n  border: 0;\n  border-bottom: 2px solid rgb(var(--mood));\n}\n.emo-dlg-dialogue[data-mood=\"害羞\"] .emo-dlg-blush {\n  opacity: 1;\n  width: 11px;\n  height: 6px;\n}\n\n.emo-dlg-dialogue[data-mood=\"无语\"] .emo-dlg-eye {\n  top: 28px;\n  width: 12px;\n  height: 5px;\n  background: rgb(var(--mood));\n  box-shadow: none;\n}\n.emo-dlg-dialogue[data-mood=\"无语\"] .emo-dlg-eye::after { display: none; }\n.emo-dlg-dialogue[data-mood=\"无语\"] .emo-dlg-mouth {\n  top: 48px;\n  width: 13px;\n  height: 0;\n  border: 0;\n  border-bottom: 2px solid rgb(var(--mood));\n}\n\n.emo-dlg-dialogue[data-mood=\"平静\"] .emo-dlg-eye {\n  top: 25px;\n  width: 8px;\n  height: 9px;\n  background: rgb(var(--mood));\n  box-shadow: 2px 2px 0 rgba(80,65,40,.25);\n}\n.emo-dlg-dialogue[data-mood=\"平静\"] .emo-dlg-mouth {\n  top: 46px;\n  width: 13px;\n  height: 7px;\n  border: 0;\n  border-bottom: 2px solid rgb(var(--mood));\n}\n\n/* 11. 手机端布局重构 */\n@media screen and (max-width: 520px) {\n  .emo-dlg-dialogue {\n    display: grid !important;\n    grid-template-columns: 64px minmax(0, 1fr);\n    grid-template-areas:\n      \"avatar name\"\n      \"text text\";\n    width: 100% !important;\n    max-width: 100% !important;\n    min-width: 0;\n    gap: 9px 10px;\n    align-items: center;\n  }\n\n  .emo-dlg-avatar-side {\n    grid-area: avatar;\n    width: 64px !important;\n    min-width: 64px !important;\n    height: 64px !important;\n  }\n\n  .emo-dlg-avatar-img {\n    position: relative !important;\n    overflow: hidden;\n    width: 64px !important;\n    height: 64px !important;\n  }\n\n  .emo-dlg-face {\n    position: absolute !important;\n    left: 50% !important;\n    top: 50% !important;\n    width: 78px !important;\n    height: 78px !important;\n    margin: 0 !important;\n    transform: translate(-50%, -50%) scale(.72) !important;\n    transform-origin: center center !important;\n    z-index: 3;\n  }\n\n  .emo-dlg-content {\n    display: contents !important;\n  }\n\n  .emo-dlg-name-row {\n    grid-area: name;\n    display: flex;\n    flex-wrap: wrap;\n    align-items: center;\n    min-width: 0;\n    max-width: 100%;\n    gap: 6px;\n    margin: 0 !important;\n  }\n\n  .emo-dlg-name-plate {\n    min-height: 27px;\n    max-width: 100%;\n    padding: 0 6px;\n    font-size: 14px;\n  }\n\n  .emo-dlg-favor-plate {\n    min-height: 27px;\n    padding: 0 6px;\n  }\n\n  .emo-dlg-favor-bar {\n    width: 38px;\n  }\n\n  .emo-dlg-text {\n    grid-area: text;\n    display: block !important;\n    width: 100% !important;\n    min-width: 0 !important;\n    max-width: 100% !important;\n    padding: 12px 14px 13px;\n    overflow-wrap: break-word;\n    word-break: normal;\n  }\n\n  .emo-dlg-cn {\n    width: 100%;\n    max-width: 100%;\n    font-size: 15px;\n    line-height: 1.7;\n    overflow-wrap: anywhere;\n    word-break: normal;\n  }\n\n  .emo-dlg-trans {\n    width: 100%;\n    max-width: 100%;\n    font-size: 13px;\n    line-height: 1.65;\n  }\n}\n\n@media screen and (max-width: 360px) {\n  .emo-dlg-dialogue {\n    grid-template-columns: 56px minmax(0, 1fr);\n    gap: 8px;\n  }\n\n  .emo-dlg-avatar-side,\n  .emo-dlg-avatar-img {\n    width: 56px !important;\n    min-width: 56px !important;\n    height: 56px !important;\n  }\n\n  .emo-dlg-face {\n    transform: translate(-50%, -50%) scale(.64) !important;\n  }\n\n  .emo-dlg-text {\n    padding: 10px 11px;\n  }\n}\n\n/* 12. 对白版覆盖：名牌沿用原版深绿底 + 浅色字，适配浅色羊皮纸像素风 */\n.emo-dlg-name-plate {\n  background: linear-gradient(90deg, #30483a, #50674f 55%, #354c3d);\n  border: 2px solid #8f805c;\n  color: #f1e7d2 !important;\n  box-shadow: 2px 2px 0 #8a7a58, inset 1px 1px 0 rgba(255,255,255,.12);\n}\n.emo-dlg-name-plate::before,\n.emo-dlg-name-plate::after {\n  color: #e2c58e;\n}\n</style>",
  },
};

/* 内置振假名（来源：振假名） */
const RUBY_DEF = {
  find: "/([\\u4e00-\\u9fff々〆ヵヶ]+)\\[([ぁ-ゖァ-ヺー]+)\\]/g",
  replace: "<ruby>$1<rt>$2</rt></ruby>",
};

/* ================= 02-dialogue.js ================= */
/* ================= 补丁 1：对话框样式（内置样式包，接管原正则的 findRegex / replaceString） ================= */
const DLG_MARK = '/*ST-ELDRAN-PATCH-DIALOGUE*/';
const DLG_PIXEL_MARK = '/*ST-ELDRAN-PATCH-PIXEL*/';
const LS_DLG_BACKUP = 'st-eldran-patch:dialogue-backup:v3';
const LS_DLG_BACKUP_V2 = 'st-eldran-patch:dialogue-backup:v2';
const LS_DLG_BACKUP_V1 = 'st-eldran-patch:dialogue-backup:v1';
const DLG_DEFS = [
  { name: '对话框·心理', p: 'psy' },
  { name: '对话框·对白', p: 'dlg' },
];
const dlgState = { busy: false, pending: false };

function dlgFontSize() {
  const n = parseInt(String(settings.dialogueFont || '14'), 10);
  if (!isFinite(n)) return 14;
  return Math.max(11, Math.min(22, n));
}

function dlgSkinOf(p) {
  const v = p === 'psy' ? settings.psySkin : settings.dlgSkin;
  if (v === 'original') return 'original';
  if (v === 'pixel' && DLG_PIXEL_SKIN[p]) return 'pixel';
  return 'classic';
}

function dlgFindFor(p, skinId, bilingual) {
  if (p === 'psy') {
    if (skinId === 'pixel') return bilingual ? DLG_PIXEL_SKIN.psy.find : DLG_PIXEL_PSY_FIND_PLAIN;
    return bilingual ? DLG_PSY_FIND_BILINGUAL : DLG_ORIG_FIND.psy;
  }
  return bilingual ? DLG_DLG_FIND_BILINGUAL : DLG_ORIG_FIND.dlg;
}

/* ---- 内部功能：双语（$5 译文行，上方原文 + 中间虚线 + 下方译文） ---- */
const DLG_BILINGUAL_MARK = '/*ST-ELDRAN-PATCH-BILINGUAL*/';

function stripTransDiv(tpl, p) {
  const c = 'emo-' + p;
  const re = new RegExp('\\s*<div class="' + c + '-cn ' + c + '-trans">\\$5<\\/div>', 'g');
  return String(tpl || '').replace(re, '');
}

function addTransDiv(tpl, p) {
  const c = 'emo-' + p;
  let s = stripTransDiv(tpl, p);
  const re = new RegExp('(<div class="' + c + '-cn">\\$4<\\/div>)');
  if (!re.test(s)) return s;
  return s.replace(re, '$1\n      <div class="' + c + '-cn ' + c + '-trans">$5</div>');
}

function transCss(p) {
  const c = '.emo-' + p;
  if (p === 'psy') {
    return '\n' + DLG_BILINGUAL_MARK + '\n' +
      c + '-trans { margin-top: 6px; padding-top: 6px; border-top: 1px dashed rgba(160,138,95,.5); color: #a89e88; font-size: .92em; line-height: 1.6; }\n' +
      c + '-trans:empty { display: none; }\n';
  }
  return '\n' + DLG_BILINGUAL_MARK + '\n' +
    c + '-trans { margin-top: 6px; padding-top: 6px; border-top: 1px dashed #c9b78f; color: #7a6a52; font-size: .92em; line-height: 1.6; }\n' +
    c + '-trans:empty { display: none; }\n';
}

function applyBilingualToTemplate(tpl, p, on, isPixel) {
  let s = String(tpl || '');
  if (on) {
    s = addTransDiv(s, p);
    if (!isPixel) {
      const end = s.lastIndexOf('</style>');
      if (end >= 0) s = s.slice(0, end) + transCss(p) + s.slice(end);
    }
  } else {
    s = stripTransDiv(s, p);
  }
  return s;
}

function stripBilingualPatch(text, p) {
  let s = stripTransDiv(text, p);
  let i = s.indexOf(DLG_BILINGUAL_MARK);
  if (i >= 0) {
    if (i > 0 && s.charAt(i - 1) === '\n') i -= 1;
    const end = s.indexOf('</style>', i);
    if (end >= 0) s = s.slice(0, i) + s.slice(end);
    else s = s.slice(0, i);
  }
  return s;
}

function dlgOverrideCss(p, fs) {
  const c = '.emo-' + p;
  return '\n' + DLG_MARK + '\n' +
    '/* 补丁：头像与名牌同一行、表情居中、好感条靠右、文本框独占一行通栏加宽；字号由补丁设置控制 */\n' +
    c + '-dialogue { --st-ep-fs: ' + fs + 'px; display: grid; grid-template-columns: 68px minmax(0, 1fr); grid-template-areas: "avatar name" "text text"; align-items: center; column-gap: 12px; row-gap: 8px; width: 100%; max-width: 100%; font-size: var(--st-ep-fs); }\n' +
    c + '-content { display: contents; }\n' +
    c + '-avatar-side { grid-area: avatar; flex: none; width: 68px; min-width: 68px; height: 68px; align-self: center; }\n' +
    c + '-avatar-img { width: 68px; height: 68px; border-radius: 9px; }\n' +
    c + '-face { position: absolute; left: 50%; top: 50%; width: 78px; height: 78px; margin: 0; transform: translate(-50%, -50%) scale(.74); transform-origin: center center; }\n' +
    c + '-name-row { grid-area: name; display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 0; min-width: 0; max-width: 100%; }\n' +
    c + '-name-plate { min-height: 34px; padding: 0 12px; font-size: calc(var(--st-ep-fs) - 1px); }\n' +
    c + '-favor-plate { min-height: 34px; padding: 0 10px; margin-left: auto; }\n' +
    c + '-favor-bar { width: 72px; height: 8px; }\n' +
    c + '-text { grid-area: text; display: block; width: 100%; max-width: 100%; }\n' +
    c + '-cn { font-size: var(--st-ep-fs); }\n' +
    '@media (max-width: 520px) {\n' +
    '  ' + c + '-dialogue { grid-template-columns: 56px minmax(0, 1fr); column-gap: 10px; row-gap: 7px; }\n' +
    '  ' + c + '-avatar-side, ' + c + '-avatar-img { width: 56px; min-width: 56px; height: 56px; }\n' +
    '  ' + c + '-face { transform: translate(-50%, -50%) scale(.62); }\n' +
    '  ' + c + '-name-plate { min-height: 30px; padding: 0 9px; font-size: calc(var(--st-ep-fs) - 1px); letter-spacing: 1.5px; }\n' +
    '  ' + c + '-favor-plate { min-height: 30px; padding: 0 8px; }\n' +
    '  ' + c + '-favor-bar { width: 56px; height: 7px; }\n' +
    '  ' + c + '-text { padding: 10px 12px 11px; }\n' +
    '}\n';
}

function pixelSkinCss(p, fs) {
  const c = '.emo-' + p;
  const trans = Math.max(11, fs - 3);
  return '\n' + DLG_PIXEL_MARK + '\n' +
    '/* 补丁：像素样式配套（字号跟随设置、空附注隐藏、振假名 ruby 样式） */\n' +
    c + '-dialogue { font-size: ' + fs + 'px; }\n' +
    c + '-cn { font-size: ' + fs + 'px; }\n' +
    c + '-trans { font-size: ' + trans + 'px; }\n' +
    c + '-trans:empty { display: none; }\n' +
    c + '-text ruby { ruby-position: over; }\n' +
    c + '-text rt { font-size: .58em; line-height: 1.1; letter-spacing: 0; color: #9fb0a8; }\n';
}

/* 原卡自带的对话框 HTML 结构（v0.6.0/v0.6.1 曾误删掉 .emo-*-content 包裹层，这里用于兜底还原） */
function dlgOriginalMarkup(p) {
  const c = 'emo-' + p;
  return '<div class="' + c + '-dialogue" data-char="$1" data-mood="$2">\n' +
    '  <div class="' + c + '-avatar-side">\n' +
    '    <div class="' + c + '-avatar-img">\n' +
    '      <div class="' + c + '-avatar-photo"></div>\n' +
    '      <div class="' + c + '-face">\n' +
    '        <div class="' + c + '-eye ' + c + '-eye-l"></div>\n' +
    '        <div class="' + c + '-eye ' + c + '-eye-r"></div>\n' +
    '        <div class="' + c + '-mouth"></div>\n' +
    '        <div class="' + c + '-sweat"></div>\n' +
    '        <div class="' + c + '-tear ' + c + '-tear-l"></div>\n' +
    '        <div class="' + c + '-tear ' + c + '-tear-r"></div>\n' +
    '        <div class="' + c + '-blush ' + c + '-blush-l"></div>\n' +
    '        <div class="' + c + '-blush ' + c + '-blush-r"></div>\n' +
    '      </div>\n' +
    '    </div>\n' +
    '  </div>\n\n' +
    '  <div class="' + c + '-content">\n' +
    '    <div class="' + c + '-name-row">\n' +
    '      <div class="' + c + '-name-plate">$1</div>\n' +
    '      <div class="' + c + '-favor-plate" data-favor="$3">\n' +
    '        <span class="' + c + '-favor-bar">\n' +
    '          <span class="' + c + '-favor-fill" style="width:calc(max($3, -1 * $3) * 1%);"></span>\n' +
    '        </span>\n' +
    '      </div>\n' +
    '    </div>\n\n' +
    '    <div class="' + c + '-text">\n' +
    '      <span class="' + c + '-corner ' + c + '-corner-tl"></span>\n' +
    '      <span class="' + c + '-corner ' + c + '-corner-tr"></span>\n' +
    '      <span class="' + c + '-corner ' + c + '-corner-bl"></span>\n' +
    '      <span class="' + c + '-corner ' + c + '-corner-br"></span>\n\n' +
    '      <div class="' + c + '-cn">$4</div>\n' +
    '    </div>\n' +
    '  </div>\n' +
    '</div>\n\n\n';
}

/* 去掉之前追加的覆盖块，还原原始 replaceString */
function stripDlgOverride(text) {
  let s = String(text || '');
  let i = s.indexOf(DLG_MARK);
  if (i < 0) i = s.indexOf(DLG_PIXEL_MARK);
  if (i < 0) return s;
  if (i > 0 && s.charAt(i - 1) === '\n') i -= 1;
  const end = s.indexOf('</style>', i);
  if (end < 0) return s.slice(0, i);
  return s.slice(0, i) + s.slice(end);
}

function normalizeDlgOriginal(text, p) {
  let s = stripBilingualPatch(stripDlgOverride(text), p);
  const i = s.indexOf('<style>');
  if (i < 0) return s;
  const head = s.slice(0, i);
  if (head.indexOf('emo-' + p + '-content') < 0) {
    s = dlgOriginalMarkup(p) + s.slice(i);
  }
  return s;
}

function buildPatchedDlg(original, p) {
  const orig = normalizeDlgOriginal(original, p);
  const i = orig.indexOf('<style>');
  if (i < 0) return '';
  const endIdx = orig.lastIndexOf('</style>');
  if (endIdx < 0) return '';
  const override = dlgOverrideCss(p, dlgFontSize());
  return orig.slice(0, endIdx) + override + orig.slice(endIdx);
}

function buildPixelDlg(p) {
  const def = DLG_PIXEL_SKIN[p];
  if (!def || !def.replace) return '';
  const tpl = String(def.replace);
  const endIdx = tpl.lastIndexOf('</style>');
  if (endIdx < 0) return tpl;
  return tpl.slice(0, endIdx) + pixelSkinCss(p, dlgFontSize()) + tpl.slice(endIdx);
}

/* 内置样式对应的 findRegex（classic 用原卡备份） */
function dlgSkinFind(p, skinId, origFind) {
  if (skinId === 'pixel' && DLG_PIXEL_SKIN[p]) return DLG_PIXEL_SKIN[p].find;
  return origFind || DLG_ORIG_FIND[p];
}

/* ---- 原始正则备份（v3：同时保存 findRegex 与 replaceString） ---- */
function readDlgBackup() {
  try {
    const raw = hostWin.localStorage.getItem(LS_DLG_BACKUP);
    const o = raw ? JSON.parse(raw) : null;
    if (o && typeof o === 'object' && o.psy && typeof o.psy.replace === 'string') {
      const out = {};
      DLG_DEFS.forEach((d) => {
        const e = o[d.p] || {};
        out[d.p] = {
          find: typeof e.find === 'string' && e.find ? e.find : DLG_ORIG_FIND[d.p],
          replace: normalizeDlgOriginal(e.replace, d.p),
        };
      });
      return out;
    }
  } catch (e) {}
  for (const key of [LS_DLG_BACKUP_V2, LS_DLG_BACKUP_V1]) {
    try {
      const raw = hostWin.localStorage.getItem(key);
      const o = raw ? JSON.parse(raw) : null;
      if (o && typeof o === 'object' && typeof o.psy === 'string') {
        const out = {};
        DLG_DEFS.forEach((d) => {
          const rep = typeof o[d.p] === 'string' ? normalizeDlgOriginal(o[d.p], d.p) : DLG_CLASSIC_FALLBACK[d.p];
          out[d.p] = { find: DLG_ORIG_FIND[d.p], replace: rep };
        });
        return out;
      }
    } catch (e) {}
  }
  return null;
}

function writeDlgBackup(b) {
  try {
    if (b) hostWin.localStorage.setItem(LS_DLG_BACKUP, JSON.stringify(b));
    else hostWin.localStorage.removeItem(LS_DLG_BACKUP);
  } catch (e) {}
}

function isDlgPatchedText(text) {
  const s = String(text || '');
  return s.indexOf(DLG_MARK) >= 0 || s.indexOf(DLG_PIXEL_MARK) >= 0 || s.indexOf(DLG_BILINGUAL_MARK) >= 0;
}

let dlgRetry = 0;
async function applyDialogue() {
  try {
    if (typeof updateTavernRegexesWith !== 'function' || typeof getTavernRegexes !== 'function') {
      if (dlgRetry < 12) {
        dlgRetry += 1;
        later(() => applyDialogue(), 700);
      }
      return;
    }
    dlgRetry = 0;
    if (dlgState.busy) {
      dlgState.pending = true;
      return;
    }
    dlgState.busy = true;
    try {
      const list = getCharRegexes();
      let backup = readDlgBackup();
      if (!backup) backup = {};
      let backupDirty = false;
      const patch = {};
      let need = false;
      DLG_DEFS.forEach((d) => {
        const r = list.find((x) => x && x.script_name === d.name);
        if (!r) return;
        const curFind = String(r.find_regex || '');
        const curRep = String(r.replace_string || '');
        let entry = backup[d.p];
        if (!entry || typeof entry.replace !== 'string' || !entry.replace) {
          let origRep;
          if (isDlgPatchedText(curRep)) {
            // 当前已是补丁写入的样式且本地无备份：用内置原卡模板兜底
            origRep = DLG_CLASSIC_FALLBACK[d.p];
          } else {
            origRep = normalizeDlgOriginal(curRep, d.p) || DLG_CLASSIC_FALLBACK[d.p];
          }
          const origFind = (curFind && curFind !== (DLG_PIXEL_SKIN[d.p] && DLG_PIXEL_SKIN[d.p].find)) ? curFind : DLG_ORIG_FIND[d.p];
          entry = { find: origFind || DLG_ORIG_FIND[d.p], replace: origRep };
          backup[d.p] = entry;
          backupDirty = true;
        }
        if (settings.dialogue) {
          const skinId = dlgSkinOf(d.p);
          const bi = !!settings.bilingual;
          let builtRep = '';
          let builtFind = entry.find || DLG_ORIG_FIND[d.p];
          if (skinId === 'original') {
            builtRep = applyBilingualToTemplate(entry.replace, d.p, bi, false);
            builtFind = bi ? dlgFindFor(d.p, 'original', true) : (entry.find || DLG_ORIG_FIND[d.p]);
          } else if (skinId === 'pixel') {
            builtRep = applyBilingualToTemplate(buildPixelDlg(d.p), d.p, bi, true);
            builtFind = dlgFindFor(d.p, 'pixel', bi);
          } else {
            builtRep = applyBilingualToTemplate(buildPatchedDlg(entry.replace, d.p), d.p, bi, false);
            builtFind = dlgFindFor(d.p, 'classic', bi);
          }
          if (!builtRep) return;
          if (curRep !== builtRep || curFind !== builtFind) {
            patch[d.name] = { find_regex: builtFind, replace_string: builtRep };
            need = true;
          }
        } else {
          // 关闭补丁：还原原始 findRegex / replaceString
          const isPatched = isDlgPatchedText(curRep) || curFind !== entry.find || curRep !== entry.replace;
          if (isPatched) {
            patch[d.name] = { find_regex: entry.find || DLG_ORIG_FIND[d.p], replace_string: entry.replace };
            need = true;
          }
        }
      });
      if (backupDirty) writeDlgBackup(backup);
      if (need) {
        await enqueueRegexUpdate(() => updateTavernRegexesWith(
          (l) => l.map((r) => {
            if (!r) return r;
            const p = patch[r.script_name];
            return p ? Object.assign({}, r, { find_regex: p.find_regex, replace_string: p.replace_string }) : r;
          }),
          { type: 'character', name: 'current' }
        ));
      }
    } finally {
      dlgState.busy = false;
      if (dlgState.pending) {
        dlgState.pending = false;
        later(() => applyDialogue(), 160);
      }
    }
  } catch (e) {
    console.warn('[ST-Eldran-Patch] 对话框正则更新失败', e);
    dlgState.busy = false;
  }
}

/* ---- 内置振假名正则（汉字[かな] → <ruby>），不需要手动导入 ---- */
const RUBY_REGEX_ID = 'st-eldran-patch-ruby';
const RUBY_REGEX_NAME = '艾尔德兰补丁·振假名';

function makeRubyRegex() {
  return {
    id: RUBY_REGEX_ID,
    script_name: RUBY_REGEX_NAME,
    enabled: true,
    find_regex: RUBY_DEF.find,
    replace_string: RUBY_DEF.replace,
    trim_strings: [],
    source: { user_input: true, ai_output: true, slash_command: false, world_info: false, reasoning: false },
    destination: { display: true, prompt: false },
    run_on_edit: true,
    min_depth: null,
    max_depth: null,
  };
}

let rubyRetry = 0;
async function applyRubyRegex() {
  try {
    if (typeof updateTavernRegexesWith !== 'function' || typeof getTavernRegexes !== 'function') {
      if (rubyRetry < 12) {
        rubyRetry += 1;
        later(() => applyRubyRegex(), 700);
      }
      return;
    }
    rubyRetry = 0;
    const on = !!(settings.ruby && settings.dialogue);
    const list = getCharRegexes();
    const cur = list.find((r) => r && (r.id === RUBY_REGEX_ID || r.script_name === RUBY_REGEX_NAME));
    if (on) {
      if (cur && cur.enabled && cur.find_regex === RUBY_DEF.find && cur.replace_string === RUBY_DEF.replace) return;
      await enqueueRegexUpdate(() => updateTavernRegexesWith(
        (l) => {
          const next = l.slice();
          const i = next.findIndex((r) => r && (r.id === RUBY_REGEX_ID || r.script_name === RUBY_REGEX_NAME));
          if (i < 0) next.push(makeRubyRegex());
          else next[i] = Object.assign({}, next[i], { enabled: true, find_regex: RUBY_DEF.find, replace_string: RUBY_DEF.replace });
          return next;
        },
        { type: 'character', name: 'current' }
      ));
    } else if (cur) {
      await enqueueRegexUpdate(() => updateTavernRegexesWith(
        (l) => l.filter((r) => !(r && (r.id === RUBY_REGEX_ID || r.script_name === RUBY_REGEX_NAME))),
        { type: 'character', name: 'current' }
      ));
    }
  } catch (e) {
    console.warn('[ST-Eldran-Patch] 振假名正则更新失败', e);
  }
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
#st-eldran-patch-panel .st-ep-mini { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px dashed #cfba8f; }
#st-eldran-patch-panel .st-ep-mini .st-ep-name { flex: 1 1 auto; font-size: 12.5px; }
#st-eldran-patch-panel select, #st-eldran-patch-panel textarea, #st-eldran-patch-panel input[type=text] { width: 100%; box-sizing: border-box; border: 1px solid #b39a6b; border-radius: 4px; background-color: #faf4e6; color: #3c3224; font: inherit; font-size: 12.5px; padding: 6px 8px; }
#st-eldran-patch-panel select.st-ep-select { appearance: none; -webkit-appearance: none; -moz-appearance: none; height: 34px; padding: 0 32px 0 11px; border: 1px solid #b39a6b; border-radius: 5px; background-color: #faf4e6; background-image: url("data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8' fill='none' stroke='%233d5a48' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M1 1.5l5 5 5-5'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 11px center; background-size: 11px 8px; color: #33463a; font: inherit; font-size: 13px; font-weight: 700; letter-spacing: .3px; cursor: pointer; box-shadow: inset 0 1px 0 rgba(255,255,255,.65), 0 1px 2px rgba(80,60,30,.08); transition: border-color .15s ease, box-shadow .15s ease, background-color .15s ease; }
#st-eldran-patch-panel select.st-ep-select:hover { border-color: #8a7040; background-color: #f6eedb; }
#st-eldran-patch-panel select.st-ep-select:focus { outline: none; border-color: #3d5a48; box-shadow: 0 0 0 2px rgba(61,90,72,.22); }
#st-eldran-patch-panel select.st-ep-select option { background: #faf4e6; color: #3c3224; font-weight: 600; }
#st-eldran-patch-panel .st-ep-hint { font-size: 11px; line-height: 1.65; color: #746348; margin-top: 4px; }
#st-eldran-patch-panel .st-ep-hint b { color: #33463a; }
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
          '<div class="st-ep-info"><div class="st-ep-name">对话框样式（对白 / 心理）</div><div class="st-ep-desc">内置样式包，直接在下面切换，不需要手动导入正则；关闭后还原卡里原始正则。</div></div>' +
          '<button type="button" class="st-ep-sw" data-key="dialogue" role="switch" aria-label="对话框样式"></button>' +
        '</div>' +
        '<div class="st-ep-block">' +
          '<label class="st-ep-label" for="st-ep-psy-skin">心理框样式</label>' +
          '<select id="st-ep-psy-skin" class="st-ep-select">' +
            '<option value="original">原版</option>' +
            '<option value="classic">原版 · 布局修正</option>' +
            '<option value="pixel">像素暗黑</option>' +
          '</select>' +
          '<label class="st-ep-label" for="st-ep-dlg-skin" style="margin-top:10px">对白框样式</label>' +
          '<select id="st-ep-dlg-skin" class="st-ep-select">' +
            '<option value="original">原版</option>' +
            '<option value="classic">原版 · 布局修正</option>' +
            '<option value="pixel">像素暗黑</option>' +
          '</select>' +
          '<div class="st-ep-hint"><b>原版</b>：卡里原始外观；<b>原版 · 布局修正</b>：原版外观 + 头像/名牌同行、文本框通栏；<b>像素暗黑</b>：像素风外观（心理框为暗黑像素、对白框为原版浅色羊皮纸配色的像素风）。</div>' +
          '<div class="st-ep-label" style="margin-top:10px">对话框字号 <span id="st-ep-dlg-fs-val">14px</span></div>' +
          '<input type="range" id="st-ep-dlg-fs" min="11" max="22" step="1" value="14" style="width:100%;accent-color:#3d5a48">' +
          '<div class="st-ep-hint">对白与心理的文本字号（11–22px），任意样式都生效；松手后应用，会更新一次正则并刷新聊天。</div>' +
        '</div>' +
        '<div class="st-ep-block">' +
          '<div class="st-ep-label">内部功能（与外观样式独立，任意样式下都可开启）</div>' +
          '<div class="st-ep-mini" style="border-bottom:0;padding:6px 0">' +
            '<div class="st-ep-name">双语（上层原文 · 中间短线 · 下层译文）</div>' +
            '<button type="button" class="st-ep-sw" data-key="bilingual" role="switch" aria-label="双语"></button>' +
          '</div>' +
          '<div class="st-ep-hint" style="margin-top:0">开启后，AI 在心理话/台词末尾多写的 <b>（译文）</b> 会被收进框内，显示为原文下方的分隔线与译文；没有写译文时只显示原文。</div>' +
          '<div class="st-ep-mini" style="border-bottom:0;padding:6px 0;margin-top:4px">' +
            '<div class="st-ep-name">注音（汉字[かな] → ruby）</div>' +
            '<button type="button" class="st-ep-sw" data-key="ruby" role="switch" aria-label="注音"></button>' +
          '</div>' +
          '<div class="st-ep-hint" style="margin-top:0">开启后，正文里的 <b>汉字[かな]</b> 写法（如 嬉[うれ]）会渲染成带注音的 ruby 小字；不写也不影响。</div>' +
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
        '<div class="st-ep-mini">' +
          '<div class="st-ep-name">状态栏礼物图标（替换 🎁 为线性小图标）</div>' +
          '<button type="button" class="st-ep-sw" data-key="giftIcon" role="switch" aria-label="状态栏礼物图标"></button>' +
        '</div>' +
        '<div class="st-ep-row">' +
          '<div class="st-ep-info"><div class="st-ep-name">地图弹窗</div><div class="st-ep-desc">点状态栏里的「地图」不再发消息生成新楼层，直接弹出地图浮层。</div></div>' +
          '<button type="button" class="st-ep-sw" data-key="mapModal" role="switch" aria-label="地图弹窗"></button>' +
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
        if (opt === 'psySkin' && val === 'pixel' && String(settings.dialogueFont || '14') === '14') settings.dialogueFont = '16';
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
  const fsInp = el.querySelector('#st-ep-dlg-fs');
  if (fsInp) {
    fsInp.addEventListener('input', () => {
      const v = el.querySelector('#st-ep-dlg-fs-val');
      if (v) v.textContent = fsInp.value + 'px';
    });
    fsInp.addEventListener('change', () => {
      settings.dialogueFont = String(fsInp.value || '14');
      saveSettings();
      applyAll();
    });
  }
  const psySel = el.querySelector('#st-ep-psy-skin');
  if (psySel) {
    psySel.addEventListener('change', () => {
      const v = psySel.value === 'pixel' ? 'pixel' : psySel.value === 'original' ? 'original' : 'classic';
      settings.psySkin = v;
      if (v === 'pixel' && String(settings.dialogueFont || '14') === '14') settings.dialogueFont = '16';
      saveSettings();
      applyAll();
    });
  }
  const dlgSel = el.querySelector('#st-ep-dlg-skin');
  if (dlgSel) {
    dlgSel.addEventListener('change', () => {
      settings.dlgSkin = dlgSel.value === 'pixel' ? 'pixel' : dlgSel.value === 'original' ? 'original' : 'classic';
      if (settings.dlgSkin === 'pixel' && String(settings.dialogueFont || '14') === '14') settings.dialogueFont = '16';
      saveSettings();
      applyAll();
    });
  }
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
  panelEl.querySelectorAll('.st-ep-seg button').forEach((btn) => {
    const opt = btn.getAttribute('data-opt');
    const val = btn.getAttribute('data-val');
    btn.classList.toggle('on', settings[opt] === val);
  });
  const psySel = panelEl.querySelector('#st-ep-psy-skin');
  if (psySel) psySel.value = dlgSkinOf('psy') === 'original' ? 'original' : dlgSkinOf('psy');
  const dlgSel = panelEl.querySelector('#st-ep-dlg-skin');
  if (dlgSel) dlgSel.value = dlgSkinOf('dlg') === 'original' ? 'original' : dlgSkinOf('dlg');
  const fsInp = panelEl.querySelector('#st-ep-dlg-fs');
  const fsVal = panelEl.querySelector('#st-ep-dlg-fs-val');
  if (fsVal) fsVal.textContent = dlgFontSize() + 'px';
  if (fsInp && hostDoc.activeElement !== fsInp) fsInp.value = String(dlgFontSize());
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
/* ================= 补丁 3：状态栏独立面板（原状态栏直出 / 可拖拽标签 / 斜杠命令） ================= */
const STATUS_REGEX_NAME = '状态栏（MVU）';
const HIDE_REGEX_ID = 'st-eldran-patch-hide-placeholder';
const HIDE_REGEX_NAME = '艾尔德兰补丁·隐藏状态栏占位符';
const STATUS_SLASH = '成长日志';
const LS_STATUS_TAB = 'st-eldran-patch:status-tab:v1';

const GIFT_SVG = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.9' stroke-linecap='round' stroke-linejoin='round'><rect x='3' y='8' width='18' height='4' rx='1'/><path d='M5 12v8h14v-8'/><path d='M12 8v12'/><path d='M12 8c-1.9 0-3.6-1-3.6-2.5 0-1 .9-1.5 1.9-1.2C11.5 4.6 12 6.3 12 8z'/><path d='M12 8c1.9 0 3.6-1 3.6-2.5 0-1-.9-1.5-1.9-1.2C12.5 4.6 12 6.3 12 8z'/></svg>";
const GIFT_SPAN = '<span class="st-ep-gift" aria-hidden="true"></span>';
const GIFT_URL = 'url("data:image/svg+xml;utf8,' + encodeURIComponent(GIFT_SVG) + '")';

const STATUS_INNER_CSS =
  'html, body { margin: 0 !important; padding: 0 !important; background: transparent !important; }\n' +
  'html { overflow-x: hidden !important; }\n' +
  '#eldran-status { margin: 6px auto !important; }\n' +
  '.st-ep-gift { display: inline-block; width: 1.02em; height: 1.02em; margin-right: .26em; vertical-align: -.15em; background: currentColor; -webkit-mask: ' + GIFT_URL + ' center/contain no-repeat; mask: ' + GIFT_URL + ' center/contain no-repeat; }\n';

const STATUS_CSS = `
/* ===== 补丁：状态栏独立面板（原状态栏直出，无自造外框） ===== */
#st-eldran-patch-status-tab { position: fixed; left: 0; top: 50%; transform: translateY(-50%); z-index: 2147483200; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 6px; width: 30px; padding: 10px 0 12px; border: 1px solid #9b8458; border-left: 0; border-radius: 0 10px 10px 0; background: linear-gradient(180deg,#3b5142,#2a3c31); color: #f2e6cb; font-family: "Noto Serif SC","Songti SC",serif; cursor: grab; box-shadow: 2px 4px 14px rgba(0,0,0,.45); user-select: none; touch-action: none; }
#st-eldran-patch-status-tab.show { display: flex; }
#st-eldran-patch-status-tab.dragging { cursor: grabbing; opacity: .92; }
#st-eldran-patch-status-tab.right { border-left: 1px solid #9b8458; border-right: 0; border-radius: 10px 0 0 10px; box-shadow: -2px 4px 14px rgba(0,0,0,.45); }
#st-eldran-patch-status-tab .st-sp-tab-ico { display: block; color: #d8b56c; font-size: 13px; line-height: 1; text-align: center; }
#st-eldran-patch-status-tab .st-sp-tab-label { display: block; writing-mode: vertical-rl; text-orientation: upright; font-size: 12px; line-height: 1; letter-spacing: 2px; text-align: center; }
#st-eldran-patch-status-scrim { position: fixed; inset: 0; z-index: 2147483250; background: rgba(8,6,4,.55); display: none; }
#st-eldran-patch-status-scrim.show { display: block; }
#st-eldran-patch-status-panel { position: fixed; z-index: 2147483260; display: none; flex-direction: column; background: transparent; overflow: hidden; font-family: "Noto Serif SC","Songti SC",serif; }
#st-eldran-patch-status-panel.st-sp-off { display: none !important; }
#st-eldran-patch-status-panel.st-sp-dock { display: flex; left: 0; top: 0; bottom: 0; width: min(430px, 92vw); transform: translateX(-104%); transition: transform .22s ease; }
#st-eldran-patch-status-panel.st-sp-dock.show { transform: translateX(0); }
#st-eldran-patch-status-panel.st-sp-dock.st-sp-right { left: auto; right: 0; transform: translateX(104%); }
#st-eldran-patch-status-panel.st-sp-dock.st-sp-right.show { transform: translateX(0); }
#st-eldran-patch-status-panel.st-sp-dock.st-sp-full { width: 100vw; max-width: none; }
#st-eldran-patch-status-panel.st-sp-float { left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(780px, 95vw); height: min(90vh, 900px); }
#st-eldran-patch-status-panel.st-sp-float.show { display: flex; }
#st-eldran-patch-status-panel.st-sp-float.st-sp-full { left: 0; top: 0; transform: none; width: 100vw; height: 100vh; height: 100dvh; max-width: none; }
#st-eldran-patch-status-panel .st-sp-body { flex: 1 1 auto; min-height: 0; position: relative; background: transparent; }
#st-eldran-patch-status-panel .st-sp-frame { display: block; width: 100%; height: 100%; border: 0; background: transparent; }
#st-eldran-patch-status-panel .st-sp-empty { padding: 18px 16px; font-size: 13px; line-height: 1.7; color: #d9cdb4; }
#st-eldran-patch-status-panel .st-sp-close { position: absolute; top: 8px; right: 8px; z-index: 6; width: 28px; height: 28px; padding: 0; border-radius: 50%; border: 1px solid rgba(214,190,140,.55); background: rgba(20,16,11,.72); color: #f4ebd6; font: 14px/1 system-ui,sans-serif; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 2px 8px rgba(0,0,0,.4); }
#st-eldran-patch-status-panel .st-sp-close:hover { background: rgba(40,32,22,.92); }
/* ===== 补丁：统一风格确认 / 结果弹窗 ===== */
#st-eldran-patch-confirm { position: fixed; inset: 0; z-index: 2147483700; display: none; align-items: center; justify-content: center; padding: 18px; background: rgba(10,8,6,.58); backdrop-filter: blur(3px); font-family: "Noto Serif SC","Songti SC","PingFang SC","Microsoft YaHei",serif; }
#st-eldran-patch-confirm.show { display: flex; }
#st-eldran-patch-confirm .st-epc-card { width: min(100%, 380px); max-height: 82vh; display: flex; flex-direction: column; background: #f4ecd9; color: #3c3224; border: 1px solid #a78a57; border-radius: 8px; box-shadow: 0 18px 50px rgba(0,0,0,.5), inset 0 0 0 3px rgba(255,255,255,.35); overflow: hidden; animation: st-epc-in .16s ease; }
@keyframes st-epc-in { from { opacity: 0; transform: translateY(8px) scale(.97); } to { opacity: 1; transform: none; } }
#st-eldran-patch-confirm .st-epc-head { display: flex; align-items: center; gap: 8px; padding: 10px 14px; background: linear-gradient(90deg,#30473a,#47634f 52%,#334a3c); color: #f4ebd6; border-bottom: 1px solid #9b8458; font-size: 14px; font-weight: 700; letter-spacing: 1px; }
#st-eldran-patch-confirm .st-epc-ico { color: #d8b56c; font-size: 14px; line-height: 1; }
#st-eldran-patch-confirm .st-epc-body { padding: 15px 16px 10px; font-size: 13.5px; line-height: 1.75; overflow: auto; }
#st-eldran-patch-confirm .st-epc-msg { color: #3c3224; }
#st-eldran-patch-confirm .st-epc-msg b { color: #2e4536; }
#st-eldran-patch-confirm .st-epc-list { margin: 8px 0 0; padding-left: 20px; font-size: 12.5px; line-height: 1.7; color: #4a3d2b; }
#st-eldran-patch-confirm .st-epc-list li { margin-bottom: 3px; word-break: break-all; }
#st-eldran-patch-confirm .st-epc-list code { font-family: ui-monospace,Consolas,monospace; font-size: 11.5px; background: rgba(164,118,48,.14); padding: 0 3px; border-radius: 3px; color: #5a4020; }
#st-eldran-patch-confirm .st-epc-issues { margin: 8px 0 0; padding-left: 20px; font-size: 12.5px; line-height: 1.7; color: #8a3328; word-break: break-all; }
#st-eldran-patch-confirm .st-epc-raw { margin: 8px 0 0; padding: 6px 8px; background: rgba(60,50,36,.08); border-radius: 4px; font-family: ui-monospace,Consolas,monospace; font-size: 11px; line-height: 1.5; white-space: pre-wrap; word-break: break-all; max-height: 120px; overflow: auto; color: #5a4b35; }
#st-eldran-patch-confirm .st-epc-foot { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; padding: 6px 14px 14px; }
#st-eldran-patch-confirm .st-epc-btn { border: 1px solid #b39a6b; background: #faf4e6; color: #3c3224; border-radius: 4px; padding: 6px 16px; font: inherit; font-size: 13px; cursor: pointer; }
#st-eldran-patch-confirm .st-epc-btn:hover { border-color: #8a7040; }
#st-eldran-patch-confirm .st-epc-btn.primary { background: #3d5a48; border-color: #2e4536; color: #f4ebd6; }
#st-eldran-patch-confirm .st-epc-btn.primary:hover { background: #476b56; }
#st-eldran-patch-confirm .st-epc-btn:focus-visible { outline: 2px solid #a47630; outline-offset: 1px; }
/* 酒馆通知 / toast 始终显示在补丁面板与弹窗之上 */
#toast-container, .toast-container { z-index: 2147483900 !important; }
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
  dragSuppressClick: false,
  lastDockSide: 'left',
  detailsOpen: true,
  confirmBusy: false,
  confirmBypass: false,
  tplSig: '',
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

function tabDockSide() {
  const tab = statusState.tab;
  const w = tab ? (tab.offsetWidth || 30) : 30;
  const vw = hostWin.innerWidth || 375;
  const pos = statusState.tabPos;
  const x = pos ? pos.x : 0;
  return (x + w / 2) >= vw / 2 ? 'right' : 'left';
}

function updateTabSide() {
  const tab = statusState.tab;
  if (!tab) return;
  tab.classList.toggle('right', tabDockSide() === 'right');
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
  } else {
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
  updateTabSide();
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
    statusState.dragSuppressClick = true;
    later(() => {
      statusState.dragSuppressClick = false;
    }, 400);
    if (!moved) {
      openStatusPanel();
      return;
    }
    const pos = statusState.tabPos;
    if (pos) {
      const w = tab.offsetWidth || 30;
      const h = tab.offsetHeight || 96;
      const vw = hostWin.innerWidth || 375;
      const vh = hostWin.innerHeight || 667;
      // 松手后总是吸附到最近的一条竖边（左/右），纵向位置保留
      const centerX = pos.x + w / 2;
      const x = centerX <= vw / 2 ? 0 : vw - w;
      const y = Math.max(4, Math.min(vh - h - 4, pos.y));
      statusState.tabPos = { x: Math.round(x), y: Math.round(y) };
      applyTabPosition();
      saveTabPos();
      syncStatusUi();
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

/* ---- 统一风格的确认 / 结果弹窗 ---- */
const confirmState = { el: null, resolve: null, keyHandler: null, cancelValue: undefined };

function ensureConfirmDom() {
  if (confirmState.el && confirmState.el.isConnected) return confirmState.el;
  const el = hostDoc.createElement('div');
  el.id = 'st-eldran-patch-confirm';
  el.innerHTML =
    '<div class="st-epc-card" role="dialog" aria-modal="true">' +
      '<div class="st-epc-head"><span class="st-epc-ico" aria-hidden="true">✦</span><span class="st-epc-title"></span></div>' +
      '<div class="st-epc-body"></div>' +
      '<div class="st-epc-foot"></div>' +
    '</div>';
  el.addEventListener('click', (e) => {
    if (e.target === el) closeEldranDialog(confirmState.cancelValue);
  });
  (hostDoc.body || hostDoc.documentElement).appendChild(el);
  confirmState.el = el;
  return el;
}

function closeEldranDialog(value) {
  const el = confirmState.el;
  if (!el || !el.classList.contains('show')) return;
  el.classList.remove('show');
  const res = confirmState.resolve;
  confirmState.resolve = null;
  if (confirmState.keyHandler) {
    try {
      hostDoc.removeEventListener('keydown', confirmState.keyHandler, true);
    } catch (e) {}
    confirmState.keyHandler = null;
  }
  if (typeof res === 'function') res(value);
}

function showEldranDialog(opts) {
  opts = opts || {};
  ensureConfirmDom();
  const el = confirmState.el;
  if (confirmState.resolve) closeEldranDialog(undefined);
  el.querySelector('.st-epc-title').textContent = String(opts.title || '提示');
  el.querySelector('.st-epc-ico').textContent = String(opts.icon || '✦');
  const body = el.querySelector('.st-epc-body');
  if (opts.bodyHtml !== undefined) body.innerHTML = String(opts.bodyHtml);
  else body.innerHTML = '<div class="st-epc-msg">' + escHtml(opts.message || '') + '</div>';
  const foot = el.querySelector('.st-epc-foot');
  foot.innerHTML = '';
  const cancelValue = opts.cancelValue;
  return new Promise((resolve) => {
    confirmState.resolve = resolve;
    confirmState.cancelValue = cancelValue;
    (opts.buttons || [{ label: '确定', value: true, primary: true }]).forEach((b) => {
      const btn = hostDoc.createElement('button');
      btn.type = 'button';
      btn.className = 'st-epc-btn' + (b.primary ? ' primary' : '');
      btn.textContent = b.label;
      btn.addEventListener('click', () => closeEldranDialog(b.value));
      foot.appendChild(btn);
    });
    confirmState.keyHandler = (e) => {
      if (e && e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeEldranDialog(cancelValue);
      }
    };
    try {
      hostDoc.addEventListener('keydown', confirmState.keyHandler, true);
    } catch (e) {}
    el.classList.add('show');
  });
}

function confirmEldran(title, message, okLabel) {
  return showEldranDialog({
    title: title,
    icon: '✦',
    message: message,
    cancelValue: false,
    buttons: [
      { label: '取消', value: false },
      { label: okLabel || '确认', value: true, primary: true },
    ],
  });
}

function ensureStatusDom() {
  if (!statusState.tab) {
    statusState.tabPos = loadTabPos();
    const tab = hostDoc.createElement('button');
    tab.id = 'st-eldran-patch-status-tab';
    tab.type = 'button';
    tab.title = '展开成长日志（可拖动到左/右边缘）';
    tab.innerHTML = '<span class="st-sp-tab-ico">✦</span><span class="st-sp-tab-label">成长日志</span>';
    tab.addEventListener('click', (e) => {
      if (e.detail && e.detail !== 0) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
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
    panel.innerHTML = '<div class="st-sp-body"></div><button type="button" class="st-sp-close" title="关闭" aria-label="关闭">✕</button>';
    panel.querySelector('.st-sp-close').addEventListener('click', () => closeStatusPanel());
    (hostDoc.body || hostDoc.documentElement).appendChild(panel);
    statusState.panel = panel;
    statusState.body = panel.querySelector('.st-sp-body');
  }
  if (!statusState.keyHandler) {
    statusState.keyHandler = (e) => {
      if (e && e.key === 'Escape' && statusState.open) {
        if (confirmState.el && confirmState.el.classList.contains('show')) return;
        closeStatusPanel();
      }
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
        const centerX = statusState.tabPos.x + w / 2;
        statusState.tabPos = {
          x: Math.round(centerX <= vw / 2 ? 0 : vw - w),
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
    const sideChanged = dock && statusState.lastDockSide !== side;
    if (sideChanged && !open) {
      const prevT = panel.style.transition;
      panel.style.transition = 'none';
      panel.classList.toggle('st-sp-right', side === 'right');
      void panel.offsetWidth;
      panel.style.transition = prevT;
    } else {
      panel.classList.toggle('st-sp-right', dock && side === 'right');
    }
    if (dock) statusState.lastDockSide = side;
    panel.classList.toggle('show', open);
  }
  if (statusState.scrim) {
    statusState.scrim.classList.toggle('show', open && !dock && !full);
  }
  if (statusState.tab) {
    statusState.tab.classList.toggle('show', enabled && dock && !open);
  }
  updateTabSide();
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
      const go = t.closest('[data-go]');
      if (!go) return;
      const kind = go.getAttribute('data-go');
      if (kind === 'map' && settings.mapModal) {
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        openMapModal();
        return;
      }
      if (kind === 'shop' || kind === 'battle') {
        if (statusState.confirmBypass) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        if (statusState.confirmBusy) return;
        statusState.confirmBusy = true;
        const isShop = kind === 'shop';
        confirmEldran(
          isShop ? '前往商店' : '安排实战',
          isShop ? '要前往商店看看吗？确认后会发送「查看商店」，由 AI 回复生成商店界面。' : '要按孩子目前的实力安排一场实战吗？确认后将发送消息。',
          isShop ? '去商店' : '开始实战'
        ).then((ok) => {
          statusState.confirmBusy = false;
          if (!ok || disposed) return;
          statusState.confirmBypass = true;
          let origConfirm = null;
          try {
            origConfirm = hostWin.confirm;
            hostWin.confirm = function () {
              return true;
            };
          } catch (err) {}
          try {
            go.click();
          } catch (err) {}
          try {
            if (origConfirm) hostWin.confirm = origConfirm;
          } catch (err) {}
          later(() => {
            statusState.confirmBypass = false;
          }, 80);
        });
      }
    }, true);
    d.addEventListener('toggle', (e) => {
      const t = e.target;
      if (t && t.id === 'es-details') statusState.detailsOpen = !!t.open;
    }, true);
  } catch (e) {}
}

function applyDetailsOpen() {
  let d = null;
  try {
    d = statusState.frame && statusState.frame.contentDocument;
  } catch (e) {}
  const det = d && d.getElementById ? d.getElementById('es-details') : null;
  if (det) det.open = !!statusState.detailsOpen;
}


function buildStatusDoc(raw) {
  let html = applyMacros(raw);
  if (settings.giftIcon) html = html.replace(/🎁\s*/g, GIFT_SPAN);
  html = html.replace(/<details\b([^>]*\bid=["']es-details["'][^>]*)>/i, (m, attrs) => {
    let a = String(attrs).replace(/\sopen(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/i, '');
    if (statusState.detailsOpen) a += ' open';
    return '<details' + a + '>';
  });
  const styleTag = '<style>' + STATUS_INNER_CSS + '</style>';
  if (/<head[^>]*>/i.test(html)) html = html.replace(/<head[^>]*>/i, (m) => m + styleTag);
  else html = styleTag + html;
  return injectShim(html, buildStatusSnapshot());
}

/* 不重载 iframe，直接把新快照写进桥接层并触发原状态栏脚本自带的「重新读取」 */
function updateStatusFrameInPlace(snap) {
  const f = statusState.frame;
  if (!f || !f.isConnected) return false;
  let w = null;
  let d = null;
  try {
    w = f.contentWindow;
    d = f.contentDocument;
  } catch (e) {
    return false;
  }
  if (!w || !d || typeof w.__stEldranPatchSetSnapshot !== 'function') return false;
  try {
    w.__stEldranPatchSetSnapshot(snap);
  } catch (e) {
    return false;
  }
  try {
    const btns = d.querySelectorAll('button');
    let reread = null;
    for (let i = 0; i < btns.length; i++) {
      if (String(btns[i].textContent || '').trim() === '重新读取') {
        reread = btns[i];
        break;
      }
    }
    if (!reread) return false;
    reread.click();
    return true;
  } catch (e) {
    return false;
  }
}

function ensureStatusFrame(force) {
  ensureStatusDom();
  if (!statusState.body) return;
  const snap = buildStatusSnapshot();
  const tplSig = settings.giftIcon ? 'g' : 'n';
  let sig = '';
  try {
    sig = JSON.stringify(snap.latest && snap.latest.stat_data) + '|' + snap.currentId + '|' + tplSig;
  } catch (e) {
    sig = 't' + Date.now();
  }
  if (!force && statusState.sig === sig && statusState.frame) return;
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
  // 已有存活 iframe 且模板未变：只换数据、原地刷新，避免整页重载闪烁
  if (!force && statusState.frame && statusState.frame.isConnected && statusState.hookedDoc && statusState.tplSig === tplSig) {
    if (updateStatusFrameInPlace(snap)) {
      statusState.sig = sig;
      return;
    }
  }
  if (!statusState.frame || !statusState.frame.isConnected) {
    statusState.body.innerHTML = '';
    const f = hostDoc.createElement('iframe');
    f.className = 'st-sp-frame';
    f.setAttribute('allowtransparency', 'true');
    f.addEventListener('load', () => hookStatusFrame());
    statusState.body.appendChild(f);
    statusState.frame = f;
  }
  statusState.sig = sig;
  statusState.tplSig = tplSig;
  statusState.hookedDoc = null;
  statusState.frame.srcdoc = buildStatusDoc(raw);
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
  statusState.detailsOpen = true;
  syncStatusUi();
  ensureStatusFrame(false);
  applyDetailsOpen();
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
const HIDE_FIND_REGEX = '/(?:<StatusPlaceHolderImpl\\s*\\/>|<UpdateVariable\\b[^>]*>[\\s\\S]*?<\\/UpdateVariable\\s*>|<UpdateVariable\\b[^>]*>[\\s\\S]*?<\\/update\\s*>|<update\\b[^>]*>[\\s\\S]*?<\\/update\\s*>|<(?:Analysis|analy[sz]e)\\b[^>]*>[\\s\\S]*?<\\/(?:Analysis|analy[sz]e)\\s*>|<JSONPatch\\b[^>]*>[\\s\\S]*?<\\/JSONPatch\\s*>|<\\/?(?:UpdateVariable|update|Analysis|analy[sz]e|JSONPatch)\\b[^>]*>)/gi';

function makeHideRegex() {
  return {
    id: HIDE_REGEX_ID,
    script_name: HIDE_REGEX_NAME,
    enabled: true,
    find_regex: HIDE_FIND_REGEX,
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
    await enqueueRegexUpdate(() => updateTavernRegexesWith((list) => {
      const next = list.slice();
      const idx = next.findIndex((r) => r && r.script_name === STATUS_REGEX_NAME);
      if (on) {
        if (idx >= 0 && next[idx].enabled) next[idx] = Object.assign({}, next[idx], { enabled: false });
        const hi = next.findIndex((r) => r && (r.id === HIDE_REGEX_ID || r.script_name === HIDE_REGEX_NAME));
        if (hi < 0) next.push(makeHideRegex());
        else if (String(next[hi].find_regex || '') !== HIDE_FIND_REGEX || String(next[hi].replace_string || '') !== '' || !next[hi].enabled) {
          next[hi] = Object.assign({}, next[hi], { find_regex: HIDE_FIND_REGEX, replace_string: '', enabled: true });
        }
      } else {
        if (idx >= 0 && !next[idx].enabled) next[idx] = Object.assign({}, next[idx], { enabled: true });
        const hi = next.findIndex((r) => r && (r.id === HIDE_REGEX_ID || r.script_name === HIDE_REGEX_NAME));
        if (hi >= 0) next.splice(hi, 1);
      }
      return next;
    }, { type: 'character', name: 'current' }));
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
  if (settings.statusPanel && statusState.open) ensureStatusFrame(false);
}

/* ================= 05-map.js ================= */
/* ================= 补丁 4：地图弹窗（原地图直出，不产生新楼层） ================= */
const MAP_REGEX_NAME = '世界地图';

const MAP_CSS = `
/* ===== 补丁：地图弹窗（原地图直出，无自造外框） ===== */
#st-eldran-patch-map-modal { position: fixed; inset: 0; z-index: 2147483400; display: none; align-items: center; justify-content: center; padding: 8px; background: rgba(8,6,4,.62); backdrop-filter: blur(2px); }
#st-eldran-patch-map-modal.show { display: flex; }
#st-eldran-patch-map-modal .st-map-frame { display: block; width: min(1020px, 97vw); height: 94vh; max-height: 96vh; border: 0; background: transparent; }
#st-eldran-patch-map-modal .st-map-close { position: fixed; top: 12px; right: 12px; z-index: 2147483405; width: 34px; height: 34px; border-radius: 50%; border: 1px solid rgba(214,190,140,.55); background: rgba(20,16,11,.72); color: #f2e6cb; font: 15px/1 system-ui,sans-serif; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; padding: 0; box-shadow: 0 4px 14px rgba(0,0,0,.4); }
#st-eldran-patch-map-modal .st-map-close:hover { background: rgba(40,32,22,.92); }
`;

const MAP_INNER_CSS = `
html, body { margin: 0 !important; padding: 0 !important; background: transparent !important; }
body { padding: 4px 2px 8px !important; box-sizing: border-box !important; overflow-x: hidden !important; }
#eldran-map { margin: 0 auto !important; }
`;

const mapState = { el: null, frame: null, open: false, keyHandler: null };

function ensureMapDom() {
  if (mapState.el && mapState.el.isConnected) return;
  const el = hostDoc.createElement('div');
  el.id = 'st-eldran-patch-map-modal';
  el.innerHTML = '<button type="button" class="st-map-close" title="关闭" aria-label="关闭">✕</button><iframe class="st-map-frame" allowtransparency="true"></iframe>';
  el.addEventListener('click', (e) => {
    if (e.target === el) closeMapModal();
  });
  el.querySelector('.st-map-close').addEventListener('click', () => closeMapModal());
  (hostDoc.body || hostDoc.documentElement).appendChild(el);
  mapState.el = el;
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
    mapState.frame.srcdoc = '<!DOCTYPE html><html lang="zh-CN"><body style="margin:0;background:transparent;color:#d9cdb4;font:14px/1.7 serif;padding:20px">未找到角色卡正则「世界地图」，请确认当前角色卡与正则未被删除。</body></html>';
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
    mapState.frame.srcdoc = '<!DOCTYPE html><html lang="zh-CN"><body style="margin:0;background:transparent"></body></html>';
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
  el.textContent = PANEL_CSS + STATUS_CSS + MAP_CSS;
}

function applyAll() {
  applyDialogue();
  applyRubyRegex();
  applyStatusSetting();
  applyMapSetting();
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
    openStatusPanel,
    closeStatusPanel,
    toggleStatusPanel,
    openMapModal,
    closeMapModal,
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
    [STYLE_ID, 'st-eldran-patch-panel', 'st-eldran-patch-confirm', 'st-eldran-patch-status-panel', 'st-eldran-patch-status-scrim', 'st-eldran-patch-status-tab', 'st-eldran-patch-map-modal']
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

/* 旧版本（<=0.7.x）的 MVU 接管备份一次性还原并清理 */
function restoreLegacyMvuBackupOnce() {
  try {
    const key = 'st-eldran-patch:mvu-backup:v1';
    const raw = hostWin.localStorage.getItem(key);
    if (!raw) return;
    const bk = JSON.parse(raw);
    const st = hostWin.SillyTavern;
    if (bk && st && st.extensionSettings) {
      const ms = st.extensionSettings.mvu_settings;
      if (ms && typeof ms === 'object') {
        if (typeof bk.更新方式 === 'string' && bk.更新方式) ms.更新方式 = bk.更新方式;
        if (bk.额外模型解析配置 && typeof bk.额外模型解析配置 === 'object') {
          ms.额外模型解析配置 = Object.assign({}, ms.额外模型解析配置 && typeof ms.额外模型解析配置 === 'object' ? ms.额外模型解析配置 : {}, bk.额外模型解析配置);
        }
        if (bk.兼容性 && typeof bk.兼容性 === 'object') {
          ms.兼容性 = Object.assign({}, ms.兼容性 && typeof ms.兼容性 === 'object' ? ms.兼容性 : {}, bk.兼容性);
        }
        try {
          if (typeof st.saveSettingsDebounced === 'function') st.saveSettingsDebounced();
        } catch (e) {}
      }
    }
    hostWin.localStorage.removeItem(key);
  } catch (e) {}
}

(function boot() {
  restoreLegacyMvuBackupOnce();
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
