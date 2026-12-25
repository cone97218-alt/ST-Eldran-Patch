/* ================= 设置存取 ================= */
const DEFAULT_SETTINGS = { dialogue: true, opening: true };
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
  settings.dialogue = settings.dialogue !== false;
  settings.opening = settings.opening !== false;
  return settings;
}

function saveSettings() {
  try {
    hostWin.localStorage.setItem(LS_KEY, JSON.stringify({ dialogue: !!settings.dialogue, opening: !!settings.opening }));
  } catch (e) {}
}

function setSetting(key, value) {
  if (key !== 'dialogue' && key !== 'opening') return;
  settings[key] = !!value;
  saveSettings();
  applyAll();
}
