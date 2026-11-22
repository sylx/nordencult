import { CharacterImage } from '../../components/CharacterImage'
import type { Character } from '../../data/character'
import { UNIT_TYPE_MAP } from '../../data/unitTypes'
import type { Battle, BattleSide, KnightMerit } from '../../game'
import { meritNotices } from './merits'

const RANK_LABELS = { 1: '勲功第一', 2: '勲功第二', 3: '勲功第三' } as const

interface Props {
  battle: Battle
  /** The knights of the sides to show, by their 勲功 (BattleReport.merits of those sides) */
  merits: readonly KnightMerit[]
  characterOf: (id: string) => Character | undefined
}

/**
 * The knights of the player's side of a battle by their 勲功, highest first: no number, only 勲功第一〜第三 of the side
 * that won. Each row tells what grew (統率 +1, 騎兵 LV2, 鼓舞を習得) and an injury, the notices showing one after another
 */
export function MeritList({ battle, merits, characterOf }: Props) {
  const unitOf = (side: BattleSide, id: string) => battle[side].units.find((u) => u.knightId === id)
  let delay = 0
  return (
    <ol className="merit-list">
      {merits.map((merit) => {
        const character = characterOf(merit.characterId)
        if (!character) return null
        const unit = unitOf(merit.side, merit.characterId)
        const commander = battle[merit.side].commander === merit.characterId
        const notices = meritNotices(merit)
        return (
          <li key={`${merit.side}:${merit.characterId}`} className={`merit-list__row${merit.rank ? ` merit-list__row--rank${merit.rank}` : ''}`}>
            <span className="merit-list__rank">{merit.rank ? RANK_LABELS[merit.rank] : ''}</span>
            <span className="merit-list__face"><CharacterImage character={character} mode="face" /></span>
            <span className="merit-list__info">
              <span className="merit-list__name">{character.name}</span>
              <span className="merit-list__unit">
                {[unit ? UNIT_TYPE_MAP[unit.unitType]?.name ?? unit.unitType : null, commander ? '軍団長' : null].filter(Boolean).join(' / ')}
              </span>
            </span>
            <span className="merit-list__notices">
              {notices.map((notice) => (
                <span key={notice.text} className={`merit-list__notice merit-list__notice--${notice.kind}`}
                  style={{ animationDelay: `${0.4 + 0.25 * delay++}s` }}>
                  {notice.text}
                </span>
              ))}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
