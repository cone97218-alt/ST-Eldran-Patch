/* ================= 补丁 1：对话框布局（接管原正则的 replaceString） ================= */
const DLG_MARK = '/*ST-ELDRAN-PATCH-DIALOGUE*/';
const LS_DLG_BACKUP = 'st-eldran-patch:dialogue-backup:v1';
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

function dlgMarkup(p) {
  return '<div class="emo-' + p + '-dialogue" data-char="$1" data-mood="$2">\n' +
    '  <div class="emo-' + p + '-head">\n' +
    '    <div class="emo-' + p + '-avatar-side">\n' +
    '      <div class="emo-' + p + '-avatar-img">\n' +
    '        <div class="emo-' + p + '-avatar-photo"></div>\n' +
    '        <div class="emo-' + p + '-face">\n' +
    '          <div class="emo-' + p + '-eye emo-' + p + '-eye-l"></div>\n' +
    '          <div class="emo-' + p + '-eye emo-' + p + '-eye-r"></div>\n' +
    '          <div class="emo-' + p + '-mouth"></div>\n' +
    '          <div class="emo-' + p + '-sweat"></div>\n' +
    '          <div class="emo-' + p + '-tear emo-' + p + '-tear-l"></div>\n' +
    '          <div class="emo-' + p + '-tear emo-' + p + '-tear-r"></div>\n' +
    '          <div class="emo-' + p + '-blush emo-' + p + '-blush-l"></div>\n' +
    '          <div class="emo-' + p + '-blush emo-' + p + '-blush-r"></div>\n' +
    '        </div>\n' +
    '      </div>\n' +
    '    </div>\n' +
    '    <div class="emo-' + p + '-name-row">\n' +
    '      <div class="emo-' + p + '-name-plate">$1</div>\n' +
    '      <div class="emo-' + p + '-favor-plate" data-favor="$3">\n' +
    '        <span class="emo-' + p + '-favor-bar">\n' +
    '          <span class="emo-' + p + '-favor-fill" style="width:calc(max($3, -1 * $3) * 1%);"></span>\n' +
    '        </span>\n' +
    '      </div>\n' +
    '    </div>\n' +
    '  </div>\n\n' +
    '  <div class="emo-' + p + '-text">\n' +
    '    <span class="emo-' + p + '-corner emo-' + p + '-corner-tl"></span>\n' +
    '    <span class="emo-' + p + '-corner emo-' + p + '-corner-tr"></span>\n' +
    '    <span class="emo-' + p + '-corner emo-' + p + '-corner-bl"></span>\n' +
    '    <span class="emo-' + p + '-corner emo-' + p + '-corner-br"></span>\n\n' +
    '    <div class="emo-' + p + '-cn">$4</div>\n' +
    '  </div>\n' +
    '</div>\n\n';
}

function dlgOverrideCss(p, fs) {
  const c = '.emo-' + p;
  return '\n' + DLG_MARK + '\n' +
    '/* 新布局：头像与名牌同一行，文本框独占一行通栏加宽；字号由补丁设置控制 */\n' +
    c + '-dialogue { --st-ep-fs: ' + fs + 'px; flex-direction: column; align-items: stretch; width: 100%; max-width: 100%; gap: 8px; font-size: var(--st-ep-fs); }\n' +
    c + '-head { display: flex; align-items: center; gap: 12px; width: 100%; min-width: 0; }\n' +
    c + '-avatar-side { flex: 0 0 68px; width: 68px; min-width: 68px; height: 68px; }\n' +
    c + '-avatar-img { width: 68px; height: 68px; border-radius: 9px; }\n' +
    c + '-face { position: absolute; left: 50%; top: 50%; width: 78px; height: 78px; margin: 0; transform: translate(-50%, -50%) scale(.74); transform-origin: center center; }\n' +
    c + '-name-row { flex: 1 1 auto; min-width: 0; margin-bottom: 0; flex-wrap: wrap; align-items: center; gap: 8px; }\n' +
    c + '-name-plate { min-height: 34px; padding: 0 12px; font-size: calc(var(--st-ep-fs) - 1px); }\n' +
    c + '-favor-plate { min-height: 34px; padding: 0 10px; margin-left: auto; }\n' +
    c + '-favor-bar { width: 72px; height: 8px; }\n' +
    c + '-text { display: block; width: 100%; max-width: 100%; }\n' +
    c + '-cn { font-size: var(--st-ep-fs); }\n' +
    '@media (max-width: 520px) {\n' +
    '  ' + c + '-dialogue { gap: 7px; }\n' +
    '  ' + c + '-head { gap: 10px; }\n' +
    '  ' + c + '-avatar-side, ' + c + '-avatar-img { width: 56px; min-width: 56px; height: 56px; }\n' +
    '  ' + c + '-face { transform: translate(-50%, -50%) scale(.62); }\n' +
    '  ' + c + '-name-plate { min-height: 30px; padding: 0 9px; font-size: calc(var(--st-ep-fs) - 1px); letter-spacing: 1.5px; }\n' +
    '  ' + c + '-favor-plate { min-height: 30px; padding: 0 8px; }\n' +
    '  ' + c + '-favor-bar { width: 56px; height: 7px; }\n' +
    '  ' + c + '-text { padding: 10px 12px 11px; }\n' +
    '}\n';
}

function buildPatchedDlg(original, p) {
  const orig = String(original || '');
  const i = orig.indexOf('<style>');
  if (i < 0) return '';
  const css = orig.slice(i);
  const endIdx = css.lastIndexOf('</style>');
  if (endIdx < 0) return '';
  const override = dlgOverrideCss(p, dlgFontSize());
  const newCss = css.slice(0, endIdx) + override + css.slice(endIdx);
  return dlgMarkup(p) + newCss;
}

function readDlgBackup() {
  try {
    const raw = hostWin.localStorage.getItem(LS_DLG_BACKUP);
    const o = raw ? JSON.parse(raw) : null;
    return o && typeof o === 'object' ? o : null;
  } catch (e) {
    return null;
  }
}

function writeDlgBackup(b) {
  try {
    if (b) hostWin.localStorage.setItem(LS_DLG_BACKUP, JSON.stringify(b));
    else hostWin.localStorage.removeItem(LS_DLG_BACKUP);
  } catch (e) {}
}

async function applyDialogue() {
  try {
    if (typeof updateTavernRegexesWith !== 'function' || typeof getTavernRegexes !== 'function') return;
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
          let orig = backup && typeof backup[d.p] === 'string' ? backup[d.p] : '';
          if (!orig) {
            const cur = String(r.replace_string || '');
            if (cur.indexOf(DLG_MARK) >= 0) return;
            orig = cur;
            if (!backup) backup = {};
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
          await updateTavernRegexesWith((l) => l.map((r) => (r && patch[r.script_name] !== undefined ? Object.assign({}, r, { replace_string: patch[r.script_name] }) : r)), { type: 'character', name: 'current' });
        }
      } else if (backup) {
        let need = false;
        DLG_DEFS.forEach((d) => {
          if (typeof backup[d.p] === 'string') need = true;
        });
        if (need) {
          await updateTavernRegexesWith((l) => l.map((r) => {
            if (!r) return r;
            const d = DLG_DEFS.find((x) => x.name === r.script_name);
            if (d && typeof backup[d.p] === 'string' && String(r.replace_string || '').indexOf(DLG_MARK) >= 0) {
              return Object.assign({}, r, { replace_string: backup[d.p] });
            }
            return r;
          }), { type: 'character', name: 'current' });
        }
        writeDlgBackup(null);
      }
    } finally {
      dlgState.busy = false;
      if (dlgState.pending) {
        dlgState.pending = false;
        later(() => applyDialogue(), 120);
      }
    }
  } catch (e) {
    console.warn('[ST-Eldran-Patch] 对话框正则更新失败', e);
    dlgState.busy = false;
  }
}
