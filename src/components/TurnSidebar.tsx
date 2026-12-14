import React, { useState } from 'react';
import { HERO_CLASSES } from '../data/heroes';
import { getBattleGoalById, getItemById } from '../data/itemsAndGoals';
import { MONSTERS } from '../data/monsters';
import type { BattleState, HeroClassId } from '../types/game';
import { CONDITION_LABEL_KO, assetUrl } from '../utils/assets';

interface TurnSidebarProps {
  state: BattleState;
  activeHeroClass: HeroClassId | null;
  onSelectHeroFocus: (heroClass: HeroClassId) => void;
  onUseItem: (heroClass: HeroClassId, itemId: string) => void;
}

/** 좌측 하스스톤식 영웅 상태표 · 장착 아이템 · 주도권 타임라인 & 몬스터 능력 카드 */
export const TurnSidebar: React.FC<TurnSidebarProps> = ({
  state,
  activeHeroClass,
  onSelectHeroFocus,
  onUseItem,
}) => {
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  return (
    <aside className="jl-turn-sidebar">
      {/* 영웅 2인 상태 패널 */}
      <div className="jl-sidebar-heroes">
        {state.heroes.map((h) => {
          const def = HERO_CLASSES[h.heroClass];
          const isFocused = activeHeroClass === h.heroClass;
          const goal = h.battleGoalId ? getBattleGoalById(h.battleGoalId) : null;

          return (
            <div
              key={h.heroClass}
              role="button"
              tabIndex={0}
              onClick={() => onSelectHeroFocus(h.heroClass)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onSelectHeroFocus(h.heroClass);
              }}
              className={`jl-hero-card ${isFocused ? 'is-focused' : ''} ${h.exhausted ? 'is-exhausted' : ''}`}
              style={{ borderLeftColor: def.themeColor }}
            >
              <div className="jl-hero-card-top">
                <strong>{h.nameKo}</strong>
                <span className="jl-hp-pill">
                  ♥ {h.hp}/{h.maxHp}
                  {h.shield > 0 ? ` 🛡${h.shield}` : ''}
                </span>
              </div>

              <div className="jl-hero-counts">
                <span>손패 {h.hand.length}</span>
                <span>버림 {h.discard.length}</span>
                <span>소실 {h.lost.length}</span>
                <span className="gold">{h.gold}G</span>
                <span className="xp">{h.xp}XP</span>
              </div>

              {h.conditions.length > 0 && (
                <div className="jl-hero-conds">
                  {h.conditions.map((c) => (
                    <span
                      key={c}
                      style={{ backgroundColor: CONDITION_LABEL_KO[c].color }}
                      className="jl-cond-chip"
                    >
                      {CONDITION_LABEL_KO[c].label}
                    </span>
                  ))}
                </div>
              )}

              {goal && (
                <div className="jl-hero-goal-line" title={goal.conditionKo}>
                  🎯 {goal.nameKo}
                </div>
              )}

              {/* 장착 아이템 원탭 발동 */}
              {h.equippedItems.length > 0 && (
                <div className="jl-hero-items-row">
                  {h.equippedItems.map((iid) => {
                    const item = getItemById(iid);
                    if (!item) return null;
                    const used = h.usedItems.includes(iid);
                    return (
                      <button
                        key={iid}
                        type="button"
                        disabled={used || item.usage === 'passive' || state.phase !== 'turn_execution'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onUseItem(h.heroClass, iid);
                        }}
                        className={`jl-mini-item-btn ${used ? 'used' : ''}`}
                        title={item.effectKo}
                      >
                        {item.nameKo}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 주도권 순서 & 공개된 몬스터 능력 카드 */}
      <div className="jl-sidebar-timeline">
        <div className="jl-sidebar-subhead">라운드 주도권 & 적 행동</div>
        {state.turnQueue.length === 0 ? (
          <div className="jl-timeline-empty">카드 선택 후 행동 순서 결정</div>
        ) : (
          <div className="jl-timeline-list">
            {state.turnQueue.map((entry, idx) => {
              const isCurrent =
                state.phase === 'turn_execution' && idx === state.currentTurnIndex;
              const mCard =
                entry.kind === 'monster_group'
                  ? state.monsterRoundCards[entry.id as keyof typeof state.monsterRoundCards]
                  : undefined;

              return (
                <div
                  key={`${entry.kind}-${entry.id}`}
                  className={`jl-timeline-row ${isCurrent ? 'is-current' : ''} ${entry.done ? 'is-done' : ''}`}
                >
                  <span className="jl-tl-init">{entry.initiative}</span>
                  <div className="jl-tl-info">
                    <strong>{entry.label}</strong>
                    {mCard && (
                      <button
                        type="button"
                        onClick={() => setPreviewImg(assetUrl(mCard.imagePath))}
                        className="jl-tl-mcard-btn"
                      >
                        {mCard.summaryKo} 🔍
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 최근 뽑힌 공격 보정 카드 실물 미리보기 */}
        {state.lastModDraw && (
          <div className="jl-last-mod-box">
            <div className="jl-last-mod-label">
              {state.lastModDraw.actor} 보정: <strong>{state.lastModDraw.card.label}</strong>
            </div>
            <img
              src={assetUrl(state.lastModDraw.card.imagePath)}
              alt={state.lastModDraw.card.label}
              className="jl-last-mod-img"
            />
          </div>
        )}

        {/* 몬스터 스탯 요약 */}
        <div className="jl-monster-summary-mini">
          {Array.from(
            new Set(
              state.monsters
                .filter((m) => m.hp > 0 && state.revealedRooms.includes(m.roomId))
                .map((m) => m.monsterType),
            ),
          ).map((mt) => (
            <button
              key={mt}
              type="button"
              onClick={() => setPreviewImg(assetUrl(MONSTERS[mt].statImagePath))}
              className="jl-stat-chip-btn"
            >
              {MONSTERS[mt].nameKo} 스탯 카드
            </button>
          ))}
        </div>
      </div>

      {/* 실물 카드/스탯 확대 모달 */}
      {previewImg && (
        <div className="jl-modal-backdrop" onClick={() => setPreviewImg(null)}>
          <div className="jl-img-zoom-box" onClick={(e) => e.stopPropagation()}>
            <img src={previewImg} alt="실물 카드 확대" />
            <button type="button" className="jl-btn-primary" onClick={() => setPreviewImg(null)}>
              닫기
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
