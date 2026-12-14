import React from 'react';
import type { AbilityCardDef } from '../types/game';
import { assetUrl } from '../utils/assets';

interface AbilityCardViewProps {
  card: AbilityCardDef;
  showKoreanOverlay: boolean;
  selectedOrder?: 1 | 2 | null;
  disabled?: boolean;
  compact?: boolean;
  onClick?: () => void;
}

/** 실물 PNG 카드 위에 한/영 전환 가능한 한글 번역 오버레이를 얹는 컴포넌트 */
export const AbilityCardView: React.FC<AbilityCardViewProps> = ({
  card,
  showKoreanOverlay,
  selectedOrder = null,
  disabled = false,
  compact = false,
  onClick,
}) => {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={[
        'jl-ability-card',
        selectedOrder ? `selected-order-${selectedOrder}` : '',
        compact ? 'is-compact' : '',
        disabled ? 'is-disabled' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <img
        src={assetUrl(card.imagePath)}
        alt={card.nameKo}
        className="jl-ability-card-img"
        draggable={false}
      />

      {selectedOrder && (
        <span className="jl-card-pick-badge">
          {selectedOrder === 1 ? `1번 (주도권 ${card.initiative})` : '2번 선택'}
        </span>
      )}

      {showKoreanOverlay && (
        <div className="jl-card-ko-overlay">
          <div className="jl-card-ko-head">
            <span className="jl-card-ko-init">{card.initiative}</span>
            <span className="jl-card-ko-name">{card.nameKo}</span>
          </div>
          <div className="jl-card-ko-half top">
            <span className="jl-half-badge">상</span>
            <span>{card.top.summaryKo}</span>
          </div>
          <div className="jl-card-ko-half bottom">
            <span className="jl-half-badge">하</span>
            <span>{card.bottom.summaryKo}</span>
          </div>
        </div>
      )}
    </button>
  );
};
