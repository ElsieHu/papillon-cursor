<p align="center">
  <img src="./docs/logo-nobg.svg" width="108" height="106" alt="Papillon Logo" />
</p>

<h1 align="center">Papillon Cursor</h1>

<p align="center">
  让你的鼠标化作一只真正会扇翅、滑翔、合翅小憩的优雅蝴蝶（支持 macOS & Windows）
</p>

<p align="center">
  <a href="https://elsiehu.github.io/papillon-cursor/"><strong>✨ 在线试玩预览</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/ElsieHu/papillon-cursor/releases"><strong>⬇️ 下载桌面版（Mac / Windows）</strong></a>
</p>

<p align="center">
  <img src="./docs/preview-v4.gif" alt="Papillon 五种蝴蝶实时扇翅预览" width="780" />
</p>

---

## 这是什么？

**Papillon** 是一款轻量的桌面蝴蝶动态指针。蝴蝶采用实时 2.5D/3D 程序化扇翅物理渲染，会根据你的鼠标动作自然变化：

- **移动** → 优雅漫飞、入弯侧倾，松手减速自动**顺风滑翔**
- **点击** → 轻盈俯冲并洒出细碎微光鳞粉；**右键 / 双击** → 空中旋舞
- **上下滚动** → 向下**乘风滑降** / 向上**轻盈攀升**
- **拖拽** → 沉稳舒展的从容牵引扇翅
- **静止 3 秒** → 缓缓落定**合翅小憩**，偶尔如呼吸般轻轻微张

内置 **10 种真实世界代表名蝶**（翅形、质感与自然故事各具特色）：
- **光明女神闪蝶** (*Morpho helena*)：秘鲁国蝶 · 电光宝蓝中央柔美羽化的圣洁白光带
- **宽纹黑脉绡蝶** (*Greta oto*)：空灵水晶透明膜翅 · 纤细红褐焦糖框与前缘白斑
- **玫瑰粉透翅蝶** (*Cithaerias pireta*)：雨林幽灵蝶 · 轻纱透翅与水彩晕染玫瑰粉霞
- **中华枯叶蝶** (*Kallima inachus*)：宝蓝绸面 + 前翅明艳金橘弧带与双白点 · 合翅化作秋日枯叶
- **日落燕尾** (*Chrysiridia rhipheus*)：丝绒黑底流动翡翠/鎏金/玫红虹彩 + 三叉白流苏尾
- **月神丝尾** (*Actias luna*)：玉青半透轻纱 · 超长双丝带尾与弦月眼纹
- **黑金碧凤蝶** (*Papilio bianor*)：暗夜天鹅绒黑翅 · 孔雀翡翠虹彩与鎏金星月
- **琥珀金凤蝶** (*Papilio machaon*)：明朗暖金琥珀 · 修长镰刀前翅与优雅燕尾飘带
- **冰晶蓝灰蝶** (*Polyommatus bellargus*)：小巧天空冰蓝丝绒 · 整圈纯白柔和羽状流苏花边
- **暮紫幻蝶** (*Apatura iris*)：柔雾丁香紫过渡深暮紫罗兰 · 珍珠月光星斑

支持独立 **偏好设置窗口**，可自由调节**蝴蝶大小、跟随速度（支持紧跟无延迟）、光点大小（护眼清晰度）**与微光鳞粉。

---

## 下载与使用

前往右侧 **[Releases 页面](https://github.com/ElsieHu/papillon-cursor/releases)** 下载最新版本：

### macOS
1. 下载并解压 **`Papillon-macOS.zip`**，得到 `Papillon.app`（可直接拖进「应用程序」文件夹）。
2. 双击打开（首次打开如遇安全提示，**右键 → 打开**即可）。
3. 顶部状态栏会出现一只同步当前蝶种的侧面小蝴蝶，点击可切换品种、大小、开关柔光指针与微光鳞粉。
4. 退出或暂停时会自动恢复系统原生箭头。

### Windows
1. 下载 **`Papillon-Windows.exe`**（免安装单文件便携版）。
2. 直接双击运行即可在桌面上看到蝴蝶伴飞；右键右下角任务栏托盘图标可切换蝴蝶品种、大小与退出。

---

## 添加你自己的蝴蝶样式

所有蝴蝶品种均以独立 JSON 文件存放在 [`species/`](./species) 目录中，支持自由扩展：

1. 在菜单栏点击 **「设置 → 自定义蝴蝶文件夹…」**。
2. 复制一份 [`species/morpho.json`](./species/morpho.json) 放进去，按需修改翅型、配色与鳞粉颜色，再点 **「重新扫描品种」** 即可生效。

详细字段说明见 [`species/README.md`](./species/README.md)。
