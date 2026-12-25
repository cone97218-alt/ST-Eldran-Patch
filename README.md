# ST-Eldran-Patch · 艾尔德兰角色卡前端补丁

单个酒馆助手脚本（热更新），只针对这一张角色卡：不改卡文件、不改世界书内容、不改变量结构。

## 入口

魔法棒菜单（扩展菜单）只多出一项：**艾尔德兰补丁** → 打开「补丁设置」面板，里面集中放所有补丁开关与选项。

## 补丁清单（面板内开关）

| 补丁 | 默认 | 说明 |
| --- | --- | --- |
| 对白·心理布局修正 | 开 | 样式接管正则「对话框·对白」「对话框·心理」：头像与名牌同一行、文本框通栏加宽。不改原正则。 |
| 状态栏独立面板 | 开 | 停用原正则「状态栏（MVU）」（正文不再显示），改为独立面板显示最新一楼数据，功能不变。调出方式二选一：侧边栏（屏幕边缘可拖拽小标签，可拖到左/右边缘或其他位置，默认贴左隐藏，点一下展开）/ 快捷命令（输入框发 `/成长日志`）。面板尺寸可选：窗口 / 全屏。关闭补丁会恢复原正则。 |
| 地图弹窗 | 开 | 点状态栏里的「地图」不再发送消息生成新楼层，直接弹出地图浮层；地图内操作走原逻辑。原卡关键词入口保持原样。 |
| MVU 变量解析（副 API 异步接管） | 关 | 见下。 |

## MVU 变量解析（副 API 异步接管）

开启后：

1. **标记剔除**：主 AI 回复里配置的标签块（默认 `<UpdateVariable>…</UpdateVariable>`）会从楼层里剔除（不进历史、不发给主 AI），同时写入一条 promptOnly 正则兜底（`艾尔德兰补丁·主对话剔除标记`），从发给主 AI 的提示词里删掉这些块。
2. **变量更新只走副 API**：主回复显示后，补丁在后台异步把「当前变量 + 本轮剧情 + 角色卡 [mvu_update] 规则」发给副 API，要求只返回 `<UpdateVariable><JSONPatch>…</JSONPatch></UpdateVariable>`；拿到后用 `Mvu.parseMessage` 解析、`Mvu.replaceMvuData` 写回本楼消息变量（成长纪念册 / 艾拉 / 状态栏都会收到 MVU 事件并刷新）。
3. **副 API 渠道**：在面板里从 ST-API 的渠道列表里选择渠道（和可选模型），直接请求该渠道的 `/chat/completions`。

接管原理：MVU 的更新入口是 `MESSAGE_RECEIVED` 时读取楼层文本里的 `<UpdateVariable>`。补丁的 `MESSAGE_RECEIVED` 处理器先把标记块从楼层文本里剔除并写回，MVU 读到的是干净正文 → 当轮不产生更新；随后补丁用 MVU 暴露的 `Mvu.parseMessage` / `Mvu.replaceMvuData` 把副 API 的 JSONPatch 写进去。若检测到主模型已经直接写入变量（处理器顺序落后），本次副 API 解析会自动跳过并提示。

## 目录

- `src/`：补丁源码（按文件名顺序拼接进同一个 IIFE）
- `scripts/build.mjs`：拼包 → `node --check` → 生成 `dist/st-eldran-patch.js` 与 `dist/version.json`
- `loader/loader.js`：热更新 Loader（GitHub raw / jsDelivr 镜像 + 本地缓存 + 手动刷新）
- `dist/`：构建产物（入库）

## 发布

```bash
node scripts/build.mjs
git add -A && git commit -m "feat: xxx (v0.x.x)" && git push
```
