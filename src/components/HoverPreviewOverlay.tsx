import React from 'react';
import { getCardById, HERO_CLASSES } from '../data/heroes';
import { getItemById } from '../data/itemsAndGoals';
import { MONSTERS } from '../data/monsters';
import type {
  HeroActor,
  MonsterAbilityCardDef,
  MonsterInstance,
} from '../types/game';
import { CONDITION_LABEL_KO, ELEMENT_META, assetUrl } from '../utils/assets';
import type { JotlHandCardEntry } from './BottomHandDock';

export type HoverPreviewPayload =
  | { kind: 'ability_card'; entry: JotlHandCardEntry; hero: HeroActor }
  | { kind: 'hero_unit'; hero: HeroActor }
  | { kind: 'monster_unit'; monster: MonsterInstance; roundCard?: MonsterAbilityCardDef };

interface HoverPreviewOverlayProps {
  preview: HoverPreviewPayload | null;
}

/** 손/커서 호버·홀드 시 표시되고 떼면 즉시 사라지는 반투명 카드·유닛 프리뷰 (pointer-events: none) */
export const HoverPreviewOverlay: React.FC<HoverPreviewOverlayProps> = ({ preview }) => {
  if (!preview) return null;

  return (
    <div className="jl-hover-preview" role="tooltip" aria-live="polite">
      {preview.kind === 'ability_card' && (() => {
        const { card, tagText } = preview.entry;
        const heroDef = HERO_CLASSES[preview.hero.heroClass];
        return (
          <div className="jl-hpv-card-box">
            <div className="jl-hpv-img-wrap">
              <img
                src={assetUrl(card.imagePath)}
                alt={card.nameKo}
                className="jl-hpv-card-img"
                draggable={false}
              />
              <span className="jl-hpv-init-badge">{card.initiative}</span>
            </div>
            <div className="jl-hpv-meta">
              <div className="jl-hpv-header">
                <span className="jl-hpv-hero-tag" style={{ borderColor: heroDef.themeColor }}>
                  {heroDef.nameKo}
                </span>
                {tagText && <span className="jl-hpv-state-tag">{tagText}</span>}
              </div>
              <h4 className="jl-hpv-title">{card.nameKo}</h4>
              <div className="jl-hpv-sub-en">
                {card.nameEn} · 주도권 {card.initiative}
              </div>

              <div className="jl-hpv-half">
                <div className="jl-hpv-half-lbl">
                  <span className="jl-half-badge">상</span>
                  <span>{card.top.summaryKo}</span>
                </div>
                <div className="jl-hpv-badges">
                  {card.top.infuse && (
                    <span className="jl-hpv-el">+{ELEMENT_META[card.top.infuse].symbol} 주입</span>
                  )}
                  {card.top.consume && (
                    <span className="jl-hpv-el consume">-{ELEMENT_META[card.top.consume].symbol} 소모</span>
                  )}
                  {card.top.loss && <span className="jl-hpv-loss">소실</span>}
                </div>
              </div>

              <div className="jl-hpv-half">
                <div className="jl-hpv-half-lbl">
                  <span className="jl-half-badge">하</span>
                  <span>{card.bottom.summaryKo}</span>
                </div>
                <div className="jl-hpv-badges">
                  {card.bottom.infuse && (
                    <span className="jl-hpv-el">+{ELEMENT_META[card.bottom.infuse].symbol} 주입</span>
                  )}
                  {card.bottom.consume && (
                    <span className="jl-hpv-el consume">-{ELEMENT_META[card.bottom.consume].symbol} 소모</span>
                  )}
                  {card.bottom.loss && <span className="jl-hpv-loss">소실</span>}
                </div>
              </div>

              <div className="jl-hpv-hint">손/커서를 떼면 맵으로 복귀 · 짧게 탭하면 선택/실행</div>
            </div>
          </div>
        );
      })()}

      {preview.kind === 'hero_unit' && (() => {
        const { hero } = preview;
        const def = HERO_CLASSES[hero.heroClass];
        const pickedCards = (hero.selectedCards ?? [])
          .filter(Boolean)
          .map((cid) => getCardById(cid))
          .filter((c): c is NonNullable<typeof c> => Boolean(c));
        const items = hero.equippedItems
          .map((iid) => getItemById(iid))
          .filter((it): it is NonNullable<typeof it> => Boolean(it));

        return (
          <div className="jl-hpv-unit-box" style={{ borderColor: def.themeColor }}>
            <div className="jl-hpv-unit-head">
              <div className="jl-pixel-frame-box thumb">
                <img
                  src={assetUrl(`pixel/hero-${hero.heroClass}.png`)}
                  alt={hero.nameKo}
                  className="jl-pixel-strip"
                  draggable={false}
                />
              </div>
              <div>
                <h4 className="jl-hpv-title">{hero.nameKo}</h4>
                <div className="jl-hpv-sub-en">{def.roleKo}</div>
                <div className="jl-hpv-stats-row">
                  <span>♥ {hero.hp}/{hero.maxHp}</span>
                  <span>🛡 방어 {hero.shield}</span>
                  {hero.retaliate > 0 && <span>💢 반격 {hero.retaliate}</span>}
                  <span>💰 {hero.gold}G</span>
                  <span>✨ XP {hero.xp}</span>
                </div>
              </div>
            </div>

            {hero.conditions.length > 0 && (
              <div className="jl-hpv-conds">
                {hero.conditions.map((c) => (
                  <span
                    key={c}
                    className="jl-hpv-cond-pill"
                    style={{ backgroundColor: CONDITION_LABEL_KO[c].color }}
                  >
                    {CONDITION_LABEL_KO[c].label}
                  </span>
                ))}
              </div>
            )}

            <div className="jl-hpv-unit-sec">
              <span>패 {hero.hand.length}장 · 버림 {hero.discard.length}장 · 소실 {hero.lost.length}장</span>
              {pickedCards.length > 0 && (
                <div className="jl-hpv-picked">
                  선택 카드: {pickedCards.map((c) => `${c.nameKo}(${c.initiative})`).join(' / ')}
                </div>
              )}
              {items.length > 0 && (
                <div className="jl-hpv-items">
                  장비: {items.map((it) => `${it.nameKo}${hero.usedItems.includes(it.id) ? '(소모)' : ''}`).join(', ')}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {preview.kind === 'monster_unit' && (() => {
        const { monster, roundCard } = preview;
        const mDef = MONSTERS[monster.monsterType];
        const tierLabel = monster.isBoss ? 'BOSS' : monster.elite ? '정예' : '일반';
        const totalShield = monster.baseShield + monster.roundShield;

        return (
          <div className="jl-hpv-monster-box">
            <div className="jl-hpv-monster-cards">
              <img
                src={assetUrl(mDef.statImagePath)}
                alt={monster.nameKo}
                className="jl-hpv-stat-img"
                draggable={false}
              />
              {roundCard && (
                <img
                  src={assetUrl(roundCard.imagePath)}
                  alt={`${monster.nameKo} 행동 카드`}
                  className="jl-hpv-mcard-img"
                  draggable={false}
                />
              )}
            </div>
            <div className="jl-hpv-meta">
              <div className="jl-hpv-header">
                <div className={`jl-pixel-frame-box thumb ${monster.isBoss ? 'is-boss-thumb' : ''}`}>
                  <img
                    src={assetUrl(`pixel/monster-${monster.monsterType}.png`)}
                    alt={monster.nameKo}
                    className="jl-pixel-strip"
                    draggable={false}
                  />
                </div>
                <span className={`jl-hpv-tier ${monster.isBoss ? 'boss' : monster.elite ? 'elite' : ''}`}>
                  {tierLabel}
                </span>
                <span className="jl-hpv-hp-pill">♥ {monster.hp}/{monster.maxHp}</span>
              </div>
              <h4 className="jl-hpv-title">{monster.nameKo}</h4>
              <div className="jl-hpv-stats-row">
                <span>이동 {monster.baseMove}</span>
                <span>공격 {monster.baseAttack}</span>
                <span>사거리 {monster.baseRange > 0 ? monster.baseRange : '근접'}</span>
                {totalShield > 0 && <span>🛡 방어 {totalShield}</span>}
              </div>

              {monster.conditions.length > 0 && (
                <div className="jl-hpv-conds">
                  {monster.conditions.map((c) => (
                    <span
                      key={c}
                      className="jl-hpv-cond-pill"
                      style={{ backgroundColor: CONDITION_LABEL_KO[c].color }}
                    >
                      {CONDITION_LABEL_KO[c].label}
                    </span>
                  ))}
                </div>
              )}

              {roundCard ? (
                <div className="jl-hpv-round-act">
                  <strong>이번 라운드 (주도권 {roundCard.initiative})</strong>
                  <span>{roundCard.summaryKo}</span>
                </div>
              ) : (
                <div className="jl-hpv-hint">라운드 시작 시 몬스터 행동 카드가 공개됩니다.</div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
};
