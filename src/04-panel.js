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
