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
#st-eldran-patch-status-tab.right { border-left: 1px solid #9b8458; border-right: 0; border-radius: 10px 0 0 10px; box-shadow: -2px 4px 14px rgba(0,0,0,.45); }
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
  lastDockSide: 'left',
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

function updateTabSide() {
  const tab = statusState.tab;
  if (!tab) return;
  tab.classList.toggle('right', tabDockSide() === 'right');
}

function applyTabPosition() {
  const tab = statusState.tab;
  if (!tab) return;
  updateTabSide();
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
    updateTabSide();
    try {
      e.preventDefault();
    } catch (err) {}
  };
  const up = () => {
    if (!dragging) return;
    dragging = false;
    tab.classList.remove('dragging');
    if (!moved) {
      statusState.dragSuppressClick = true;
      later(() => {
        statusState.dragSuppressClick = false;
      }, 400);
      openStatusPanel();
      return;
    }
    if (moved) {
      statusState.dragSuppressClick = true;
      later(() => {
        statusState.dragSuppressClick = false;
      }, 400);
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
      // 指针点击统一在 pointerup 里处理（避免手机端 click 延迟导致误触）；这里只保留键盘触发的 click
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
  updateTabSide();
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
