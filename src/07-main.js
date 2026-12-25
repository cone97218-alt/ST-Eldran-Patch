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
