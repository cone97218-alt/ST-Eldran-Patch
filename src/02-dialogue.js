/* ================= 补丁 1：对话框样式（内置样式包，接管原正则的 findRegex / replaceString） ================= */
const DLG_MARK = '/*ST-ELDRAN-PATCH-DIALOGUE*/';
const DLG_PIXEL_MARK = '/*ST-ELDRAN-PATCH-PIXEL*/';
const LS_DLG_BACKUP = 'st-eldran-patch:dialogue-backup:v3';
const LS_DLG_BACKUP_V2 = 'st-eldran-patch:dialogue-backup:v2';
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

function dlgSkinOf(p) {
  const v = p === 'psy' ? settings.psySkin : settings.dlgSkin;
  if (v === 'original') return 'original';
  if (v === 'pixel' && DLG_PIXEL_SKIN[p]) return 'pixel';
  return 'classic';
}

function dlgFindFor(p, skinId, bilingual) {
  if (p === 'psy') {
    if (skinId === 'pixel') return bilingual ? DLG_PIXEL_SKIN.psy.find : DLG_PIXEL_PSY_FIND_PLAIN;
    return bilingual ? DLG_PSY_FIND_BILINGUAL : DLG_ORIG_FIND.psy;
  }
  return bilingual ? DLG_DLG_FIND_BILINGUAL : DLG_ORIG_FIND.dlg;
}

/* ---- 内部功能：双语（$5 译文行，上方原文 + 中间虚线 + 下方译文） ---- */
const DLG_BILINGUAL_MARK = '/*ST-ELDRAN-PATCH-BILINGUAL*/';

function stripTransDiv(tpl, p) {
  const c = 'emo-' + p;
  const re = new RegExp('\\s*<div class="' + c + '-cn ' + c + '-trans">\\$5<\\/div>', 'g');
  return String(tpl || '').replace(re, '');
}

function addTransDiv(tpl, p) {
  const c = 'emo-' + p;
  let s = stripTransDiv(tpl, p);
  const re = new RegExp('(<div class="' + c + '-cn">\\$4<\\/div>)');
  if (!re.test(s)) return s;
  return s.replace(re, '$1\n      <div class="' + c + '-cn ' + c + '-trans">$5</div>');
}

function transCss(p) {
  const c = '.emo-' + p;
  if (p === 'psy') {
    return '\n' + DLG_BILINGUAL_MARK + '\n' +
      c + '-trans { margin-top: 6px; padding-top: 6px; border-top: 1px dashed rgba(160,138,95,.5); color: #a89e88; font-size: .92em; line-height: 1.6; }\n' +
      c + '-trans:empty { display: none; }\n';
  }
  return '\n' + DLG_BILINGUAL_MARK + '\n' +
    c + '-trans { margin-top: 6px; padding-top: 6px; border-top: 1px dashed #c9b78f; color: #7a6a52; font-size: .92em; line-height: 1.6; }\n' +
    c + '-trans:empty { display: none; }\n';
}

function applyBilingualToTemplate(tpl, p, on, isPixel) {
  let s = String(tpl || '');
  if (on) {
    s = addTransDiv(s, p);
    if (!isPixel) {
      const end = s.lastIndexOf('</style>');
      if (end >= 0) s = s.slice(0, end) + transCss(p) + s.slice(end);
    }
  } else {
    s = stripTransDiv(s, p);
  }
  return s;
}

function stripBilingualPatch(text, p) {
  let s = stripTransDiv(text, p);
  let i = s.indexOf(DLG_BILINGUAL_MARK);
  if (i >= 0) {
    if (i > 0 && s.charAt(i - 1) === '\n') i -= 1;
    const end = s.indexOf('</style>', i);
    if (end >= 0) s = s.slice(0, i) + s.slice(end);
    else s = s.slice(0, i);
  }
  return s;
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

function pixelSkinCss(p, fs) {
  const c = '.emo-' + p;
  const trans = Math.max(11, fs - 3);
  return '\n' + DLG_PIXEL_MARK + '\n' +
    '/* 补丁：像素样式配套（字号跟随设置、空附注隐藏、振假名 ruby 样式） */\n' +
    c + '-dialogue { font-size: ' + fs + 'px; }\n' +
    c + '-cn { font-size: ' + fs + 'px; }\n' +
    c + '-trans { font-size: ' + trans + 'px; }\n' +
    c + '-trans:empty { display: none; }\n' +
    c + '-text ruby { ruby-position: over; }\n' +
    c + '-text rt { font-size: .58em; line-height: 1.1; letter-spacing: 0; color: #9fb0a8; }\n';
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
  if (i < 0) i = s.indexOf(DLG_PIXEL_MARK);
  if (i < 0) return s;
  if (i > 0 && s.charAt(i - 1) === '\n') i -= 1;
  const end = s.indexOf('</style>', i);
  if (end < 0) return s.slice(0, i);
  return s.slice(0, i) + s.slice(end);
}

function normalizeDlgOriginal(text, p) {
  let s = stripBilingualPatch(stripDlgOverride(text), p);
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

function buildPixelDlg(p) {
  const def = DLG_PIXEL_SKIN[p];
  if (!def || !def.replace) return '';
  const tpl = String(def.replace);
  const endIdx = tpl.lastIndexOf('</style>');
  if (endIdx < 0) return tpl;
  return tpl.slice(0, endIdx) + pixelSkinCss(p, dlgFontSize()) + tpl.slice(endIdx);
}

/* 内置样式对应的 findRegex（classic 用原卡备份） */
function dlgSkinFind(p, skinId, origFind) {
  if (skinId === 'pixel' && DLG_PIXEL_SKIN[p]) return DLG_PIXEL_SKIN[p].find;
  return origFind || DLG_ORIG_FIND[p];
}

/* ---- 原始正则备份（v3：同时保存 findRegex 与 replaceString） ---- */
function readDlgBackup() {
  try {
    const raw = hostWin.localStorage.getItem(LS_DLG_BACKUP);
    const o = raw ? JSON.parse(raw) : null;
    if (o && typeof o === 'object' && o.psy && typeof o.psy.replace === 'string') {
      const out = {};
      DLG_DEFS.forEach((d) => {
        const e = o[d.p] || {};
        out[d.p] = {
          find: typeof e.find === 'string' && e.find ? e.find : DLG_ORIG_FIND[d.p],
          replace: normalizeDlgOriginal(e.replace, d.p),
        };
      });
      return out;
    }
  } catch (e) {}
  for (const key of [LS_DLG_BACKUP_V2, LS_DLG_BACKUP_V1]) {
    try {
      const raw = hostWin.localStorage.getItem(key);
      const o = raw ? JSON.parse(raw) : null;
      if (o && typeof o === 'object' && typeof o.psy === 'string') {
        const out = {};
        DLG_DEFS.forEach((d) => {
          const rep = typeof o[d.p] === 'string' ? normalizeDlgOriginal(o[d.p], d.p) : DLG_CLASSIC_FALLBACK[d.p];
          out[d.p] = { find: DLG_ORIG_FIND[d.p], replace: rep };
        });
        return out;
      }
    } catch (e) {}
  }
  return null;
}

function writeDlgBackup(b) {
  try {
    if (b) hostWin.localStorage.setItem(LS_DLG_BACKUP, JSON.stringify(b));
    else hostWin.localStorage.removeItem(LS_DLG_BACKUP);
  } catch (e) {}
}

function isDlgPatchedText(text) {
  const s = String(text || '');
  return s.indexOf(DLG_MARK) >= 0 || s.indexOf(DLG_PIXEL_MARK) >= 0 || s.indexOf(DLG_BILINGUAL_MARK) >= 0;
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
      if (!backup) backup = {};
      let backupDirty = false;
      const patch = {};
      let need = false;
      DLG_DEFS.forEach((d) => {
        const r = list.find((x) => x && x.script_name === d.name);
        if (!r) return;
        const curFind = String(r.find_regex || '');
        const curRep = String(r.replace_string || '');
        let entry = backup[d.p];
        if (!entry || typeof entry.replace !== 'string' || !entry.replace) {
          let origRep;
          if (isDlgPatchedText(curRep)) {
            // 当前已是补丁写入的样式且本地无备份：用内置原卡模板兜底
            origRep = DLG_CLASSIC_FALLBACK[d.p];
          } else {
            origRep = normalizeDlgOriginal(curRep, d.p) || DLG_CLASSIC_FALLBACK[d.p];
          }
          const origFind = (curFind && curFind !== (DLG_PIXEL_SKIN[d.p] && DLG_PIXEL_SKIN[d.p].find)) ? curFind : DLG_ORIG_FIND[d.p];
          entry = { find: origFind || DLG_ORIG_FIND[d.p], replace: origRep };
          backup[d.p] = entry;
          backupDirty = true;
        }
        if (settings.dialogue) {
          const skinId = dlgSkinOf(d.p);
          const bi = !!settings.bilingual;
          let builtRep = '';
          let builtFind = entry.find || DLG_ORIG_FIND[d.p];
          if (skinId === 'original') {
            builtRep = applyBilingualToTemplate(entry.replace, d.p, bi, false);
            builtFind = bi ? dlgFindFor(d.p, 'original', true) : (entry.find || DLG_ORIG_FIND[d.p]);
          } else if (skinId === 'pixel') {
            builtRep = applyBilingualToTemplate(buildPixelDlg(d.p), d.p, bi, true);
            builtFind = dlgFindFor(d.p, 'pixel', bi);
          } else {
            builtRep = applyBilingualToTemplate(buildPatchedDlg(entry.replace, d.p), d.p, bi, false);
            builtFind = dlgFindFor(d.p, 'classic', bi);
          }
          if (!builtRep) return;
          if (curRep !== builtRep || curFind !== builtFind) {
            patch[d.name] = { find_regex: builtFind, replace_string: builtRep };
            need = true;
          }
        } else {
          // 关闭补丁：还原原始 findRegex / replaceString
          const isPatched = isDlgPatchedText(curRep) || curFind !== entry.find || curRep !== entry.replace;
          if (isPatched) {
            patch[d.name] = { find_regex: entry.find || DLG_ORIG_FIND[d.p], replace_string: entry.replace };
            need = true;
          }
        }
      });
      if (backupDirty) writeDlgBackup(backup);
      if (need) {
        await enqueueRegexUpdate(() => updateTavernRegexesWith(
          (l) => l.map((r) => {
            if (!r) return r;
            const p = patch[r.script_name];
            return p ? Object.assign({}, r, { find_regex: p.find_regex, replace_string: p.replace_string }) : r;
          }),
          { type: 'character', name: 'current' }
        ));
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

/* ---- 内置振假名正则（汉字[かな] → <ruby>），不需要手动导入 ---- */
const RUBY_REGEX_ID = 'st-eldran-patch-ruby';
const RUBY_REGEX_NAME = '艾尔德兰补丁·振假名';

function makeRubyRegex() {
  return {
    id: RUBY_REGEX_ID,
    script_name: RUBY_REGEX_NAME,
    enabled: true,
    find_regex: RUBY_DEF.find,
    replace_string: RUBY_DEF.replace,
    trim_strings: [],
    source: { user_input: true, ai_output: true, slash_command: false, world_info: false, reasoning: false },
    destination: { display: true, prompt: false },
    run_on_edit: true,
    min_depth: null,
    max_depth: null,
  };
}

let rubyRetry = 0;
async function applyRubyRegex() {
  try {
    if (typeof updateTavernRegexesWith !== 'function' || typeof getTavernRegexes !== 'function') {
      if (rubyRetry < 12) {
        rubyRetry += 1;
        later(() => applyRubyRegex(), 700);
      }
      return;
    }
    rubyRetry = 0;
    const on = !!(settings.ruby && settings.dialogue);
    const list = getCharRegexes();
    const cur = list.find((r) => r && (r.id === RUBY_REGEX_ID || r.script_name === RUBY_REGEX_NAME));
    if (on) {
      if (cur && cur.enabled && cur.find_regex === RUBY_DEF.find && cur.replace_string === RUBY_DEF.replace) return;
      await enqueueRegexUpdate(() => updateTavernRegexesWith(
        (l) => {
          const next = l.slice();
          const i = next.findIndex((r) => r && (r.id === RUBY_REGEX_ID || r.script_name === RUBY_REGEX_NAME));
          if (i < 0) next.push(makeRubyRegex());
          else next[i] = Object.assign({}, next[i], { enabled: true, find_regex: RUBY_DEF.find, replace_string: RUBY_DEF.replace });
          return next;
        },
        { type: 'character', name: 'current' }
      ));
    } else if (cur) {
      await enqueueRegexUpdate(() => updateTavernRegexesWith(
        (l) => l.filter((r) => !(r && (r.id === RUBY_REGEX_ID || r.script_name === RUBY_REGEX_NAME))),
        { type: 'character', name: 'current' }
      ));
    }
  } catch (e) {
    console.warn('[ST-Eldran-Patch] 振假名正则更新失败', e);
  }
}
