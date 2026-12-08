// 小头像：从 3D 立绘裁出头肩，放进一个斜切的小框。点将、对手卡、战斗侧栏用。
import { WEAPONS } from '../../data/weapons'
import type { WeaponType } from '../../data/weapons'
import type { Fighter } from '../../models/Fighter'
import { rarityStyle } from '../ui/rarity'
import { portraitOf, type Portrait } from '../../domain/avatar/portrait'
import type { Gender } from '../../models/Fighter'
import { usePortrait } from './bake'
import { bustStyle } from './portrait'

interface Props {
  fighter: Fighter
  size?: number
  team?: 'blue' | 'red'
  dead?: boolean
  className?: string
}

export function Bust({ fighter, ...rest }: Props) {
  return (
    <BustFrame
      weapon={WEAPONS[fighter.preferredWeapon].type}
      rare={fighter.rare}
      gender={fighter.gender}
      portrait={portraitOf(fighter)}
      {...rest}
    />
  )
}

/** 不拿整张档案时用：战斗里只知道手上的武器和稀有度。 */
export function BustFrame({
  weapon,
  rare,
  size = 56,
  team = 'blue',
  dead,
  className = '',
  gender,
  portrait,
}: Omit<Props, 'fighter'> & {
  weapon: WeaponType
  rare: Fighter['rare']
  gender?: Gender
  portrait?: Portrait
}) {
  const pic = usePortrait({ weapon, gender, portrait }, team)
  const st = rarityStyle(rare)
  return (
    <span
      className={`cut relative inline-block shrink-0 overflow-hidden [--cut:8px] ${className}`}
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 50% 35%, ${st.glow}, transparent 70%), linear-gradient(180deg, ${team === 'red' ? '#5c1420, #1a0a14' : '#1d3480, #0a1130'})`,
      }}
    >
      <img
        src={pic.src}
        alt=""
        draggable={false}
        loading="lazy"
        style={bustStyle(weapon, 2.8, 0.4, pic.face)}
        className={dead ? 'grayscale' : ''}
      />
    </span>
  )
}
