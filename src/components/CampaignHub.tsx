import React from 'react';
import { HERO_CLASSES } from '../data/heroes';
import { SCENARIOS } from '../data/scenarios';
import type { CampaignProgress, HeroClassId } from '../types/game';
import { assetUrl } from '../utils/assets';

interface CampaignHubProps {
  campaign: CampaignProgress;
  onSelectParty: (pair: [HeroClassId, HeroClassId]) => void;
  onToggleSandbox: () => void;
  onOpenShop: () => void;
  onResetCampaign: () => void;
  onStartScenario: (scenarioId: 1 | 2 | 3 | 4 | 5) => void;
}

/** 5단계 튜토리얼 시나리오 로드맵 & 4인 용병 투핸드 파티 편성 허브 */
export const CampaignHub: React.FC<CampaignHubProps> = ({
  campaign,
  onSelectParty,
  onToggleSandbox,
  onOpenShop,
  onResetCampaign,
  onStartScenario,
}) => {
  const heroIds: HeroClassId[] = ['rg', 'ha', 'de', 'vw'];
  const shopUnlocked = campaign.completedScenarios.includes(2) || campaign.sandboxUnlockAll;

  const toggleHero = (id: HeroClassId) => {
    const [a, b] = campaign.selectedHeroes;
    if (a === id || b === id) return; // 최소 2명 유지, 다른 영웅 누르면 두 번째 교체
    onSelectParty([a, id]);
  };

  const swapLeadHero = (id: HeroClassId) => {
    const [a, b] = campaign.selectedHeroes;
    if (a === id) return;
    if (b === id) {
      onSelectParty([b, a]);
    } else {
      onSelectParty([id, b]);
    }
  };

  return (
    <div className="jl-hub-backdrop">
      <div className="jl-hub-container">
        <header className="jl-hub-header">
          <div>
            <h1>글룸헤이븐: 사자의 턱 (Jaws of the Lion)</h1>
            <p>
              원작과 동일한 <strong>5단계 튜토리얼</strong> 학습 곡선 · 모바일 가로/세로 & 실물 카드 에디션
            </p>
          </div>
          <div className="jl-hub-actions">
            <button
              type="button"
              onClick={onToggleSandbox}
              className={`jl-btn-secondary ${campaign.sandboxUnlockAll ? 'active' : ''}`}
            >
              {campaign.sandboxUnlockAll ? '✓ 전 시나리오 자유 체험 ON' : '전 시나리오 자유 체험 열기'}
            </button>
            <button
              type="button"
              disabled={!shopUnlocked}
              onClick={onOpenShop}
              className="jl-btn-primary"
              title={shopUnlocked ? '상점 열기' : '시나리오 2 완료 후 해금됩니다'}
            >
              {shopUnlocked ? '마을 상점 (아이템)' : '상점 (시나리오2 후 해금)'}
            </button>
            <button type="button" onClick={onResetCampaign} className="jl-btn-secondary">
              초기화
            </button>
          </div>
        </header>

        {/* 1. 투핸드 영웅 2인 선택 */}
        <section className="jl-hub-section">
          <h2>1. 솔로 투핸드 용병 2명 선택 (클릭해 조합 변경)</h2>
          <div className="jl-hero-select-grid">
            {heroIds.map((hid) => {
              const def = HERO_CLASSES[hid];
              const isLead = campaign.selectedHeroes[0] === hid;
              const isSecond = campaign.selectedHeroes[1] === hid;
              const selected = isLead || isSecond;

              return (
                <div
                  key={hid}
                  role="button"
                  tabIndex={0}
                  onClick={() => (selected ? swapLeadHero(hid) : toggleHero(hid))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      if (selected) swapLeadHero(hid);
                      else toggleHero(hid);
                    }
                  }}
                  className={`jl-hero-pick-card ${selected ? 'is-selected' : ''}`}
                  style={{ borderColor: selected ? def.themeColor : undefined }}
                >
                  <img
                    src={assetUrl(def.matImagePath)}
                    alt={def.nameKo}
                    className="jl-hero-mat-thumb"
                    draggable={false}
                  />
                  <div className="jl-hero-pick-meta">
                    <div className="jl-hero-pick-head">
                      <strong>{def.nameKo}</strong>
                      {selected && (
                        <span className="jl-party-badge" style={{ backgroundColor: def.themeColor }}>
                          {isLead ? '1번 영웅' : '2번 영웅'}
                        </span>
                      )}
                    </div>
                    <small>{def.roleKo}</small>
                    <div className="jl-hero-pick-stats">
                      <span>최대 HP {def.maxHp}</span>
                      <span>핸드 {def.handLimit}장</span>
                      <span>{campaign.heroGold[hid] ?? 0}G</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 2. 원작 5단계 튜토리얼 시나리오 로드맵 */}
        <section className="jl-hub-section">
          <h2>2. 5단계 튜토리얼 캠페인 시나리오 선택</h2>
          <div className="jl-scenario-grid">
            {SCENARIOS.map((sc) => {
              const unlocked = campaign.sandboxUnlockAll || sc.id <= campaign.unlockedScenario;
              const completed = campaign.completedScenarios.includes(sc.id);

              return (
                <div
                  key={sc.id}
                  className={`jl-scenario-card ${unlocked ? 'unlocked' : 'locked'} ${completed ? 'completed' : ''}`}
                >
                  <div className="jl-sc-head">
                    <span className="jl-sc-step">STAGE {sc.id}</span>
                    <span className="jl-sc-stars">{'★'.repeat(sc.difficultyStars)}{'☆'.repeat(5 - sc.difficultyStars)}</span>
                    {completed && <span className="jl-sc-done-badge">✓ 완료</span>}
                  </div>
                  <h3>{sc.titleKo}</h3>
                  <p className="jl-sc-sub">{sc.subtitleKo}</p>

                  <div className="jl-sc-badges">
                    {sc.newRulesBadges.map((b) => (
                      <span key={b} className="jl-rule-badge">
                        {b}
                      </span>
                    ))}
                  </div>

                  <div className="jl-sc-goal">목표: {sc.goalTextKo}</div>

                  <button
                    type="button"
                    disabled={!unlocked}
                    onClick={() => onStartScenario(sc.id)}
                    className="jl-btn-primary"
                  >
                    {unlocked ? `${sc.id}단계 출격하기` : `시나리오 ${sc.id - 1} 완료 시 해금`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
