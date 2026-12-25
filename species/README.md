# 如何添加新的蝴蝶样式 · Adding New Butterflies

`Papillon` 的所有蝴蝶品种都以独立 JSON 文件存放在本目录中，网页实验室、macOS 桌面端和 Windows 桌面端共享同一套数据。

## 添加步骤
1. 复制本目录中的任意一个 `.json` 文件（如 `morpho.json` 或 `swallowtail.json`），重命名为例如 `monarch.json`。
2. 修改里面的字段：
   - `id` / `name` / `latin` / `desc`：唯一标识与展示名称
   - `foreSegments` / `hindSegments`：前翅与后翅的 3 次贝塞尔曲线轮廓（右翅坐标，`x >= 0`，头部朝 `-y`）
   - `foreVeins` / `hindVeins`：翅脉路径
   - `dorsal` / `ventral`：翅面（正面）与翅背（反面）的渐变色、镶边、珍珠点、眼斑和透明度
   - `pollen`：点击或飞舞时洒出的微光鳞粉颜色数组
3. 将新文件名加入到 `manifest.json` 的 `"species"` 列表中（或直接重启 macOS 菜单栏应用，应用会自动扫描 `species/` 目录下的所有 `.json` 文件）。
