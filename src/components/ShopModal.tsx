import React, { useState } from 'react';
import { HERO_CLASSES } from '../data/heroes';
import { SHOP_ITEMS } from '../data/itemsAndGoals';
import type { CampaignProgress, HeroClassId } from '../types/game';
import { assetUrl } from '../utils/assets';

interface ShopModalProps {
  campaign: CampaignProgress;
  onBuyAndEquip: (heroClass: HeroClassId, itemId: string) => void;
  onToggleEquip: (heroClass: HeroClassId, itemId: string) => void;
  onClose: () => void;
}

/** 시나리오 2 완료 후 해금되는 상점 아이템 구매 및 장착 모달 */
export const ShopModal: React.FC<ShopModalProps> = ({
  campaign,
  onBuyAndEquip,
  onToggleEquip,
  onClose,
}) => {
  const [heroClass, setHeroClass] = useState<HeroClassId>(campaign.selectedHeroes[0]);
  const gold = campaign.heroGold[heroClass] ?? 0;
  const owned = campaign.heroOwnedItems[heroClass] ?? [];
  const equipped = campaign.heroEquippedItems[heroClass] ?? [];

  return (
    <div className="jl-modal-backdrop" onClick={onClose}>
      <div className="jl-modal-card shop-modal" onClick={(e) => e.stopPropagation()}>
        <div className="jl-modal-header">
          <div>
            <h3>사자의 턱 마을 상점 (#001 ~ #013)</h3>
            <p className="jl-modal-sub">구매한 장비는 해당 영웅에게 자동 장착되어 전투 중 사용할 수 있습니다.</p>
          </div>
          <button type="button" className="jl-modal-close" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="jl-shop-hero-bar">
          <div className="jl-dock-hero-tabs">
            {campaign.selectedHeroes.map((hid) => (
              <button
                key={hid}
                type="button"
                onClick={() => setHeroClass(hid)}
                className={`jl-dock-tab ${heroClass === hid ? 'active' : ''}`}
              >
                {HERO_CLASSES[hid].nameKo} ({campaign.heroGold[hid] ?? 0}G)
              </button>
            ))}
          </div>
          <span className="jl-shop-gold">보유 골드: <strong>{gold} G</strong></span>
        </div>

        <div className="jl-shop-grid">
          {SHOP_ITEMS.map((item) => {
            const isOwned = owned.includes(item.id);
            const isEquipped = equipped.includes(item.id);
            return (
              <div key={item.id} className={`jl-shop-item ${isOwned ? 'owned' : ''}`}>
                <img src={assetUrl(item.imagePath)} alt={item.nameKo} className="jl-shop-item-img" />
                <div className="jl-shop-item-info">
                  <strong>{item.nameKo}</strong>
                  <small>{item.effectKo}</small>
                  {isOwned ? (
                    <button
                      type="button"
                      onClick={() => onToggleEquip(heroClass, item.id)}
                      className={`jl-btn-mini ${isEquipped ? 'active' : ''}`}
                    >
                      {isEquipped ? '✓ 장착 중 (해제)' : '장착하기'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={gold < item.cost}
                      onClick={() => onBuyAndEquip(heroClass, item.id)}
                      className="jl-btn-primary small"
                    >
                      {item.cost}G 구매
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
