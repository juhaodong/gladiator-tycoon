# 男性底模的身体贴图：脚上画的黑袜子 / 皮鞋涂回皮肤色；躯干正面画二次元手游式的胸肌、腹肌、腹斜肌分块
# （细线 + 线下一层柔和阴影），不用法线贴图。只适用于 VRoid 男性身体贴图的 UV 布局（躯干正面在中间）。
# 用法：muscle.py in.vrm out.vrm
import io, json, struct, sys
from PIL import Image, ImageDraw, ImageFilter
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
    skin = px[int(512 * s), int(120 * s)]
    # 脚和袜子：暗像素涂回皮肤色（内裤那条留着，反正被缠腰布盖住）
    for y in range(H):
        for x in range(W):
            r, g, bb = px[x, y]
            if r + g + bb < 240:
                X, Y = x / s, y / s
                if Y > 660 or (Y > 595 and abs(X - 512) > 40) or ((X < 245 or X > 780) and Y > 900):
                    px[x, y] = skin
    # 肌肉分块：先画柔和阴影，再画细线
    shade = Image.new('L', (W, H), 0)
    lines = Image.new('L', (W, H), 0)
    ds, dl = ImageDraw.Draw(shade), ImageDraw.Draw(lines)
    def P(pts): return [(x * s, y * s) for x, y in pts]
    for m in (1, -1):
        cx = lambda x: 512 + m * x
        # 胸肌下沿
        pec = P([(cx(18), 292), (cx(60), 300), (cx(110), 292), (cx(150), 268), (cx(172), 238)])
        ds.line(pec, fill=150, width=int(16 * s))
        dl.line(pec, fill=255, width=int(3 * s))
        # 腹直肌外沿
        ab = P([(cx(62), 300), (cx(66), 340), (cx(62), 380), (cx(52), 418)])
        ds.line(ab, fill=110, width=int(12 * s))
        dl.line(ab, fill=200, width=int(2 * s))
        # 腹斜肌 / 前锯肌：三道短斜线
        for k in range(3):
            y0 = 300 + k * 22
            seg = P([(cx(100), y0), (cx(84), y0 + 14)])
            ds.line(seg, fill=100, width=int(8 * s))
            dl.line(seg, fill=180, width=int(2 * s))
        # 腹肌横格
        for y0 in (334, 366):
            row = P([(cx(8), y0 + 2), (cx(30), y0), (cx(58), y0 + 3)])
            ds.line(row, fill=110, width=int(9 * s))
            dl.line(row, fill=190, width=int(2 * s))
        # 腹股沟 V 线
        v = P([(cx(80), 380), (cx(60), 425), (cx(36), 446)])
        ds.line(v, fill=110, width=int(10 * s))
        dl.line(v, fill=200, width=int(2 * s))
    # 胸大肌下缘的硬阴影（不糊开）+ 三角肌和胸之间的分界线：让胸比肚子宽、比肚子厚
    hard = Image.new('L', (W, H), 0)
    dh = ImageDraw.Draw(hard)
    for m in (1, -1):
        cx = lambda x: 512 + m * x
        top = [(cx(18), 292), (cx(60), 300), (cx(110), 292), (cx(150), 268), (cx(172), 238)]
        bot = [(x, y + 16 - abs(x - 512) * 0.04) for x, y in top][::-1]
        dh.polygon(P(top + bot), fill=255)
        delt = P([(cx(172), 238), (cx(178), 214), (cx(176), 190), (cx(168), 168)])
        dl.line(delt, fill=230, width=int(3 * s))
        ds.line(delt, fill=150, width=int(14 * s))
    hard = hard.filter(ImageFilter.GaussianBlur(1.2 * s))
    # 腹白线
    mid = P([(512, 300), (512, 404)])
    ds.line(mid, fill=90, width=int(8 * s))
    dl.line(mid, fill=170, width=int(2 * s))
    shade = shade.filter(ImageFilter.GaussianBlur(5 * s))
    lines = lines.filter(ImageFilter.GaussianBlur(0.8 * s))
    dark = Image.new('RGB', (W, H), (150, 78, 60))
    ink = Image.new('RGB', (W, H), (120, 58, 46))
    img = Image.composite(dark, img, shade.point(lambda v: int(v * 0.5)))
    img = Image.composite(ink, img, lines.point(lambda v: int(v * 0.55)))
    img = Image.composite(dark, img, hard.point(lambda v: int(v * 0.42)))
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
