import React, { useEffect, useRef, useState } from 'react';
import { MONSTERS } from '../data/monsters';
import type {
  AttackModifierCard,
  MonsterAbilityCardDef,
  MonsterTypeId,
} from '../types/game';
import { assetUrl } from '../utils/assets';

export type JotlRevealPayload =
  | {
      id: number;
      kind: 'attack_modifier';
      actor: string;
      card: AttackModifierCard;
      secondCard?: AttackModifierCard;
      mode: 'normal' | 'advantage' | 'disadvantage';
      title: string;
      subtitle: string;
    }
  | {
      id: number;
      kind: 'monster_round';
      round: number;
      cards: Array<{ monsterType: MonsterTypeId; card: MonsterAbilityCardDef }>;
      title: string;
      subtitle: string;
    }
  | {
      id: number;
      kind: 'room_reveal';
      roomId: number;
      newMonsterTypes: MonsterTypeId[];
      title: string;
      subtitle: string;
    };

interface CardRevealOverlayProps {
  reveal: JotlRevealPayload | null;
  autoAdvance: boolean;
  onDismiss: () => void;
}

const AUTO_MS = 2800;

const CardRevealInner: React.FC<{
  reveal: JotlRevealPayload;
  autoAdvance: boolean;
  onDismiss: () => void;
}> = ({ reveal, autoAdvance, onDismiss }) => {
  const [held, setHeld] = useState(false);
  const [progress, setProgress] = useState(1);
  const elapsedRef = useRef(0);
  const lastTickRef = useRef<number | null>(null);
  const heldRef = useRef(false);

  useEffect(() => {
    heldRef.current = held;
  }, [held]);

  useEffect(() => {
    elapsedRef.current = 0;
    lastTickRef.current = performance.now();
    if (!autoAdvance) return;

    let rafId = 0;
    const step = (now: number) => {
      if (lastTickRef.current !== null && !heldRef.current) {
        elapsedRef.current += now - lastTickRef.current;
      }
      lastTickRef.current = now;
      const ratio = Math.max(0, 1 - elapsedRef.current / AUTO_MS);
      setProgress(ratio);
      if (elapsedRef.current >= AUTO_MS) {
        onDismiss();
        return;
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [reveal.id, autoAdvance, onDismiss]);

  const isCrit =
    reveal.kind === 'attack_modifier' && reveal.card.multiplier === 2;
  const isMiss =
    reveal.kind === 'attack_modifier' && reveal.card.multiplier === 0;
  const toneClass = isCrit
    ? 'crit'
    : isMiss || reveal.kind === 'room_reveal'
      ? 'danger'
      : 'gold';

  return (
    <div
      className={`jl-reveal ${held ? 'held' : ''}`}
      onPointerDown={() => setHeld(true)}
      onPointerUp={() => setHeld(false)}
      onPointerCancel={() => setHeld(false)}
      onPointerLeave={() => setHeld(false)}
      role="dialog"
      aria-modal="true"
    >
      <div className={`jl-reveal-ttl ${toneClass}`}>{reveal.title}</div>

      {reveal.kind === 'attack_modifier' && (
        <div className={`jl-reveal-mod-row ${reveal.secondCard ? 'dual' : ''}`}>
          <div className={`jl-reveal-card-wrap chosen ${toneClass}`}>
            {reveal.card.imagePath ? (
              <img
                src={assetUrl(reveal.card.imagePath)}
                alt={reveal.card.label}
                className="jl-reveal-card-img"
              />
            ) : (
              <div className="jl-reveal-fallback-mod">{reveal.card.label}</div>
            )}
            <span className="jl-reveal-pick-tag">
              {reveal.secondCard ? '적용됨' : reveal.card.label}
            </span>
          </div>

          {reveal.secondCard && (
            <div className="jl-reveal-card-wrap discarded">
              {reveal.secondCard.imagePath ? (
                <img
                  src={assetUrl(reveal.secondCard.imagePath)}
                  alt={reveal.secondCard.label}
                  className="jl-reveal-card-img"
                />
              ) : (
                <div className="jl-reveal-fallback-mod">{reveal.secondCard.label}</div>
              )}
              <span className="jl-reveal-pick-tag muted">
                {reveal.mode === 'advantage' ? '이득 비교' : '불리 비교'}
              </span>
            </div>
          )}
        </div>
      )}

      {reveal.kind === 'monster_round' && (
        <div className="jl-reveal-monsters-grid">
          {reveal.cards.map(({ monsterType, card }) => (
            <div key={`${monsterType}-${card.id}`} className="jl-reveal-monster-slot">
              <div className="jl-reveal-monster-head">
                <strong>{MONSTERS[monsterType].nameKo}</strong>
                <span>주도권 {card.initiative}</span>
              </div>
              <div className="jl-reveal-card-wrap">
                <img
                  src={assetUrl(card.imagePath)}
                  alt={card.summaryKo}
                  className="jl-reveal-card-img"
                />
              </div>
              <div className="jl-reveal-monster-sum">{card.summaryKo}</div>
            </div>
          ))}
        </div>
      )}

      {reveal.kind === 'room_reveal' && (
        <div className="jl-reveal-monsters-grid">
          {reveal.newMonsterTypes.map((mt) => (
            <div key={mt} className="jl-reveal-monster-slot">
              <div className="jl-reveal-monster-head">
                <strong>{MONSTERS[mt].nameKo} 등장!</strong>
              </div>
              <div className="jl-reveal-card-wrap">
                <img
                  src={assetUrl(MONSTERS[mt].statImagePath)}
                  alt={MONSTERS[mt].nameKo}
                  className="jl-reveal-card-img"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="jl-reveal-sub">{reveal.subtitle}</div>

      <button
        type="button"
        className="jl-reveal-btn"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onDismiss}
      >
        {autoAdvance && (
          <span
            className="jl-reveal-bar"
            style={{ transform: `scaleX(${progress})` }}
            aria-hidden="true"
          />
        )}
        <span className="jl-reveal-btn-label">계속</span>
      </button>

      {autoAdvance && (
        <div className="jl-reveal-hint">
          {held ? '⏸ 일시정지 중 · 손을 떼면 이어집니다' : '길게 누르고 있으면 멈춥니다'}
        </div>
      )}
    </div>
  );
};

export const CardRevealOverlay: React.FC<CardRevealOverlayProps> = ({
  reveal,
  autoAdvance,
  onDismiss,
}) => {
  if (!reveal) return null;
  return (
    <CardRevealInner
      key={reveal.id}
      reveal={reveal}
      autoAdvance={autoAdvance}
      onDismiss={onDismiss}
    />
  );
};
