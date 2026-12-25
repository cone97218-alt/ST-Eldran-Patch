/* ================= 设置存取 ================= */
const DEFAULT_SETTINGS = {
  dialogue: true,
  opening: true,
  statusPanel: true,
  statusMode: 'sidebar',
  statusSize: 'window',
  mapModal: true,
};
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
  ['dialogue', 'opening', 'statusPanel', 'mapModal'].forEach((k) => {
    settings[k] = settings[k] !== false;
  });
  if (settings.statusMode !== 'sidebar' && settings.statusMode !== 'command') settings.statusMode = 'sidebar';
  if (settings.statusSize !== 'window' && settings.statusSize !== 'fullscreen') settings.statusSize = 'window';
  return settings;
}

function saveSettings() {
  try {
    hostWin.localStorage.setItem(LS_KEY, JSON.stringify({
      dialogue: !!settings.dialogue,
      opening: !!settings.opening,
      statusPanel: !!settings.statusPanel,
      statusMode: settings.statusMode,
      statusSize: settings.statusSize,
      mapModal: !!settings.mapModal,
    }));
  } catch (e) {}
}

function setSetting(key, value) {
  if (!(key in DEFAULT_SETTINGS)) return;
  settings[key] = !!value;
  saveSettings();
  applyAll();
}
