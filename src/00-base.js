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
