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
  - 运行时隐藏服装网格，换上代码生成的角斗士装备（`src/scene/vrm/kit.ts`）。

### 不使用的模型

同一个 OpenGameArt 包里的 Sakurada Fumiriya、Sendagaya Shino 本项目不使用。
