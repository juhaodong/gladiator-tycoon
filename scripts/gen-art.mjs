#!/usr/bin/env node
// 美术素材生成器。调 Gemini 的图像模型，把 PNG 落到 public/art/。
//
// 用法：
//   node scripts/gen-art.mjs ground -n 3            出 3 张院落地面备选
//   node scripts/gen-art.mjs arena-l1 --ref ground  以 ground.png 为风格参考出沙场
//   node scripts/gen-art.mjs buildings --ref ground 一次出全部 6 栋建筑
//   node scripts/gen-art.mjs --list                 看有哪些活
//
// 风格锁定的做法：**先只出 ground，挑一张满意的重命名成 public/art/ground.png**，
// 之后所有素材都带 `--ref ground`，模型会照着它的笔触、光向、色调画。
// 不这么做就会得到一堆各画各的图。
//
// key 从仓库根目录的 .env 读（该文件已 gitignored）。脚本任何时候都不打印它。

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'public', 'art')
const MODEL = 'gemini-2.5-flash-image'
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`

// ── 风格铁律：每条提示词都会被追加这一段 ───────────────────────
const STYLE = [
  'Matte hand-painted gouache illustration, visible brush texture, not photorealistic, not cel-shaded, not pixel art, no glowing outlines.',
  'Muted earthy palette: packed dirt #3B2F23, deep shadow #14100C, ochre sand #6E5636, bronze #C08A3E, blood red #8A1C1C.',
  'Single warm torchlight source from the upper left; soft shadows fall toward the lower right.',
  'Absolutely no text, no letters, no numbers, no signage, no watermark, no UI elements.',
].join(' ')

const TOPDOWN =
  'Strict top-down orthographic view, flat overhead camera, no perspective distortion, no tilt.'

// ── 活儿清单 ──────────────────────────────────────────────────
/** @type {Record<string, {file:string, ar?:string, prompt:string, group?:string[]}>} */
const TASKS = {
  ground: {
    file: 'ground',
    ar: '16:9',
    prompt: `${TOPDOWN} An empty ancient Roman gladiator school courtyard at night, seen from directly above. Bare packed-earth ground, no buildings anywhere. A thick travertine perimeter wall encloses the rectangular compound, with a single arched gate breaking the wall at the bottom edge. Faint sandy footpaths radiate from the empty center toward the walls. Iron torch brackets are mounted along the inside of the wall, each casting a small warm pool of light onto the dirt. The center of the courtyard is bare ground, completely empty. ${STYLE}`,
  },

  'arena-l1': {
    file: 'arena-l1',
    ar: '1:1',
    prompt: `${TOPDOWN} A small oval gladiator training arena seen from directly above, isolated on a pure solid black background. Raked ochre sand floor with faint drag marks and dark stains, ringed by a low rough timber-and-earth barrier. Modest and unadorned — a poor provincial school, not the Colosseum. The oval fills most of the frame with a small black margin all around. ${STYLE}`,
  },
  'arena-l2': {
    file: 'arena-l2',
    ar: '1:1',
    prompt: `${TOPDOWN} An oval gladiator arena seen from directly above, isolated on a pure solid black background. Raked ochre sand floor with drag marks and dark stains, encircled by one tier of carved stone spectator seating. Solid provincial construction, weathered stone. The oval fills most of the frame with a small black margin all around. ${STYLE}`,
  },
  'arena-l3': {
    file: 'arena-l3',
    ar: '1:1',
    prompt: `${TOPDOWN} A large oval gladiator arena seen from directly above, isolated on a pure solid black background. Raked ochre sand floor, encircled by two tiers of carved stone seating with canvas awnings and bronze trim on the inner rail. Wealthy and well-kept. The oval fills most of the frame with a small black margin all around. ${STYLE}`,
  },

  // 六栋设施。共用骨架，只换建筑类型与屋顶。
  'fac-seating': bldg(
    'fac-seating',
    'long shallow tiered stone spectator stand',
    'Open stepped stone seating with no roof, and a narrow tiled canopy sheltering only the back row',
  ),
  'fac-training': bldg(
    'fac-training',
    'training hall opening onto a small sand yard',
    'Half-open timber roof over a colonnade; wooden practice posts and weapon racks standing in the open yard',
  ),
  'fac-infirmary': bldg(
    'fac-infirmary',
    'infirmary',
    'Low pale terracotta tile roof with a central open light well; bundles of herbs drying along the roof edge',
  ),
  'fac-smithy': bldg(
    'fac-smithy',
    'blacksmith forge',
    'Dark soot-stained roof with a squat stone chimney venting orange glow; an anvil and a quench trough sit outside the door',
  ),
  'fac-kitchen': bldg(
    'fac-kitchen',
    'kitchen and grain store',
    'Broad terracotta roof with two clay chimneys trailing thin smoke; amphorae stacked against the outer wall',
  ),
  'tok-bare': token(
    'tok-bare',
    'Both fists wrapped in leather straps, arms raised in a boxing guard',
    'A bare-knuckle fighter, no weapon at all.',
  ),
  'tok-single': token(
    'tok-single',
    'Holding a short gladius sword in the right hand, extended forward',
    'Light and quick.',
  ),
  'tok-double': token(
    'tok-double',
    'Gripping a long two-handed sword with both hands, blade extended forward',
    'Heavy and slow.',
  ),
  'tok-shield': token(
    'tok-shield',
    'A large round shield held in the left arm covering the body, short sword in the right',
    'The round shield reads clearly as a disc from above.',
  ),
  'tok-long': token(
    'tok-long',
    'Holding a long spear angled forward past the shoulder',
    'The spear shaft is the longest line in the silhouette.',
  ),
  'tok-spire': token(
    'tok-spire',
    'Arm cocked back holding a short throwing javelin, about to throw',
    'Mid-throw stance.',
  ),
  'tok-arrow': token(
    'tok-arrow',
    'Drawing a recurve bow, arrow nocked, bow held out from the body',
    'The curve of the bow reads clearly from above.',
  ),

  'fac-vacant': bldg(
    'fac-vacant',
    'vacant building plot with nothing built on it',
    'No roof and no walls — only a bare stone foundation outline set into the dirt, weeds growing between the stones, and a small stack of unused cut blocks to one side',
  ),
}

function bldg(file, what, roof) {
  return {
    file,
    ar: '1:1',
    prompt: `${TOPDOWN} A single small ancient Roman ${what}, part of a gladiator school, seen from directly above and isolated on a pure solid black background. ${roof}. Rough travertine and mudbrick walls visible at the eaves. One building only, centered, filling most of the frame with a small black margin all around. No other buildings, no ground, no people. ${STYLE}`,
  }
}

// 俯视小人。战斗页用 —— 和卡册的半身像是两类东西。
// **不需要动画帧**：位移、朝向、突刺、受击、死亡全靠 canvas 变换做。
// 所以每种武器只要一张站姿，颜色走中性，阵营靠脚下的光环区分。
function token(file, weapon, note) {
  return {
    file,
    ar: '1:1',
    prompt: `${TOPDOWN} A single Roman gladiator seen from directly overhead, standing on nothing, isolated on a pure solid black background. From this angle you see the top of the head, the shoulders, and the arms foreshortened. ${weapon}. ${note} Bare arms with leather wrappings, a simple harness, no helmet plume. The figure faces toward the right edge of the frame. Strong readable silhouette — this will be displayed very small. Neutral leather-and-iron tones, no team colours, no banner. Figure centred, filling about 70% of the frame. ${STYLE}`,
  }
}

const GROUPS = {
  buildings: [
    'fac-seating',
    'fac-training',
    'fac-infirmary',
    'fac-smithy',
    'fac-kitchen',
    'fac-vacant',
  ],
  arenas: ['arena-l1', 'arena-l2', 'arena-l3'],
  // 战斗页要的七个俯视小人，按武器分
  tokens: [
    'tok-bare',
    'tok-single',
    'tok-double',
    'tok-shield',
    'tok-long',
    'tok-spire',
    'tok-arrow',
  ],
  // 「最小可用集」——主界面立起来所需的全部
  minimal: [
    'arena-l1',
    'fac-seating',
    'fac-training',
    'fac-infirmary',
    'fac-smithy',
    'fac-kitchen',
    'fac-vacant',
  ],
}

// ── key ───────────────────────────────────────────────────────
function apiKey() {
  // 先看环境变量，再回落到仓库根目录（含主检出）的 .env
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim()
  const candidates = [
    join(ROOT, '.env'),
    join(ROOT, '..', '..', '..', '.env'), // worktree → 主检出
  ]
  for (const p of candidates) {
    if (!existsSync(p)) continue
    const hit = readFileSync(p, 'utf8')
      .split('\n')
      .find((l) => l.startsWith('GEMINI_API_KEY='))
    if (hit)
      return hit
        .slice('GEMINI_API_KEY='.length)
        .trim()
        .replace(/^["']|["']$/g, '')
  }
  console.error('找不到 GEMINI_API_KEY。放进仓库根目录的 .env 即可（该文件已 gitignored）。')
  process.exit(1)
}

// ── 调用 ──────────────────────────────────────────────────────
async function generate(key, prompt, { ref, ar } = {}) {
  const parts = [{ text: prompt }]
  if (ref) {
    parts.unshift({
      text: 'Use the attached image as the definitive style reference. Match its brushwork, lighting direction, colour temperature and level of detail exactly. Do not copy its subject matter.',
    })
    parts.unshift({ inlineData: { mimeType: 'image/png', data: ref } })
  }

  const body = { contents: [{ parts }] }
  if (ar) body.generationConfig = { imageConfig: { aspectRatio: ar } }

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    const detail = await res.text()
    // 万一 imageConfig 这个字段不被接受，脱掉它重试一次
    if (ar && /imageConfig|aspectRatio|Unknown name/i.test(detail)) {
      return generate(key, prompt, { ref })
    }
    throw new Error(`HTTP ${res.status} — ${detail.slice(0, 500)}`)
  }

  const json = await res.json()
  const cand = json.candidates?.[0]
  const img = cand?.content?.parts?.find((p) => p.inlineData)?.inlineData?.data
  if (!img) {
    const why = cand?.finishReason || json.promptFeedback?.blockReason || '返回里没有图片'
    const said = cand?.content?.parts?.find((p) => p.text)?.text
    throw new Error(`${why}${said ? ' — ' + said.slice(0, 200) : ''}`)
  }
  return img
}

// ── 主流程 ────────────────────────────────────────────────────
const args = process.argv.slice(2)
if (args.length === 0 || args.includes('--list') || args.includes('-h')) {
  console.log('活儿：\n  ' + Object.keys(TASKS).join('\n  '))
  console.log(
    '\n成组：\n  ' +
      Object.keys(GROUPS)
        .map((g) => `${g} → ${GROUPS[g].join(', ')}`)
        .join('\n  '),
  )
  console.log('\n例：node scripts/gen-art.mjs ground -n 3')
  console.log('    node scripts/gen-art.mjs minimal --ref ground')
  process.exit(0)
}

const what = args[0]
const n = Number(args[args.includes('-n') ? args.indexOf('-n') + 1 : -1]) || 1
const refName = args.includes('--ref') ? args[args.indexOf('--ref') + 1] : null

const names = GROUPS[what] ?? (TASKS[what] ? [what] : null)
if (!names) {
  console.error(`不认识的活儿 "${what}"。用 --list 看清单。`)
  process.exit(1)
}

mkdirSync(OUT, { recursive: true })

let refData = null
if (refName) {
  const p = existsSync(refName) ? refName : join(OUT, `${refName}.png`)
  if (!existsSync(p)) {
    console.error(`找不到参考图 ${p}。先跑 ground、挑一张、重命名成 public/art/ground.png。`)
    process.exit(1)
  }
  refData = readFileSync(p).toString('base64')
  console.log(`风格参考：${p}`)
}

const key = apiKey()
let ok = 0,
  fail = 0

for (const name of names) {
  const task = TASKS[name]
  for (let i = 1; i <= n; i++) {
    const suffix = n > 1 ? `-v${i}` : ''
    const dest = join(OUT, `${task.file}${suffix}.png`)
    process.stdout.write(`  ${task.file}${suffix} … `)
    try {
      const b64 = await generate(key, task.prompt, { ref: refData, ar: task.ar })
      writeFileSync(dest, Buffer.from(b64, 'base64'))
      const kb = Math.round(readFileSync(dest).length / 1024)
      console.log(`✓ ${kb} KB`)
      ok++
    } catch (e) {
      console.log(`✗ ${e.message}`)
      fail++
    }
  }
}

console.log(`\n完成 ${ok} 张${fail ? `，失败 ${fail} 张` : ''} → public/art/`)
if (existsSync(OUT)) {
  const files = readdirSync(OUT).filter((f) => f.endsWith('.png'))
  if (files.length) console.log('目录里现有：' + files.join(', '))
}
