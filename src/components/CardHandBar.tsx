import React, { useState } from 'react';
import { getCardById } from '../data/heroes';
import { getScenarioById } from '../data/scenarios';
import type { BattleState, CardHalfAction, ElementType, HeroActor, HeroClassId } from '../types/game';
import { ELEMENT_META } from '../utils/assets';
import { AbilityCardView } from './AbilityCardView';

interface CardHandBarProps {
  state: BattleState;
  editingHeroClass: HeroClassId;
  showKoreanOverlay: boolean;
  onChangeEditingHero: (heroClass: HeroClassId) => void;
  onToggleCardPick: (heroClass: HeroClassId, cardId: string) => void;
  onToggleLongRest: (heroClass: HeroClassId) => void;
  onShortRest: (heroClass: HeroClassId) => void;
  onConfirmRound: () => void;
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
  onCancelPending: () => void;
  onFinishTurn: (heroClass: HeroClassId) => void;
}

/** 하스스톤식 하단 카드 핸드 바 (가로 모드 최적화 + 접기/펼치기 지원) */
export const CardHandBar: React.FC<CardHandBarProps> = ({
  state,
  editingHeroClass,
  showKoreanOverlay,
  onChangeEditingHero,
  onToggleCardPick,
  onToggleLongRest,
  onShortRest,
  onConfirmRound,
  onTriggerCardHalf,
  onConsumeElement,
  onCancelPending,
  onFinishTurn,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const scenario = getScenarioById(state.scenarioId);

  const currentTurnEntry =
    state.phase === 'turn_execution' ? state.turnQueue[state.currentTurnIndex] : undefined;
  const activeHero: HeroActor | undefined =
    currentTurnEntry?.kind === 'hero'
      ? state.heroes.find((h) => h.heroClass === currentTurnEntry.id)
      : state.heroes.find((h) => h.heroClass === editingHeroClass) ?? state.heroes[0];

  if (!activeHero) return null;

  const allReady = state.heroes.every(
    (h) => h.exhausted || h.longResting || (h.selectedCards && h.selectedCards.length === 2),
  );

  // 선택 단계: 1번 / 2번 선택된 카드 판별
  const picks: ReadonlyArray<string> = activeHero.selectedCards ?? [];

  return (
    <section className={`jl-hand-dock ${collapsed ? 'is-collapsed' : ''}`}>
      {/* 도크 상단 컨트롤 바 */}
      <div className="jl-dock-topbar">
        {state.phase === 'card_select' ? (
          <>
            <div className="jl-dock-hero-tabs">
              {state.heroes.map((h) => {
                const isDone = h.exhausted || h.longResting || (h.selectedCards && h.selectedCards.length === 2);
                return (
                  <button
                    key={h.heroClass}
                    type="button"
                    onClick={() => onChangeEditingHero(h.heroClass)}
                    className={`jl-dock-tab ${editingHeroClass === h.heroClass ? 'active' : ''} ${isDone ? 'ready' : ''}`}
                  >
                    <span>{h.nameKo}</span>
                    <small>
                      {h.exhausted
                        ? '탈진'
                        : h.longResting
                          ? '긴휴식(99)'
                          : h.selectedCards
                            ? `✓(${h.initiative})`
                            : `${h.hand.length}장`}
                    </small>
                  </button>
                );
              })}
            </div>

            <div className="jl-dock-actions">
              <button
                type="button"
                disabled={activeHero.discard.length < 2 || activeHero.exhausted}
                onClick={() => onShortRest(activeHero.heroClass)}
                className="jl-btn-mini"
                title="버린 카드 무작위 1장 소실 후 나머지 회수"
              >
                짧은 휴식
              </button>
              <button
                type="button"
                disabled={activeHero.discard.length < 2 || activeHero.exhausted}
                onClick={() => onToggleLongRest(activeHero.heroClass)}
                className={`jl-btn-mini ${activeHero.longResting ? 'active' : ''}`}
                title="주도권 99로 쉬며 카드 회수(1장 선택 소실), HP+2, 장비 회복"
              >
                {activeHero.longResting ? '긴 휴식 해제' : '긴 휴식 (99)'}
              </button>
              <button
                type="button"
                disabled={!allReady}
                onClick={onConfirmRound}
                className="jl-btn-primary small"
              >
                라운드 시작!
              </button>
            </div>
          </>
        ) : state.phase === 'turn_execution' && currentTurnEntry?.kind === 'hero' ? (
          <>
            <div className="jl-turn-banner">
              <strong>{activeHero.nameKo}의 차례</strong>
              {activeHero.longResting ? (
                <span> — 긴 휴식 실행 중</span>
              ) : state.pendingAction ? (
                <span className="pending-msg">
                  — 보드에서 {state.pendingAction.phase === 'choose_hex_move' ? '이동할 초록 칸' : state.pendingAction.phase === 'choose_target_attack' ? '공격할 빨간 타겟' : '치유할 아군'}을 탭하세요
                </span>
              ) : (
                <span> — 선택한 카드의 상단 1개 + 하단 1개를 실행하세요</span>
              )}
            </div>

            <div className="jl-dock-actions">
              {state.pendingAction && (
                <button type="button" onClick={onCancelPending} className="jl-btn-mini danger">
                  행동 취소
                </button>
              )}
              <button
                type="button"
                onClick={() => onFinishTurn(activeHero.heroClass)}
                className="jl-btn-primary small"
              >
                {activeHero.longResting ? '긴 휴식 완료' : '턴 종료'}
              </button>
            </div>
          </>
        ) : (
          <div className="jl-turn-banner">전투 진행 중...</div>
        )}

        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="jl-dock-collapse-btn"
          title="카드 핸드 접기/펼치기"
        >
          {collapsed ? '▲ 펼치기' : '▼ 접기'}
        </button>
      </div>

      {/* 본문: 카드 선택 부채꼴 vs 내 차례 2장 실행 패널 */}
      {!collapsed && (
        <div className="jl-dock-body">
          {state.phase === 'card_select' && (
            <div className="jl-hearthstone-fan">
              {activeHero.hand.map((cid) => {
                const card = getCardById(cid);
                if (!card) return null;
                const pickIndex = picks.indexOf(cid);
                const selectedOrder = pickIndex === 0 ? 1 : pickIndex === 1 ? 2 : null;
                return (
                  <div key={cid} className="jl-fan-slot">
                    <AbilityCardView
                      card={card}
                      showKoreanOverlay={showKoreanOverlay}
                      selectedOrder={selectedOrder}
                      disabled={activeHero.longResting || activeHero.exhausted}
                      onClick={() => onToggleCardPick(activeHero.heroClass, cid)}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {state.phase === 'turn_execution' && currentTurnEntry?.kind === 'hero' && (
            <div className="jl-active-pair-wrap">
              {activeHero.longResting ? (
                <div className="jl-long-rest-notice">
                  <p>
                    <strong>긴 휴식 준비 완료:</strong> [긴 휴식 완료] 버튼을 누르면 버린 카드 중 1장을 소실하고 나머지 카드를 회수하며 <strong>HP +2</strong> 및 소모된 장비를 회복합니다.
                  </p>
                </div>
              ) : (
                (activeHero.selectedCards ?? []).map((cid, pairIdx) => {
                  const card = getCardById(cid);
                  if (!card) return null;
                  const topDisabled = activeHero.activeTopDone || Boolean(state.pendingAction);
                  const bottomDisabled = activeHero.activeBottomDone || Boolean(state.pendingAction);

                  // 원소 소모 가능 여부 확인
                  const topEl = card.top.consume;
                  const canConsumeTop =
                    scenario.rules.allowElements &&
                    topEl &&
                    state.elements[topEl] !== 'inert' &&
                    !topDisabled;
                  const botEl = card.bottom.consume;
                  const canConsumeBot =
                    scenario.rules.allowElements &&
                    botEl &&
                    state.elements[botEl] !== 'inert' &&
                    !bottomDisabled;

                  return (
                    <div key={cid} className="jl-exec-card-box">
                      <AbilityCardView
                        card={card}
                        showKoreanOverlay={showKoreanOverlay}
                        compact
                      />
                      <div className="jl-exec-half-buttons">
                        <div className="jl-exec-half-title">
                          {pairIdx === 0 ? `1번 카드 (주도권 ${card.initiative})` : '2번 카드'}
                        </div>
                        <button
                          type="button"
                          disabled={topDisabled}
                          onClick={() => onTriggerCardHalf(activeHero.heroClass, cid, 'top', false)}
                          className="jl-half-btn top"
                        >
                          <strong>▲ 상단: {card.top.summaryKo}</strong>
                        </button>
                        <button
                          type="button"
                          disabled={topDisabled}
                          onClick={() => onTriggerCardHalf(activeHero.heroClass, cid, 'top', true)}
                          className="jl-half-btn fallback"
                        >
                          기본 공격 2 (상단 대체)
                        </button>

                        {canConsumeTop && topEl && (
                          <button
                            type="button"
                            onClick={() =>
                              onConsumeElement(
                                activeHero.heroClass,
                                topEl,
                                0,
                                card.top.consumeBonusAttack ?? 0,
                                card.top.consumeCondition,
                              )
                            }
                            className="jl-half-btn element"
                          >
                            {ELEMENT_META[topEl].symbol} {ELEMENT_META[topEl].labelKo} 소모 강화
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={bottomDisabled}
                          onClick={() => onTriggerCardHalf(activeHero.heroClass, cid, 'bottom', false)}
                          className="jl-half-btn bottom"
                        >
                          <strong>▼ 하단: {card.bottom.summaryKo}</strong>
                        </button>
                        <button
                          type="button"
                          disabled={bottomDisabled}
                          onClick={() => onTriggerCardHalf(activeHero.heroClass, cid, 'bottom', true)}
                          className="jl-half-btn fallback"
                        >
                          기본 이동 2 (하단 대체)
                        </button>

                        {canConsumeBot && botEl && (
                          <button
                            type="button"
                            onClick={() =>
                              onConsumeElement(
                                activeHero.heroClass,
                                botEl,
                                card.bottom.consumeBonusMove ?? 0,
                                0,
                              )
                            }
                            className="jl-half-btn element"
                          >
                            {ELEMENT_META[botEl].symbol} {ELEMENT_META[botEl].labelKo} 소모 (+이동)
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
