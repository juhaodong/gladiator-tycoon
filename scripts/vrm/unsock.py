# 女性底模（AvatarSample_E）的身体贴图：小腿上画的靴子 / 绑带蝴蝶结和脚底的深色鞋底涂回皮肤色（光脚 + 凉鞋）。
# 靴筒那块按每一列取靴口上方的皮肤色往下铺，保留原来的明暗渐变。只适用于 VRoid 女性身体贴图的 UV 布局。
# 用法：unsock.py in.vrm out.vrm
import io, json, struct, sys
from PIL import Image, ImageFilter
src, dst = sys.argv[1], sys.argv[2]
b = open(src, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]
j = json.loads(b[20:20 + jl])
binb = b[20 + jl + 8:]
views = j['bufferViews']
data = [binb[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in views]
for im in j['images']:
    if 'Body_00' not in im.get('name', '') or 'nml' in im['name']:
        continue
    vi = im['bufferView']
    img = Image.open(io.BytesIO(data[vi])).convert('RGB')
    W, H = img.size
    s = W / 1024
    px = img.load()
    y0 = int(806 * s)
    for x in range(W):
        X = x / s
        if X < 246 or X > 778:
            c = px[x, y0]
            for y in range(y0 + 1, H):
                px[x, y] = c
    sole = px[int(512 * s), int(830 * s)]
    for y in range(int(670 * s), int(815 * s)):
        for x in range(int(440 * s), int(590 * s)):
            r, g, bb = px[x, y]
            if r + g + bb < 420:
                px[x, y] = sole
    out = io.BytesIO()
    img.save(out, 'JPEG', quality=90)
    im['mimeType'] = 'image/jpeg'
    data[vi] = out.getvalue()
newbin = bytearray()
for v, d in zip(views, data):
    while len(newbin) % 4: newbin.append(0)
    v['byteOffset'] = len(newbin)
    v['byteLength'] = len(d)
    newbin += d
while len(newbin) % 4: newbin.append(0)
j['buffers'][0]['byteLength'] = len(newbin)
js = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(newbin))
out += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(newbin), 0x004E4942) + bytes(newbin)
open(dst, 'wb').write(out)
print('ok', dst)
