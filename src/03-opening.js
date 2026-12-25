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
