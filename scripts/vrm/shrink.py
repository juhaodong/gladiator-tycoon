# VRM(GLB) 瘦身：缩贴图、能转 JPEG 的转 JPEG、隐藏服装和缩略图的贴图换成 1px
import io, json, struct, sys
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
b = open(src, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]
j = json.loads(b[20:20 + jl])
bin_off = 20 + jl + 8
binb = b[bin_off:]
views = j['bufferViews']
data = [binb[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in views]
DROP = ('Thumbnail', 'Onepiece', 'Onepice', 'Shoes', 'Tops', 'Bottoms', 'Accessory')
for im in j['images']:
    vi = im['bufferView']
    name = im.get('name', '')
    img = Image.open(io.BytesIO(data[vi]))
    if any(d in name for d in DROP):
        img = Image.new('RGBA', (2, 2), (255, 255, 255, 255))
    lim = 512 if name.endswith('_nml') or 'nml' in name else 1024
    if max(img.size) > lim:
        img = img.resize((lim, lim * img.size[1] // img.size[0]), Image.LANCZOS)
    has_alpha = img.mode in ('RGBA', 'LA') and img.getchannel('A').getextrema()[0] < 255
    out = io.BytesIO()
    if not has_alpha and max(img.size) >= 256:
        img.convert('RGB').save(out, 'JPEG', quality=88)
        im['mimeType'] = 'image/jpeg'
    else:
        img.save(out, 'PNG', optimize=True)
        im['mimeType'] = 'image/png'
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
print(dst, len(b), '->', len(out))
