# VRM 底模处理脚本

原件：仓库 draft release `vrm-base-tmp` 的附件（OpenGameArt CC0 包，见 CREDITS.md）。

```bash
python3 -I scripts/vrm/shrink.py 原件.vrm /tmp/small.vrm   # 缩贴图、隐藏服装贴图换占位
# 女（AvatarSample_E）：先 adult.py，再 unsock.py 涂掉小腿上画的靴子
python3 -I scripts/vrm/adult.py /tmp/small.vrm public/models/AvatarSample_E.vrm \
  '{"leg":1.15,"torso":1.08,"head":0.87,"neck":[1.2,1.12],"shoulder":1.35,"arm":1.06,"armT":1.12,"legT":1.14,"chestT":[1.04,1.08]}'
python3 -I scripts/vrm/unsock.py public/models/AvatarSample_E.vrm public/models/AvatarSample_E.vrm
# 男（HairSample_Male）
python3 -I scripts/vrm/muscle.py /tmp/small.vrm /tmp/male_m.vrm   # 画肌肉、去黑袜鞋
python3 -I scripts/vrm/adult.py /tmp/male_m.vrm public/models/HairSample_Male.vrm \
  '{"leg":1.03,"torso":1.03,"head":0.92,"neck":[1.45,1.0],"shoulder":1.45,"arm":1.03,"armT":1.32,"legT":1.24,"chestT":[1.14,1.28]}'
# armT / legT：上臂前臂、大腿的粗细倍数；chestT：[胸廓宽, 胸廓前后深]
```

需要 Pillow 和 numpy。只支持 VRM 0.x、骨骼静止姿态无旋转的模型（VRoid 导出的都是）。

动画片段的烘焙见 `scripts/anim/bake.py` 顶部的说明。
