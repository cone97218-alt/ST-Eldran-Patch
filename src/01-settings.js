/* ================= 设置存取 ================= */
const DEFAULT_SETTINGS = {
  dialogue: true,
  dialogueFont: '14',
  psySkin: 'classic',
  dlgSkin: 'classic',
  ruby: false,
  statusPanel: true,
  statusMode: 'sidebar',
  statusSize: 'window',
  mapModal: true,
  giftIcon: true,
  mvuTakeover: false,
  mvuChannel: '',
  mvuModel: '',
  mvuNonBlocking: true,
  mvuTrigger: '',
  mvuMinChars: '0',
};
const BOOL_KEYS = ['dialogue', 'statusPanel', 'mapModal', 'giftIcon', 'ruby', 'mvuTakeover', 'mvuNonBlocking'];
const TEXT_KEYS = ['dialogueFont', 'psySkin', 'dlgSkin', 'mvuChannel', 'mvuModel', 'mvuTrigger', 'mvuMinChars'];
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
    settings[k] = k === 'mvuTakeover' ? settings[k] === true : settings[k] !== false;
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
