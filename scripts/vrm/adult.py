# VRM0 底模比例改造：按骨骼分段缩放，用蒙皮权重把顶点烘焙到新比例（等于「用缩放过的骨骼摆好静止姿势再烘焙」）
# 用法：adult.py in.vrm out.vrm '{"leg":1.15,"torso":1.07,"head":0.9,"neck":[1.15,1.08],"shoulder":1.25,"arm":1.05}'
import json, struct, sys
import numpy as np
src, dst, cfg = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
b = open(src, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]
j = json.loads(b[20:20 + jl])
binb = bytearray(b[20 + jl + 8:])
nodes = j['nodes']
par = {}
for i, n in enumerate(nodes):
    for c in n.get('children', []): par[c] = i
oldW = {}
def ow(i):
    if i in oldW: return oldW[i]
    t = np.array(nodes[i].get('translation', [0, 0, 0]), float)
    oldW[i] = t + (ow(par[i]) if i in par else 0)
    return oldW[i]
for i in range(len(nodes)): ow(i)
hb = {h['bone']: h['node'] for h in j['extensions']['VRM']['humanoid']['humanBones']}
name_of = {v: k for k, v in hb.items()}
kL, kT, kH = cfg.get('leg', 1), cfg.get('torso', 1), cfg.get('head', 1)
nT, nL = cfg.get('neck', [1, 1])
kS, kA = cfg.get('shoulder', 1), cfg.get('arm', 1)
aT, lT = cfg.get('armT', 1), cfg.get('legT', 1)  # 四肢加粗
cX, cZ = cfg.get('chestT', [1, 1])  # 胸廓加宽 / 加厚
def S_of(name):
    if name in ('leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg'): return np.diag([lT, kL, lT])
    if name == 'spine': return np.diag([1, kT, 1])
    if name in ('chest', 'upperChest'): return np.diag([cX, kT, cZ])
    if name == 'neck': return np.diag([nT, nL, nT])
    if name == 'head': return np.eye(3) * kH
    if name in ('leftShoulder', 'rightShoulder'): return np.diag([kS, 1, 1])
    if name in ('leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm'): return np.diag([kA, aT, aT])
    return None  # 其余（手、脚、非人形骨骼）继承父骨骼
S = {}
newW = {}
roots = [i for i in range(len(nodes)) if i not in par]
hips = hb['hips']
lift = (kL - 1) * (oldW[hb['leftUpperLeg']][1] - oldW[hb['leftFoot']][1])
def visit(i, Sp, Tp):
    s = S_of(name_of.get(i, ''))
    if i == hips:
        newW[i] = oldW[i] + np.array([0, lift, 0])
    else:
        newW[i] = Tp(oldW[i])
    S[i] = s if s is not None else (Sp if Sp is not None else np.eye(3))
    if name_of.get(i) in ('leftHand', 'rightHand', 'leftFoot', 'rightFoot', 'leftToes', 'rightToes', 'hips'):
        S[i] = np.eye(3) if name_of.get(i) != 'hips' else np.eye(3)
    Si, ni, oi = S[i], newW[i], oldW[i]
    T = lambda p, Si=Si, ni=ni, oi=oi: ni + Si @ (p - oi)
    for c in nodes[i].get('children', []): visit(c, Si, T)
for r in roots: visit(r, None, lambda p: p)
# 局部平移
for i, n in enumerate(nodes):
    n['translation'] = list(map(float, newW[i] - (newW[par[i]] if i in par else 0)))
def acc_view(ai):
    a = j['accessors'][ai]
    bv = j['bufferViews'][a['bufferView']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    comp = {5126: np.float32, 5123: np.uint16, 5121: np.uint8, 5125: np.uint32}[a['componentType']]
    ncomp = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    stride = bv.get('byteStride')
    assert not stride or stride == np.dtype(comp).itemsize * ncomp, 'strided'
    arr = np.frombuffer(binb, comp, a['count'] * ncomp, off).reshape(a['count'], ncomp)
    return arr, off, a
def write(off, arr):
    data = arr.astype(np.float32).tobytes()
    binb[off:off + len(data)] = data
done = set()
for node in nodes:
    if 'mesh' not in node: continue
    skin = j['skins'][node['skin']]
    joints = skin['joints']
    for prim in j['meshes'][node['mesh']]['primitives']:
        pa = prim['attributes']['POSITION']
        if pa in done: continue
        done.add(pa)
        P, poff, pacc = acc_view(pa)
        J, _, _ = acc_view(prim['attributes']['JOINTS_0'])
        Wt, _, wa = acc_view(prim['attributes']['WEIGHTS_0'])
        Wt = Wt.astype(float)
        if wa['componentType'] != 5126: Wt = Wt / (255 if wa['componentType'] == 5121 else 65535)
        P = P.astype(float)
        newP = np.zeros_like(P)
        Mlin = np.zeros((len(P), 3, 3))
        for k in range(4):
            jn = np.array(joints)[J[:, k].astype(int)]
            w = Wt[:, k:k + 1]
            Sj = np.stack([S[x] for x in jn])
            oj = np.stack([oldW[x] for x in jn])
            nj = np.stack([newW[x] for x in jn])
            newP += w * (nj + np.einsum('nij,nj->ni', Sj, P - oj))
            Mlin += w[:, :, None] * Sj
        write(poff, newP)
        pacc['min'] = list(map(float, newP.min(0)))
        pacc['max'] = list(map(float, newP.max(0)))
        for tgt in prim.get('targets', []):
            if 'POSITION' not in tgt or (tgt['POSITION'], 't') in done: continue
            done.add((tgt['POSITION'], 't'))
            D, doff, dacc = acc_view(tgt['POSITION'])
            nD = np.einsum('nij,nj->ni', Mlin, D.astype(float))
            write(doff, nD)
            dacc['min'] = list(map(float, nD.min(0)))
            dacc['max'] = list(map(float, nD.max(0)))
# 逆绑定矩阵：骨骼静止姿态只有平移
for skin in j['skins']:
    IB, ioff, _ = acc_view(skin['inverseBindMatrices'])
    M = IB.copy().astype(float)
    for r, ji in enumerate(skin['joints']):
        m = np.eye(4)
        m[3, :3] = -newW[ji]  # 列主序：平移在 12..14
        M[r] = m.reshape(16)
    write(ioff, M)
# 碰撞球：跟着骨骼的缩放
for g in j['extensions']['VRM']['secondaryAnimation']['colliderGroups']:
    s = S[g['node']]
    for c in g['colliders']:
        o = np.array([c['offset']['x'], c['offset']['y'], c['offset']['z']])
        o2 = s @ o
        c['offset'] = {'x': float(o2[0]), 'y': float(o2[1]), 'z': float(o2[2])}
        c['radius'] = float(c['radius'] * np.cbrt(np.linalg.det(s)))
js = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binb))
out += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(binb), 0x004E4942) + bytes(binb)
open(dst, 'wb').write(out)
print('ok', dst, 'lift', round(lift, 3), 'head', newW[hb['head']].round(3))
