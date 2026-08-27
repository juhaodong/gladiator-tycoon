import { PROPERTY_NAMES } from '../data/properties'
import { getRare } from '../data/rares'
import { WEAPONS } from '../data/weapons'
import { getCulture } from '../data/cultures'
import type { Fighter } from '../models/Fighter'
import { nicknameOf } from '../domain/fighter/nickname'
import { FighterAvatar } from './FighterAvatar'
import { SkillBadge } from './SkillBadge'

interface Props {
  fighter: Fighter
  onClick?: () => void
  compact?: boolean
}

export function FighterCard({ fighter, onClick, compact = false }: Props) {
  const rare = getRare(fighter.rare)
  const weapon = WEAPONS[fighter.preferredWeapon]
  const culture = getCulture(fighter.cultureName)
  const giftedSet = new Set(culture.giftedSkills)

  const statusClass =
    fighter.status === 'dead'
      ? 'opacity-40 line-through'
      : fighter.status === 'injured'
        ? 'border-blood-700/60'
        : 'border-stone-700'

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`group relative w-full rounded-md border bg-parchment-100 px-3 py-3 text-left text-stone-900 transition hover:border-bronze-400 disabled:cursor-default disabled:hover:border-stone-700 ${statusClass}`}
    >
      <div className="flex items-start gap-3">
        <FighterAvatar
          fighter={fighter}
          size={compact ? 40 : 54}
          dead={fighter.status === 'dead'}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="min-w-0 font-serif text-lg font-semibold tracking-wide">
              <span className="text-blood-700">「{nicknameOf(fighter)}」</span>
              <br />
              <span className="truncate">
                {fighter.name}·{fighter.familyName}
              </span>
            </h3>
            <span className={`shrink-0 rounded-sm px-1.5 py-0.5 text-xs ${rare.badgeClass}`}>
              {rare.type}
            </span>
          </div>

          <div className="mt-0.5 text-xs text-stone-600">
            {culture.name} · {fighter.profession.name} · {fighter.gender}
            {fighter.status === 'injured' && <span className="ml-2 text-blood-700">受伤</span>}
          </div>
        </div>
      </div>

      {!compact && (
        <>
          <div className="mt-2 grid grid-cols-6 gap-1 text-xs">
            {PROPERTY_NAMES.map((n, i) => (
              <div key={n} className="flex flex-col items-center">
                <span className="text-[10px] text-stone-600">{n}</span>
                <span className="font-medium text-stone-900 tabular-nums">
                  {fighter.properties[i]}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-2 text-xs text-stone-700">
            ⚔ {weapon.name}（熟练度 {fighter.proficiencies[fighter.preferredWeapon]}）
          </div>

          <div className="mt-2 flex flex-wrap gap-1">
            {fighter.skills.map((s) => (
              <SkillBadge key={s} name={s} gifted={giftedSet.has(s)} />
            ))}
          </div>

          {fighter.talents.length > 0 && (
            <div className="mt-1 text-[11px] italic text-stone-600">
              {fighter.talents.join(' · ')}
            </div>
          )}
        </>
      )}
    </button>
  )
}
