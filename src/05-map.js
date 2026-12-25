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
