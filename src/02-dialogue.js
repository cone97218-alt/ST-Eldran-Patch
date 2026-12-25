/* ================= 补丁 1：对话框布局（在正则 replaceString 里追加 CSS 覆盖，不改原 HTML 结构） ================= */
const DLG_MARK = '/*ST-ELDRAN-PATCH-DIALOGUE*/';
const LS_DLG_BACKUP = 'st-eldran-patch:dialogue-backup:v2';
const LS_DLG_BACKUP_V1 = 'st-eldran-patch:dialogue-backup:v1';
const DLG_DEFS = [
  { name: '对话框·心理', p: 'psy' },
  { name: '对话框·对白', p: 'dlg' },
];
const dlgState = { busy: false, pending: false };

function dlgFontSize() {
  const n = parseInt(String(settings.dialogueFont || '14'), 10);
  if (!isFinite(n)) return 14;
  return Math.max(11, Math.min(22, n));
}

function dlgOverrideCss(p, fs) {
  const c = '.emo-' + p;
  return '\n' + DLG_MARK + '\n' +
    '/* 补丁：头像与名牌同一行、表情居中、好感条靠右、文本框独占一行通栏加宽；字号由补丁设置控制 */\n' +
    c + '-dialogue { --st-ep-fs: ' + fs + 'px; display: grid; grid-template-columns: 68px minmax(0, 1fr); grid-template-areas: "avatar name" "text text"; align-items: center; column-gap: 12px; row-gap: 8px; width: 100%; max-width: 100%; font-size: var(--st-ep-fs); }\n' +
    c + '-content { display: contents; }\n' +
    c + '-avatar-side { grid-area: avatar; flex: none; width: 68px; min-width: 68px; height: 68px; align-self: center; }\n' +
    c + '-avatar-img { width: 68px; height: 68px; border-radius: 9px; }\n' +
    c + '-face { position: absolute; left: 50%; top: 50%; width: 78px; height: 78px; margin: 0; transform: translate(-50%, -50%) scale(.74); transform-origin: center center; }\n' +
    c + '-name-row { grid-area: name; display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 0; min-width: 0; max-width: 100%; }\n' +
    c + '-name-plate { min-height: 34px; padding: 0 12px; font-size: calc(var(--st-ep-fs) - 1px); }\n' +
    c + '-favor-plate { min-height: 34px; padding: 0 10px; margin-left: auto; }\n' +
    c + '-favor-bar { width: 72px; height: 8px; }\n' +
    c + '-text { grid-area: text; display: block; width: 100%; max-width: 100%; }\n' +
    c + '-cn { font-size: var(--st-ep-fs); }\n' +
    '@media (max-width: 520px) {\n' +
    '  ' + c + '-dialogue { grid-template-columns: 56px minmax(0, 1fr); column-gap: 10px; row-gap: 7px; }\n' +
    '  ' + c + '-avatar-side, ' + c + '-avatar-img { width: 56px; min-width: 56px; height: 56px; }\n' +
    '  ' + c + '-face { transform: translate(-50%, -50%) scale(.62); }\n' +
    '  ' + c + '-name-plate { min-height: 30px; padding: 0 9px; font-size: calc(var(--st-ep-fs) - 1px); letter-spacing: 1.5px; }\n' +
    '  ' + c + '-favor-plate { min-height: 30px; padding: 0 8px; }\n' +
    '  ' + c + '-favor-bar { width: 56px; height: 7px; }\n' +
    '  ' + c + '-text { padding: 10px 12px 11px; }\n' +
    '}\n';
}

/* 原卡自带的对话框 HTML 结构（v0.6.0/v0.6.1 曾误删掉 .emo-*-content 包裹层，这里用于兜底还原） */
function dlgOriginalMarkup(p) {
  const c = 'emo-' + p;
  return '<div class="' + c + '-dialogue" data-char="$1" data-mood="$2">\n' +
    '  <div class="' + c + '-avatar-side">\n' +
    '    <div class="' + c + '-avatar-img">\n' +
    '      <div class="' + c + '-avatar-photo"></div>\n' +
    '      <div class="' + c + '-face">\n' +
    '        <div class="' + c + '-eye ' + c + '-eye-l"></div>\n' +
    '        <div class="' + c + '-eye ' + c + '-eye-r"></div>\n' +
    '        <div class="' + c + '-mouth"></div>\n' +
    '        <div class="' + c + '-sweat"></div>\n' +
    '        <div class="' + c + '-tear ' + c + '-tear-l"></div>\n' +
    '        <div class="' + c + '-tear ' + c + '-tear-r"></div>\n' +
    '        <div class="' + c + '-blush ' + c + '-blush-l"></div>\n' +
    '        <div class="' + c + '-blush ' + c + '-blush-r"></div>\n' +
    '      </div>\n' +
    '    </div>\n' +
    '  </div>\n\n' +
    '  <div class="' + c + '-content">\n' +
    '    <div class="' + c + '-name-row">\n' +
    '      <div class="' + c + '-name-plate">$1</div>\n' +
    '      <div class="' + c + '-favor-plate" data-favor="$3">\n' +
    '        <span class="' + c + '-favor-bar">\n' +
    '          <span class="' + c + '-favor-fill" style="width:calc(max($3, -1 * $3) * 1%);"></span>\n' +
    '        </span>\n' +
    '      </div>\n' +
    '    </div>\n\n' +
    '    <div class="' + c + '-text">\n' +
    '      <span class="' + c + '-corner ' + c + '-corner-tl"></span>\n' +
    '      <span class="' + c + '-corner ' + c + '-corner-tr"></span>\n' +
    '      <span class="' + c + '-corner ' + c + '-corner-bl"></span>\n' +
    '      <span class="' + c + '-corner ' + c + '-corner-br"></span>\n\n' +
    '      <div class="' + c + '-cn">$4</div>\n' +
    '    </div>\n' +
    '  </div>\n' +
    '</div>\n\n\n';
}

/* 去掉之前追加的覆盖块，还原原始 replaceString */
function stripDlgOverride(text) {
  let s = String(text || '');
  let i = s.indexOf(DLG_MARK);
  if (i < 0) return s;
  if (i > 0 && s.charAt(i - 1) === '\n') i -= 1;
  const end = s.indexOf('</style>', i);
  if (end < 0) return s.slice(0, i);
  return s.slice(0, i) + s.slice(end);
}

function normalizeDlgOriginal(text, p) {
  let s = stripDlgOverride(text);
  const i = s.indexOf('<style>');
  if (i < 0) return s;
  const head = s.slice(0, i);
  if (head.indexOf('emo-' + p + '-content') < 0) {
    s = dlgOriginalMarkup(p) + s.slice(i);
  }
  return s;
}

function buildPatchedDlg(original, p) {
  const orig = normalizeDlgOriginal(original, p);
  const i = orig.indexOf('<style>');
  if (i < 0) return '';
  const endIdx = orig.lastIndexOf('</style>');
  if (endIdx < 0) return '';
  const override = dlgOverrideCss(p, dlgFontSize());
  return orig.slice(0, endIdx) + override + orig.slice(endIdx);
}

function readDlgBackup() {
  try {
    const raw = hostWin.localStorage.getItem(LS_DLG_BACKUP);
    const o = raw ? JSON.parse(raw) : null;
    if (o && typeof o === 'object') return o;
  } catch (e) {}
  try {
    const raw1 = hostWin.localStorage.getItem(LS_DLG_BACKUP_V1);
    const o1 = raw1 ? JSON.parse(raw1) : null;
    if (o1 && typeof o1 === 'object') return o1;
  } catch (e) {}
  return null;
}

function writeDlgBackup(b) {
  try {
    if (b) hostWin.localStorage.setItem(LS_DLG_BACKUP, JSON.stringify(b));
    else hostWin.localStorage.removeItem(LS_DLG_BACKUP);
  } catch (e) {}
}

let dlgRetry = 0;
async function applyDialogue() {
  try {
    if (typeof updateTavernRegexesWith !== 'function' || typeof getTavernRegexes !== 'function') {
      if (dlgRetry < 12) {
        dlgRetry += 1;
        later(() => applyDialogue(), 700);
      }
      return;
    }
    dlgRetry = 0;
    if (dlgState.busy) {
      dlgState.pending = true;
      return;
    }
    dlgState.busy = true;
    try {
      const list = getCharRegexes();
      let backup = readDlgBackup();
      if (settings.dialogue) {
        const patch = {};
        let need = false;
        DLG_DEFS.forEach((d) => {
          const r = list.find((x) => x && x.script_name === d.name);
          if (!r) return;
          let orig = backup && typeof backup[d.p] === 'string' ? normalizeDlgOriginal(backup[d.p], d.p) : '';
          if (!orig) {
            orig = normalizeDlgOriginal(r.replace_string || '', d.p);
            if (!backup) backup = {};
            backup[d.p] = orig;
          } else if (backup && backup[d.p] !== orig) {
            backup[d.p] = orig;
          }
          const built = buildPatchedDlg(orig, d.p);
          if (!built) return;
          if (String(r.replace_string || '') !== built) {
            patch[d.name] = built;
            need = true;
          }
        });
        if (backup) writeDlgBackup(backup);
        if (need) {
          await enqueueRegexUpdate(() => updateTavernRegexesWith(
            (l) => l.map((r) => (r && patch[r.script_name] !== undefined ? Object.assign({}, r, { replace_string: patch[r.script_name] }) : r)),
            { type: 'character', name: 'current' }
          ));
        }
      } else if (backup) {
        let need = false;
        DLG_DEFS.forEach((d) => {
          if (typeof backup[d.p] === 'string') need = true;
        });
        if (need) {
          await enqueueRegexUpdate(() => updateTavernRegexesWith(
            (l) => l.map((r) => {
              if (!r) return r;
              const d = DLG_DEFS.find((x) => x.name === r.script_name);
              if (d && typeof backup[d.p] === 'string' && String(r.replace_string || '').indexOf(DLG_MARK) >= 0) {
                return Object.assign({}, r, { replace_string: normalizeDlgOriginal(backup[d.p], d.p) });
              }
              return r;
            }),
            { type: 'character', name: 'current' }
          ));
        }
        writeDlgBackup(null);
      }
    } finally {
      dlgState.busy = false;
      if (dlgState.pending) {
        dlgState.pending = false;
        later(() => applyDialogue(), 160);
      }
    }
  } catch (e) {
    console.warn('[ST-Eldran-Patch] 对话框正则更新失败', e);
    dlgState.busy = false;
  }
}
