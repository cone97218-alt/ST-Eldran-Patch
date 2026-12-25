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
