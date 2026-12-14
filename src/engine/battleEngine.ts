import { getCardById, getHeroDeckForRuleTier, HERO_CLASSES } from '../data/heroes';
import { BATTLE_GOALS, getItemById } from '../data/itemsAndGoals';
import { createBaseModifierDeck, MONSTERS } from '../data/monsters';
import { getScenarioById } from '../data/scenarios';
import type {
  AttackModifierCard,
  BattleState,
  CampaignProgress,
  CardHalfAction,
  CombatPopup,
  ConditionType,
  ElementType,
  HeroActor,
  HeroClassId,
  HexTile,
  MonsterAbilityCardDef,
  MonsterInstance,
  MonsterTypeId,
  TurnEntry,
} from '../types/game';

/** Seeded PRNG */
export function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function shuffleWithRng<T>(items: ReadonlyArray<T>, rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function cloneBattleState(state: BattleState): BattleState {
  return JSON.parse(JSON.stringify(state)) as BattleState;
}

/** Pointy-top axial 육각 거리 */
export function hexDistance(a: { q: number; r: number }, b: { q: number; r: number }): number {
  return (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
}

const HEX_DIRS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, -1],
  [-1, 1],
];

function getTile(tiles: ReadonlyArray<HexTile>, q: number, r: number): HexTile | undefined {
  return tiles.find((t) => t.q === q && t.r === r);
}

function addPopup(
  state: BattleState,
  q: number,
  r: number,
  text: string,
  tone: CombatPopup['tone'],
  modLabel?: string,
  modImage?: string,
): void {
  state.popups = [
    ...state.popups.slice(-14),
    {
      id: `pop-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      q,
      r,
      text,
      tone,
      modLabel,
      modImage,
    },
  ];
}

function addLog(state: BattleState, msg: string): void {
  state.logs = [`[R${state.round}] ${msg}`, ...state.logs].slice(0, 120);
}

/** 기본 캠페인 진행 상태 생성 */
export function createInitialCampaign(): CampaignProgress {
  return {
    selectedHeroes: ['rg', 'ha'],
    completedScenarios: [],
    unlockedScenario: 1,
    sandboxUnlockAll: false,
    heroGold: { rg: 0, ha: 0, de: 0, vw: 0 },
    heroXp: { rg: 0, ha: 0, de: 0, vw: 0 },
    heroOwnedItems: { rg: [], ha: [], de: [], vw: [] },
    heroEquippedItems: { rg: [], ha: [], de: [], vw: [] },
  };
}

/** 시나리오 전투 상태 초기화 */
export function createBattleState(
  scenarioId: 1 | 2 | 3 | 4 | 5,
  campaign: CampaignProgress,
  seed = Date.now(),
): BattleState {
  const scenario = getScenarioById(scenarioId);
  const rng = createRng(seed);
  const tiles: HexTile[] = JSON.parse(JSON.stringify(scenario.tiles)) as HexTile[];

  const heroes: HeroActor[] = campaign.selectedHeroes.map((heroClass, idx) => {
    const def = HERO_CLASSES[heroClass];
    const start = scenario.heroStarts[idx] ?? scenario.heroStarts[0];
    const deck = getHeroDeckForRuleTier(heroClass, scenario.rules.cardTier);
    const equipped =
      scenario.rules.allowLootAndShop ? [...(campaign.heroEquippedItems[heroClass] ?? [])] : [];

    return {
      heroClass,
      nameKo: def.nameKo,
      hp: def.maxHp,
      maxHp: def.maxHp,
      q: start.q,
      r: start.r,
      shield: 0,
      retaliate: 0,
      conditions: [],
      xp: 0,
      gold: 0,
      hand: deck,
      discard: [],
      lost: [],
      selectedCards: null,
      longResting: false,
      initiative: 99,
      exhausted: false,
      equippedItems: equipped,
      usedItems: [],
      activeTopDone: false,
      activeBottomDone: false,
      consumedElementBonus: { move: 0, attack: 0 },
      battleGoalId: null,
    };
  });

  const monsters: MonsterInstance[] = scenario.spawns.map((sp, idx) => {
    const mDef = MONSTERS[sp.monsterType];
    const stats = sp.elite ? mDef.elite : mDef.normal;
    return {
      uid: `m-${idx + 1}`,
      monsterType: sp.monsterType,
      nameKo: `${sp.elite && !mDef.isBoss ? '정예 ' : ''}${mDef.nameKo}`,
      elite: sp.elite,
      isBoss: mDef.isBoss,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      baseMove: stats.move,
      baseAttack: stats.attack,
      baseRange: stats.range,
      baseShield: stats.shield,
      roundShield: 0,
      q: sp.q,
      r: sp.r,
      roomId: sp.roomId,
      conditions: [],
      actedThisRound: false,
    };
  });

  // 몬스터 능력 덱 구성 (시나리오 1~3의 일반 몬스터는 기초 4장 덱, 4~5 및 돌 골렘/보스는 정식 8장 덱)
  const monsterDecks: Partial<Record<MonsterTypeId, string[]>> = {};
  const monsterTypesInScenario = Array.from(new Set(scenario.spawns.map((s) => s.monsterType)));
  if (scenario.id === 5) monsterTypesInScenario.push('zealot'); // 보스 소환용

  for (const mType of new Set(monsterTypesInScenario)) {
    const mDef = MONSTERS[mType];
    const useFull =
      scenario.id >= 4 || mDef.basicDeck.length === 0;
    const pool = useFull && mDef.fullDeck.length > 0 ? mDef.fullDeck : mDef.basicDeck;
    monsterDecks[mType] = shuffleWithRng(
      pool.map((c) => c.id),
      rng,
    );
  }

  // 시나리오 4~5 전투 목표 2장씩 제시
  const battleGoalChoices: Record<string, string[]> = {};
  let initialPhase: BattleState['phase'] = 'card_select';
  if (scenario.rules.allowBattleGoals) {
    const shuffledGoals = shuffleWithRng(BATTLE_GOALS, rng);
    heroes.forEach((h, i) => {
      battleGoalChoices[h.heroClass] = [shuffledGoals[i * 2].id, shuffledGoals[i * 2 + 1].id];
    });
    initialPhase = 'battle_goal_pick';
  }

  const state: BattleState = {
    scenarioId,
    phase: initialPhase,
    round: 1,
    tiles,
    revealedRooms: [1],
    heroes,
    monsters,
    elements: {
      fire: 'inert',
      ice: 'inert',
      air: 'inert',
      earth: 'inert',
      light: 'inert',
      dark: 'inert',
    },
    pendingElements: [],
    playerModDeck: shuffleWithRng(createBaseModifierDeck('player'), rng),
    playerModDiscard: [],
    monsterModDeck: shuffleWithRng(createBaseModifierDeck('monster'), rng),
    monsterModDiscard: [],
    monsterRoundCards: {},
    monsterDecks,
    turnQueue: [],
    currentTurnIndex: 0,
    pendingAction: null,
    battleGoalChoices,
    logs: [`=== ${scenario.titleKo} 시작! ===`],
    lastModDraw: null,
    popups: [],
    seed,
  };

  return state;
}

/** 전투 목표 선택 확정 (시나리오 4~5) */
export function pickBattleGoal(
  state: BattleState,
  heroClass: HeroClassId,
  goalId: string,
): BattleState {
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === heroClass);
  if (!hero) return state;
  hero.battleGoalId = goalId;

  if (next.heroes.every((h) => h.battleGoalId !== null)) {
    next.phase = 'card_select';
    addLog(next, '전투 목표 선택 완료! 1라운드 카드를 고르세요.');
  }
  return next;
}

/** 영웅의 라운드 카드 2장 선택 또는 긴 휴식 선택 */
export function setHeroRoundSelection(
  state: BattleState,
  heroClass: HeroClassId,
  cards: [string, string] | null,
  longRest = false,
): BattleState {
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === heroClass);
  if (!hero || hero.exhausted) return state;

  if (longRest) {
    if (hero.discard.length < 2) return state;
    hero.longResting = true;
    hero.selectedCards = null;
    hero.initiative = 99;
  } else {
    hero.longResting = false;
    hero.selectedCards = cards;
    if (cards) {
      const lead = getCardById(cards[0]);
      hero.initiative = lead?.initiative ?? 50;
    }
  }
  return next;
}

/** 몬스터 능력 카드 1장 뽑기 */
function drawMonsterAbilityCard(state: BattleState, mType: MonsterTypeId): MonsterAbilityCardDef | undefined {
  const mDef = MONSTERS[mType];
  const scenario = getScenarioById(state.scenarioId);
  const useFull = scenario.id >= 4 || mDef.basicDeck.length === 0;
  const allCards = useFull && mDef.fullDeck.length > 0 ? mDef.fullDeck : mDef.basicDeck;

  let deckIds = state.monsterDecks[mType] ?? [];
  if (deckIds.length === 0) {
    const rng = createRng(state.seed + state.round * 37);
    deckIds = shuffleWithRng(
      allCards.map((c) => c.id),
      rng,
    );
  }
  const topId = deckIds.shift()!;
  state.monsterDecks[mType] = deckIds;
  return allCards.find((c) => c.id === topId);
}

/** 모든 영웅 선택 완료 → 몬스터 카드 공개 & 주도권 순서대로 라운드 시작 */
export function startRoundTurnOrder(state: BattleState): BattleState {
  const next = cloneBattleState(state);
  const ready = next.heroes.every(
    (h) => h.exhausted || h.longResting || (h.selectedCards !== null && h.selectedCards.length === 2),
  );
  if (!ready) return state;

  next.monsterRoundCards = {};
  const visibleMonsters = next.monsters.filter(
    (m) => m.hp > 0 && next.revealedRooms.includes(m.roomId),
  );
  const activeTypes = Array.from(new Set(visibleMonsters.map((m) => m.monsterType)));

  const queue: TurnEntry[] = [];
  for (const h of next.heroes) {
    if (h.exhausted) continue;
    h.activeTopDone = false;
    h.activeBottomDone = false;
    h.shield = 0;
    h.retaliate = 0;
    h.consumedElementBonus = { move: 0, attack: 0 };
    queue.push({
      kind: 'hero',
      id: h.heroClass,
      label: h.longResting ? `${h.nameKo} (긴 휴식)` : h.nameKo,
      initiative: h.longResting ? 99 : h.initiative,
      done: false,
    });
  }

  for (const mType of activeTypes) {
    const mCard = drawMonsterAbilityCard(next, mType);
    if (mCard) {
      next.monsterRoundCards[mType] = mCard;
      queue.push({
        kind: 'monster_group',
        id: mType,
        label: MONSTERS[mType].nameKo,
        initiative: mCard.initiative,
        done: false,
      });
    }
  }

  queue.sort((a, b) => a.initiative - b.initiative);
  next.turnQueue = queue;
  next.currentTurnIndex = 0;
  next.phase = 'turn_execution';
  addLog(
    next,
    `라운드 ${next.round} 개시! 행동 순서: ${queue.map((q) => `${q.label}(${q.initiative})`).join(' → ')}`,
  );

  return autoAdvanceIfMonsterTurn(next);
}

/** 공격 보정 카드 1장 뽑기 (이득/불리 지원) */
function drawModifierResult(
  state: BattleState,
  who: 'player' | 'monster',
  actorLabel: string,
  mode: 'normal' | 'advantage' | 'disadvantage',
): AttackModifierCard {
  const deckKey = who === 'player' ? 'playerModDeck' : 'monsterModDeck';
  const discKey = who === 'player' ? 'playerModDiscard' : 'monsterModDiscard';

  const drawOne = (): AttackModifierCard => {
    if (state[deckKey].length === 0) {
      const rng = createRng(state.seed + state.round * 53 + state.logs.length);
      state[deckKey] = shuffleWithRng(state[discKey], rng);
      state[discKey] = [];
    }
    const card = state[deckKey].shift()!;
    state[discKey].push(card);
    return card;
  };

  const c1 = drawOne();
  if (mode === 'normal') {
    state.lastModDraw = { actor: actorLabel, card: c1, mode };
    return c1;
  }

  const c2 = drawOne();
  const score = (c: AttackModifierCard) =>
    c.multiplier === 0 ? -99 : c.multiplier === 2 ? 99 : c.value;
  const chosen =
    mode === 'advantage'
      ? score(c1) >= score(c2)
        ? c1
        : c2
      : score(c1) <= score(c2)
        ? c1
        : c2;

  state.lastModDraw = { actor: actorLabel, card: chosen, advantageCard: chosen === c1 ? c2 : c1, mode };
  return chosen;
}

/** 특정 칸이 점유되어 있는지 확인 */
function isOccupied(state: BattleState, q: number, r: number): 'hero' | 'monster' | 'objective' | null {
  if (state.heroes.some((h) => !h.exhausted && h.q === q && h.r === r)) return 'hero';
  if (state.monsters.some((m) => m.hp > 0 && m.q === q && m.r === r)) return 'monster';
  const t = getTile(state.tiles, q, r);
  if (t && t.terrain === 'objective' && (t.objectiveHp ?? 0) > 0) return 'objective';
  return null;
}

/** 영웅 이동 가능 칸 BFS 계산 */
export function getReachableHexes(
  state: BattleState,
  heroClass: HeroClassId,
  movePoints: number,
  jump = false,
): Array<{ q: number; r: number }> {
  const hero = state.heroes.find((h) => h.heroClass === heroClass);
  if (!hero || hero.exhausted) return [];
  if (hero.conditions.includes('immobilize') || movePoints <= 0) {
    return [{ q: hero.q, r: hero.r }];
  }

  const visited = new Map<string, number>();
  const queue: Array<{ q: number; r: number; dist: number }> = [{ q: hero.q, r: hero.r, dist: 0 }];
  visited.set(`${hero.q},${hero.r}`, 0);
  const stoppable: Array<{ q: number; r: number }> = [];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.dist >= movePoints) continue;

    for (const [dq, dr] of HEX_DIRS) {
      const nq = cur.q + dq;
      const nr = cur.r + dr;
      const tile = getTile(state.tiles, nq, nr);
      if (!tile) continue;
      if (tile.terrain === 'wall') continue;
      // 미공개 방은 문이 열려 있지 않으면 통과 불가 (문 자체는 roomId=1에 속해 진입 가능)
      if (!state.revealedRooms.includes(tile.roomId) && tile.terrain !== 'door') continue;

      if (!jump) {
        if (tile.terrain === 'obstacle') continue;
        if (tile.terrain === 'objective' && (tile.objectiveHp ?? 0) > 0) continue;
        if (state.monsters.some((m) => m.hp > 0 && m.q === nq && m.r === nr)) continue;
      }

      const key = `${nq},${nr}`;
      const nextDist = cur.dist + 1;
      if (!visited.has(key) || visited.get(key)! > nextDist) {
        visited.set(key, nextDist);
        // 닫힌 문은 밟아서 여는 것까진 이동 가능, 더 통과는 열린 후 가능
        if (!(tile.terrain === 'door' && !tile.doorOpen && !jump)) {
          queue.push({ q: nq, r: nr, dist: nextDist });
        }
      }
    }
  }

  for (const [key] of visited.entries()) {
    const [qs, rs] = key.split(',').map(Number);
    const tile = getTile(state.tiles, qs, rs);
    if (!tile) continue;
    if (tile.terrain === 'obstacle') continue;
    if (tile.terrain === 'objective' && (tile.objectiveHp ?? 0) > 0) continue;
    const occ = isOccupied(state, qs, rs);
    if (occ === 'monster' || occ === 'objective') continue;
    if (occ === 'hero' && !(qs === hero.q && rs === hero.r)) continue;
    stoppable.push({ q: qs, r: rs });
  }

  return stoppable;
}

/** 영웅 이동 실행 (문 열기 · 함정 · 위험지형 · 보물상자 자동 처리) */
export function executeHeroMove(
  state: BattleState,
  heroClass: HeroClassId,
  targetQ: number,
  targetR: number,
  jump = false,
): BattleState {
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === heroClass);
  if (!hero) return state;

  hero.q = targetQ;
  hero.r = targetR;
  const tile = getTile(next.tiles, targetQ, targetR);
  if (!tile) return next;

  // 문 열기 (시나리오 2+)
  if (tile.terrain === 'door' && !tile.doorOpen) {
    tile.doorOpen = true;
    if (!next.revealedRooms.includes(2)) {
      next.revealedRooms.push(2);
      addLog(next, `${hero.nameKo}이(가) 문을 열었습니다! 새 방과 적들이 모습을 드러냅니다!`);
      addPopup(next, targetQ, targetR, '방 공개!', 'info');

      // 방 2의 몬스터 종류 중 이번 라운드 카드가 없는 종류 즉시 드로우 & 턴 큐 합류
      const newlyRevealedTypes = Array.from(
        new Set(next.monsters.filter((m) => m.roomId === 2 && m.hp > 0).map((m) => m.monsterType)),
      );
      for (const mType of newlyRevealedTypes) {
        if (!next.monsterRoundCards[mType]) {
          const mCard = drawMonsterAbilityCard(next, mType);
          if (mCard) {
            next.monsterRoundCards[mType] = mCard;
            next.turnQueue.push({
              kind: 'monster_group',
              id: mType,
              label: MONSTERS[mType].nameKo,
              initiative: mCard.initiative,
              done: false,
            });
          }
        }
      }
      // 아직 끝나지 않은 턴들을 주도권 순으로 재정렬
      const doneTurns = next.turnQueue.slice(0, next.currentTurnIndex + 1);
      const upcomingTurns = next.turnQueue
        .slice(next.currentTurnIndex + 1)
        .sort((a, b) => a.initiative - b.initiative);
      next.turnQueue = [...doneTurns, ...upcomingTurns];
    }
  }

  // 함정 밟기
  if (tile.terrain === 'trap' && !jump) {
    const dmg = tile.trapDamage ?? 3;
    hero.hp = Math.max(0, hero.hp - dmg);
    tile.terrain = 'floor';
    addLog(next, `${hero.nameKo}이(가) 함정을 밟아 피해 ${dmg}을(를) 입었습니다! (함정 해제)`);
    addPopup(next, targetQ, targetR, `-${dmg} (함정)`, 'damage');
  }

  // 위험 지형 밟기
  if (tile.terrain === 'hazard' && !jump) {
    hero.hp = Math.max(0, hero.hp - 2);
    addLog(next, `${hero.nameKo}이(가) 뜨거운 석탄 위를 지나 피해 2를 입었습니다.`);
    addPopup(next, targetQ, targetR, `-2 (화염)`, 'damage');
  }

  // 보물 상자 즉시 획득
  if (tile.hasTreasure && !tile.treasureClaimed) {
    tile.treasureClaimed = true;
    const bonusGold = tile.treasureGold ?? 25;
    hero.gold += bonusGold;
    addLog(next, `${hero.nameKo}이(가) 보물 상자를 열어 ${bonusGold} 골드를 획득했습니다!`);
    addPopup(next, targetQ, targetR, `+${bonusGold}G 보물!`, 'loot');
  }

  checkHeroExhaustion(next, hero);
  return checkScenarioOutcome(next);
}

/** 사거리 내 공격 가능한 타겟 목록(몬스터 + 파괴 가능 목표물) 반환 */
export function getAttackTargets(
  state: BattleState,
  heroClass: HeroClassId,
  range: number,
): Array<{ kind: 'monster' | 'objective'; id: string; q: number; r: number; label: string }> {
  const hero = state.heroes.find((h) => h.heroClass === heroClass);
  if (!hero || hero.conditions.includes('disarm')) return [];
  const effRange = Math.max(1, range);

  const targets: Array<{ kind: 'monster' | 'objective'; id: string; q: number; r: number; label: string }> = [];

  for (const m of state.monsters) {
    if (m.hp <= 0 || !state.revealedRooms.includes(m.roomId)) continue;
    if (hexDistance(hero, m) <= effRange) {
      targets.push({ kind: 'monster', id: m.uid, q: m.q, r: m.r, label: m.nameKo });
    }
  }

  for (const t of state.tiles) {
    if (t.terrain === 'objective' && (t.objectiveHp ?? 0) > 0 && state.revealedRooms.includes(t.roomId)) {
      if (hexDistance(hero, t) <= effRange) {
        targets.push({
          kind: 'objective',
          id: `obj-${t.q}-${t.r}`,
          q: t.q,
          r: t.r,
          label: t.objectiveLabel ?? '의식의 돌',
        });
      }
    }
  }

  return targets;
}

/** 영웅 공격 실행 (보정 카드 + 이득/불리 + 중독/방어 + 상태이상 + 밀치기/당기기) */
export function executeHeroAttack(
  state: BattleState,
  heroClass: HeroClassId,
  targetId: string,
  action: CardHalfAction,
  options?: { itemAdvantage?: boolean; itemPowerPlus?: number; itemPoison?: boolean; itemStun?: boolean },
): BattleState {
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === heroClass);
  if (!hero) return state;

  const scenario = getScenarioById(next.scenarioId);
  const baseAtk = (action.attack ?? 2) + (hero.consumedElementBonus.attack ?? 0) + (options?.itemPowerPlus ?? 0);
  const effRange = action.range ?? 1;

  // 대상 찾기 (몬스터 또는 목표물)
  const monster = next.monsters.find((m) => m.uid === targetId);
  const objTile = targetId.startsWith('obj-')
    ? next.tiles.find((t) => `obj-${t.q}-${t.r}` === targetId)
    : undefined;

  if (!monster && !objTile) return next;
  const targetCoord = monster ?? objTile!;
  const dist = hexDistance(hero, targetCoord);

  // 이득/불리 판정
  let advCount = 0;
  let disadvCount = 0;
  if (hero.conditions.includes('strengthen') || options?.itemAdvantage) advCount += 1;
  if (scenario.rules.allowConditionsAndDisadvantage) {
    if (hero.conditions.includes('muddle')) disadvCount += 1;
    if (effRange >= 2 && dist === 1) disadvCount += 1; // 원거리 인접 불리!
  }
  const modMode: 'normal' | 'advantage' | 'disadvantage' =
    advCount > 0 && disadvCount === 0
      ? 'advantage'
      : disadvCount > 0 && advCount === 0
        ? 'disadvantage'
        : 'normal';

  const modCard = drawModifierResult(next, 'player', hero.nameKo, modMode);

  if (monster) {
    const poisonedBonus = monster.conditions.includes('poison') ? 1 : 0;
    const totalShield = monster.baseShield + monster.roundShield;
    const rawDamage =
      modCard.multiplier === 0
        ? 0
        : (baseAtk + poisonedBonus + modCard.value) * (modCard.multiplier ?? 1);
    const finalDamage = Math.max(0, rawDamage - totalShield);

    monster.hp = Math.max(0, monster.hp - finalDamage);
    const popupTone =
      modCard.multiplier === 2 ? 'crit' : modCard.multiplier === 0 ? 'miss' : 'damage';
    addPopup(
      next,
      monster.q,
      monster.r,
      finalDamage > 0 ? `-${finalDamage}` : '0 (막힘)',
      popupTone,
      modCard.label,
      modCard.imagePath,
    );
    addLog(
      next,
      `${hero.nameKo} → ${monster.nameKo} 공격 (기본 ${baseAtk}, 보정 ${modCard.label}${modMode !== 'normal' ? (modMode === 'advantage' ? ' [이득]' : ' [불리]') : ''}): 피해 ${finalDamage}!`,
    );

    // 상태 이상 부여
    if (scenario.rules.allowConditionsAndDisadvantage && modCard.multiplier !== 0 && monster.hp > 0) {
      const condsToAdd = [...(action.conditions ?? [])];
      if (hero.consumedElementBonus.condition) condsToAdd.push(hero.consumedElementBonus.condition);
      if (options?.itemPoison) condsToAdd.push('poison');
      if (options?.itemStun) condsToAdd.push('stun');
      for (const c of condsToAdd) {
        if (!monster.conditions.includes(c)) monster.conditions.push(c);
      }
    }

    // 밀치기 / 끌어당기기 (살아있을 때)
    if (monster.hp > 0 && (action.push || action.pull)) {
      const steps = action.push ?? action.pull ?? 0;
      const isPush = Boolean(action.push);
      for (let s = 0; s < steps; s++) {
        const curDist = hexDistance(hero, monster);
        const candidates = HEX_DIRS.map(([dq, dr]) => ({ q: monster.q + dq, r: monster.r + dr }))
          .filter((p) => {
            const tile = getTile(next.tiles, p.q, p.r);
            if (!tile || tile.terrain === 'wall' || tile.terrain === 'obstacle' || tile.terrain === 'objective') return false;
            if (!next.revealedRooms.includes(tile.roomId)) return false;
            if (isOccupied(next, p.q, p.r)) return false;
            const d = hexDistance(hero, p);
            return isPush ? d > curDist : d < curDist;
          });
        if (candidates.length === 0) break;
        monster.q = candidates[0].q;
        monster.r = candidates[0].r;
        const landed = getTile(next.tiles, monster.q, monster.r);
        if (landed?.terrain === 'trap') {
          const tdmg = landed.trapDamage ?? 3;
          monster.hp = Math.max(0, monster.hp - tdmg);
          landed.terrain = 'floor';
          addLog(next, `${monster.nameKo}이(가) 함정으로 밀려나 피해 ${tdmg}을(를) 입었습니다!`);
          addPopup(next, monster.q, monster.r, `-${tdmg} (함정!)`, 'crit');
          if (monster.hp <= 0) break;
        }
      }
    }

    if (monster.hp <= 0) {
      addLog(next, `${monster.nameKo} 처치 완료!`);
      if (scenario.rules.allowLootAndShop) {
        const tile = getTile(next.tiles, monster.q, monster.r);
        if (tile) tile.hasCoin = true;
      }
    }
  } else if (objTile) {
    const rawDamage =
      modCard.multiplier === 0 ? 0 : (baseAtk + modCard.value) * (modCard.multiplier ?? 1);
    const finalDamage = Math.max(0, rawDamage);
    objTile.objectiveHp = Math.max(0, (objTile.objectiveHp ?? 0) - finalDamage);
    addPopup(next, objTile.q, objTile.r, `-${finalDamage}`, 'damage', modCard.label, modCard.imagePath);
    addLog(
      next,
      `${hero.nameKo}이(가) ${objTile.objectiveLabel ?? '의식의 돌'}을(를) 공격! (보정 ${modCard.label}) → 남은 HP ${objTile.objectiveHp}`,
    );
    if (objTile.objectiveHp <= 0) {
      addLog(next, `${objTile.objectiveLabel ?? '의식의 돌'}을(를) 완전히 파괴했습니다!`);
    }
  }

  return checkScenarioOutcome(next);
}

/** 치유 실행 (자신 또는 사거리 내 동료) */
export function executeHeroHeal(
  state: BattleState,
  healerClass: HeroClassId,
  targetClass: HeroClassId,
  amount: number,
  strengthenAlly = false,
): BattleState {
  const next = cloneBattleState(state);
  const healer = next.heroes.find((h) => h.heroClass === healerClass);
  const target = next.heroes.find((h) => h.heroClass === targetClass);
  if (!healer || !target) return state;

  if (target.conditions.includes('poison')) {
    target.conditions = target.conditions.filter((c) => c !== 'poison');
    addLog(next, `${healer.nameKo}의 치유로 ${target.nameKo}의 중독이 해독되었습니다.`);
    addPopup(next, target.q, target.r, '해독!', 'heal');
  } else {
    const prevHp = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + amount);
    target.conditions = target.conditions.filter((c) => c !== 'wound');
    addLog(next, `${healer.nameKo} → ${target.nameKo} 치유 +${target.hp - prevHp} (HP ${target.hp}/${target.maxHp})`);
    addPopup(next, target.q, target.r, `+${target.hp - prevHp}`, 'heal');
  }

  if (strengthenAlly && !target.conditions.includes('strengthen')) {
    target.conditions.push('strengthen');
  }
  return next;
}

/** 주변 루팅 및 인접 장애물 파괴 즉시 실행 */
export function executeImmediateUtility(
  state: BattleState,
  heroClass: HeroClassId,
  action: CardHalfAction,
): BattleState {
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === heroClass);
  if (!hero) return state;
  const scenario = getScenarioById(next.scenarioId);

  if (action.shield) {
    hero.shield += action.shield;
    addLog(next, `${hero.nameKo} 이번 라운드 방어 +${action.shield}`);
  }
  if (action.retaliate) {
    hero.retaliate += action.retaliate;
    addLog(next, `${hero.nameKo} 이번 라운드 반격 +${action.retaliate}`);
  }
  if (action.loot && scenario.rules.allowLootAndShop) {
    let picked = 0;
    for (const tile of next.tiles) {
      if (hexDistance(hero, tile) <= action.loot) {
        if (tile.hasCoin) {
          tile.hasCoin = false;
          hero.gold += 2;
          picked += 2;
        }
        if (tile.hasTreasure && !tile.treasureClaimed) {
          tile.treasureClaimed = true;
          const g = tile.treasureGold ?? 25;
          hero.gold += g;
          picked += g;
        }
      }
    }
    if (picked > 0) {
      addLog(next, `${hero.nameKo} 주변 루팅으로 ${picked} 골드 획득!`);
      addPopup(next, hero.q, hero.r, `+${picked}G`, 'loot');
    }
  }
  if (action.destroyObstacle) {
    const obs = next.tiles.find(
      (t) => t.terrain === 'obstacle' && hexDistance(hero, t) <= 1,
    );
    if (obs) {
      obs.terrain = 'floor';
      addLog(next, `${hero.nameKo}이(가) 인접한 장애물을 폭파해 길을 열었습니다!`);
      addPopup(next, obs.q, obs.r, '장애물 파괴!', 'crit');
    }
  }
  if (action.xp) {
    hero.xp += action.xp;
  }
  if (action.infuse && scenario.rules.allowElements) {
    if (!next.pendingElements.includes(action.infuse)) {
      next.pendingElements.push(action.infuse);
    }
  }
  return next;
}

/** 원소 소모 적용 */
export function consumeElementForHero(
  state: BattleState,
  heroClass: HeroClassId,
  element: ElementType,
  bonusMove = 0,
  bonusAttack = 0,
  bonusCond?: ConditionType,
): BattleState {
  if (state.elements[element] === 'inert') return state;
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === heroClass);
  if (!hero) return state;

  next.elements[element] = 'inert';
  hero.consumedElementBonus = {
    move: hero.consumedElementBonus.move + bonusMove,
    attack: hero.consumedElementBonus.attack + bonusAttack,
    condition: bonusCond,
  };
  addLog(next, `${hero.nameKo}이(가) 원소를 소모해 행동을 강화했습니다!`);
  return next;
}

/** 상점 장착 아이템 사용 */
export function useEquippedItem(
  state: BattleState,
  heroClass: HeroClassId,
  itemId: string,
): { state: BattleState; effectType?: 'advantage' | 'move_plus2' | 'jump' | 'power_plus1' | 'poison' | 'stun' | 'heal3' | 'recover1' } {
  const item = getItemById(itemId);
  if (!item || item.usage === 'passive') return { state };
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === heroClass);
  if (!hero || hero.usedItems.includes(itemId)) return { state };

  hero.usedItems.push(itemId);
  addLog(next, `${hero.nameKo} 장비 [${item.nameKo}] 발동!`);

  if (item.id === 'item_011') {
    const prev = hero.hp;
    hero.hp = Math.min(hero.maxHp, hero.hp + 3);
    addPopup(next, hero.q, hero.r, `+${hero.hp - prev}`, 'heal');
    return { state: next, effectType: 'heal3' };
  }
  if (item.id === 'item_012' && hero.discard.length > 0) {
    const recovered = hero.discard.pop()!;
    hero.hand.push(recovered);
    addPopup(next, hero.q, hero.r, '카드 +1 회수', 'info');
    return { state: next, effectType: 'recover1' };
  }
  if (item.id === 'item_001') return { state: next, effectType: 'advantage' };
  if (item.id === 'item_005') return { state: next, effectType: 'move_plus2' };
  if (item.id === 'item_006') return { state: next, effectType: 'jump' };
  if (item.id === 'item_013') return { state: next, effectType: 'power_plus1' };
  if (item.id === 'item_009') return { state: next, effectType: 'poison' };
  if (item.id === 'item_008') return { state: next, effectType: 'stun' };

  return { state: next };
}

/** 영웅 턴 완료 (카드 버림/소실 처리, 서 있는 칸 금화 루팅, 부상 피해 등) */
export function finishHeroTurn(state: BattleState, heroClass: HeroClassId): BattleState {
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === heroClass);
  if (!hero) return state;
  const scenario = getScenarioById(next.scenarioId);

  if (hero.longResting) {
    if (hero.discard.length > 0) {
      // 가장 덜 필요한 첫 버린 카드 1장 소실 처리
      const lostId = hero.discard.shift()!;
      hero.lost.push(lostId);
      hero.hand.push(...hero.discard);
      hero.discard = [];
    }
    const prev = hero.hp;
    hero.hp = Math.min(hero.maxHp, hero.hp + 2);
    hero.conditions = hero.conditions.filter((c) => c !== 'wound');
    // 소모('spent') 장비 회복
    hero.usedItems = hero.usedItems.filter((id) => getItemById(id)?.usage === 'consumed');
    addLog(next, `${hero.nameKo} 긴 휴식 완료: 카드 회수(1장 소실), HP +${hero.hp - prev}, 장비 회복!`);
    addPopup(next, hero.q, hero.r, `긴 휴식 +${hero.hp - prev}`, 'heal');
  } else if (hero.selectedCards) {
    for (const cid of hero.selectedCards) {
      hero.hand = hero.hand.filter((x) => x !== cid);
      const card = getCardById(cid);
      const usedTopLost = hero.activeTopDone && card?.top.loss && cid === hero.selectedCards[0];
      const usedBottomLost = hero.activeBottomDone && card?.bottom.loss && cid === hero.selectedCards[1];
      if (usedTopLost || usedBottomLost) {
        hero.lost.push(cid);
      } else {
        hero.discard.push(cid);
      }
    }
    // 턴 종료 시 서 있는 칸 금화 자동 루팅 (시나리오 2+)
    if (scenario.rules.allowLootAndShop) {
      const tile = getTile(next.tiles, hero.q, hero.r);
      if (tile?.hasCoin) {
        tile.hasCoin = false;
        hero.gold += 2;
        addLog(next, `${hero.nameKo}이(가) 금화(2골드)를 주웠습니다.`);
        addPopup(next, hero.q, hero.r, '+2G', 'loot');
      }
    }
  }

  // 라운드 종료성 상태이상(기절/무장해제/이동불가/혼란/강화) 해제
  hero.conditions = hero.conditions.filter((c) => c === 'poison' || c === 'wound');
  hero.selectedCards = null;
  hero.longResting = false;
  hero.activeTopDone = false;
  hero.activeBottomDone = false;

  if (next.turnQueue[next.currentTurnIndex]) {
    next.turnQueue[next.currentTurnIndex].done = true;
  }
  next.currentTurnIndex += 1;

  return autoAdvanceIfMonsterTurn(checkScenarioOutcome(next));
}

/** 짧은 휴식 실행 (버린 카드 중 무작위 1장 소실 후 나머지 손패 복귀) */
export function performShortRest(state: BattleState, heroClass: HeroClassId): BattleState {
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === heroClass);
  if (!hero || hero.discard.length < 2) return state;

  const rng = createRng(next.seed + next.round * 17 + hero.discard.length);
  const idx = Math.floor(rng() * hero.discard.length);
  const [lostId] = hero.discard.splice(idx, 1);
  hero.lost.push(lostId);
  hero.hand.push(...hero.discard);
  hero.discard = [];
  addLog(next, `${hero.nameKo} 짧은 휴식: [${getCardById(lostId)?.nameKo ?? lostId}] 소실 후 나머지 카드 회수!`);
  return next;
}

/** 영웅 탈진 검사 */
function checkHeroExhaustion(state: BattleState, hero: HeroActor): void {
  if (hero.hp <= 0) {
    // 원작 룰: 손패 1장 또는 버린 카드 2장을 소실하면 피해 0으로 생존 가능
    if (hero.hand.length >= 1) {
      const sac = hero.hand.pop()!;
      hero.lost.push(sac);
      hero.hp = 1;
      addLog(state, `${hero.nameKo}이(가) 카드 1장(${getCardById(sac)?.nameKo})을 소실해 치명타를 버텼습니다! (HP 1)`);
      addPopup(state, hero.q, hero.r, '카드 소실 버팀!', 'info');
      return;
    }
    if (hero.discard.length >= 2) {
      const s1 = hero.discard.pop()!;
      const s2 = hero.discard.pop()!;
      hero.lost.push(s1, s2);
      hero.hp = 1;
      addLog(state, `${hero.nameKo}이(가) 버린 카드 2장을 소실해 치명타를 버텼습니다! (HP 1)`);
      addPopup(state, hero.q, hero.r, '카드2 소실 버팀!', 'info');
      return;
    }
    hero.exhausted = true;
    addLog(state, `${hero.nameKo}이(가) 체력 고갈로 탈진했습니다!`);
  }
}

/** 몬스터 그룹 AI 자동 실행 & 다음 영웅 턴까지 자동 진행 */
export function autoAdvanceIfMonsterTurn(state: BattleState): BattleState {
  let next = state;

  while (
    next.phase === 'turn_execution' &&
    next.currentTurnIndex < next.turnQueue.length
  ) {
    const cur = next.turnQueue[next.currentTurnIndex];
    if (cur.kind === 'hero') {
      const hero = next.heroes.find((h) => h.heroClass === cur.id);
      if (!hero || hero.exhausted) {
        cur.done = true;
        next.currentTurnIndex += 1;
        continue;
      }
      // 영웅 턴 시작 시 부상 피해 1
      if (hero.conditions.includes('wound')) {
        hero.hp = Math.max(0, hero.hp - 1);
        addLog(next, `${hero.nameKo} 부상 피해 -1`);
        addPopup(next, hero.q, hero.r, '-1 (부상)', 'damage');
        checkHeroExhaustion(next, hero);
        if (hero.exhausted) {
          cur.done = true;
          next.currentTurnIndex += 1;
          next = checkScenarioOutcome(next);
          continue;
        }
      }
      break; // 영웅 입력 대기
    }

    // 몬스터 그룹 AI 턴 실행
    next = executeMonsterGroupTurn(next, cur.id as MonsterTypeId);
    next.turnQueue[next.currentTurnIndex].done = true;
    next.currentTurnIndex += 1;
    next = checkScenarioOutcome(next);
    if (next.phase !== 'turn_execution') return next;
  }

  if (next.phase === 'turn_execution' && next.currentTurnIndex >= next.turnQueue.length) {
    next = finishRound(next);
  }
  return next;
}

/** 몬스터 AI 한 칸씩 접근 경로 찾기 */
function stepMonsterToward(
  state: BattleState,
  monster: MonsterInstance,
  target: HeroActor,
  steps: number,
  desiredRange: number,
): void {
  for (let i = 0; i < steps; i++) {
    const curDist = hexDistance(monster, target);
    if (curDist <= Math.max(1, desiredRange)) break;

    const candidates = HEX_DIRS.map(([dq, dr]) => ({ q: monster.q + dq, r: monster.r + dr }))
      .filter((p) => {
        const tile = getTile(state.tiles, p.q, p.r);
        if (!tile || tile.terrain === 'wall' || tile.terrain === 'obstacle' || tile.terrain === 'objective') return false;
        if (!state.revealedRooms.includes(tile.roomId)) return false;
        if (tile.terrain === 'door' && !tile.doorOpen) return false;
        if (tile.terrain === 'trap' || tile.terrain === 'hazard') return false; // 함정/위험지형 우회
        if (isOccupied(state, p.q, p.r)) return false;
        return true;
      });

    if (candidates.length === 0) break;
    candidates.sort((a, b) => hexDistance(a, target) - hexDistance(b, target));
    if (hexDistance(candidates[0], target) >= curDist) break;
    monster.q = candidates[0].q;
    monster.r = candidates[0].r;
  }
}

/** 단일 몬스터 종류 그룹 AI 턴 실행 */
function executeMonsterGroupTurn(state: BattleState, mType: MonsterTypeId): BattleState {
  const next = cloneBattleState(state);
  const mCard = next.monsterRoundCards[mType];
  if (!mCard) return next;
  const scenario = getScenarioById(next.scenarioId);

  const units = next.monsters
    .filter((m) => m.hp > 0 && m.monsterType === mType && next.revealedRooms.includes(m.roomId))
    .sort((a, b) => (a.elite === b.elite ? 0 : a.elite ? -1 : 1));

  if (mCard.infuse && scenario.rules.allowElements && !next.pendingElements.includes(mCard.infuse)) {
    next.pendingElements.push(mCard.infuse);
  }

  for (const m of units) {
    // 부상 피해 1
    if (m.conditions.includes('wound')) {
      m.hp = Math.max(0, m.hp - 1);
      addPopup(next, m.q, m.r, '-1 (부상)', 'damage');
      if (m.hp <= 0) {
        addLog(next, `${m.nameKo}이(가) 부상으로 쓰러졌습니다!`);
        continue;
      }
    }

    if (m.conditions.includes('stun')) {
      addLog(next, `${m.nameKo} 기절 상태로 행동 불가!`);
      m.conditions = m.conditions.filter((c) => c === 'poison' || c === 'wound');
      continue;
    }

    // 방어력 / 자가 치유
    if (mCard.shieldBonus) m.roundShield += mCard.shieldBonus;
    if (mCard.healAmount) {
      const prev = m.hp;
      m.hp = Math.min(m.maxHp, m.hp + mCard.healAmount);
      m.conditions = m.conditions.filter((c) => c !== 'wound');
      addPopup(next, m.q, m.r, `+${m.hp - prev}`, 'heal');
    }

    // 보스 특수 행동 1: 광신도 소환
    if (mCard.special === 'boss_summon_zealot') {
      const freeAdj = HEX_DIRS.map(([dq, dr]) => ({ q: m.q + dq, r: m.r + dr })).find((p) => {
        const t = getTile(next.tiles, p.q, p.r);
        return t && t.terrain === 'floor' && next.revealedRooms.includes(t.roomId) && !isOccupied(next, p.q, p.r);
      });
      if (freeAdj) {
        const zDef = MONSTERS.zealot;
        next.monsters.push({
          uid: `m-sum-${Date.now()}-${next.monsters.length}`,
          monsterType: 'zealot',
          nameKo: '소환된 광신도',
          elite: false,
          hp: zDef.normal.maxHp,
          maxHp: zDef.normal.maxHp,
          baseMove: zDef.normal.move,
          baseAttack: zDef.normal.attack,
          baseRange: zDef.normal.range,
          baseShield: 0,
          roundShield: 0,
          q: freeAdj.q,
          r: freeAdj.r,
          roomId: m.roomId,
          conditions: [],
          actedThisRound: true,
        });
        addLog(next, `보스 [피의 종양] 특수 행동: 광신도 1기를 소환했습니다!`);
        addPopup(next, freeAdj.q, freeAdj.r, '소환!', 'info');
      }
    }

    const aliveHeroes = next.heroes.filter((h) => !h.exhausted);
    if (aliveHeroes.length === 0) break;
    aliveHeroes.sort((a, b) => hexDistance(m, a) - hexDistance(m, b));
    const focus = aliveHeroes[0];

    const effRange = mCard.rangeOverride ?? Math.max(1, m.baseRange);
    // 이동
    if (mCard.canMove && !m.conditions.includes('immobilize')) {
      const moveAmt = Math.max(0, m.baseMove + mCard.moveMod);
      stepMonsterToward(next, m, focus, moveAmt, effRange);
    }

    // 공격
    if (mCard.canAttack && !m.conditions.includes('disarm')) {
      const maxTargets = mCard.targetCount ?? 1;
      const targets = aliveHeroes
        .filter((h) => hexDistance(m, h) <= effRange)
        .slice(0, maxTargets);

      for (const tHero of targets) {
        const atk = Math.max(0, m.baseAttack + mCard.attackMod);
        const modMode: 'normal' | 'disadvantage' =
          m.conditions.includes('muddle') || (effRange >= 2 && hexDistance(m, tHero) === 1)
            ? 'disadvantage'
            : 'normal';
        const mod = drawModifierResult(next, 'monster', m.nameKo, modMode);
        // 철 투구 보유 시 적 ×2를 +0으로 무효화
        const hasIronHelmet = tHero.equippedItems.includes('item_002');
        const effectiveMult = mod.multiplier === 2 && hasIronHelmet ? 1 : mod.multiplier;
        const poisonPlus = tHero.conditions.includes('poison') ? 1 : 0;
        const raw = effectiveMult === 0 ? 0 : (atk + poisonPlus + mod.value) * (effectiveMult ?? 1);
        const dmg = Math.max(0, raw - tHero.shield);

        tHero.hp = Math.max(0, tHero.hp - dmg);
        addLog(
          next,
          `${m.nameKo} → ${tHero.nameKo} 공격 (기본 ${atk}, 보정 ${mod.label}): 피해 ${dmg}`,
        );
        addPopup(
          next,
          tHero.q,
          tHero.r,
          dmg > 0 ? `-${dmg}` : '0',
          mod.multiplier === 2 ? 'crit' : mod.multiplier === 0 ? 'miss' : 'damage',
          mod.label,
          mod.imagePath,
        );

        if (mCard.special === 'boss_leech_all' && dmg > 0) {
          m.hp = Math.min(m.maxHp, m.hp + Math.ceil(dmg / 2));
        }
        if (scenario.rules.allowConditionsAndDisadvantage && mod.multiplier !== 0 && mCard.conditions) {
          for (const c of mCard.conditions) {
            if (!tHero.conditions.includes(c)) tHero.conditions.push(c);
          }
        }
        // 반격 처리
        if (tHero.retaliate > 0 && hexDistance(m, tHero) <= 1 && !tHero.exhausted) {
          m.hp = Math.max(0, m.hp - tHero.retaliate);
          addLog(next, `${tHero.nameKo}의 반격으로 ${m.nameKo}에게 피해 ${tHero.retaliate}!`);
        }
        checkHeroExhaustion(next, tHero);
      }
    }

    m.conditions = m.conditions.filter((c) => c === 'poison' || c === 'wound');
  }

  return next;
}

/** 라운드 종료: 원소 전이 · 셔플 · 몬스터 방어 초기화 · 다음 라운드 준비 */
export function finishRound(state: BattleState): BattleState {
  const next = cloneBattleState(state);

  // 원소 전이
  const elKeys: ElementType[] = ['fire', 'ice', 'air', 'earth', 'light', 'dark'];
  for (const el of elKeys) {
    if (next.elements[el] === 'strong') next.elements[el] = 'waning';
    else if (next.elements[el] === 'waning') next.elements[el] = 'inert';
  }
  for (const pel of next.pendingElements) {
    next.elements[pel] = 'strong';
  }
  next.pendingElements = [];

  // 몬스터 라운드 방어력 초기화
  for (const m of next.monsters) m.roundShield = 0;

  // 보정 덱 셔플 체크
  const rng = createRng(next.seed + next.round * 101);
  if (next.playerModDiscard.some((c) => c.shuffle)) {
    next.playerModDeck = shuffleWithRng([...next.playerModDeck, ...next.playerModDiscard], rng);
    next.playerModDiscard = [];
  }
  if (next.monsterModDiscard.some((c) => c.shuffle)) {
    next.monsterModDeck = shuffleWithRng([...next.monsterModDeck, ...next.monsterModDiscard], rng);
    next.monsterModDiscard = [];
  }

  // 몬스터 능력 덱 셔플 체크
  for (const [mType, mCard] of Object.entries(next.monsterRoundCards)) {
    if (mCard?.shuffle) {
      const def = MONSTERS[mType as MonsterTypeId];
      const scenario = getScenarioById(next.scenarioId);
      const useFull = scenario.id >= 4 || def.basicDeck.length === 0;
      const pool = useFull && def.fullDeck.length > 0 ? def.fullDeck : def.basicDeck;
      next.monsterDecks[mType as MonsterTypeId] = shuffleWithRng(
        pool.map((c) => c.id),
        rng,
      );
    }
  }

  // 카드 2장 미만인 영웅 확인 (버린 카드 2장 이상이면 짧은 휴식 안내, 아니면 탈진)
  for (const h of next.heroes) {
    if (h.exhausted) continue;
    if (h.hand.length < 2 && h.discard.length < 2) {
      h.exhausted = true;
      addLog(next, `${h.nameKo}의 카드가 바닥나 탈진했습니다!`);
    }
  }

  next.round += 1;
  next.turnQueue = [];
  next.currentTurnIndex = 0;
  next.phase = 'card_select';
  addLog(next, `--- 라운드 ${next.round} 카드 선택 ---`);
  return checkScenarioOutcome(next);
}

/** 시나리오 승리 / 패배 조건 판정 */
export function checkScenarioOutcome(state: BattleState): BattleState {
  if (state.phase === 'victory' || state.phase === 'defeat') return state;

  if (state.heroes.every((h) => h.exhausted)) {
    const lost = cloneBattleState(state);
    lost.phase = 'defeat';
    addLog(lost, '모든 영웅이 탈진하여 시나리오에 실패했습니다.');
    return lost;
  }

  const scenario = getScenarioById(state.scenarioId);
  let won = false;

  if (scenario.id === 4) {
    // 의식의 돌 4개 모두 파괴 시 즉시 승리
    const objectivesLeft = state.tiles.filter(
      (t) => t.terrain === 'objective' && (t.objectiveHp ?? 0) > 0,
    ).length;
    won = objectivesLeft === 0;
  } else if (scenario.id === 5) {
    // 보스 피의 종양 처치 시 승리
    const boss = state.monsters.find((m) => m.isBoss);
    won = Boolean(boss && boss.hp <= 0);
  } else {
    // 모든 몬스터 처치 시 승리
    won = state.monsters.every((m) => m.hp <= 0);
  }

  if (won) {
    const winState = cloneBattleState(state);
    winState.phase = 'victory';
    addLog(winState, `${scenario.titleKo} 완벽 승리! 보상: +${scenario.rewardGold} 골드, +${scenario.rewardXp} XP`);
    return winState;
  }

  return state;
}

/** 캠페인 보상 정산 및 다음 시나리오 해금 */
export function applyVictoryToCampaign(
  campaign: CampaignProgress,
  battle: BattleState,
): CampaignProgress {
  const next: CampaignProgress = JSON.parse(JSON.stringify(campaign)) as CampaignProgress;
  const scenario = getScenarioById(battle.scenarioId);

  if (!next.completedScenarios.includes(battle.scenarioId)) {
    next.completedScenarios.push(battle.scenarioId);
  }
  if (battle.scenarioId < 5 && next.unlockedScenario <= battle.scenarioId) {
    next.unlockedScenario = (battle.scenarioId + 1) as 1 | 2 | 3 | 4 | 5;
  }

  for (const h of battle.heroes) {
    next.heroGold[h.heroClass] = (next.heroGold[h.heroClass] ?? 0) + h.gold + scenario.rewardGold;
    next.heroXp[h.heroClass] = (next.heroXp[h.heroClass] ?? 0) + h.xp + scenario.rewardXp;
  }

  return next;
}
