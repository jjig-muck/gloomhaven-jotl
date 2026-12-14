import React, { useState } from 'react';
import { getCardById, HERO_CLASSES } from '../data/heroes';
import { getBattleGoalById, getItemById } from '../data/itemsAndGoals';
import { MONSTERS } from '../data/monsters';
import { getScenarioById } from '../data/scenarios';
import { canUseCardHalf } from '../engine/battleEngine';
import type {
  BattleState,
  CardHalfAction,
  ElementType,
  HeroClassId,
} from '../types/game';
import { CONDITION_LABEL_KO, ELEMENT_META, assetUrl } from '../utils/assets';
import { AbilityCardView } from './AbilityCardView';
import type { JotlHandCardEntry } from './BottomHandDock';

export type JotlActiveSheet =
  | null
  | { kind: 'card'; entry: JotlHandCardEntry }
  | { kind: 'hero'; heroClass: HeroClassId }
  | { kind: 'timeline' }
  | { kind: 'hex'; q: number; r: number }
  | { kind: 'log' }
  | { kind: 'menu' };

interface BottomSheetProps {
  state: BattleState;
  activeSheet: JotlActiveSheet;
  canUndo: boolean;
  fxOn: boolean;
  autoReveal: boolean;
  showKoOverlay: boolean;
  hasSpearReady: boolean;
  onClose: () => void;
  onUndo: () => void;
  onToggleFx: () => void;
  onToggleAutoReveal: () => void;
  onToggleKoOverlay: () => void;
  onOpenTutorial: () => void;
  onOpenSheet: (sheet: JotlActiveSheet) => void;
  onExitToHub: () => void;
  // 게임 플레이 핸들러
  onPickBattleGoal: (heroClass: HeroClassId, goalId: string) => void;
  onToggleCardPick: (heroClass: HeroClassId, cardId: string) => void;
  onTriggerCardHalf: (
    heroClass: HeroClassId,
    cardId: string,
    half: 'top' | 'bottom',
    useBasicFallback: boolean,
  ) => void;
  onConsumeElement: (
    heroClass: HeroClassId,
    element: ElementType,
    bonusMove: number,
    bonusAttack: number,
    cond?: CardHalfAction['consumeCondition'],
  ) => void;
  onUseItem: (heroClass: HeroClassId, itemId: string) => void;
  // 원작 인터랙션 프롬프트 핸들러
  onResolveShortRest: (reroll: boolean) => void;
  onResolveLongRestLoss: (cardId: string) => void;
  onResolveStaminaPick: (cardId: string) => void;
  onResolveDamageNegation: (
    choice:
      | { mode: 'take_damage' }
      | { mode: 'lose_hand'; cardId: string }
      | { mode: 'lose_discard_two'; cardIds: [string, string] },
  ) => void;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  state,
  activeSheet,
  canUndo,
  fxOn,
  autoReveal,
  showKoOverlay,
  hasSpearReady,
  onClose,
  onUndo,
  onToggleFx,
  onToggleAutoReveal,
  onToggleKoOverlay,
  onOpenTutorial,
  onOpenSheet,
  onExitToHub,
  onPickBattleGoal,
  onToggleCardPick,
  onTriggerCardHalf,
  onConsumeElement,
  onUseItem,
  onResolveShortRest,
  onResolveLongRestLoss,
  onResolveStaminaPick,
  onResolveDamageNegation,
}) => {
  const [discardPickPair, setDiscardPickPair] = useState<string[]>([]);
  const scenario = getScenarioById(state.scenarioId);
  const prompt = state.pendingPrompt;

  // 1. 시나리오 4~5 전투 목표 2택1 블로킹 시트
  if (state.phase === 'battle_goal_pick') {
    return (
      <div className="jl-scrim" role="presentation">
        <div className="jl-sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
          <div className="jl-sheet-grab" />
          <h3>🎯 비밀 전투 목표 선택</h3>
          <div className="jl-sheet-sub">
            각 용병마다 2장의 목표 카드 중 1장을 고르세요. 조건을 지켜 승리하면 체크 표시(3개 = 특전 해금!)를 얻습니다.
          </div>

          {state.heroes.map((h) => {
            const choices = state.battleGoalChoices[h.heroClass] ?? [];
            return (
              <div key={h.heroClass} className="jl-goal-hero-block" style={{ marginTop: '10px' }}>
                <h4 style={{ color: HERO_CLASSES[h.heroClass].themeColor }}>{h.nameKo}</h4>
                <div className="jl-goal-cards-row">
                  {choices.map((gid) => {
                    const g = getBattleGoalById(gid);
                    if (!g) return null;
                    const picked = h.battleGoalId === gid;
                    return (
                      <button
                        key={gid}
                        type="button"
                        onClick={() => onPickBattleGoal(h.heroClass, gid)}
                        className={`jl-goal-choice ${picked ? 'selected' : ''}`}
                      >
                        <img src={assetUrl(g.imagePath)} alt={g.nameKo} />
                        <strong>{g.nameKo}</strong>
                        <small>{g.conditionKo}</small>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 2. 원작 룰 선택 인터랙션 블로킹 시트 (짧은 휴식 재추첨, 긴 휴식 소실 선택, 스태미나 회수, 치명 피해 무효화)
  if (prompt) {
    const hero = state.heroes.find((h) => h.heroClass === prompt.heroClass);
    if (!hero) return null;

    return (
      <div className="jl-scrim" role="presentation">
        <div className="jl-sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
          <div className="jl-sheet-grab" />

          {prompt.type === 'short_rest_confirm' && (() => {
            const cand = getCardById(prompt.candidateCardId);
            return (
              <>
                <h3>♻️ [{hero.nameKo}] 짧은 휴식 — 소실 카드 확인</h3>
                <div className="jl-sheet-sub">
                  무작위로 <strong>[{cand?.nameKo ?? prompt.candidateCardId}]</strong>가 소실 카드로 뽑혔습니다.
                  {!prompt.rerolled && ' 마음에 들지 않으면 HP 1을 잃고 1회 재추첨할 수 있습니다.'}
                </div>
                {cand && (
                  <div className="jl-sheet-card-top" style={{ marginTop: '10px' }}>
                    <div className="jl-sheet-card-preview">
                      <AbilityCardView card={cand} showKoreanOverlay={showKoOverlay} compact />
                    </div>
                    <div className="jl-sheet-card-meta">
                      <strong>{cand.nameKo}</strong>
                      <div className="jl-sheet-sub">주도권 {cand.initiative}</div>
                      <div className="jl-card-half-desc">▲ {cand.top.summaryKo}</div>
                      <div className="jl-card-half-desc">▼ {cand.bottom.summaryKo}</div>
                    </div>
                  </div>
                )}
                <div className="jl-sheet-btnrow">
                  <button
                    type="button"
                    onClick={() => onResolveShortRest(false)}
                    className="jl-btn pri"
                  >
                    이 카드 소실하고 나머지 회수
                  </button>
                  {!prompt.rerolled && (
                    <button
                      type="button"
                      disabled={hero.hp <= 1}
                      onClick={() => onResolveShortRest(true)}
                      className="jl-btn danger"
                    >
                      HP -1 입고 다른 카드 재추첨 (현재 HP {hero.hp})
                    </button>
                  )}
                </div>
              </>
            );
          })()}

          {prompt.type === 'long_rest_pick_loss' && (
            <>
              <h3>🛌 [{hero.nameKo}] 긴 휴식 — 소실할 카드 1장 선택</h3>
              <div className="jl-sheet-sub">
                버린 카드 더미에서 영구 소실할 카드 1장을 고르면 나머지를 손으로 회수하고 치유 2 · 소모 장비를 회복합니다.
              </div>
              <div className="jl-sheet-cards-grid">
                {hero.discard.map((cid) => {
                  const card = getCardById(cid);
                  if (!card) return null;
                  return (
                    <div key={cid} className="jl-pick-card-item">
                      <AbilityCardView
                        card={card}
                        showKoreanOverlay={showKoOverlay}
                        compact
                        onClick={() => onResolveLongRestLoss(cid)}
                      />
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {prompt.type === 'stamina_potion_pick' && (
            <>
              <h3>🧪 [{hero.nameKo}] 스태미나 물약 — 회수할 카드 선택</h3>
              <div className="jl-sheet-sub">버린 더미에서 즉시 손패로 되돌릴 카드 1장을 선택하세요.</div>
              <div className="jl-sheet-cards-grid">
                {hero.discard.map((cid) => {
                  const card = getCardById(cid);
                  if (!card) return null;
                  return (
                    <div key={cid} className="jl-pick-card-item">
                      <AbilityCardView
                        card={card}
                        showKoreanOverlay={showKoOverlay}
                        compact
                        onClick={() => onResolveStaminaPick(cid)}
                      />
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {prompt.type === 'damage_negation_choice' && (
            <>
              <h3>🛡️ [{hero.nameKo}] 치명 피해 무효화 선택!</h3>
              <div className="jl-sheet-sub">
                <strong>{prompt.sourceLabel}</strong>의 공격으로 피해 <strong>{prompt.incomingDamage}</strong>을(를) 받으면 탈진(HP 0)합니다.
                원작 규칙에 따라 손패 1장 또는 버린 카드 2장을 소실해 피해를 0으로 막을 수 있습니다.
              </div>

              <div className="jl-sheet-btnrow" style={{ marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setDiscardPickPair([]);
                    onResolveDamageNegation({ mode: 'take_damage' });
                  }}
                  className="jl-btn danger"
                >
                  피해 {prompt.incomingDamage} 그대로 받기 (탈진)
                </button>
              </div>

              {hero.hand.length > 0 && (
                <div style={{ marginTop: '12px' }}>
                  <div className="jl-section-mini-ttl">손패 1장 소실로 피해 무효화 (탭하여 소실)</div>
                  <div className="jl-sheet-opts">
                    {hero.hand.map((cid) => {
                      const c = getCardById(cid);
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => {
                            setDiscardPickPair([]);
                            onResolveDamageNegation({ mode: 'lose_hand', cardId: cid });
                          }}
                          className="jl-btn"
                        >
                          손패 소실: {c?.nameKo ?? cid} ({c?.initiative})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {hero.discard.length >= 2 && (
                <div style={{ marginTop: '12px' }}>
                  <div className="jl-section-mini-ttl">
                    버린 카드 2장 소실로 피해 무효화 ({discardPickPair.length}/2 선택)
                  </div>
                  <div className="jl-sheet-opts">
                    {hero.discard.map((cid) => {
                      const c = getCardById(cid);
                      const picked = discardPickPair.includes(cid);
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => {
                            const next = picked
                              ? discardPickPair.filter((x) => x !== cid)
                              : [...discardPickPair.slice(-1), cid];
                            if (next.length === 2) {
                              setDiscardPickPair([]);
                              onResolveDamageNegation({
                                mode: 'lose_discard_two',
                                cardIds: [next[0], next[1]],
                              });
                            } else {
                              setDiscardPickPair(next);
                            }
                          }}
                          className={`jl-btn ${picked ? 'pri' : ''}`}
                        >
                          {picked ? '✓ ' : ''}버림 소실: {c?.nameKo ?? cid}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  if (!activeSheet) return null;

  // 3. 일반 조회/액션 바텀 시트
  return (
    <div className="jl-scrim" onClick={onClose} role="presentation">
      <div className="jl-sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="jl-sheet-grab" />

        {activeSheet.kind === 'card' && (() => {
          const entry = activeSheet.entry;
          const card = entry.card;
          const hero = state.heroes.find((h) => h.heroClass === entry.heroClass);
          if (!hero) return null;
          const isSelectPhase = state.phase === 'card_select';
          const currentTurnEntry =
            state.phase === 'turn_execution' ? state.turnQueue[state.currentTurnIndex] : undefined;
          const isMyExecTurn =
            currentTurnEntry?.kind === 'hero' && currentTurnEntry.id === hero.heroClass;

          const allowTop = isMyExecTurn && canUseCardHalf(hero, card.id, 'top') && !state.pendingAction;
          const allowBottom =
            isMyExecTurn && canUseCardHalf(hero, card.id, 'bottom') && !state.pendingAction;

          const topEl = card.top.consume;
          const canConsumeTop =
            scenario.rules.allowElements &&
            topEl &&
            state.elements[topEl] !== 'inert' &&
            allowTop;
          const botEl = card.bottom.consume;
          const canConsumeBot =
            scenario.rules.allowElements &&
            botEl &&
            state.elements[botEl] !== 'inert' &&
            allowBottom;

          return (
            <>
              <div className="jl-sheet-card-top">
                <div className="jl-sheet-card-preview">
                  <AbilityCardView card={card} showKoreanOverlay={showKoOverlay} />
                </div>
                <div className="jl-sheet-card-meta">
                  <h3>{card.nameKo}</h3>
                  <div className="jl-sheet-sub">
                    {card.nameEn} · 주도권 {card.initiative}
                  </div>
                  <div className="jl-card-half-desc top">
                    <strong>▲ 상단 행동</strong>
                    <span>{card.top.summaryKo}</span>
                    {card.top.loss && <em className="loss-pill">사용 시 소실</em>}
                  </div>
                  <div className="jl-card-half-desc bottom">
                    <strong>▼ 하단 행동</strong>
                    <span>{card.bottom.summaryKo}</span>
                    {card.bottom.loss && <em className="loss-pill">사용 시 소실</em>}
                  </div>
                </div>
              </div>

              <div className="jl-sheet-opts">
                {isSelectPhase && (
                  <button
                    type="button"
                    disabled={hero.longResting || hero.exhausted}
                    onClick={() => {
                      onToggleCardPick(hero.heroClass, card.id);
                      onClose();
                    }}
                    className="jl-btn pri"
                  >
                    {entry.pickOrder
                      ? `✓ ${entry.pickOrder}번 카드 선택 해제`
                      : hero.selectedCards?.[0]
                        ? '2번 카드로 선택 (또는 교체)'
                        : `1번 카드로 선택 (주도권 ${card.initiative})`}
                  </button>
                )}

                {isMyExecTurn && (
                  <>
                    <button
                      type="button"
                      disabled={!allowTop}
                      onClick={() => {
                        onTriggerCardHalf(hero.heroClass, card.id, 'top', false);
                        onClose();
                      }}
                      className="jl-btn pri"
                    >
                      ▲ 상단 실행: {card.top.summaryKo}
                      {card.top.loss ? ' [소실]' : ''}
                    </button>
                    <button
                      type="button"
                      disabled={!allowTop}
                      onClick={() => {
                        onTriggerCardHalf(hero.heroClass, card.id, 'top', true);
                        onClose();
                      }}
                      className="jl-btn"
                    >
                      기본 공격 2 (상단 대체 · 소실 안 됨{hasSpearReady ? ' · 철창 사거리2' : ''})
                    </button>
                    {canConsumeTop && topEl && (
                      <button
                        type="button"
                        onClick={() =>
                          onConsumeElement(
                            hero.heroClass,
                            topEl,
                            0,
                            card.top.consumeBonusAttack ?? 0,
                            card.top.consumeCondition,
                          )
                        }
                        className="jl-btn element"
                      >
                        {ELEMENT_META[topEl].symbol} {ELEMENT_META[topEl].labelKo} 소모 강화
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!allowBottom}
                      onClick={() => {
                        onTriggerCardHalf(hero.heroClass, card.id, 'bottom', false);
                        onClose();
                      }}
                      className="jl-btn pri"
                    >
                      ▼ 하단 실행: {card.bottom.summaryKo}
                      {card.bottom.loss ? ' [소실]' : ''}
                    </button>
                    <button
                      type="button"
                      disabled={!allowBottom}
                      onClick={() => {
                        onTriggerCardHalf(hero.heroClass, card.id, 'bottom', true);
                        onClose();
                      }}
                      className="jl-btn"
                    >
                      기본 이동 2 (하단 대체 · 소실 안 됨)
                    </button>
                    {canConsumeBot && botEl && (
                      <button
                        type="button"
                        onClick={() =>
                          onConsumeElement(
                            hero.heroClass,
                            botEl,
                            card.bottom.consumeBonusMove ?? 0,
                            0,
                          )
                        }
                        className="jl-btn element"
                      >
                        {ELEMENT_META[botEl].symbol} {ELEMENT_META[botEl].labelKo} 소모 (+이동)
                      </button>
                    )}
                  </>
                )}
              </div>

              <div className="jl-sheet-btnrow">
                <button type="button" onClick={onToggleKoOverlay} className="jl-btn">
                  {showKoOverlay ? '🇺🇸 영문 원본 보기' : '🇰🇷 한글 오버레이'}
                </button>
                <button type="button" onClick={onClose} className="jl-btn">
                  닫기
                </button>
              </div>
            </>
          );
        })()}

        {activeSheet.kind === 'hero' && (() => {
          const hero = state.heroes.find((h) => h.heroClass === activeSheet.heroClass);
          if (!hero) return null;
          const def = HERO_CLASSES[hero.heroClass];
          const goal = hero.battleGoalId ? getBattleGoalById(hero.battleGoalId) : null;
          return (
            <>
              <div className="jl-sheet-card-top">
                <div className="jl-sheet-card-preview">
                  <img
                    src={assetUrl(def.matImagePath)}
                    alt={hero.nameKo}
                    style={{ width: '100%', display: 'block', borderRadius: '8px' }}
                  />
                </div>
                <div className="jl-sheet-card-meta">
                  <h3 style={{ color: def.themeColor }}>{hero.nameKo}</h3>
                  <div className="jl-sheet-sub">{def.roleKo}</div>
                  <div className="jl-chip-row">
                    <span className="jl-chip">♥ {hero.hp}/{hero.maxHp}</span>
                    <span className="jl-chip">🛡 방어 {hero.shield}</span>
                    <span className="jl-chip">💰 {hero.gold}G</span>
                    <span className="jl-chip">⭐ {hero.xp}XP</span>
                  </div>
                  <div className="jl-sheet-sub">
                    손패 {hero.hand.length} · 버림 {hero.discard.length} · 소실 {hero.lost.length} · 보정덱 {hero.modDeck.length}장
                  </div>
                  {hero.conditions.length > 0 && (
                    <div className="jl-chip-row">
                      {hero.conditions.map((c) => (
                        <span
                          key={c}
                          className="jl-cond-chip"
                          style={{ backgroundColor: CONDITION_LABEL_KO[c].color }}
                        >
                          {CONDITION_LABEL_KO[c].label}
                        </span>
                      ))}
                    </div>
                  )}
                  {goal && (
                    <div className="jl-card-half-desc">
                      <strong>🎯 비밀 전투 목표: {goal.nameKo}</strong>
                      <span>{goal.conditionKo}</span>
                    </div>
                  )}
                </div>
              </div>

              {hero.equippedItems.length > 0 && (
                <div style={{ marginTop: '10px' }}>
                  <div className="jl-section-mini-ttl">장착 장비 (터치 시 발동)</div>
                  <div className="jl-sheet-opts">
                    {hero.equippedItems.map((iid) => {
                      const it = getItemById(iid);
                      if (!it) return null;
                      const used = hero.usedItems.includes(iid);
                      return (
                        <button
                          key={iid}
                          type="button"
                          disabled={used || it.usage === 'passive' || state.phase !== 'turn_execution'}
                          onClick={() => {
                            onUseItem(hero.heroClass, iid);
                            onClose();
                          }}
                          className={`jl-btn ${!used && it.usage !== 'passive' ? 'pri' : ''}`}
                        >
                          {it.nameKo} — {it.effectKo} {used ? '(사용됨)' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="jl-sheet-btnrow">
                <button type="button" onClick={onClose} className="jl-btn pri">
                  닫기
                </button>
              </div>
            </>
          );
        })()}

        {activeSheet.kind === 'timeline' && (
          <>
            <h3>⏱️ 라운드 {state.round} 주도권 & 적 행동</h3>
            <div className="jl-sheet-sub">주도권 숫자가 낮은 순서대로 행동합니다.</div>
            <div className="jl-timeline-list" style={{ marginTop: '10px' }}>
              {state.turnQueue.length === 0 ? (
                <div className="jl-sheet-sub">아직 카드를 고르는 중입니다.</div>
              ) : (
                state.turnQueue.map((entry, idx) => {
                  const isCur = state.phase === 'turn_execution' && idx === state.currentTurnIndex;
                  const mCard =
                    entry.kind === 'monster_group'
                      ? state.monsterRoundCards[entry.id as keyof typeof state.monsterRoundCards]
                      : undefined;
                  return (
                    <div
                      key={`${entry.kind}-${entry.id}`}
                      className={`jl-timeline-row ${isCur ? 'is-current' : ''} ${entry.done ? 'is-done' : ''}`}
                    >
                      <span className="jl-tl-init">{entry.initiative}</span>
                      <div className="jl-tl-info">
                        <strong>{entry.label}</strong>
                        {mCard && <div style={{ fontSize: '11.5px', color: '#cbd5e1' }}>{mCard.summaryKo}</div>}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <div className="jl-sheet-btnrow">
              <button type="button" onClick={onClose} className="jl-btn pri">
                닫기
              </button>
            </div>
          </>
        )}

        {activeSheet.kind === 'hex' && (() => {
          const tile = state.tiles.find((t) => t.q === activeSheet.q && t.r === activeSheet.r);
          const monster = state.monsters.find(
            (m) => m.hp > 0 && m.q === activeSheet.q && m.r === activeSheet.r,
          );
          const hero = state.heroes.find(
            (h) => !h.exhausted && h.q === activeSheet.q && h.r === activeSheet.r,
          );
          if (!tile) return null;
          const mCard = monster ? state.monsterRoundCards[monster.monsterType] : undefined;
          return (
            <>
              <h3>
                {monster
                  ? `👹 ${monster.nameKo}`
                  : hero
                    ? `🛡️ ${hero.nameKo}`
                    : `🗺️ 칸 정보 (${tile.q}, ${tile.r})`}
              </h3>
              {monster && (
                <div className="jl-sheet-card-top" style={{ marginTop: '8px' }}>
                  <div className="jl-sheet-card-preview">
                    <img
                      src={assetUrl(MONSTERS[monster.monsterType].statImagePath)}
                      alt={monster.nameKo}
                      style={{ width: '100%', display: 'block', borderRadius: '8px' }}
                    />
                  </div>
                  <div className="jl-sheet-card-meta">
                    <div className="jl-chip-row">
                      <span className="jl-chip">♥ {monster.hp}/{monster.maxHp}</span>
                      <span className="jl-chip">👣 이동 {monster.baseMove}</span>
                      <span className="jl-chip">⚔️ 공격 {monster.baseAttack}</span>
                      <span className="jl-chip">🛡 방어 {monster.baseShield + monster.roundShield}</span>
                    </div>
                    {mCard && (
                      <div className="jl-card-half-desc">
                        <strong>이번 라운드 행동 (주도권 {mCard.initiative})</strong>
                        <span>{mCard.summaryKo}</span>
                      </div>
                    )}
                    {monster.conditions.length > 0 && (
                      <div className="jl-chip-row">
                        {monster.conditions.map((c) => (
                          <span
                            key={c}
                            className="jl-cond-chip"
                            style={{ backgroundColor: CONDITION_LABEL_KO[c].color }}
                          >
                            {CONDITION_LABEL_KO[c].label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div className="jl-sheet-sub" style={{ marginTop: '8px' }}>
                지형: {tile.terrain}
                {tile.terrain === 'trap' ? ` (함정 피해 ${tile.trapDamage ?? 3})` : ''}
                {tile.terrain === 'objective' ? ` (${tile.objectiveLabel ?? '의식의 돌'} HP ${tile.objectiveHp}/${tile.objectiveMaxHp})` : ''}
                {tile.hasCoin ? ' · 💰 금화(2G)' : ''}
                {tile.hasTreasure && !tile.treasureClaimed ? ` · 💎 보물 상자(${tile.treasureGold ?? 25}G)` : ''}
              </div>
              <div className="jl-sheet-btnrow">
                {hero && (
                  <button
                    type="button"
                    onClick={() => onOpenSheet({ kind: 'hero', heroClass: hero.heroClass })}
                    className="jl-btn pri"
                  >
                    용병 상세 보기
                  </button>
                )}
                <button type="button" onClick={onClose} className="jl-btn">
                  닫기
                </button>
              </div>
            </>
          );
        })()}

        {activeSheet.kind === 'log' && (
          <>
            <h3>📜 전투 로그 ({state.logs.length}건)</h3>
            <div className="jl-log-list-sheet">
              {state.logs.map((l) => (
                <div key={l.id} className={`jl-log-row tone-${l.tone}`}>
                  <span className="jl-log-rnd">R{l.round}</span>
                  <span>{l.message}</span>
                </div>
              ))}
            </div>
            <div className="jl-sheet-btnrow">
              <button type="button" onClick={onClose} className="jl-btn pri">
                닫기
              </button>
            </div>
          </>
        )}

        {activeSheet.kind === 'menu' && (
          <>
            <h3>☰ 메뉴 & 설정</h3>
            <div className="jl-sheet-sub">전투 상태는 매 행동마다 자동으로 저장됩니다.</div>
            <div className="jl-sheet-opts">
              <button
                type="button"
                disabled={!canUndo}
                onClick={() => {
                  onUndo();
                  onClose();
                }}
                className="jl-btn"
              >
                ↶ 직전 행동 되돌리기
              </button>
              <button type="button" onClick={onToggleFx} className="jl-btn">
                ✨ 전투 연출(FX): <strong>{fxOn ? '켜짐' : '꺼짐'}</strong>
              </button>
              <button type="button" onClick={onToggleAutoReveal} className="jl-btn">
                🃏 보정·적 카드 리빌 자동 넘김: <strong>{autoReveal ? '켜짐' : '꺼짐'}</strong>
              </button>
              <button type="button" onClick={onToggleKoOverlay} className="jl-btn">
                🌐 카드 표시: <strong>{showKoOverlay ? '🇰🇷 한글판 오버레이' : '🇺🇸 실물 영문 원본'}</strong>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTutorial();
                }}
                className="jl-btn"
              >
                📖 시나리오 {state.scenarioId}단계 튜토리얼 규칙
              </button>
              <button
                type="button"
                onClick={() => onOpenSheet({ kind: 'timeline' })}
                className="jl-btn"
              >
                ⏱️ 라운드 주도권 & 적 행동 전체 보기
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onExitToHub();
                }}
                className="jl-btn danger"
              >
                🏕️ 캠페인 허브로 나가기 (자동 저장됨)
              </button>
              <button type="button" onClick={onClose} className="jl-btn pri">
                닫기
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
