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
- **宽纹黑脉绡蝶** (*Greta oto*)：全透明玻璃膜翅 · 墨黑翅尖纯白斜斑与后翅红褐铜边
- **玫瑰粉透翅蝶** (*Cithaerias pireta*)：雨林幽灵蝶 · 水晶轻纱前翅与后翅珊瑚玫瑰粉霞
- **中华枯叶蝶** (*Kallima inachus*)：宝蓝绸面 + 前翅明艳金橘弧带与双白点 · 合翅化作秋日枯叶
- **马达加斯加日落蛾** (*Chrysiridia rhipheus*)：前翅墨黑翡翠纹 + 后翅日落橘玫红与三叉白流苏尾
- **月神丝尾** (*Actias luna*)：玉青半透轻纱 · 超长双丝带尾与弦月眼纹
- **太阳闪蝶** (*Morpho hecuba*)：前翅炽热铜橘与象牙金楔 · 后翅雪白渐变深邃丝绒黑
- **绿鸟翼凤蝶** (*Ornithoptera priamus*)：墨黑丝绒前翅配翠绿光带 · 翠绿黑点后翅与金黄腹部
- **紫斑蝶** (*Euploea mulciber*)：深邃暗夜靛紫丝绒 · 翅缘发光冰蓝与珍珠白星群
- **帝王蝶** (*Danaus plexippus*)：经典落日橘红彩色玻璃黑脉 · 双排白星边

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
