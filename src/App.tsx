import { useEffect, useMemo, useState } from 'react';
import { CampaignHub } from './components/CampaignHub';
import { CardHandBar } from './components/CardHandBar';
import { DungeonBoard2D } from './components/DungeonBoard2D';
import { ScenarioResultModal } from './components/ScenarioResultModal';
import { ShopModal } from './components/ShopModal';
import { TurnSidebar } from './components/TurnSidebar';
import { TutorialOverlay } from './components/TutorialOverlay';
import { getCardById } from './data/heroes';
import { getBattleGoalById, getItemById } from './data/itemsAndGoals';
import { getScenarioById } from './data/scenarios';
import {
  applyVictoryToCampaign,
  cloneBattleState,
  consumeElementForHero,
  createBattleState,
  createInitialCampaign,
  executeHeroAttack,
  executeHeroHeal,
  executeHeroMove,
  executeImmediateUtility,
  finishHeroTurn,
  getAttackTargets,
  getReachableHexes,
  hexDistance,
  performShortRest,
  pickBattleGoal,
  setHeroRoundSelection,
  startRoundTurnOrder,
  useEquippedItem,
} from './engine/battleEngine';
import type {
  BattleState,
  CampaignProgress,
  CardHalfAction,
  ElementType,
  HeroClassId,
} from './types/game';
import { ELEMENT_META, assetUrl } from './utils/assets';

const STORAGE_KEY = 'jotl_campaign_v1';

interface ItemBuffState {
  advantage?: boolean;
  movePlus?: number;
  jump?: boolean;
  powerPlus?: number;
  poison?: boolean;
  stun?: boolean;
}

export function App() {
  const [campaign, setCampaign] = useState<CampaignProgress>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved) as CampaignProgress;
    } catch {
      // 손상된 로컬 데이터 무시
    }
    return createInitialCampaign();
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(campaign));
    } catch {
      // 저장 불가 환경 무시
    }
  }, [campaign]);

  const [battle, setBattle] = useState<BattleState | null>(null);
  const [history, setHistory] = useState<BattleState[]>([]);
  const [editingHero, setEditingHero] = useState<HeroClassId>('rg');
  const [showKoOverlay, setShowKoOverlay] = useState(true);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [showLogModal, setShowLogModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [itemBuff, setItemBuff] = useState<ItemBuffState>({});

  const pushBattle = (next: BattleState) => {
    if (battle) setHistory((h) => [...h.slice(-19), battle]);
    setBattle(next);
    setToast(null);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setBattle(prev);
    setToast(null);
  };

  const handleStartScenario = (scenarioId: 1 | 2 | 3 | 4 | 5) => {
    const fresh = createBattleState(scenarioId, campaign);
    setHistory([]);
    setBattle(fresh);
    setEditingHero(fresh.heroes[0].heroClass);
    setItemBuff({});
    setShowTutorial(true);
    setToast(null);
  };

  const handleToggleCardPick = (heroClass: HeroClassId, cardId: string) => {
    if (!battle) return;
    const hero = battle.heroes.find((h) => h.heroClass === heroClass);
    if (!hero || hero.longResting || hero.exhausted) return;
    const cur = hero.selectedCards ? [...hero.selectedCards] : [];
    const idx = cur.indexOf(cardId);
    if (idx >= 0) {
      cur.splice(idx, 1);
      const next = setHeroRoundSelection(
        battle,
        heroClass,
        cur.length === 2 ? [cur[0], cur[1]] : null,
      );
      if (cur.length === 1) {
        // 1장만 남은 상태 보관
        const patched = cloneBattleState(next);
        const target = patched.heroes.find((h) => h.heroClass === heroClass);
        if (target) {
          target.selectedCards = [cur[0], ''] as unknown as [string, string];
        }
        setBattle(patched);
        return;
      }
      setBattle(next);
      return;
    }

    const realCur = cur.filter(Boolean);
    if (realCur.length === 0) {
      const patched = cloneBattleState(battle);
      const target = patched.heroes.find((h) => h.heroClass === heroClass);
      if (target) {
        target.longResting = false;
        target.selectedCards = [cardId, ''] as unknown as [string, string];
      }
      setBattle(patched);
    } else if (realCur.length === 1) {
      const next = setHeroRoundSelection(battle, heroClass, [realCur[0], cardId]);
      setBattle(next);
    } else {
      // 이미 2장 선택되어 있으면 2번째 카드 교체
      const next = setHeroRoundSelection(battle, heroClass, [realCur[0], cardId]);
      setBattle(next);
    }
  };

  const handleConfirmRound = () => {
    if (!battle) return;
    const validReady = battle.heroes.every(
      (h) =>
        h.exhausted ||
        h.longResting ||
        (h.selectedCards && h.selectedCards[0] !== '' && h.selectedCards[1] !== ''),
    );
    if (!validReady) {
      setToast('모든 생존 영웅이 카드 2장(또는 긴 휴식)을 선택해야 합니다.');
      return;
    }
    pushBattle(startRoundTurnOrder(battle));
  };

  const handleTriggerCardHalf = (
    heroClass: HeroClassId,
    cardId: string,
    half: 'top' | 'bottom',
    useBasicFallback: boolean,
  ) => {
    if (!battle) return;
    const card = getCardById(cardId);
    if (!card) return;

    const action: CardHalfAction = useBasicFallback
      ? half === 'top'
        ? { attack: 2, summaryKo: '기본 공격 2' }
        : { move: 2, summaryKo: '기본 이동 2' }
      : half === 'top'
        ? card.top
        : card.bottom;

    let next = cloneBattleState(battle);
    const hero = next.heroes.find((h) => h.heroClass === heroClass);
    if (!hero) return;

    if (half === 'top') hero.activeTopDone = true;
    else hero.activeBottomDone = true;

    // 즉시 효과(방어·반격·루팅·장애물 파괴·XP·원소 주입) 적용
    next = executeImmediateUtility(next, heroClass, action);

    // 이동 필요 시
    if (action.move && action.move > 0) {
      const bonusMove = (hero.consumedElementBonus.move ?? 0) + (itemBuff.movePlus ?? 0);
      const totalMove = action.move + bonusMove;
      const isJump = Boolean(action.jump || itemBuff.jump);
      next.pendingAction = {
        heroClass,
        cardId,
        half,
        useBasicFallback,
        action: { ...action, move: totalMove, jump: isJump },
        phase: 'choose_hex_move',
      };
      setItemBuff((b) => ({ ...b, movePlus: 0, jump: false }));
      pushBattle(next);
      return;
    }

    // 공격 필요 시
    if (action.attack && action.attack > 0) {
      const targets = getAttackTargets(next, heroClass, action.range ?? 1);
      if (targets.length === 0) {
        setToast('사거리 내에 공격할 수 있는 적이 없어 공격이 생략되었습니다.');
        pushBattle(next);
        return;
      }
      next.pendingAction = {
        heroClass,
        cardId,
        half,
        useBasicFallback,
        action,
        phase: 'choose_target_attack',
      };
      pushBattle(next);
      return;
    }

    // 치유 필요 시
    if (action.heal && action.heal > 0) {
      next.pendingAction = {
        heroClass,
        cardId,
        half,
        useBasicFallback,
        action,
        phase: 'choose_target_heal',
      };
      pushBattle(next);
      return;
    }

    pushBattle(next);
  };

  const currentTurnEntry =
    battle && battle.phase === 'turn_execution'
      ? battle.turnQueue[battle.currentTurnIndex]
      : undefined;
  const activeHeroClass: HeroClassId | null =
    currentTurnEntry?.kind === 'hero'
      ? (currentTurnEntry.id as HeroClassId)
      : battle
        ? editingHero
        : null;

  // 보드 하이라이트 좌표 계산
  const { reachableKeys, attackTargetKeys, healTargetHeroMap } = useMemo(() => {
    const reach = new Set<string>();
    const atk = new Set<string>();
    const healMap = new Map<string, HeroClassId>();

    if (!battle || !battle.pendingAction) {
      return { reachableKeys: reach, attackTargetKeys: atk, healTargetHeroMap: healMap };
    }

    const pa = battle.pendingAction;
    if (pa.phase === 'choose_hex_move') {
      const list = getReachableHexes(battle, pa.heroClass, pa.action.move ?? 2, pa.action.jump);
      for (const h of list) reach.add(`${h.q},${h.r}`);
    } else if (pa.phase === 'choose_target_attack') {
      const list = getAttackTargets(battle, pa.heroClass, pa.action.range ?? 1);
      for (const t of list) atk.add(`${t.q},${t.r}`);
    } else if (pa.phase === 'choose_target_heal') {
      const healer = battle.heroes.find((h) => h.heroClass === pa.heroClass);
      const hRange = pa.action.healRange ?? 0;
      if (healer) {
        for (const h of battle.heroes) {
          if (!h.exhausted && hexDistance(healer, h) <= hRange) {
            healMap.set(`${h.q},${h.r}`, h.heroClass);
          }
        }
      }
    }

    return { reachableKeys: reach, attackTargetKeys: atk, healTargetHeroMap: healMap };
  }, [battle]);

  const handleClickHex = (q: number, r: number) => {
    if (!battle || !battle.pendingAction) return;
    const pa = battle.pendingAction;

    if (pa.phase === 'choose_hex_move') {
      let next = executeHeroMove(battle, pa.heroClass, q, r, pa.action.jump);
      // 이동 후 복합 공격/치유가 남아있으면 이어서 진행
      if (next.phase === 'turn_execution' && pa.action.attack && pa.action.attack > 0) {
        const targets = getAttackTargets(next, pa.heroClass, pa.action.range ?? 1);
        if (targets.length > 0) {
          next.pendingAction = { ...pa, phase: 'choose_target_attack' };
          pushBattle(next);
          return;
        }
      }
      if (next.phase === 'turn_execution' && pa.action.heal && pa.action.heal > 0) {
        next.pendingAction = { ...pa, phase: 'choose_target_heal' };
        pushBattle(next);
        return;
      }
      next.pendingAction = null;
      pushBattle(next);
      return;
    }

    if (pa.phase === 'choose_target_attack') {
      const targets = getAttackTargets(battle, pa.heroClass, pa.action.range ?? 1);
      const matched = targets.find((t) => t.q === q && t.r === r);
      if (!matched) return;
      const next = executeHeroAttack(battle, pa.heroClass, matched.id, pa.action, {
        itemAdvantage: itemBuff.advantage,
        itemPowerPlus: itemBuff.powerPlus,
        itemPoison: itemBuff.poison,
        itemStun: itemBuff.stun,
      });
      next.pendingAction = null;
      setItemBuff((b) => ({ ...b, advantage: false, powerPlus: 0, poison: false, stun: false }));
      pushBattle(next);
      return;
    }

    if (pa.phase === 'choose_target_heal') {
      const targetHero = healTargetHeroMap.get(`${q},${r}`);
      if (!targetHero) return;
      const next = executeHeroHeal(
        battle,
        pa.heroClass,
        targetHero,
        pa.action.heal ?? 2,
        pa.action.allyStrengthen,
      );
      next.pendingAction = null;
      pushBattle(next);
    }
  };

  const handleUseItem = (heroClass: HeroClassId, itemId: string) => {
    if (!battle) return;
    const res = useEquippedItem(battle, heroClass, itemId);
    if (res.effectType === 'advantage') setItemBuff((b) => ({ ...b, advantage: true }));
    if (res.effectType === 'move_plus2') setItemBuff((b) => ({ ...b, movePlus: (b.movePlus ?? 0) + 2 }));
    if (res.effectType === 'jump') setItemBuff((b) => ({ ...b, jump: true }));
    if (res.effectType === 'power_plus1') setItemBuff((b) => ({ ...b, powerPlus: (b.powerPlus ?? 0) + 1 }));
    if (res.effectType === 'poison') setItemBuff((b) => ({ ...b, poison: true }));
    if (res.effectType === 'stun') setItemBuff((b) => ({ ...b, stun: true }));
    pushBattle(res.state);
  };

  // 캠페인 허브 화면
  if (!battle) {
    return (
      <>
        <CampaignHub
          campaign={campaign}
          onSelectParty={(pair) => setCampaign((c) => ({ ...c, selectedHeroes: pair }))}
          onToggleSandbox={() =>
            setCampaign((c) => ({ ...c, sandboxUnlockAll: !c.sandboxUnlockAll }))
          }
          onOpenShop={() => setShowShop(true)}
          onResetCampaign={() => {
            const fresh = createInitialCampaign();
            setCampaign(fresh);
          }}
          onStartScenario={handleStartScenario}
        />

        {showShop && (
          <ShopModal
            campaign={campaign}
            onBuyAndEquip={(heroClass, itemId) => {
              const item = getItemById(itemId);
              if (!item) return;
              setCampaign((c) => {
                const curGold = c.heroGold[heroClass] ?? 0;
                if (curGold < item.cost) return c;
                return {
                  ...c,
                  heroGold: { ...c.heroGold, [heroClass]: curGold - item.cost },
                  heroOwnedItems: {
                    ...c.heroOwnedItems,
                    [heroClass]: [...(c.heroOwnedItems[heroClass] ?? []), itemId],
                  },
                  heroEquippedItems: {
                    ...c.heroEquippedItems,
                    [heroClass]: [...(c.heroEquippedItems[heroClass] ?? []), itemId],
                  },
                };
              });
            }}
            onToggleEquip={(heroClass, itemId) => {
              setCampaign((c) => {
                const cur = c.heroEquippedItems[heroClass] ?? [];
                const nextEq = cur.includes(itemId)
                  ? cur.filter((x) => x !== itemId)
                  : [...cur, itemId];
                return {
                  ...c,
                  heroEquippedItems: { ...c.heroEquippedItems, [heroClass]: nextEq },
                };
              });
            }}
            onClose={() => setShowShop(false)}
          />
        )}
      </>
    );
  }

  const scenario = getScenarioById(battle.scenarioId);
  const elKeys: ElementType[] = ['fire', 'ice', 'air', 'earth', 'light', 'dark'];

  return (
    <div className="jl-battle-shell">
      {/* 상단 슬림 HUD */}
      <header className="jl-top-hud">
        <div className="jl-hud-left">
          <span className="jl-hud-stage">S{battle.scenarioId} · R{battle.round}</span>
          <span className="jl-hud-title">{scenario.titleKo}</span>
        </div>

        {/* 시나리오 3+ 원소 보드 */}
        {scenario.rules.allowElements && (
          <div className="jl-elements-bar">
            {elKeys.map((el) => (
              <span
                key={el}
                className={`jl-el-pill charge-${battle.elements[el]}`}
                title={`${ELEMENT_META[el].labelKo}: ${battle.elements[el]}`}
              >
                {ELEMENT_META[el].symbol}
              </span>
            ))}
          </div>
        )}

        <div className="jl-hud-right">
          <button
            type="button"
            onClick={() => setShowKoOverlay((v) => !v)}
            className={`jl-hud-btn ${showKoOverlay ? 'active' : ''}`}
          >
            {showKoOverlay ? '한글 오버레이' : '실물 원본'}
          </button>
          <button type="button" onClick={() => setShowTutorial(true)} className="jl-hud-btn">
            튜토리얼
          </button>
          <button type="button" onClick={() => setShowLogModal(true)} className="jl-hud-btn">
            전투 로그
          </button>
          <button
            type="button"
            disabled={history.length === 0}
            onClick={handleUndo}
            className="jl-hud-btn"
          >
            되돌리기
          </button>
          <button
            type="button"
            onClick={() => setBattle(null)}
            className="jl-hud-btn"
          >
            허브
          </button>
        </div>
      </header>

      {toast && (
        <div className="jl-toast" onClick={() => setToast(null)}>
          <span>ℹ {toast}</span>
        </div>
      )}

      {/* 중앙 하스스톤식 메인 테이블: 좌측 상태+주도권 / 중앙 2D 전술 보드 */}
      <main className="jl-table-main">
        <TurnSidebar
          state={battle}
          activeHeroClass={activeHeroClass}
          onSelectHeroFocus={(hc) => setEditingHero(hc)}
          onUseItem={handleUseItem}
        />

        <div className="jl-board-region">
          <DungeonBoard2D
            state={battle}
            reachableKeys={reachableKeys}
            attackTargetKeys={attackTargetKeys}
            healTargetHeroMap={healTargetHeroMap}
            activeHeroClass={activeHeroClass}
            onClickHex={handleClickHex}
          />
        </div>
      </main>

      {/* 하단 하스스톤식 카드 핸드 도크 */}
      <CardHandBar
        state={battle}
        editingHeroClass={editingHero}
        showKoreanOverlay={showKoOverlay}
        onChangeEditingHero={(hc) => setEditingHero(hc)}
        onToggleCardPick={handleToggleCardPick}
        onToggleLongRest={(hc) => {
          const hero = battle.heroes.find((h) => h.heroClass === hc);
          if (!hero) return;
          setBattle(setHeroRoundSelection(battle, hc, null, !hero.longResting));
        }}
        onShortRest={(hc) => pushBattle(performShortRest(battle, hc))}
        onConfirmRound={handleConfirmRound}
        onTriggerCardHalf={handleTriggerCardHalf}
        onConsumeElement={(hc, el, bm, ba, cond) =>
          pushBattle(consumeElementForHero(battle, hc, el, bm, ba, cond))
        }
        onCancelPending={() => {
          const next = cloneBattleState(battle);
          next.pendingAction = null;
          setBattle(next);
        }}
        onFinishTurn={(hc) => {
          setItemBuff({});
          pushBattle(finishHeroTurn(battle, hc));
        }}
      />

      {/* 시나리오 4~5 전투 목표 2택1 모달 */}
      {battle.phase === 'battle_goal_pick' && (
        <div className="jl-modal-backdrop">
          <div className="jl-modal-card goal-pick-modal">
            <div className="jl-modal-header">
              <div>
                <h3>비밀 전투 목표 선택</h3>
                <p className="jl-modal-sub">각 영웅마다 2장의 실물 목표 카드 중 1장을 고르세요.</p>
              </div>
            </div>
            <div className="jl-goal-pick-heroes">
              {battle.heroes.map((h) => {
                const choices = battle.battleGoalChoices[h.heroClass] ?? [];
                return (
                  <div key={h.heroClass} className="jl-goal-hero-block">
                    <h4>{h.nameKo}</h4>
                    <div className="jl-goal-cards-row">
                      {choices.map((gid) => {
                        const g = getBattleGoalById(gid);
                        if (!g) return null;
                        const picked = h.battleGoalId === gid;
                        return (
                          <button
                            key={gid}
                            type="button"
                            onClick={() => pushBattle(pickBattleGoal(battle, h.heroClass, gid))}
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
        </div>
      )}

      {showTutorial && (
        <TutorialOverlay scenarioId={battle.scenarioId} onClose={() => setShowTutorial(false)} />
      )}

      {showLogModal && (
        <div className="jl-modal-backdrop" onClick={() => setShowLogModal(false)}>
          <div className="jl-modal-card log-modal" onClick={(e) => e.stopPropagation()}>
            <div className="jl-modal-header">
              <h3>전투 로그</h3>
              <button type="button" className="jl-modal-close" onClick={() => setShowLogModal(false)}>
                ✕
              </button>
            </div>
            <div className="jl-log-list">
              {battle.logs.map((line, i) => (
                <div key={i} className="jl-log-line">
                  {line}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {(battle.phase === 'victory' || battle.phase === 'defeat') && (
        <ScenarioResultModal
          state={battle}
          onRetry={() => handleStartScenario(battle.scenarioId)}
          onNextOrReturn={() => {
            if (battle.phase === 'victory') {
              setCampaign((c) => applyVictoryToCampaign(c, battle));
            }
            setBattle(null);
          }}
        />
      )}
    </div>
  );
}

export default App;
