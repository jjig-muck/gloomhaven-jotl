import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomHandDock } from './components/BottomHandDock';
import { BottomSheet, type JotlActiveSheet } from './components/BottomSheet';
import { CampaignHub } from './components/CampaignHub';
import {
  CardRevealOverlay,
  type JotlRevealPayload,
} from './components/CardRevealOverlay';
import { DungeonBoard2D } from './components/DungeonBoard2D';
import {
  HoverPreviewOverlay,
  type HoverPreviewPayload,
} from './components/HoverPreviewOverlay';
import { ScenarioResultModal } from './components/ScenarioResultModal';
import { ShopModal } from './components/ShopModal';
import { TutorialOverlay } from './components/TutorialOverlay';
import { getCardById, HERO_CLASSES } from './data/heroes';
import { getItemById } from './data/itemsAndGoals';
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
  executeNextMonsterTurn,
  finishHeroTurn,
  getAttackTargets,
  getReachableHexes,
  hexDistance,
  pickBattleGoal,
  resolveDamageNegation,
  resolveLongRestLoss,
  resolveShortRest,
  resolveStaminaPotionPick,
  setHeroRoundSelection,
  startRoundTurnOrder,
  startShortRest,
  useEquippedItem,
} from './engine/battleEngine';
import type {
  BattleState,
  CampaignProgress,
  CardHalfAction,
  ElementType,
  HeroClassId,
  MonsterTypeId,
} from './types/game';
import { CONDITION_LABEL_KO, ELEMENT_META, assetUrl } from './utils/assets';
import {
  flyCardGhost,
  isFxEnabled,
  setFxEnabled,
  spawnHealSparkleFx,
  spawnHeroAttackMotionFx,
  spawnHexWaveFx,
  spawnMonsterAttackMotionFx,
} from './utils/battleFx';
import {
  clearActiveBattle,
  loadActiveBattle,
  loadCampaignProgress,
  saveActiveBattle,
  saveCampaignProgress,
  type SavedBattleSummary,
} from './utils/storage';

interface ItemBuffState {
  advantage?: boolean;
  movePlus?: number;
  jump?: boolean;
  powerPlus?: number;
  poison?: boolean;
  stun?: boolean;
  spearRange2?: boolean;
}

const AUTO_REVEAL_KEY = 'jl-auto-reveal';

export function App() {
  const [campaign, setCampaign] = useState<CampaignProgress>(() => loadCampaignProgress());
  const [savedSummary, setSavedSummary] = useState<SavedBattleSummary | null>(
    () => loadActiveBattle()?.summary ?? null,
  );

  useEffect(() => {
    saveCampaignProgress(campaign);
  }, [campaign]);

  const [battle, setBattle] = useState<BattleState | null>(null);
  const battleRef = useRef<BattleState | null>(null);
  useEffect(() => {
    battleRef.current = battle;
  }, [battle]);

  const [history, setHistory] = useState<BattleState[]>([]);
  const [editingHero, setEditingHero] = useState<HeroClassId>('rg');
  const [showKoOverlay, setShowKoOverlay] = useState(true);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [activeSheet, setActiveSheet] = useState<JotlActiveSheet>(null);
  const [hoverPreview, setHoverPreview] = useState<HoverPreviewPayload | null>(null);
  const [reveal, setReveal] = useState<JotlRevealPayload | null>(null);
  const revealIdRef = useRef(0);

  useEffect(() => {
    if (activeSheet || reveal || battle?.pendingPrompt) {
      setHoverPreview(null);
    }
  }, [activeSheet, reveal, battle?.pendingPrompt]);

  const [fxOn, setFxOn] = useState<boolean>(() => isFxEnabled());
  const [autoReveal, setAutoReveal] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTO_REVEAL_KEY) !== '0';
    } catch {
      return true;
    }
  });

  const [toast, setToast] = useState<string | null>(null);
  const [itemBuff, setItemBuff] = useState<ItemBuffState>({});

  const showToastMsg = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  // 전투 상태 갱신 + 히스토리 + 자동 저장 + 대형 리빌 트리거
  const pushBattle = useCallback((next: BattleState, options?: { skipModReveal?: boolean }) => {
    const prev = battleRef.current;
    if (prev) {
      setHistory((h) => [...h.slice(-24), prev]);
    }
    battleRef.current = next;
    setBattle(next);
    setToast(null);
    saveActiveBattle(next);

    if (next.phase === 'victory' || next.phase === 'defeat') {
      setSavedSummary(null);
    } else {
      setSavedSummary({
        savedAt: Date.now(),
        scenarioId: next.scenarioId,
        round: next.round,
        heroes: next.heroes.map((h) => h.heroClass),
      });
    }

    // 대형 카드 리빌 트리거 (우선순위: 새 방 공개 > 공격 보정 카드 > 라운드 개시 몬스터 카드)
    if (
      next.lastRoomReveal &&
      next.lastRoomReveal !== prev?.lastRoomReveal &&
      next.lastRoomReveal.newMonsterTypes.length > 0
    ) {
      revealIdRef.current += 1;
      setReveal({
        id: revealIdRef.current,
        kind: 'room_reveal',
        roomId: next.lastRoomReveal.roomId,
        newMonsterTypes: next.lastRoomReveal.newMonsterTypes,
        title: `🚪 새 방 공개! 적 합류`,
        subtitle: `문 너머의 몬스터들이 즉시 이번 라운드 행동 순서에 합류합니다.`,
      });
    } else if (
      !options?.skipModReveal &&
      next.lastModDraw &&
      next.lastModDraw !== prev?.lastModDraw
    ) {
      const lm = next.lastModDraw;
      revealIdRef.current += 1;
      setReveal({
        id: revealIdRef.current,
        kind: 'attack_modifier',
        actor: lm.actor,
        card: lm.card,
        secondCard: lm.advantageCard,
        mode: lm.mode,
        title:
          lm.card.multiplier === 2
            ? `💥 치명타 (×2)! — ${lm.actor}`
            : lm.card.multiplier === 0
              ? `💨 공격 무효 (×0) — ${lm.actor}`
              : `🎲 공격 보정: ${lm.card.label} — ${lm.actor}`,
        subtitle:
          lm.mode === 'advantage'
            ? '이득: 2장을 뽑아 더 좋은 결과를 적용했습니다.'
            : lm.mode === 'disadvantage'
              ? '불리: 2장을 뽑아 더 나쁜 결과를 적용했습니다.'
              : lm.card.shuffle
                ? '라운드 종료 시 보정 덱이 다시 섞입니다.'
                : '보정 카드가 적용되었습니다.',
      });
    }
  }, []);

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    battleRef.current = prev;
    setBattle(prev);
    saveActiveBattle(prev);
    setToast(null);
  }, [history]);

  const handleStartScenario = (scenarioId: 1 | 2 | 3 | 4 | 5) => {
    const fresh = createBattleState(scenarioId, campaign);
    setHistory([]);
    battleRef.current = fresh;
    setBattle(fresh);
    saveActiveBattle(fresh);
    setEditingHero(fresh.heroes[0].heroClass);
    setItemBuff({});
    setActiveSheet(null);
    setReveal(null);
    setShowTutorial(true);
    setToast(null);
  };

  const handleResumeSavedBattle = () => {
    const loaded = loadActiveBattle();
    if (!loaded) return;
    setHistory([]);
    battleRef.current = loaded.state;
    setBattle(loaded.state);
    setEditingHero(loaded.state.heroes[0].heroClass);
    setItemBuff({});
    setActiveSheet(null);
  };

  const handleToggleCardPick = useCallback(
    (heroClass: HeroClassId, cardId: string) => {
      const curBattle = battleRef.current;
      if (!curBattle) return;
      const hero = curBattle.heroes.find((h) => h.heroClass === heroClass);
      if (!hero || hero.longResting || hero.exhausted) return;

      const cur = hero.selectedCards ? [...hero.selectedCards] : [];
      const idx = cur.indexOf(cardId);

      // 고스트 비행 연출
      if (idx < 0 && typeof document !== 'undefined') {
        const cardObj = getCardById(cardId);
        const cardEl = document.querySelector<HTMLElement>(`[data-hand-card-id="${cardId}"]`);
        const boardEl = document.querySelector<HTMLElement>('.jl-board-zone');
        if (cardObj && cardEl && boardEl) {
          flyCardGhost(cardEl, boardEl.getBoundingClientRect(), assetUrl(cardObj.imagePath));
        }
      }

      if (idx >= 0) {
        cur.splice(idx, 1);
        const next = setHeroRoundSelection(
          curBattle,
          heroClass,
          cur.length === 2 ? [cur[0], cur[1]] : null,
        );
        if (cur.length === 1) {
          const patched = cloneBattleState(next);
          const target = patched.heroes.find((h) => h.heroClass === heroClass);
          if (target) {
            target.selectedCards = [cur[0], ''] as unknown as [string, string];
          }
          pushBattle(patched, { skipModReveal: true });
          return;
        }
        pushBattle(next, { skipModReveal: true });
        return;
      }

      const realCur = cur.filter(Boolean);
      if (realCur.length === 0) {
        const patched = cloneBattleState(curBattle);
        const target = patched.heroes.find((h) => h.heroClass === heroClass);
        if (target) {
          target.longResting = false;
          target.selectedCards = [cardId, ''] as unknown as [string, string];
        }
        pushBattle(patched, { skipModReveal: true });
      } else {
        const next = setHeroRoundSelection(curBattle, heroClass, [realCur[0], cardId]);
        pushBattle(next, { skipModReveal: true });
      }
    },
    [pushBattle],
  );

  const handleConfirmRound = useCallback(() => {
    const curBattle = battleRef.current;
    if (!curBattle) return;
    const validReady = curBattle.heroes.every(
      (h) =>
        h.exhausted ||
        h.longResting ||
        (h.selectedCards && h.selectedCards[0] !== '' && h.selectedCards[1] !== ''),
    );
    if (!validReady) {
      showToastMsg('모든 생존 용병이 카드 2장(또는 긴 휴식)을 선택해야 합니다.');
      return;
    }

    // 몬스터 턴도 스텝별로 보며 진행 (autoRunLeadingMonsters = false)
    const next = startRoundTurnOrder(curBattle, false);
    pushBattle(next, { skipModReveal: true });

    // 공개된 몬스터 능력 카드가 있으면 대형 리빌 오버레이 띄우기
    const revealedList = (Object.entries(next.monsterRoundCards) as Array<
      [MonsterTypeId, NonNullable<(typeof next.monsterRoundCards)[MonsterTypeId]>]
    >).map(([monsterType, card]) => ({ monsterType, card }));

    if (revealedList.length > 0) {
      revealIdRef.current += 1;
      setReveal({
        id: revealIdRef.current,
        kind: 'monster_round',
        round: next.round,
        cards: revealedList,
        title: `👹 라운드 ${next.round} 적 행동 카드 공개`,
        subtitle: `주도권 순서가 결정되었습니다!`,
      });
    }
  }, [pushBattle, showToastMsg]);

  const handleTriggerCardHalf = useCallback(
    (
      heroClass: HeroClassId,
      cardId: string,
      half: 'top' | 'bottom',
      useBasicFallback: boolean,
    ) => {
      const curBattle = battleRef.current;
      if (!curBattle) return;
      const card = getCardById(cardId);
      if (!card) return;

      const action: CardHalfAction = useBasicFallback
        ? half === 'top'
          ? { attack: 2, range: itemBuff.spearRange2 ? 2 : 1, summaryKo: '기본 공격 2' }
          : { move: 2, summaryKo: '기본 이동 2' }
        : half === 'top'
          ? card.top
          : card.bottom;

      // 철 창(#010): 근접 단일 공격을 사거리 2로 확장
      const effectiveRange =
        itemBuff.spearRange2 && action.attack && !action.range && (action.targetCount ?? 1) === 1
          ? 2
          : action.range ?? 1;

      let next = cloneBattleState(curBattle);
      const hero = next.heroes.find((h) => h.heroClass === heroClass);
      if (!hero) return;

      // 상/하단 교차 사용 기록 반영
      if (half === 'top') {
        hero.activeTopDone = true;
        hero.activeTopCardId = cardId;
        hero.usedBasicTop = useBasicFallback;
      } else {
        hero.activeBottomDone = true;
        hero.activeBottomCardId = cardId;
        hero.usedBasicBottom = useBasicFallback;
      }

      // 즉시 유틸 효과(방어/반격/루팅/장애물 파괴/XP/원소 주입)
      next = executeImmediateUtility(next, heroClass, action);

      if (typeof document !== 'undefined') {
        const hEl = document.querySelector<HTMLElement>(`[data-hex-key="${hero.q},${hero.r}"]`);
        if (action.shield || action.infuse || action.destroyObstacle) {
          spawnHexWaveFx(hEl, action.shield ? '#38bdf8' : '#f59e0b');
        }
      }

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
          action: { ...action, move: totalMove, jump: isJump, range: effectiveRange },
          remainingMove: totalMove,
          phase: 'choose_hex_move',
        };
        setItemBuff((b) => ({ ...b, movePlus: 0, jump: false }));
        pushBattle(next);
        return;
      }

      // 공격 필요 시 (멀티 타겟 지원)
      if (action.attack && action.attack > 0) {
        const targets = getAttackTargets(next, heroClass, effectiveRange);
        if (targets.length === 0) {
          showToastMsg('사거리 내에 공격할 수 있는 적이 없어 공격이 생략되었습니다.');
          pushBattle(next);
          return;
        }
        next.pendingAction = {
          heroClass,
          cardId,
          half,
          useBasicFallback,
          action: { ...action, range: effectiveRange },
          remainingTargets: action.targetCount ?? 1,
          attackedTargetIds: [],
          itemRangeOverride: effectiveRange,
          phase: 'choose_target_attack',
        };
        setItemBuff((b) => ({ ...b, spearRange2: false }));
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
    },
    [itemBuff, pushBattle, showToastMsg],
  );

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

  // 보드 하이라이트 좌표 계산 (원거리 인접 불리 표시 포함)
  const { reachableKeys, attackTargetKeys, disadvantageTargetKeys, healTargetHeroMap } = useMemo(() => {
    const reach = new Set<string>();
    const atk = new Set<string>();
    const disadv = new Set<string>();
    const healMap = new Map<string, HeroClassId>();

    if (!battle || !battle.pendingAction) {
      return {
        reachableKeys: reach,
        attackTargetKeys: atk,
        disadvantageTargetKeys: disadv,
        healTargetHeroMap: healMap,
      };
    }

    const pa = battle.pendingAction;
    const scenario = getScenarioById(battle.scenarioId);
    const actingHero = battle.heroes.find((h) => h.heroClass === pa.heroClass);

    if (pa.phase === 'choose_hex_move') {
      const movePts = pa.remainingMove ?? pa.action.move ?? 2;
      const list = getReachableHexes(battle, pa.heroClass, movePts, pa.action.jump);
      for (const h of list) reach.add(`${h.q},${h.r}`);
    } else if (pa.phase === 'choose_target_attack') {
      const effRange = pa.itemRangeOverride ?? pa.action.range ?? 1;
      const list = getAttackTargets(battle, pa.heroClass, effRange, pa.attackedTargetIds ?? []);
      for (const t of list) {
        const key = `${t.q},${t.r}`;
        atk.add(key);
        if (
          scenario.rules.allowConditionsAndDisadvantage &&
          actingHero &&
          effRange >= 2 &&
          hexDistance(actingHero, t) === 1
        ) {
          disadv.add(key);
        }
      }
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

    return {
      reachableKeys: reach,
      attackTargetKeys: atk,
      disadvantageTargetKeys: disadv,
      healTargetHeroMap: healMap,
    };
  }, [battle]);

  const handleClickHex = useCallback(
    (q: number, r: number) => {
      const curBattle = battleRef.current;
      if (!curBattle || !curBattle.pendingAction) return;
      const pa = curBattle.pendingAction;

      if (pa.phase === 'choose_hex_move') {
        const movePts = pa.remainingMove ?? pa.action.move ?? 2;
        const next = executeHeroMove(
          curBattle,
          pa.heroClass,
          q,
          r,
          pa.action.jump,
          movePts,
          true,
        );

        // 함정/위험지형으로 치명 피해 선택이 열렸으면 중단
        if (next.pendingPrompt) {
          pushBattle(next);
          return;
        }

        // 문 열기 후 남은 이동력이 있으면 계속 이동 허용!
        if (next.pendingAction?.phase === 'choose_hex_move' && (next.pendingAction.remainingMove ?? 0) > 0) {
          pushBattle(next);
          showToastMsg(`🚪 새 방 공개! 남은 이동력 ${next.pendingAction.remainingMove}로 더 이동하거나 행동을 진행하세요.`);
          return;
        }

        // 이동 후 복합 공격/치유가 남아있으면 이어서 진행
        if (next.phase === 'turn_execution' && pa.action.attack && pa.action.attack > 0) {
          const effRange = pa.itemRangeOverride ?? pa.action.range ?? 1;
          const targets = getAttackTargets(next, pa.heroClass, effRange);
          if (targets.length > 0) {
            next.pendingAction = {
              ...pa,
              remainingTargets: pa.action.targetCount ?? 1,
              attackedTargetIds: [],
              phase: 'choose_target_attack',
            };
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
        const effRange = pa.itemRangeOverride ?? pa.action.range ?? 1;
        const targets = getAttackTargets(curBattle, pa.heroClass, effRange, pa.attackedTargetIds ?? []);
        const matched = targets.find((t) => t.q === q && t.r === r);
        if (!matched) return;

        const heroBefore = curBattle.heroes.find((h) => h.heroClass === pa.heroClass);
        const next = executeHeroAttack(curBattle, pa.heroClass, matched.id, pa.action, {
          itemAdvantage: itemBuff.advantage,
          itemPowerPlus: itemBuff.powerPlus,
          itemPoison: itemBuff.poison,
          itemStun: itemBuff.stun,
          itemRangeOverride: effRange,
        });

        // 영웅 4종 고유 공격 모션 & FX
        if (typeof document !== 'undefined' && heroBefore) {
          const fromEl = document.querySelector<HTMLElement>(`[data-hex-key="${heroBefore.q},${heroBefore.r}"]`);
          const toEl = document.querySelector<HTMLElement>(`[data-hex-key="${q},${r}"]`);
          const attackerEl = document.querySelector<HTMLElement>(`[data-hero-class="${pa.heroClass}"]`);
          const targetEl = matched.id.startsWith('obj-')
            ? toEl
            : document.querySelector<HTMLElement>(`[data-monster-uid="${matched.id}"]`);
          const isCrit = next.lastModDraw?.card.multiplier === 2;
          const isMiss = next.lastModDraw?.card.multiplier === 0;
          const hpBefore = matched.id.startsWith('obj-')
            ? (curBattle.tiles.find((t) => `obj-${t.q}-${t.r}` === matched.id)?.objectiveHp ?? 0)
            : (curBattle.monsters.find((m) => m.uid === matched.id)?.hp ?? 0);
          const mAfter = next.monsters.find((m) => m.uid === matched.id);
          const objAfter = next.tiles.find((t) => `obj-${t.q}-${t.r}` === matched.id);
          const dealt = mAfter
            ? Math.max(0, hpBefore - mAfter.hp)
            : objAfter
              ? Math.max(0, hpBefore - (objAfter.objectiveHp ?? 0))
              : 0;
          spawnHeroAttackMotionFx(pa.heroClass, fromEl, toEl, {
            attackerEl,
            targetEl,
            ranged: effRange >= 2,
            pull: Boolean(pa.action.pull),
            isCrit,
            isMiss,
            modLabel: next.lastModDraw?.card.label ?? '명중',
            damageText: dealt > 0 ? `-${dealt}` : undefined,
          });
        }

        const nextAttacked = [...(pa.attackedTargetIds ?? []), matched.id];
        const remTargets = (pa.remainingTargets ?? 1) - 1;
        const moreTargets =
          remTargets > 0 && next.phase === 'turn_execution'
            ? getAttackTargets(next, pa.heroClass, effRange, nextAttacked)
            : [];

        if (moreTargets.length > 0) {
          next.pendingAction = {
            ...pa,
            remainingTargets: remTargets,
            attackedTargetIds: nextAttacked,
            phase: 'choose_target_attack',
          };
          showToastMsg(`🎯 추가 표적 ${remTargets}명을 더 선택해 공격하세요!`);
        } else {
          next.pendingAction = null;
          setItemBuff((b) => ({ ...b, advantage: false, powerPlus: 0, poison: false, stun: false }));
        }
        pushBattle(next);
        return;
      }

      if (pa.phase === 'choose_target_heal') {
        const targetHero = healTargetHeroMap.get(`${q},${r}`);
        if (!targetHero) return;
        const next = executeHeroHeal(
          curBattle,
          pa.heroClass,
          targetHero,
          pa.action.heal ?? 2,
          pa.action.allyStrengthen,
        );
        if (typeof document !== 'undefined') {
          const toEl = document.querySelector<HTMLElement>(`[data-hex-key="${q},${r}"]`);
          spawnHealSparkleFx(toEl, pa.action.heal ?? 2);
        }
        next.pendingAction = null;
        pushBattle(next);
      }
    },
    [healTargetHeroMap, itemBuff, pushBattle, showToastMsg],
  );

  const handleUseItem = useCallback(
    (heroClass: HeroClassId, itemId: string) => {
      const curBattle = battleRef.current;
      if (!curBattle) return;
      const res = useEquippedItem(curBattle, heroClass, itemId);
      if (res.effectType === 'advantage') setItemBuff((b) => ({ ...b, advantage: true }));
      if (res.effectType === 'move_plus2') setItemBuff((b) => ({ ...b, movePlus: (b.movePlus ?? 0) + 2 }));
      if (res.effectType === 'jump') setItemBuff((b) => ({ ...b, jump: true }));
      if (res.effectType === 'power_plus1') setItemBuff((b) => ({ ...b, powerPlus: (b.powerPlus ?? 0) + 1 }));
      if (res.effectType === 'poison') setItemBuff((b) => ({ ...b, poison: true }));
      if (res.effectType === 'stun') setItemBuff((b) => ({ ...b, stun: true }));
      if (res.effectType === 'spear_range2') setItemBuff((b) => ({ ...b, spearRange2: true }));
      pushBattle(res.state, { skipModReveal: true });
    },
    [pushBattle],
  );

  const handleToggleFx = () => {
    const nextVal = !fxOn;
    setFxEnabled(nextVal);
    setFxOn(nextVal);
  };

  const handleToggleAutoReveal = () => {
    const nextVal = !autoReveal;
    setAutoReveal(nextVal);
    try {
      localStorage.setItem(AUTO_REVEAL_KEY, nextVal ? '1' : '0');
    } catch {
      /* 무시 */
    }
  };

  // 캠페인 허브 화면
  if (!battle) {
    return (
      <>
        <CampaignHub
          campaign={campaign}
          savedBattle={savedSummary}
          onResumeBattle={handleResumeSavedBattle}
          onSelectParty={(pair) => setCampaign((c) => ({ ...c, selectedHeroes: pair }))}
          onUnlockPerk={(heroClass, perkId) =>
            setCampaign((c) => {
              const cur = c.heroPerks?.[heroClass] ?? [];
              if (cur.includes(perkId)) return c;
              return {
                ...c,
                heroPerks: { ...c.heroPerks, [heroClass]: [...cur, perkId] },
              };
            })
          }
          onToggleSandbox={() =>
            setCampaign((c) => ({ ...c, sandboxUnlockAll: !c.sandboxUnlockAll }))
          }
          onOpenShop={() => setShowShop(true)}
          onResetCampaign={() => {
            clearActiveBattle();
            setSavedSummary(null);
            setCampaign(createInitialCampaign());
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
  const focusedHero =
    battle.heroes.find((h) => h.heroClass === (activeHeroClass ?? editingHero)) ?? battle.heroes[0];
  const allReady = battle.heroes.every(
    (h) =>
      h.exhausted ||
      h.longResting ||
      (h.selectedCards && h.selectedCards[0] !== '' && h.selectedCards[1] !== ''),
  );
  const recentLogs = battle.logs.slice(0, 2);

  // 하단 프롬프트 CTA 버튼 핸들러
  const handlePromptAction = () => {
    const cur = battleRef.current;
    if (!cur) return;
    if (cur.phase === 'card_select') {
      handleConfirmRound();
      return;
    }
    if (cur.phase === 'turn_execution') {
      const turn = cur.turnQueue[cur.currentTurnIndex];
      if (!turn) return;
      if (turn.kind === 'hero') {
        if (cur.pendingAction) {
          const next = cloneBattleState(cur);
          next.pendingAction = null;
          pushBattle(next, { skipModReveal: true });
        } else {
          setItemBuff({});
          pushBattle(finishHeroTurn(cur, turn.id as HeroClassId, false), { skipModReveal: true });
        }
      } else {
        const next = executeNextMonsterTurn(cur, true);
        pushBattle(next);
        if (typeof document !== 'undefined' && next.lastMonsterAttacks?.length) {
          next.lastMonsterAttacks.forEach((atk, idx) => {
            window.setTimeout(() => {
              const fromEl = document.querySelector<HTMLElement>(`[data-hex-key="${atk.fromQ},${atk.fromR}"]`);
              const toEl = document.querySelector<HTMLElement>(`[data-hex-key="${atk.toQ},${atk.toR}"]`);
              const attackerEl = document.querySelector<HTMLElement>(`[data-monster-uid="${atk.monsterUid}"]`);
              const targetEl = document.querySelector<HTMLElement>(`[data-hero-class="${atk.heroClass}"]`);
              spawnMonsterAttackMotionFx(atk.monsterType, fromEl, toEl, {
                attackerEl,
                targetEl,
                ranged: atk.ranged,
                isCrit: atk.isCrit,
                isMiss: atk.isMiss,
                damageText: atk.damage > 0 ? `-${atk.damage}` : '방어!',
              });
            }, idx * 140);
          });
        }
      }
    }
  };

  let promptTitle = `S${battle.scenarioId} · R${battle.round}`;
  let promptSub = '다음 행동을 선택하세요.';
  let promptTone: 'normal' | 'targeting' | 'danger' = 'normal';
  let ctaLabel: string | null = null;

  if (battle.phase === 'card_select') {
    promptTitle = '카드 2장 선택';
    promptSub = `${focusedHero.nameKo}: 아래 손패를 눌러 1번(주도권)·2번 카드를 고르세요.`;
    if (allReady) {
      ctaLabel = '⚔️ 라운드 시작!';
    }
  } else if (battle.phase === 'turn_execution' && currentTurnEntry) {
    if (currentTurnEntry.kind === 'hero') {
      const heroTurn = battle.heroes.find((h) => h.heroClass === currentTurnEntry.id);
      if (heroTurn?.conditions.includes('stun')) {
        promptTitle = `⚡ ${heroTurn.nameKo} 기절 상태`;
        promptSub = '이번 턴 행동 불가 — 턴을 종료해 기절을 해제하세요.';
        promptTone = 'danger';
        ctaLabel = '턴 종료 →';
      } else if (battle.pendingAction) {
        promptTitle = '🎯 보드 대상 지정';
        promptSub =
          battle.pendingAction.phase === 'choose_hex_move'
            ? '초록 빛나는 육각 칸을 탭해 이동하세요.'
            : battle.pendingAction.phase === 'choose_target_attack'
              ? '빨간 적(목표물)을 탭해 공격하세요!'
              : '파란 아군을 탭해 치유하세요.';
        promptTone = 'targeting';
        ctaLabel = '행동 취소';
      } else {
        promptTitle = `⚔️ ${heroTurn?.nameKo ?? ''} 차례`;
        promptSub = heroTurn?.longResting
          ? '긴 휴식 준비 완료 — 우측 버튼을 눌러 진행하세요.'
          : '아래 손패 2장 중 한 장의 상단 + 다른 장의 하단을 실행하세요.';
        ctaLabel = heroTurn?.longResting ? '🛌 긴 휴식 완료 →' : '턴 종료 →';
      }
    } else {
      const mCard = battle.monsterRoundCards[currentTurnEntry.id as MonsterTypeId];
      promptTitle = `👹 ${currentTurnEntry.label} 차례 (주도권 ${currentTurnEntry.initiative})`;
      promptSub = mCard ? `행동: ${mCard.summaryKo}` : '몬스터 행동을 실행합니다.';
      promptTone = 'danger';
      ctaLabel = `▶ ${currentTurnEntry.label} 실행`;
    }
  }

  return (
    <div className="jl-shell">
      {/* 1. 초슬림 상단 HUD 바 (1줄 고정) */}
      <header className="jl-top">
        <span className="jl-rnd">
          S{battle.scenarioId} · R{battle.round}
        </span>

        <button
          type="button"
          onClick={() => setActiveSheet({ kind: 'timeline' })}
          className="jl-top-chips"
          title="주도권 & 원소 상태 보기"
        >
          <span className="jl-chip">{scenario.titleKo.replace(/^시나리오 \d+\. /, '')}</span>
          {scenario.rules.allowElements &&
            elKeys.map((el) => (
              <span
                key={el}
                className={`jl-el-chip charge-${battle.elements[el]}`}
                title={`${ELEMENT_META[el].labelKo}: ${battle.elements[el]}`}
              >
                {ELEMENT_META[el].symbol}
              </span>
            ))}
        </button>

        <button
          type="button"
          disabled={history.length === 0}
          onClick={handleUndo}
          className="jl-iconbtn"
          title="되돌리기"
        >
          ↶
        </button>
        <button
          type="button"
          onClick={() => setActiveSheet({ kind: 'timeline' })}
          className="jl-iconbtn"
          title="주도권 순서"
        >
          ⏱
        </button>
        <button
          type="button"
          onClick={() => setActiveSheet({ kind: 'menu' })}
          className="jl-iconbtn"
          title="메뉴"
        >
          ☰
        </button>
      </header>

      {/* 2인 용병 콤팩트 상태 바 */}
      <div className="jl-hero-strip">
        {battle.heroes.map((h) => {
          const def = HERO_CLASSES[h.heroClass];
          const isTurn =
            battle.phase === 'turn_execution' &&
            currentTurnEntry?.kind === 'hero' &&
            currentTurnEntry.id === h.heroClass;
          const isEditing = battle.phase === 'card_select' && editingHero === h.heroClass;
          const active = isTurn || isEditing;
          const ready =
            battle.phase === 'card_select' &&
            (h.exhausted || h.longResting || (h.selectedCards?.[0] && h.selectedCards?.[1]));

          return (
            <button
              key={h.heroClass}
              type="button"
              onClick={() => {
                if (battle.phase === 'card_select') {
                  setEditingHero(h.heroClass);
                } else {
                  setActiveSheet({ kind: 'hero', heroClass: h.heroClass });
                }
              }}
              className={`jl-hero-pill ${active ? 'active' : ''} ${h.exhausted ? 'exhausted' : ''}`}
              style={{ borderColor: active ? def.themeColor : undefined }}
            >
              <img
                src={assetUrl(def.matImagePath)}
                alt=""
                className="jl-hero-pill-avatar"
              />
              <div className="jl-hero-pill-info">
                <div className="jl-hero-pill-top">
                  <strong>{h.nameKo}</strong>
                  {ready && <span className="jl-ready-dot">✓</span>}
                  {h.conditions.slice(0, 2).map((c) => (
                    <span
                      key={c}
                      className="jl-cond-mini"
                      style={{ backgroundColor: CONDITION_LABEL_KO[c].color }}
                    >
                      {CONDITION_LABEL_KO[c].label.slice(0, 2)}
                    </span>
                  ))}
                </div>
                <div className="jl-hero-pill-sub">
                  ♥{h.hp}/{h.maxHp}
                  {h.shield > 0 ? ` 🛡${h.shield}` : ''} · 패{h.hand.length}/버{h.discard.length} · 💰{h.gold}G
                </div>
              </div>
              <span
                className="jl-hero-detail-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveSheet({ kind: 'hero', heroClass: h.heroClass });
                }}
              >
                상세
              </span>
            </button>
          );
        })}
      </div>

      {toast && (
        <div className="jl-toast" onClick={() => setToast(null)}>
          <span>ℹ {toast}</span>
        </div>
      )}

      {/* 3. 중앙 2D 전술 던전 보드 */}
      <main className="jl-board-zone">
        <DungeonBoard2D
          state={battle}
          reachableKeys={reachableKeys}
          attackTargetKeys={attackTargetKeys}
          disadvantageTargetKeys={disadvantageTargetKeys}
          healTargetHeroMap={healTargetHeroMap}
          activeHeroClass={activeHeroClass}
          onClickHex={handleClickHex}
          onInspectHex={(q, r) => setActiveSheet({ kind: 'hex', q, r })}
          onHoverUnit={setHoverPreview}
        />
      </main>

      {/* 4. 2줄 색상 전투 로그 티커 */}
      <button
        type="button"
        onClick={() => setActiveSheet({ kind: 'log' })}
        className="jl-ticker"
        title="탭하여 전체 전투 로그 보기"
      >
        {recentLogs.map((l) => (
          <div key={l.id} className={`jl-tline tone-${l.tone}`}>
            <i className="jl-tdot" />
            <span>{l.message}</span>
          </div>
        ))}
      </button>

      {/* 5. 하단 고정 프롬프트 바 */}
      <div className={`jl-prompt ${promptTone}`}>
        <div className="jl-prompt-msg">
          <span className="jl-prompt-ttl">{promptTitle}</span>
          <span className="jl-prompt-sub">{promptSub}</span>
        </div>
        <div className="jl-prompt-btns">
          {battle.phase === 'card_select' && (
            <>
              <button
                type="button"
                disabled={focusedHero.discard.length < 2 || focusedHero.exhausted}
                onClick={() => pushBattle(startShortRest(battle, focusedHero.heroClass), { skipModReveal: true })}
                className="jl-btn sm"
                title="버린 카드 중 1장 소실(재추첨 가능) 후 회수"
              >
                짧은휴식
              </button>
              <button
                type="button"
                disabled={focusedHero.discard.length < 2 || focusedHero.exhausted}
                onClick={() =>
                  pushBattle(
                    setHeroRoundSelection(battle, focusedHero.heroClass, null, !focusedHero.longResting),
                    { skipModReveal: true },
                  )
                }
                className={`jl-btn sm ${focusedHero.longResting ? 'pri' : ''}`}
                title="주도권 99 · 버린 카드 1장 선택 소실 + 치유 2"
              >
                {focusedHero.longResting ? '휴식취소' : '긴휴식'}
              </button>
            </>
          )}
          {ctaLabel && (
            <button
              type="button"
              onClick={handlePromptAction}
              className={`jl-btn sm ${promptTone === 'danger' ? 'danger' : 'pri'}`}
            >
              {ctaLabel}
            </button>
          )}
        </div>
      </div>

      {/* 6. 하단 엄지 손패 독 */}
      <BottomHandDock
        state={battle}
        editingHeroClass={editingHero}
        showKoreanOverlay={showKoOverlay}
        onInspectCard={(entry) => setActiveSheet({ kind: 'card', entry })}
        onPreviewCard={(entry) => {
          if (!entry) {
            setHoverPreview(null);
            return;
          }
          const h = battle.heroes.find((x) => x.heroClass === entry.heroClass) ?? focusedHero;
          setHoverPreview({ kind: 'ability_card', entry, hero: h });
        }}
        onUseItem={handleUseItem}
      />

      {/* 손/커서 호버·홀드 카드 및 유닛 정보 프리뷰 */}
      <HoverPreviewOverlay preview={hoverPreview} />

      {/* 바텀 시트 (블로킹 선택 인터랙션 + 카드/용병/칸/로그/메뉴 시트) */}
      <BottomSheet
        state={battle}
        activeSheet={activeSheet}
        canUndo={history.length > 0}
        fxOn={fxOn}
        autoReveal={autoReveal}
        showKoOverlay={showKoOverlay}
        hasSpearReady={Boolean(itemBuff.spearRange2)}
        onClose={() => setActiveSheet(null)}
        onUndo={handleUndo}
        onToggleFx={handleToggleFx}
        onToggleAutoReveal={handleToggleAutoReveal}
        onToggleKoOverlay={() => setShowKoOverlay((v) => !v)}
        onOpenTutorial={() => setShowTutorial(true)}
        onOpenSheet={setActiveSheet}
        onExitToHub={() => setBattle(null)}
        onPickBattleGoal={(hc, gid) => pushBattle(pickBattleGoal(battle, hc, gid), { skipModReveal: true })}
        onToggleCardPick={handleToggleCardPick}
        onTriggerCardHalf={handleTriggerCardHalf}
        onConsumeElement={(hc, el, bm, ba, cond) =>
          pushBattle(consumeElementForHero(battle, hc, el, bm, ba, cond), { skipModReveal: true })
        }
        onUseItem={handleUseItem}
        onResolveShortRest={(reroll) => pushBattle(resolveShortRest(battle, reroll), { skipModReveal: true })}
        onResolveLongRestLoss={(cid) => pushBattle(resolveLongRestLoss(battle, cid, false), { skipModReveal: true })}
        onResolveStaminaPick={(cid) => pushBattle(resolveStaminaPotionPick(battle, cid), { skipModReveal: true })}
        onResolveDamageNegation={(choice) => pushBattle(resolveDamageNegation(battle, choice), { skipModReveal: true })}
      />

      {/* 대형 카드 리빌 오버레이 (공격 보정 · 라운드 적 카드 · 새 방 공개) */}
      <CardRevealOverlay
        reveal={reveal}
        autoAdvance={autoReveal}
        onDismiss={() => setReveal(null)}
      />

      {showTutorial && (
        <TutorialOverlay scenarioId={battle.scenarioId} onClose={() => setShowTutorial(false)} />
      )}

      {(battle.phase === 'victory' || battle.phase === 'defeat') && (
        <ScenarioResultModal
          state={battle}
          onRetry={() => handleStartScenario(battle.scenarioId)}
          onNextOrReturn={() => {
            setCampaign((c) => applyVictoryToCampaign(c, battle));
            clearActiveBattle();
            setSavedSummary(null);
            setBattle(null);
          }}
        />
      )}
    </div>
  );
}

export default App;
