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
#st-eldran-patch-panel .st-ep-mvu { display: none; }
#st-eldran-patch-panel .st-ep-mvu.show { display: block; }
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
          '<div class="st-ep-hint"><b>原版</b>：卡里原始样式，不做任何改动；<b>原版 · 布局修正</b>：原版外观 + 头像/名牌同行、文本框通栏；<b>像素暗黑</b>：像素风重制（心理框为暗黑像素、支持 $5 附注与振假名；对白框为原版浅色羊皮纸配色的像素风）。</div>' +
          '<div class="st-ep-label" style="margin-top:10px">对话框字号 <span id="st-ep-dlg-fs-val">14px</span></div>' +
          '<input type="range" id="st-ep-dlg-fs" min="11" max="22" step="1" value="14" style="width:100%;accent-color:#3d5a48">' +
          '<div class="st-ep-hint">对白与心理的文本字号（11–22px），两套样式都生效；松手后应用，会更新一次正则并刷新聊天。</div>' +
        '</div>' +
        '<div class="st-ep-mini">' +
          '<div class="st-ep-name">内置振假名（汉字[かな] → ruby，像素样式配套）</div>' +
          '<button type="button" class="st-ep-sw" data-key="ruby" role="switch" aria-label="内置振假名"></button>' +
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
        '<div class="st-ep-row">' +
          '<div class="st-ep-info"><div class="st-ep-name">MVU 变量解析（副 API 接管）</div><div class="st-ep-desc">接管 MVU 原生的「额外模型解析」：带 [mvu_update] 的世界书条目不发给主 AI，改由副 API 根据正文单独生成变量更新。</div></div>' +
          '<button type="button" class="st-ep-sw" data-key="mvuTakeover" role="switch" aria-label="MVU 变量解析"></button>' +
        '</div>' +
        '<div class="st-ep-mvu" id="st-ep-mvu-box">' +
          '<div class="st-ep-block">' +
            '<label class="st-ep-label" for="st-ep-mvu-channel">副 API 渠道（ST-API）</label>' +
            '<select id="st-ep-mvu-channel"></select>' +
          '</div>' +
          '<div class="st-ep-block">' +
            '<label class="st-ep-label" for="st-ep-mvu-model">模型</label>' +
            '<select id="st-ep-mvu-model"></select>' +
          '</div>' +
          '<div class="st-ep-mini">' +
            '<div class="st-ep-name">异步非阻塞解析（推荐开）</div>' +
            '<button type="button" class="st-ep-sw" data-key="mvuNonBlocking" role="switch" aria-label="异步非阻塞解析"></button>' +
          '</div>' +
          '<div class="st-ep-block">' +
            '<label class="st-ep-label" for="st-ep-mvu-trigger">触发标签（可选，正则）</label>' +
            '<input type="text" id="st-ep-mvu-trigger" placeholder="留空＝每条 AI 回复都解析">' +
          '</div>' +
          '<div class="st-ep-block">' +
            '<label class="st-ep-label" for="st-ep-mvu-minchars">最小请求字数（可选）</label>' +
            '<input type="text" id="st-ep-mvu-minchars" placeholder="0">' +
          '</div>' +
          '<div class="st-ep-hint">' +
            '开启后由 MVU 原生逻辑接管：带 <b>[mvu_update]</b> 的词条只发给副 API（不发给主 AI），带 <b>[mvu_plot]</b> 的词条只发给主 AI，其余两边都发；主 AI 不再需要输出变量更新块，变量更新由副 API 根据正文在后台异步生成并写回。' +
            '<br>渠道与密钥直接取自 ST-API；切换渠道后会自动写入 MVU 设置（如未生效刷新一次页面即可）。' +
          '</div>' +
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
        if (opt === 'psySkin' && val === 'pixel') {
          settings.ruby = true;
          if (String(settings.dialogueFont || '14') === '14') settings.dialogueFont = '16';
        }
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
      if (v === 'pixel') {
        settings.ruby = true;
        if (String(settings.dialogueFont || '14') === '14') settings.dialogueFont = '16';
      }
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
  const channelSel = el.querySelector('#st-ep-mvu-channel');
  if (channelSel) {
    channelSel.addEventListener('change', () => {
      settings.mvuChannel = channelSel.value || '';
      settings.mvuModel = '';
      saveSettings();
      populateMvuChannels();
      applyAll();
    });
  }
  const modelSel = el.querySelector('#st-ep-mvu-model');
  if (modelSel) {
    modelSel.addEventListener('change', () => {
      settings.mvuModel = modelSel.value || '';
      saveSettings();
      applyAll();
    });
  }
  const trigInp = el.querySelector('#st-ep-mvu-trigger');
  if (trigInp) {
    trigInp.addEventListener('change', () => {
      settings.mvuTrigger = trigInp.value || '';
      saveSettings();
      applyAll();
    });
  }
  const minInp = el.querySelector('#st-ep-mvu-minchars');
  if (minInp) {
    minInp.addEventListener('change', () => {
      settings.mvuMinChars = minInp.value || '0';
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

function populateMvuChannels() {
  if (!panelEl) return;
  const sel = panelEl.querySelector('#st-ep-mvu-channel');
  const modSel = panelEl.querySelector('#st-ep-mvu-model');
  if (!sel || !modSel) return;
  const profiles = listStApiProfiles();
  let html = '<option value="">（未选择：请先在 ST-API 里配置渠道）</option>';
  profiles.forEach((p) => {
    html += '<option value="' + escHtml(p.id) + '">' + escHtml(p.name) + (p.model ? ' · ' + escHtml(p.model) : '') + '</option>';
  });
  if (settings.mvuChannel && !profiles.some((p) => p.id === settings.mvuChannel)) {
    html += '<option value="' + escHtml(settings.mvuChannel) + '">' + escHtml(settings.mvuChannel) + '（ST-API 里未找到）</option>';
  }
  sel.innerHTML = html;
  sel.value = settings.mvuChannel || '';
  const cur = profiles.find((p) => p.id === settings.mvuChannel);
  const models = cur && Array.isArray(cur.models) ? cur.models.slice() : [];
  if (cur && cur.model && models.indexOf(cur.model) < 0) models.unshift(cur.model);
  let mh = '<option value="">默认（' + escHtml((cur && cur.model) || '渠道默认模型') + '）</option>';
  models.forEach((m) => {
    mh += '<option value="' + escHtml(m) + '">' + escHtml(m) + '</option>';
  });
  modSel.innerHTML = mh;
  modSel.value = settings.mvuModel || '';
  if (modSel.value !== (settings.mvuModel || '')) modSel.value = '';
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
  const box = panelEl.querySelector('#st-ep-mvu-box');
  if (box) box.classList.toggle('show', !!settings.mvuTakeover);
  const trigInp = panelEl.querySelector('#st-ep-mvu-trigger');
  if (trigInp && hostDoc.activeElement !== trigInp) trigInp.value = settings.mvuTrigger || '';
  const minInp = panelEl.querySelector('#st-ep-mvu-minchars');
  if (minInp && hostDoc.activeElement !== minInp) minInp.value = settings.mvuMinChars || '0';
}

function openPanel() {
  ensurePanel();
  populateMvuChannels();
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
