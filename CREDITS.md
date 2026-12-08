# Credits · 第三方素材

## 3D 底模（VRM）

### `public/models/AvatarSample_E.vrm`

- 来源：VRoid Studio alpha 版样例模型 AvatarSample_E（模型内标题「ビビ」），作者 VRoid Project（pixiv）。
- 获取：OpenGameArt「VRoid Studio CC0 models」，https://opengameart.org/content/vroid-studio-cc0-models 。由 hecko 上传，页面标注许可 **CC0**。
- 页面说明：这批 alpha 版样例由 VRoid 明确以 CC0 发布。AvatarSample A–C 的条款不同，不在此包内，本项目也不使用。官方说明页：https://vroid.pixiv.help/hc/en-us/articles/4402614652569 。该页拦截自动访问，原文未存档。
- 模型自带的 VRM meta：
  - author：VRoidプロジェクト
  - allowedUserName：Everyone
  - violentUssageName：Allow
  - sexualUssageName：Allow
  - commercialUssageName：Allow
  - licenseName：Other
  - otherLicenseUrl：https://hub.vroid.com/license?allowed_to_use_user=everyone&characterization_allowed_user=everyone&corporate_commercial_use=allow&credit=unnecessary&modification=allow&personal_commercial_use=profit&redistribution=allow&sexual_expression=allow&version=1&violent_expression=allow
  - 含义：允许修改、允许再分发、允许商用、无需署名。
- 本项目的修改：
  - 贴图缩到 ≤1024px（法线贴图 ≤512px），不透明的转成 JPEG。
  - 隐藏的现代服装贴图和缩略图换成占位图。
  - 身体贴图：小腿上画的靴子、蝴蝶结和鞋底涂回皮肤色（`scripts/vrm/unsock.py`）。
  - 运行时隐藏服装网格，换上代码生成的角斗士装备（`src/scene/vrm/kit.ts`）。

### `public/models/HairSample_Male.vrm`

- 来源：VRoid Studio 样例模型 HairSample_Male，作者 VRoid Project（pixiv），同一个 OpenGameArt「VRoid Studio CC0 models」包。
- 模型自带的 VRM meta：licenseName **CC0**；allowedUserName Everyone；commercialUssageName Allow；otherLicenseUrl 同上（允许修改、再分发、商用、无需署名）。
- 本项目的修改：
  - 贴图瘦身同上。
  - 身体贴图：脚上画的黑袜子和鞋涂回皮肤色；躯干正面代码画胸肌、腹肌、三角肌分块（`scripts/vrm/muscle.py`）。
  - 骨段比例烘焙进顶点：成年比例、上臂/前臂/大腿加粗、胸廓加深（`scripts/vrm/adult.py`）。
  - 运行时皮肤乘小麦色，隐藏服装网格，换上代码生成的装备。

### 不使用的模型

同一个 OpenGameArt 包里的 Sakurada Fumiriya、Sendagaya Shino 本项目不使用。

## 动画

### `public/anim/ual.json`

- 来源：Quaternius「Universal Animation Library」与「Universal Animation Library 2」的免费 Standard 版，从 OpenGameArt 下载（<https://opengameart.org/content/universal-animation-library>、<https://opengameart.org/content/universal-animation-library-2>）。
- 许可：两个包的 License.txt 均为 **CC0 1.0 Universal**（Models by @Quaternius）。
- 本项目的修改：只取其中的动画数据，不使用模型。`scripts/anim/bake.py` 把选出的片段按 30fps 重定向成 VRM 标准化骨骼的旋转表；「出手 + 收招」分开的片段接成一段。
- 原件备份在仓库 draft release `vrm-base-tmp`（`ual1-standard.zip`、`ual2-standard.zip`）。

## 字体

随 npm 包打进构建产物，均为 **SIL Open Font License 1.1**：

- Noto Sans SC（`@fontsource-variable/noto-sans-sc`），Google / Adobe。
- Barlow Condensed（`@fontsource/barlow-condensed`），Jeremy Tribby。

## 本项目自制的图片

以下图片属于本项目，与代码一样按仓库根目录的 [LICENSE](LICENSE)（MIT）发布：

- `public/art/`：院子、沙场、设施与棋子素材。用 Google Gemini 图像模型生成（`scripts/gen-art.mjs`），之后人工挑选。
- `public/portraits/`：七个流派×两队的立绘，用游戏内 `#portraits` 摄影棚把上面的 CC0 底模与代码生成的装备拍成透明底图。
- `public/ui/arena-backdrop.webp`：游戏内 3D 竞技场的截图。
- `public/favicon.svg`。

## 音效

没有音频文件。所有声音都在 `src/audio/` 里用 WebAudio 现场合成。

## 依赖库

npm 依赖的许可证都是 MIT、Apache-2.0、BSD、ISC、Zlib、0BSD 这类宽松许可（字体见上），各自的许可文本随包分发。
