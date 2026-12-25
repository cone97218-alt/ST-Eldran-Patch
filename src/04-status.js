/* ================= 补丁 3：状态栏独立面板（原状态栏直出 / 可拖拽标签 / 斜杠命令） ================= */
const STATUS_REGEX_NAME = '状态栏（MVU）';
const HIDE_REGEX_ID = 'st-eldran-patch-hide-placeholder';
const HIDE_REGEX_NAME = '艾尔德兰补丁·隐藏状态栏占位符';
const STATUS_SLASH = '成长日志';
const LS_STATUS_TAB = 'st-eldran-patch:status-tab:v1';

const GIFT_SVG = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.9' stroke-linecap='round' stroke-linejoin='round'><rect x='3' y='8' width='18' height='4' rx='1'/><path d='M5 12v8h14v-8'/><path d='M12 8v12'/><path d='M12 8c-1.9 0-3.6-1-3.6-2.5 0-1 .9-1.5 1.9-1.2C11.5 4.6 12 6.3 12 8z'/><path d='M12 8c1.9 0 3.6-1 3.6-2.5 0-1-.9-1.5-1.9-1.2C12.5 4.6 12 6.3 12 8z'/></svg>";
const GIFT_SPAN = '<span class="st-ep-gift" aria-hidden="true"></span>';
const GIFT_URL = 'url("data:image/svg+xml;utf8,' + encodeURIComponent(GIFT_SVG) + '")';
const RERUN_BTN_HTML = '<button type="button" id="st-ep-mvu-rerun" title="变量自查与重跑（用副 API 重新核对本楼变量）" aria-label="变量自查与重跑"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 4v5h-5"/></svg></button>';

const STATUS_INNER_CSS =
  'html, body { margin: 0 !important; padding: 0 !important; background: transparent !important; }\n' +
  'html { overflow-x: hidden !important; }\n' +
  '#eldran-status { margin: 6px auto !important; }\n' +
  '.st-ep-gift { display: inline-block; width: 1.02em; height: 1.02em; margin-right: .26em; vertical-align: -.15em; background: currentColor; -webkit-mask: ' + GIFT_URL + ' center/contain no-repeat; mask: ' + GIFT_URL + ' center/contain no-repeat; }\n' +
  '#eldran-status .st-ep-title-row { display: inline-flex; align-items: center; gap: 6px; min-width: 0; max-width: 100%; }\n' +
  '#eldran-status .st-ep-title-row #es-sum-title { width: auto !important; min-width: 0; flex: 0 1 auto; }\n' +
  '#eldran-status #st-ep-mvu-rerun { appearance: none; -webkit-appearance: none; flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; min-width: 24px; padding: 0; margin: 0; box-sizing: border-box; border: 1px solid #b9a16d; border-radius: 50%; background: rgba(255,250,240,.85); color: #3d5a48; line-height: 0; cursor: pointer; vertical-align: middle; box-shadow: 0 1px 2px rgba(80,60,30,.15); transition: background .15s ease, box-shadow .15s ease, transform .15s ease; }\n' +
  '#eldran-status #st-ep-mvu-rerun:hover { background: #f3e8cf; box-shadow: 0 0 0 2px rgba(164,118,48,.22); }\n' +
  '#eldran-status #st-ep-mvu-rerun:active { transform: scale(.92); }\n' +
  '#eldran-status #st-ep-mvu-rerun svg { width: 14px; height: 14px; display: block; pointer-events: none; }\n' +
  '#eldran-status #st-ep-mvu-rerun.busy { pointer-events: none; opacity: .85; }\n' +
  '#eldran-status #st-ep-mvu-rerun.busy svg { animation: st-ep-spin 1s linear infinite; }\n' +
  '@keyframes st-ep-spin { to { transform: rotate(360deg); } }\n';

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
      if (t.closest('#st-ep-mvu-rerun')) {
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        runMvuSelfCheck();
        return;
      }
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

function setRerunBusy(busy) {
  let d = null;
  try {
    d = statusState.frame && statusState.frame.contentDocument;
  } catch (e) {}
  const btn = d && d.getElementById ? d.getElementById('st-ep-mvu-rerun') : null;
  if (btn) btn.classList.toggle('busy', !!busy);
}

function buildStatusDoc(raw) {
  let html = applyMacros(raw);
  if (settings.giftIcon) html = html.replace(/🎁\s*/g, GIFT_SPAN);
  html = html.replace(/<details\b([^>]*\bid=["']es-details["'][^>]*)>/i, (m, attrs) => {
    let a = String(attrs).replace(/\sopen(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/i, '');
    if (statusState.detailsOpen) a += ' open';
    return '<details' + a + '>';
  });
  html = html.replace(/(<span\s+id=["']es-sum-title["'][^>]*>[\s\S]*?<\/span>)/i, '<span class="st-ep-title-row">$1' + RERUN_BTN_HTML + '</span>');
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
