import React from 'react';
import { getScenarioById } from '../data/scenarios';

interface TutorialOverlayProps {
  scenarioId: 1 | 2 | 3 | 4 | 5;
  onClose: () => void;
}

/** 시나리오 진입 시 이번 단계에서 새로 배우는 규칙을 한눈에 안내하는 모달 */
export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({ scenarioId, onClose }) => {
  const sc = getScenarioById(scenarioId);

  return (
    <div className="jl-modal-backdrop" onClick={onClose}>
      <div className="jl-modal-card tutorial-modal" onClick={(e) => e.stopPropagation()}>
        <div className="jl-modal-header">
          <div>
            <span className="jl-sc-step">튜토리얼 {sc.id}단계 브리핑</span>
            <h3>{sc.titleKo}</h3>
            <p className="jl-modal-sub">{sc.subtitleKo}</p>
          </div>
          <button type="button" className="jl-modal-close" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="jl-sc-badges">
          {sc.newRulesBadges.map((b) => (
            <span key={b} className="jl-rule-badge">
              {b}
            </span>
          ))}
        </div>

        <ul className="jl-tutorial-tips-list">
          {sc.tutorialTips.map((tip, idx) => (
            <li key={idx}>{tip}</li>
          ))}
        </ul>

        <div className="jl-tutorial-goal-box">
          <strong>승리 목표:</strong> {sc.goalTextKo}
        </div>

        <div className="jl-modal-actions">
          <button type="button" className="jl-btn-primary" onClick={onClose}>
            규칙 확인 · 전투 시작
          </button>
        </div>
      </div>
    </div>
  );
};
