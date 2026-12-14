import React, { useState } from 'react';
import { HERO_CLASSES } from '../data/heroes';
import { HERO_PERKS } from '../data/itemsAndGoals';
import { SCENARIOS } from '../data/scenarios';
import type { CampaignProgress, HeroClassId } from '../types/game';
import { assetUrl } from '../utils/assets';
import type { SavedBattleSummary } from '../utils/storage';

interface CampaignHubProps {
  campaign: CampaignProgress;
  savedBattle: SavedBattleSummary | null;
  onResumeBattle: () => void;
  onSelectParty: (pair: [HeroClassId, HeroClassId]) => void;
  onUnlockPerk: (heroClass: HeroClassId, perkId: string) => void;
  onToggleSandbox: () => void;
  onOpenShop: () => void;
  onResetCampaign: () => void;
  onStartScenario: (scenarioId: 1 | 2 | 3 | 4 | 5) => void;
}

/** 5단계 튜토리얼 시나리오 로드맵 · 특전 해금 · 이어하기 허브 */
export const CampaignHub: React.FC<CampaignHubProps> = ({
  campaign,
  savedBattle,
  onResumeBattle,
  onSelectParty,
  onUnlockPerk,
  onToggleSandbox,
  onOpenShop,
  onResetCampaign,
  onStartScenario,
}) => {
  const [perkHero, setPerkHero] = useState<HeroClassId | null>(null);
  const heroIds: HeroClassId[] = ['rg', 'ha', 'de', 'vw'];
  const shopUnlocked = campaign.completedScenarios.includes(2) || campaign.sandboxUnlockAll;

  const toggleHero = (id: HeroClassId) => {
    const [a, b] = campaign.selectedHeroes;
    if (a === id || b === id) return;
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
              원작 공식 <strong>5단계 튜토리얼</strong> · 특전/전투목표/독립 보정덱 · 통산{' '}
              <strong>{campaign.records?.wins ?? 0}승 {campaign.records?.losses ?? 0}패</strong>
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

        {/* 진행 중 전투 이어하기 배너 */}
        {savedBattle && (
          <div className="jl-resume-banner">
            <div>
              <strong>
                ▶ 진행 중인 전투 이어하기 (시나리오 {savedBattle.scenarioId} · 라운드 {savedBattle.round})
              </strong>
              <div className="jl-resume-sub">
                용병: {savedBattle.heroes.map((id) => HERO_CLASSES[id].nameKo).join(' + ')}
              </div>
            </div>
            <button type="button" onClick={onResumeBattle} className="jl-btn-primary">
              이어서 출격 →
            </button>
          </div>
        )}

        {/* 1. 투핸드 영웅 2인 선택 + 특전 해금 */}
        <section className="jl-hub-section">
          <h2>1. 솔로 투핸드 용병 2명 선택 & 보정덱 특전(Perk)</h2>
          <div className="jl-hero-select-grid">
            {heroIds.map((hid) => {
              const def = HERO_CLASSES[hid];
              const isLead = campaign.selectedHeroes[0] === hid;
              const isSecond = campaign.selectedHeroes[1] === hid;
              const selected = isLead || isSecond;
              const checks = campaign.heroChecks?.[hid] ?? 0;
              const unlockedPerks = campaign.heroPerks?.[hid] ?? [];
              const earnedPoints = Math.floor(checks / 3);
              const availablePoints = Math.max(0, earnedPoints - unlockedPerks.length);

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
                      <span>HP {def.maxHp}</span>
                      <span>핸드 {def.handLimit}</span>
                      <span>{campaign.heroGold[hid] ?? 0}G</span>
                      <span>✓ {checks % 3}/3</span>
                    </div>
                    <div style={{ marginTop: '4px', display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPerkHero(hid);
                        }}
                        className={`jl-btn-mini ${availablePoints > 0 ? 'active' : ''}`}
                      >
                        {availablePoints > 0
                          ? `⭐ 특전 해금 가능 (+${availablePoints})`
                          : `특전 (${unlockedPerks.length}/4)`}
                      </button>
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
                    <span className="jl-sc-stars">
                      {'★'.repeat(sc.difficultyStars)}
                      {'☆'.repeat(5 - sc.difficultyStars)}
                    </span>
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

      {/* 특전 해금 모달 */}
      {perkHero && (() => {
        const def = HERO_CLASSES[perkHero];
        const checks = campaign.heroChecks?.[perkHero] ?? 0;
        const unlocked = campaign.heroPerks?.[perkHero] ?? [];
        const pointsLeft = Math.max(0, Math.floor(checks / 3) - unlocked.length);
        const list = HERO_PERKS[perkHero] ?? [];

        return (
          <div className="jl-modal-backdrop" onClick={() => setPerkHero(null)}>
            <div className="jl-modal-card tutorial-modal" onClick={(e) => e.stopPropagation()}>
              <div className="jl-modal-header">
                <div>
                  <h3>⭐ {def.nameKo} — 보정 덱 특전(Perk)</h3>
                  <p className="jl-modal-sub">
                    전투 목표 체크 3개마다 1개 해금 가능 (누적 {checks}체크 · 사용 가능 포인트 {pointsLeft})
                  </p>
                </div>
                <button type="button" className="jl-modal-close" onClick={() => setPerkHero(null)}>
                  ✕
                </button>
              </div>
              <div className="jl-sheet-opts">
                {list.map((pk) => {
                  const isUnlocked = unlocked.includes(pk.id);
                  return (
                    <button
                      key={pk.id}
                      type="button"
                      disabled={isUnlocked || pointsLeft <= 0}
                      onClick={() => onUnlockPerk(perkHero, pk.id)}
                      className={`jl-btn ${isUnlocked ? 'pri' : ''}`}
                    >
                      {isUnlocked ? '✓ 해금됨: ' : ''}
                      {pk.labelKo}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
