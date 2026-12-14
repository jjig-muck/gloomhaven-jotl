import React from 'react';
import { getBattleGoalById } from '../data/itemsAndGoals';
import { getScenarioById } from '../data/scenarios';
import type { BattleState } from '../types/game';

interface ScenarioResultModalProps {
  state: BattleState;
  onRetry: () => void;
  onNextOrReturn: () => void;
}

/** 시나리오 승리 / 패배 정산 모달 (전투 목표 실제 달성 판정 포함) */
export const ScenarioResultModal: React.FC<ScenarioResultModalProps> = ({
  state,
  onRetry,
  onNextOrReturn,
}) => {
  const sc = getScenarioById(state.scenarioId);
  const won = state.phase === 'victory';

  return (
    <div className="jl-modal-backdrop">
      <div className="jl-modal-card result-modal">
        <div className="jl-result-head">
          <h2>{won ? `🏆 ${sc.titleKo} 승리!` : `💀 ${sc.titleKo} 실패`}</h2>
          <p>
            {won
              ? state.scenarioId === 2
                ? '축하합니다! 마을 상점(#001~013)과 시나리오 3이 해금되었습니다!'
                : state.scenarioId < 5
                  ? `다음 튜토리얼 [시나리오 ${state.scenarioId + 1}]이 해금되었습니다!`
                  : '글룸헤이븐: 사자의 턱 5단계 튜토리얼 캠페인을 완주하셨습니다!'
              : '모든 용병이 탈진했습니다. 전략을 다듬어 다시 도전해 보세요.'}
          </p>
        </div>

        <div className="jl-result-heroes">
          {state.heroes.map((h) => {
            const goal = h.battleGoalId ? getBattleGoalById(h.battleGoalId) : null;
            const achieved = state.goalResults?.[h.heroClass]?.achieved;
            return (
              <div key={h.heroClass} className="jl-result-hero-row">
                <strong>{h.nameKo}</strong>
                <span>루팅 +{h.gold}G {won ? `(+보상 ${sc.rewardGold}G)` : ''}</span>
                <span>획득 +{h.xp}XP {won ? `(+보상 ${sc.rewardXp}XP)` : ''}</span>
                {goal && (
                  <small style={{ color: won && achieved ? '#4ade80' : '#cbd5e1' }}>
                    🎯 전투 목표 [{goal.nameKo}]:{' '}
                    {won ? (achieved ? '✓ 달성! (체크 +1)' : '✗ 미달성') : goal.conditionKo}
                  </small>
                )}
              </div>
            );
          })}
        </div>

        <div className="jl-modal-actions">
          <button type="button" onClick={onRetry} className="jl-btn-secondary">
            같은 시나리오 재도전
          </button>
          <button type="button" onClick={onNextOrReturn} className="jl-btn-primary">
            {won ? '보상 수령 및 허브로 이동' : '캠페인 허브로 돌아가기'}
          </button>
        </div>
      </div>
    </div>
  );
};
