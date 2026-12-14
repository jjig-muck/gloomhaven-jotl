import React, { useEffect, useRef } from 'react';
import { getCardById } from '../data/heroes';
import { getItemById } from '../data/itemsAndGoals';
import type { AbilityCardDef, BattleState, HeroActor, HeroClassId } from '../types/game';
import { assetUrl } from '../utils/assets';

export interface JotlHandCardEntry {
  key: string;
  card: AbilityCardDef;
  heroClass: HeroClassId;
  pickOrder: 1 | 2 | null;
  canAct: boolean;
  isUsedTop: boolean;
  isUsedBottom: boolean;
  isDisabled: boolean;
  tagText?: string;
}

interface BottomHandDockProps {
  state: BattleState;
  editingHeroClass: HeroClassId;
  showKoreanOverlay: boolean;
  onInspectCard: (entry: JotlHandCardEntry) => void;
  onPreviewCard?: (entry: JotlHandCardEntry | null) => void;
  onUseItem: (heroClass: HeroClassId, itemId: string) => void;
}

/** 마딱 APK 벤치마크 하단 엄지 손패 독 (.can 황금 상승 + 장비 퀵 바 + 호버/홀드 카드 프리뷰) */
export const BottomHandDock: React.FC<BottomHandDockProps> = ({
  state,
  editingHeroClass,
  showKoreanOverlay,
  onInspectCard,
  onPreviewCard,
  onUseItem,
}) => {
  const holdTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const isTouchHoldActiveRef = useRef(false);

  useEffect(() => {
    const endTouchHold = () => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      if (isTouchHoldActiveRef.current) {
        isTouchHoldActiveRef.current = false;
        onPreviewCard?.(null);
      }
    };
    window.addEventListener('pointerup', endTouchHold);
    window.addEventListener('pointercancel', endTouchHold);
    return () => {
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
      window.removeEventListener('pointerup', endTouchHold);
      window.removeEventListener('pointercancel', endTouchHold);
    };
  }, [onPreviewCard]);
  const currentTurnEntry =
    state.phase === 'turn_execution' ? state.turnQueue[state.currentTurnIndex] : undefined;
  const activeHero: HeroActor | undefined =
    currentTurnEntry?.kind === 'hero'
      ? state.heroes.find((h) => h.heroClass === currentTurnEntry.id)
      : state.heroes.find((h) => h.heroClass === editingHeroClass) ?? state.heroes[0];

  if (!activeHero) return null;

  const isSelectPhase = state.phase === 'card_select';
  const isHeroExec = state.phase === 'turn_execution' && currentTurnEntry?.kind === 'hero';
  const isStunned = activeHero.conditions.includes('stun');

  const cardIds: string[] = isHeroExec
    ? ((activeHero.selectedCards ?? []) as string[]).filter(Boolean)
    : activeHero.hand;

  const picks: ReadonlyArray<string> = activeHero.selectedCards ?? [];

  const entries: JotlHandCardEntry[] = cardIds
    .map((cid): JotlHandCardEntry | null => {
      const card = getCardById(cid);
      if (!card) return null;

      if (isSelectPhase) {
        const idx = picks.indexOf(cid);
        const pickOrder = idx === 0 ? 1 : idx === 1 ? 2 : null;
        const blocked = activeHero.longResting || activeHero.exhausted || Boolean(state.pendingPrompt);
        return {
          key: `sel_${activeHero.heroClass}_${cid}`,
          card,
          heroClass: activeHero.heroClass,
          pickOrder,
          canAct: !blocked,
          isUsedTop: false,
          isUsedBottom: false,
          isDisabled: blocked,
          tagText:
            pickOrder === 1
              ? `1번(${card.initiative})`
              : pickOrder === 2
                ? '2번'
                : undefined,
        };
      }

      if (isHeroExec) {
        const isUsedTop = activeHero.activeTopCardId === cid;
        const isUsedBottom = activeHero.activeBottomCardId === cid;
        const alreadyUsedThisCard = isUsedTop || isUsedBottom;
        const bothDone = activeHero.activeTopDone && activeHero.activeBottomDone;
        const blocked =
          activeHero.longResting ||
          isStunned ||
          alreadyUsedThisCard ||
          bothDone ||
          Boolean(state.pendingAction) ||
          Boolean(state.pendingPrompt);
        return {
          key: `exec_${activeHero.heroClass}_${cid}`,
          card,
          heroClass: activeHero.heroClass,
          pickOrder: picks[0] === cid ? 1 : 2,
          canAct: !blocked,
          isUsedTop,
          isUsedBottom,
          isDisabled: alreadyUsedThisCard || bothDone || isStunned,
          tagText: isUsedTop ? '상단✓' : isUsedBottom ? '하단✓' : picks[0] === cid ? `주도 ${card.initiative}` : '대기',
        };
      }

      return {
        key: `ref_${activeHero.heroClass}_${cid}`,
        card,
        heroClass: activeHero.heroClass,
        pickOrder: null,
        canAct: false,
        isUsedTop: false,
        isUsedBottom: false,
        isDisabled: false,
      };
    })
    .filter((x): x is JotlHandCardEntry => x !== null);

  // 사용 가능한 장착 장비 목록 (영웅 차례일 때 상단 퀵 바)
  const usableItems = isHeroExec && !activeHero.longResting && !isStunned
    ? activeHero.equippedItems
        .map((iid) => getItemById(iid))
        .filter((it): it is NonNullable<typeof it> => Boolean(it && it.usage !== 'passive'))
    : [];

  return (
    <section className="jl-hand-dock" aria-label="손패 능력 카드">
      {usableItems.length > 0 && (
        <div className="jl-item-quick-row">
          {usableItems.map((it) => {
            const used = activeHero.usedItems.includes(it.id);
            return (
              <button
                key={it.id}
                type="button"
                disabled={used || Boolean(state.pendingPrompt)}
                onClick={() => onUseItem(activeHero.heroClass, it.id)}
                className={`jl-item-quick-btn ${used ? 'used' : ''}`}
                title={it.effectKo}
              >
                🎒 {it.nameKo}
              </button>
            );
          })}
        </div>
      )}

      <div className="jl-hand" role="list">
        {isHeroExec && activeHero.longResting ? (
          <div className="jl-hand-empty">
            🛌 {activeHero.nameKo} 긴 휴식 차례입니다. 우측 [긴 휴식 완료]를 눌러 카드 1장을 선택 소실하고 HP+2를 받으세요.
          </div>
        ) : entries.length === 0 ? (
          <div className="jl-hand-empty">남은 손패 카드가 없습니다. 짧은 휴식이나 긴 휴식으로 회수하세요.</div>
        ) : (
          entries.map((entry) => (
            <button
              key={entry.key}
              type="button"
              data-hand-card-id={entry.card.id}
              onContextMenu={(e) => e.preventDefault()}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') {
                  onPreviewCard?.(entry);
                }
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') {
                  onPreviewCard?.(null);
                }
              }}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse') return;
                suppressClickRef.current = false;
                if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
                holdTimerRef.current = window.setTimeout(() => {
                  isTouchHoldActiveRef.current = true;
                  suppressClickRef.current = true;
                  onPreviewCard?.(entry);
                }, 160);
              }}
              onPointerMove={(e) => {
                if (e.pointerType === 'mouse' || !isTouchHoldActiveRef.current) return;
                const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
                const cardBtn = el?.closest<HTMLElement>('[data-hand-card-id]');
                const hoverCid = cardBtn?.dataset.handCardId;
                if (hoverCid) {
                  const found = entries.find((x) => x.card.id === hoverCid);
                  if (found) onPreviewCard?.(found);
                }
              }}
              onPointerUp={(e) => {
                if (e.pointerType === 'mouse') return;
                if (holdTimerRef.current !== null) {
                  window.clearTimeout(holdTimerRef.current);
                  holdTimerRef.current = null;
                }
                if (isTouchHoldActiveRef.current) {
                  isTouchHoldActiveRef.current = false;
                  onPreviewCard?.(null);
                }
              }}
              onPointerCancel={() => {
                if (holdTimerRef.current !== null) {
                  window.clearTimeout(holdTimerRef.current);
                  holdTimerRef.current = null;
                }
                isTouchHoldActiveRef.current = false;
                onPreviewCard?.(null);
              }}
              onClick={() => {
                if (suppressClickRef.current) {
                  suppressClickRef.current = false;
                  return;
                }
                onPreviewCard?.(null);
                onInspectCard(entry);
              }}
              className={[
                'jl-hcard',
                entry.canAct ? 'can' : '',
                entry.pickOrder === 1 ? 'pick-1' : entry.pickOrder === 2 ? 'pick-2' : '',
                entry.isDisabled ? 'dim' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              title={`${entry.card.nameKo} (주도권 ${entry.card.initiative})`}
            >
              <img
                src={assetUrl(entry.card.imagePath)}
                alt={entry.card.nameKo}
                draggable={false}
              />

              <span className="jl-hcard-init">{entry.card.initiative}</span>

              {entry.tagText && (
                <span
                  className={`jl-hcard-tag ${
                    entry.isUsedTop || entry.isUsedBottom
                      ? 'done'
                      : entry.pickOrder === 1
                        ? 'p1'
                        : entry.pickOrder === 2
                          ? 'p2'
                          : ''
                  }`}
                >
                  {entry.tagText}
                </span>
              )}

              {showKoreanOverlay && (
                <span className="jl-hcard-name">{entry.card.nameKo}</span>
              )}
            </button>
          ))
        )}
      </div>
    </section>
  );
};
