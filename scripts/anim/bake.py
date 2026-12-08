"""把 Quaternius Universal Animation Library（CC0）的动画片段烘焙成 VRM 标准化骨骼的姿势表。

用法：python3 -I scripts/anim/bake.py <UAL1.glb> <UAL2.glb> public/anim/ual.json

做法：每个片段按 30fps 采样；每根骨骼算「相对 T-pose 的世界旋转差」D = W(t) · W_ref⁻¹，
再换成相对 VRM 父骨骼的局部旋转 D_parent⁻¹ · D。VRM 标准化骨骼静止时是 T-pose、轴和世界对齐，
所以这个局部旋转可以直接赋给标准化骨骼（规范坐标：面朝 +Z、左手 +X；VRM0 运行时 x、z 取反）。
臀部位移、脚踝最低点都按源骨架臀高归一，运行时乘目标臀高。
需要 numpy。原件见仓库 draft release `vrm-base-tmp`（ual1-standard.zip / ual2-standard.zip）。
"""
import base64, json, struct, sys
import numpy as np

FPS = 30
# VRM 骨骼 → (UAL1 名, UAL2 名)
BONES = {
    'hips': ('DEF-hips', 'pelvis'),
    'spine': ('DEF-spine.001', 'spine_01'),
    'chest': ('DEF-spine.002', 'spine_02'),
    'upperChest': ('DEF-spine.003', 'spine_03'),
    'neck': ('DEF-neck', 'neck_01'),
    'head': ('DEF-head', 'Head'),
}
for S, s in (('left', 'l'), ('right', 'r')):
    BONES.update({
        f'{S}Shoulder': (f'DEF-shoulder.{s.upper()}', f'clavicle_{s}'),
        f'{S}UpperArm': (f'DEF-upper_arm.{s.upper()}', f'upperarm_{s}'),
        f'{S}LowerArm': (f'DEF-forearm.{s.upper()}', f'lowerarm_{s}'),
        f'{S}Hand': (f'DEF-hand.{s.upper()}', f'hand_{s}'),
        f'{S}UpperLeg': (f'DEF-thigh.{s.upper()}', f'thigh_{s}'),
        f'{S}LowerLeg': (f'DEF-shin.{s.upper()}', f'calf_{s}'),
        f'{S}Foot': (f'DEF-foot.{s.upper()}', f'foot_{s}'),
        f'{S}Toes': (f'DEF-toe.{s.upper()}', f'ball_{s}'),
    })
PARENT = {'spine': 'hips', 'chest': 'spine', 'upperChest': 'chest', 'neck': 'upperChest', 'head': 'neck'}
for S in ('left', 'right'):
    PARENT.update({
        f'{S}Shoulder': 'upperChest', f'{S}UpperArm': f'{S}Shoulder', f'{S}LowerArm': f'{S}UpperArm',
        f'{S}Hand': f'{S}LowerArm', f'{S}UpperLeg': 'hips', f'{S}LowerLeg': f'{S}UpperLeg',
        f'{S}Foot': f'{S}LowerLeg', f'{S}Toes': f'{S}Foot',
    })
NAMES = list(BONES)
# 要哪些片段（库序号, 片段名）
CLIPS = [
    (0, 'Idle_Loop'), (0, 'Sword_Idle'), (1, 'Idle_Shield_Loop'), (0, 'Walk_Loop'), (0, 'Jog_Fwd_Loop'),
    (0, 'Sword_Attack'), (1, 'Sword_Regular_A'), (1, 'Sword_Regular_A_Rec'), (1, 'Sword_Regular_B'),
    (1, 'Sword_Regular_B_Rec'), (1, 'Sword_Regular_C'), (1, 'Sword_Block'), (1, 'Shield_OneShot'),
    (0, 'Punch_Enter'), (0, 'Punch_Jab'), (0, 'Punch_Cross'), (1, 'Melee_Hook'), (1, 'Melee_Hook_Rec'),
    (1, 'OverhandThrow'), (0, 'Hit_Chest'), (0, 'Hit_Head'), (1, 'Hit_Knockback'), (0, 'Death01'),
    (1, 'Idle_Shield_Break'), (0, 'Roll'),
]
# 出手 + 收招接成一段（库里是分开的两个片段，臀部位移首尾相接）
JOIN = [
    (1, 'Sword_A', ['Sword_Regular_A', 'Sword_Regular_A_Rec']),
    (1, 'Sword_B', ['Sword_Regular_B', 'Sword_Regular_B_Rec']),
    (1, 'Hook', ['Melee_Hook', 'Melee_Hook_Rec']),
]

def qmul(a, b):
    ax, ay, az, aw = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    bx, by, bz, bw = b[..., 0], b[..., 1], b[..., 2], b[..., 3]
    return np.stack([aw*bx + ax*bw + ay*bz - az*by, aw*by - ax*bz + ay*bw + az*bx,
                     aw*bz + ax*by - ay*bx + az*bw, aw*bw - ax*bx - ay*by - az*bz], -1)
def qinv(a): return a * np.array([-1, -1, -1, 1.0])
def qrot(q, v):
    u = q[..., :3]; w = q[..., 3:4]
    t = 2 * np.cross(u, v)
    return v + w * t + np.cross(u, t)
def slerp_many(q0, q1, f):
    d = np.sum(q0 * q1, -1, keepdims=True)
    q1 = np.where(d < 0, -q1, q1); d = np.abs(d)
    th = np.arccos(np.clip(d, -1, 1)); s = np.sin(th)
    f = f[:, None]
    lin = s < 1e-5
    a = np.where(lin, 1 - f, np.sin((1 - f) * th) / np.where(lin, 1, s))
    b = np.where(lin, f, np.sin(f * th) / np.where(lin, 1, s))
    o = a * q0 + b * q1
    return o / np.linalg.norm(o, axis=-1, keepdims=True)

class Glb:
    def __init__(self, path):
        f = open(path, 'rb'); f.read(12)
        n, _ = struct.unpack('<I4s', f.read(8)); self.j = json.loads(f.read(n))
        n, _ = struct.unpack('<I4s', f.read(8)); self.bin = f.read(n)
        self.nodes = self.j['nodes']
        self.parent = {}
        for i, nd in enumerate(self.nodes):
            for c in nd.get('children', []): self.parent[c] = i
        self.byname = {nd.get('name'): i for i, nd in enumerate(self.nodes)}
        self.anims = {a['name']: a for a in self.j['animations']}
        # 拓扑序
        self.order = []
        def walk(i):
            self.order.append(i)
            for c in self.nodes[i].get('children', []): walk(c)
        for i in range(len(self.nodes)):
            if i not in self.parent: walk(i)
    def acc(self, i):
        a = self.j['accessors'][i]; bv = self.j['bufferViews'][a['bufferView']]
        comp = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
        assert a['componentType'] == 5126 and 'byteStride' not in bv
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(self.bin, '<f4', a['count'] * comp, off).reshape(a['count'], comp).astype(np.float64)
    def sample(self, name):
        """→ (帧数, 每个节点的世界旋转 [F,N,4], 世界位置 [F,N,3])"""
        an = self.anims[name]
        dur = max(self.j['accessors'][s['input']]['max'][0] for s in an['samplers'])
        F = max(2, int(round(dur * FPS)) + 1)
        ts = np.arange(F) / FPS
        N = len(self.nodes)
        R = np.zeros((F, N, 4)); T = np.zeros((F, N, 3)); S = np.ones((F, N, 3))
        for i, nd in enumerate(self.nodes):
            R[:, i] = nd.get('rotation', [0, 0, 0, 1]); T[:, i] = nd.get('translation', [0, 0, 0]); S[:, i] = nd.get('scale', [1, 1, 1])
        for ch in an['channels']:
            sm = an['samplers'][ch['sampler']]
            assert sm.get('interpolation', 'LINEAR') in ('LINEAR', 'STEP'), sm.get('interpolation')
            tin = self.acc(sm['input'])[:, 0]; out = self.acc(sm['output'])
            k = np.clip(np.searchsorted(tin, ts, 'right') - 1, 0, len(tin) - 1)
            k1 = np.minimum(k + 1, len(tin) - 1)
            span = tin[k1] - tin[k]
            f = np.where(span > 0, (ts - tin[k]) / np.where(span > 0, span, 1), 0).clip(0, 1)
            node = ch['target']['node']; path = ch['target']['path']
            if path == 'rotation': R[:, node] = slerp_many(out[k], out[k1], f)
            elif path == 'translation': T[:, node] = out[k] + (out[k1] - out[k]) * f[:, None]
            elif path == 'scale': S[:, node] = out[k] + (out[k1] - out[k]) * f[:, None]
        WR = np.zeros_like(R); WT = np.zeros_like(T); WS = np.ones_like(S)
        for i in self.order:
            p = self.parent.get(i)
            if p is None: WR[:, i] = R[:, i]; WT[:, i] = T[:, i]; WS[:, i] = S[:, i]
            else:
                WR[:, i] = qmul(WR[:, p], R[:, i]); WS[:, i] = WS[:, p] * S[:, i]
                WT[:, i] = WT[:, p] + qrot(WR[:, p], T[:, i] * WS[:, p])
        return F, WR, WT

def b64(a, dt): return base64.b64encode(np.ascontiguousarray(a, dt).tobytes()).decode()

def main():
    libs = [Glb(sys.argv[1]), Glb(sys.argv[2])]
    out = {'fps': FPS, 'bones': NAMES, 'clips': {}}
    refs = []
    for li, g in enumerate(libs):
        _, WR, WT = g.sample('A_TPose')
        idx = [g.byname[BONES[n][li]] for n in NAMES]
        # T-pose 那一帧：两臂最平的一帧
        lu, lh = g.byname[BONES['leftUpperArm'][li]], g.byname[BONES['leftHand'][li]]
        d = WT[:, lh] - WT[:, lu]; flat = np.abs(d[:, 1]) / np.linalg.norm(d, axis=1)
        fr = int(np.argmin(flat))
        hip = WT[fr, idx[0]]
        ankle = min(WT[fr, g.byname[BONES['leftFoot'][li]], 1], WT[fr, g.byname[BONES['rightFoot'][li]], 1])
        print(f'lib{li + 1}: T-pose 帧 {fr}，臂下垂比 {flat[fr]:.3f}，左臂方向 {np.round(d[fr] / np.linalg.norm(d[fr]), 2)}，臀高 {hip[1]:.3f}，踝高 {ankle:.3f}')
        refs.append((idx, WR[fr, idx], hip, ankle))
    jobs = [(li, name, [name]) for li, name in CLIPS] + JOIN
    for li, name, parts in jobs:
        g = libs[li]; idx, Wref, hip, ankle = refs[li]
        WR = None
        for k, part in enumerate(parts):
            _, r, t = g.sample(part)
            WR = r if WR is None else np.concatenate([WR, r[1:]]); WT = t if k == 0 else np.concatenate([WT, t[1:]])
        F = len(WR)
        D = qmul(WR[:, idx], qinv(Wref)[None])            # [F,B,4]
        L = np.zeros_like(D)
        for b, n in enumerate(NAMES):
            p = PARENT.get(n)
            L[:, b] = D[:, b] if p is None else qmul(qinv(D[:, NAMES.index(p)]), D[:, b])
        L /= np.linalg.norm(L, axis=-1, keepdims=True)
        # 同一根骨骼相邻帧保持同号（运行时线性插值再归一就够）
        for f in range(1, F):
            flip = np.sum(L[f] * L[f - 1], -1) < 0
            L[f, flip] *= -1
        hp = (WT[:, idx[0]] - hip) / hip[1]
        feet = [g.byname[BONES[k][li]] for k in ('leftFoot', 'rightFoot')]
        low = (WT[:, feet, 1].min(axis=1) - ankle) / hip[1]
        out['clips'][name] = {
            'n': F,
            'q': b64(np.round(L * 32767), '<i2'),
            'h': b64(np.round(hp * 8192), '<i2'),
            'f': b64(np.round(low * 8192), '<i2'),
        }
        print(f'  {name:22s} {F:3d} 帧  臀位移范围 x[{hp[:,0].min():+.2f},{hp[:,0].max():+.2f}] y[{hp[:,1].min():+.2f},{hp[:,1].max():+.2f}] z[{hp[:,2].min():+.2f},{hp[:,2].max():+.2f}]')
    json.dump(out, open(sys.argv[3], 'w'), separators=(',', ':'))

main()
