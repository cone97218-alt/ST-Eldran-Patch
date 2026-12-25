/* ================= 补丁 1：对话框布局（样式接管） ================= */
const DIALOGUE_CSS = `
/* ===== 补丁：对话框布局（头像与名牌同一行，文本框独占一行通栏加宽） ===== */
html.eldran-patch-dialogue-on .emo-psy-dialogue,
html.eldran-patch-dialogue-on .emo-dlg-dialogue { display: grid !important; grid-template-columns: 68px minmax(0, 1fr) !important; grid-template-areas: "avatar name" "text text" !important; align-items: center !important; column-gap: 12px !important; row-gap: 8px !important; width: 100% !important; max-width: 100% !important; }
html.eldran-patch-dialogue-on .emo-psy-content,
html.eldran-patch-dialogue-on .emo-dlg-content { display: contents !important; }
html.eldran-patch-dialogue-on .emo-psy-avatar-side,
html.eldran-patch-dialogue-on .emo-dlg-avatar-side { grid-area: avatar !important; flex: none !important; width: 68px !important; min-width: 68px !important; height: 68px !important; align-self: center !important; }
html.eldran-patch-dialogue-on .emo-psy-avatar-img,
html.eldran-patch-dialogue-on .emo-dlg-avatar-img { width: 68px !important; height: 68px !important; border-radius: 9px !important; }
html.eldran-patch-dialogue-on .emo-psy-face,
html.eldran-patch-dialogue-on .emo-dlg-face { position: absolute !important; left: 50% !important; top: 50% !important; width: 78px !important; height: 78px !important; margin: 0 !important; transform: translate(-50%, -50%) scale(.74) !important; transform-origin: center center !important; }
html.eldran-patch-dialogue-on .emo-psy-name-row,
html.eldran-patch-dialogue-on .emo-dlg-name-row { grid-area: name !important; display: flex !important; align-items: center !important; flex-wrap: wrap !important; gap: 8px !important; margin-bottom: 0 !important; min-width: 0 !important; max-width: 100% !important; }
html.eldran-patch-dialogue-on .emo-psy-name-plate,
html.eldran-patch-dialogue-on .emo-dlg-name-plate { min-height: 34px !important; padding: 0 12px !important; font-size: 14px !important; }
html.eldran-patch-dialogue-on .emo-psy-favor-plate,
html.eldran-patch-dialogue-on .emo-dlg-favor-plate { min-height: 34px !important; padding: 0 10px !important; margin-left: auto !important; }
html.eldran-patch-dialogue-on .emo-psy-favor-bar,
html.eldran-patch-dialogue-on .emo-dlg-favor-bar { width: 72px !important; height: 8px !important; }
html.eldran-patch-dialogue-on .emo-psy-text,
html.eldran-patch-dialogue-on .emo-dlg-text { grid-area: text !important; display: block !important; width: 100% !important; max-width: 100% !important; }
@media (max-width: 520px) {
  html.eldran-patch-dialogue-on .emo-psy-dialogue,
  html.eldran-patch-dialogue-on .emo-dlg-dialogue { grid-template-columns: 56px minmax(0, 1fr) !important; column-gap: 10px !important; row-gap: 7px !important; }
  html.eldran-patch-dialogue-on .emo-psy-avatar-side,
  html.eldran-patch-dialogue-on .emo-dlg-avatar-side { width: 56px !important; min-width: 56px !important; height: 56px !important; }
  html.eldran-patch-dialogue-on .emo-psy-avatar-img,
  html.eldran-patch-dialogue-on .emo-dlg-avatar-img { width: 56px !important; height: 56px !important; }
  html.eldran-patch-dialogue-on .emo-psy-face,
  html.eldran-patch-dialogue-on .emo-dlg-face { transform: translate(-50%, -50%) scale(.62) !important; }
  html.eldran-patch-dialogue-on .emo-psy-name-plate,
  html.eldran-patch-dialogue-on .emo-dlg-name-plate { min-height: 30px !important; padding: 0 9px !important; font-size: 13px !important; letter-spacing: 1.5px !important; }
  html.eldran-patch-dialogue-on .emo-psy-favor-plate,
  html.eldran-patch-dialogue-on .emo-dlg-favor-plate { min-height: 30px !important; padding: 0 8px !important; }
  html.eldran-patch-dialogue-on .emo-psy-favor-bar,
  html.eldran-patch-dialogue-on .emo-dlg-favor-bar { width: 56px !important; height: 7px !important; }
  html.eldran-patch-dialogue-on .emo-psy-text,
  html.eldran-patch-dialogue-on .emo-dlg-text { padding: 10px 12px 11px !important; }
}
`;

function applyDialogue() {
  try {
    hostDoc.documentElement.classList.toggle('eldran-patch-dialogue-on', !!settings.dialogue);
  } catch (e) {}
}
