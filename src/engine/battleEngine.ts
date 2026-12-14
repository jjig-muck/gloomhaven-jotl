import { getCardById, getHeroDeckForRuleTier, HERO_CLASSES } from '../data/heroes';
import { BATTLE_GOALS, HERO_PERKS, getItemById } from '../data/itemsAndGoals';
import { createBaseModifierDeck, MONSTERS } from '../data/monsters';
import { getScenarioById } from '../data/scenarios';
import type {
  AttackModifierCard,
  BattleLogEntry,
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

let uidSeq = 1;
function nextUid(prefix: string): string {
  uidSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidSeq}`;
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
      id: nextUid('pop'),
      q,
      r,
      text,
      tone,
      modLabel,
      modImage,
    },
  ];
}

export function addBattleLog(
  state: BattleState,
  message: string,
  tone: BattleLogEntry['tone'] = 'info',
): void {
  const entry: BattleLogEntry = {
    id: nextUid('log'),
    round: state.round,
    message,
    tone,
  };
  state.logs = [entry, ...state.logs].slice(0, 140);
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
    heroChecks: { rg: 0, ha: 0, de: 0, vw: 0 },
    heroPerks: { rg: [], ha: [], de: [], vw: [] },
    heroOwnedItems: { rg: [], ha: [], de: [], vw: [] },
    heroEquippedItems: { rg: [], ha: [], de: [], vw: [] },
    records: { wins: 0, losses: 0, history: [] },
  };
}

/** 특전(Perk)이 반영된 영웅별 20+장 공격 보정 덱 생성 */
export function buildHeroModifierDeck(
  heroClass: HeroClassId,
  unlockedPerkIds: ReadonlyArray<string>,
  rng: () => number,
): AttackModifierCard[] {
  const deck = createBaseModifierDeck('player');
  const perkDefs = HERO_PERKS[heroClass] ?? [];

  for (const pid of unlockedPerkIds) {
    const perk = perkDefs.find((p) => p.id === pid);
    if (!perk) continue;
    if (perk.removeValues) {
      for (const val of perk.removeValues) {
        const rmIdx = deck.findIndex((c) => !c.multiplier && c.value === val);
        if (rmIdx >= 0) deck.splice(rmIdx, 1);
      }
    }
    if (perk.addCards) {
      for (let i = 0; i < perk.addCards.length; i++) {
        const ac = perk.addCards[i];
        deck.push({
          id: `${heroClass}-perk-${pid}-${i}`,
          label: ac.label,
          value: ac.value,
          imagePath: `attack-modifiers/gloomhaven/base/player/gh-am-p1-${String(ac.imgIdx).padStart(2, '0')}.png`,
        });
      }
    }
  }

  return shuffleWithRng(deck, rng);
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
    const perks = campaign.heroPerks?.[heroClass] ?? [];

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
      activeTopCardId: null,
      activeBottomCardId: null,
      usedBasicTop: false,
      usedBasicBottom: false,
      modDeck: buildHeroModifierDeck(heroClass, perks, rng),
      modDiscard: [],
      roundDefenseBuff: { armorShield: 0, shieldItem: 0, attackerDisadvantage: false },
      consumedElementBonus: { move: 0, attack: 0 },
      battleGoalId: null,
      minHpReached: def.maxHp,
      healedOrStrengthenedAlly: false,
      killedElite: false,
      openedDoor: false,
      dealtFinalBlow: false,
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
  if (scenario.id === 5) monsterTypesInScenario.push('zealot');

  for (const mType of new Set(monsterTypesInScenario)) {
    const mDef = MONSTERS[mType];
    const useFull = scenario.id >= 4 || mDef.basicDeck.length === 0;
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

  return {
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
    monsterModDeck: shuffleWithRng(createBaseModifierDeck('monster'), rng),
    monsterModDiscard: [],
    monsterRoundCards: {},
    monsterDecks,
    turnQueue: [],
    currentTurnIndex: 0,
    pendingAction: null,
    pendingPrompt: null,
    battleGoalChoices,
    logs: [
      {
        id: nextUid('log'),
        round: 1,
        message: `${scenario.titleKo} 개시!`,
        tone: 'rule',
      },
    ],
    lastModDraw: null,
    lastMonsterTurnSummary: null,
    lastRoomReveal: null,
    popups: [],
    seed,
  };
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
    addBattleLog(next, '전투 목표 선택 완료! 1라운드 카드를 고르세요.', 'rule');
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
    if (cards && cards[0]) {
      const lead = getCardById(cards[0]);
      hero.initiative = lead?.initiative ?? 50;
    }
  }
  return next;
}

/** 몬스터 능력 카드 1장 뽑기 */
function drawMonsterAbilityCard(
  state: BattleState,
  mType: MonsterTypeId,
): MonsterAbilityCardDef | undefined {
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
export function startRoundTurnOrder(
  state: BattleState,
  autoRunLeadingMonsters = true,
): BattleState {
  const next = cloneBattleState(state);
  const ready = next.heroes.every(
    (h) =>
      h.exhausted ||
      h.longResting ||
      (h.selectedCards !== null && h.selectedCards[0] !== '' && h.selectedCards[1] !== ''),
  );
  if (!ready) return state;

  next.monsterRoundCards = {};
  next.lastMonsterTurnSummary = null;
  next.lastRoomReveal = null;

  for (const m of next.monsters) {
    m.actedThisRound = false;
  }

  const visibleMonsters = next.monsters.filter(
    (m) => m.hp > 0 && next.revealedRooms.includes(m.roomId),
  );
  const activeTypes = Array.from(new Set(visibleMonsters.map((m) => m.monsterType)));

  const queue: TurnEntry[] = [];
  for (const h of next.heroes) {
    if (h.exhausted) continue;
    h.activeTopDone = false;
    h.activeBottomDone = false;
    h.activeTopCardId = null;
    h.activeBottomCardId = null;
    h.usedBasicTop = false;
    h.usedBasicBottom = false;
    h.shield = 0;
    h.retaliate = 0;
    h.roundDefenseBuff = { armorShield: 0, shieldItem: 0, attackerDisadvantage: false };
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
  addBattleLog(
    next,
    `R${next.round} 개시 · 순서: ${queue.map((q) => `${q.label}(${q.initiative})`).join(' → ')}`,
    'rule',
  );

  if (autoRunLeadingMonsters) {
    return autoAdvanceIfMonsterTurn(next);
  }
  return prepareHeroTurnStartIfReady(next);
}

/** 영웅 턴 시작 시 부상(-1) 검사 (UI 스텝 진행 시 사용) */
function prepareHeroTurnStartIfReady(state: BattleState): BattleState {
  let next = state;
  while (
    next.phase === 'turn_execution' &&
    next.currentTurnIndex < next.turnQueue.length
  ) {
    const cur = next.turnQueue[next.currentTurnIndex];
    if (cur.kind !== 'hero') break;
    const hero = next.heroes.find((h) => h.heroClass === cur.id);
    if (!hero || hero.exhausted) {
      cur.done = true;
      next.currentTurnIndex += 1;
      continue;
    }
    if (hero.conditions.includes('wound')) {
      hero.hp = Math.max(0, hero.hp - 1);
      hero.minHpReached = Math.min(hero.minHpReached, hero.hp);
      addBattleLog(next, `${hero.nameKo} 부상 피해 -1 (HP ${hero.hp}/${hero.maxHp})`, 'danger');
      addPopup(next, hero.q, hero.r, '-1 (부상)', 'damage');
      checkHeroExhaustion(next, hero);
      if (hero.exhausted) {
        cur.done = true;
        next.currentTurnIndex += 1;
        next = checkScenarioOutcome(next);
        continue;
      }
    }
    break;
  }
  if (next.phase === 'turn_execution' && next.currentTurnIndex >= next.turnQueue.length) {
    return finishRound(next);
  }
  return next;
}

/** 공격 보정 카드 1장 뽑기 (영웅 독립 덱 / 몬스터 덱 지원 + 이득/불리) */
function drawModifierResult(
  state: BattleState,
  who: 'player' | 'monster',
  heroOrLabel: HeroActor | string,
  mode: 'normal' | 'advantage' | 'disadvantage',
): AttackModifierCard {
  const heroObj = typeof heroOrLabel === 'string' ? null : heroOrLabel;
  const actorLabel = heroObj ? heroObj.nameKo : (heroOrLabel as string);

  const drawOne = (): AttackModifierCard => {
    if (who === 'player' && heroObj) {
      if (heroObj.modDeck.length === 0) {
        const rng = createRng(state.seed + state.round * 53 + state.logs.length);
        heroObj.modDeck = shuffleWithRng(heroObj.modDiscard, rng);
        heroObj.modDiscard = [];
      }
      const card = heroObj.modDeck.shift()!;
      heroObj.modDiscard.push(card);
      return card;
    }

    if (state.monsterModDeck.length === 0) {
      const rng = createRng(state.seed + state.round * 61 + state.logs.length);
      state.monsterModDeck = shuffleWithRng(state.monsterModDiscard, rng);
      state.monsterModDiscard = [];
    }
    const card = state.monsterModDeck.shift()!;
    state.monsterModDiscard.push(card);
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

  state.lastModDraw = {
    actor: actorLabel,
    card: chosen,
    advantageCard: chosen === c1 ? c2 : c1,
    mode,
  };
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

/** 영웅 이동 가능 칸 & 최단 거리 맵 계산 */
function computeReachableDistMap(
  state: BattleState,
  heroClass: HeroClassId,
  movePoints: number,
  jump = false,
): Map<string, number> {
  const hero = state.heroes.find((h) => h.heroClass === heroClass);
  const result = new Map<string, number>();
  if (!hero || hero.exhausted) return result;
  if (hero.conditions.includes('immobilize') || movePoints <= 0) {
    result.set(`${hero.q},${hero.r}`, 0);
    return result;
  }

  const visited = new Map<string, number>();
  const queue: Array<{ q: number; r: number; dist: number }> = [{ q: hero.q, r: hero.r, dist: 0 }];
  visited.set(`${hero.q},${hero.r}`, 0);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.dist >= movePoints) continue;

    for (const [dq, dr] of HEX_DIRS) {
      const nq = cur.q + dq;
      const nr = cur.r + dr;
      const tile = getTile(state.tiles, nq, nr);
      if (!tile) continue;
      if (tile.terrain === 'wall') continue;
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
        if (!(tile.terrain === 'door' && !tile.doorOpen && !jump)) {
          queue.push({ q: nq, r: nr, dist: nextDist });
        }
      }
    }
  }

  for (const [key, dist] of visited.entries()) {
    const [qs, rs] = key.split(',').map(Number);
    const tile = getTile(state.tiles, qs, rs);
    if (!tile) continue;
    if (tile.terrain === 'obstacle') continue;
    if (tile.terrain === 'objective' && (tile.objectiveHp ?? 0) > 0) continue;
    const occ = isOccupied(state, qs, rs);
    if (occ === 'monster' || occ === 'objective') continue;
    if (occ === 'hero' && !(qs === hero.q && rs === hero.r)) continue;
    result.set(key, dist);
  }

  return result;
}

/** 영웅 이동 가능 칸 BFS 계산 */
export function getReachableHexes(
  state: BattleState,
  heroClass: HeroClassId,
  movePoints: number,
  jump = false,
): Array<{ q: number; r: number }> {
  const distMap = computeReachableDistMap(state, heroClass, movePoints, jump);
  return Array.from(distMap.keys()).map((key) => {
    const [q, r] = key.split(',').map(Number);
    return { q, r };
  });
}

/** 원작 카드 상/하단 교차 사용 규칙 검증 */
export function canUseCardHalf(
  hero: HeroActor,
  cardId: string,
  half: 'top' | 'bottom',
): boolean {
  if (hero.exhausted || hero.longResting) return false;
  if (hero.conditions.includes('stun')) return false;
  if (half === 'top') {
    if (hero.activeTopDone) return false;
    if (hero.activeBottomCardId === cardId) return false;
    return true;
  }
  if (hero.activeBottomDone) return false;
  if (hero.activeTopCardId === cardId) return false;
  return true;
}

/** 카드 상·하단 사용 기록 반영 */
export function markCardHalfUsed(
  hero: HeroActor,
  cardId: string,
  half: 'top' | 'bottom',
  useBasicFallback: boolean,
): void {
  if (half === 'top') {
    hero.activeTopDone = true;
    hero.activeTopCardId = cardId;
    hero.usedBasicTop = useBasicFallback;
  } else {
    hero.activeBottomDone = true;
    hero.activeBottomCardId = cardId;
    hero.usedBasicBottom = useBasicFallback;
  }
}

/** 영웅에게 피해 적용 (치명 피해 시 카드 소실 무효화 선택창 띄우기 지원) */
function applyDamageToHero(
  state: BattleState,
  hero: HeroActor,
  dmg: number,
  sourceLabel: string,
  allowPrompt: boolean,
  resumeAction?: 'finish_hero_turn' | 'monster_queue',
): void {
  if (dmg <= 0) return;

  const canNegate = hero.hand.length >= 1 || hero.discard.length >= 2;
  if (allowPrompt && hero.hp - dmg <= 0 && canNegate) {
    state.pendingPrompt = {
      type: 'damage_negation_choice',
      heroClass: hero.heroClass,
      sourceLabel,
      incomingDamage: dmg,
      postHp: 0,
      resumeAction,
    };
    addBattleLog(
      state,
      `⚠️ ${hero.nameKo}에게 치명 피해 ${dmg}! 카드 소실로 무효화할지 선택하세요.`,
      'warn',
    );
    return;
  }

  hero.hp = Math.max(0, hero.hp - dmg);
  hero.minHpReached = Math.min(hero.minHpReached, hero.hp);
  checkHeroExhaustion(state, hero);
}

/** 치명 피해 무효화 선택 확정 (그대로 피해 vs 손패 1장 소실 vs 버림 2장 소실) */
export function resolveDamageNegation(
  state: BattleState,
  choice:
    | { mode: 'take_damage' }
    | { mode: 'lose_hand'; cardId: string }
    | { mode: 'lose_discard_two'; cardIds: [string, string] },
): BattleState {
  if (state.pendingPrompt?.type !== 'damage_negation_choice') return state;
  const prompt = state.pendingPrompt;
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === prompt.heroClass);
  if (!hero) return state;

  next.pendingPrompt = null;

  if (choice.mode === 'lose_hand' && hero.hand.includes(choice.cardId)) {
    hero.hand = hero.hand.filter((id) => id !== choice.cardId);
    hero.lost.push(choice.cardId);
    const cName = getCardById(choice.cardId)?.nameKo ?? choice.cardId;
    addBattleLog(next, `🛡️ ${hero.nameKo}: [${cName}] 소실로 피해 ${prompt.incomingDamage} 무효화!`, 'good');
    addPopup(next, hero.q, hero.r, '피해 무효!', 'info');
  } else if (
    choice.mode === 'lose_discard_two' &&
    hero.discard.includes(choice.cardIds[0]) &&
    hero.discard.includes(choice.cardIds[1]) &&
    choice.cardIds[0] !== choice.cardIds[1]
  ) {
    hero.discard = hero.discard.filter(
      (id) => id !== choice.cardIds[0] && id !== choice.cardIds[1],
    );
    hero.lost.push(choice.cardIds[0], choice.cardIds[1]);
    addBattleLog(
      next,
      `🛡️ ${hero.nameKo}: 버린 카드 2장 소실로 피해 ${prompt.incomingDamage} 무효화!`,
      'good',
    );
    addPopup(next, hero.q, hero.r, '피해 무효!', 'info');
  } else {
    hero.hp = Math.max(0, hero.hp - prompt.incomingDamage);
    hero.minHpReached = Math.min(hero.minHpReached, hero.hp);
    addBattleLog(next, `💥 ${hero.nameKo} 피해 ${prompt.incomingDamage} 수용 (HP ${hero.hp}/${hero.maxHp})`, 'danger');
    addPopup(next, hero.q, hero.r, `-${prompt.incomingDamage}`, 'damage');
    checkHeroExhaustion(next, hero);
  }

  let out = checkScenarioOutcome(next);
  if (out.phase === 'turn_execution' && prompt.resumeAction === 'monster_queue') {
    // 아직 행동 못한 몬스터가 남아있는 현재 그룹이 있으면 이어서 진행 준비
    const cur = out.turnQueue[out.currentTurnIndex];
    if (cur?.kind === 'monster_group') {
      return out;
    }
    out = prepareHeroTurnStartIfReady(out);
  }
  return out;
}

/** 영웅 이동 실행 (문 열기 · 남은 이동력 계산 · 함정 · 위험지형 · 보물상자 자동 처리) */
export function executeHeroMove(
  state: BattleState,
  heroClass: HeroClassId,
  targetQ: number,
  targetR: number,
  jump = false,
  moveBudget = 99,
  allowDamagePrompt = false,
): BattleState {
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === heroClass);
  if (!hero) return state;

  const distMap = computeReachableDistMap(next, heroClass, moveBudget, jump);
  const usedDist = distMap.get(`${targetQ},${targetR}`) ?? hexDistance(hero, { q: targetQ, r: targetR });
  const remainingMove = Math.max(0, moveBudget - usedDist);

  hero.q = targetQ;
  hero.r = targetR;
  const tile = getTile(next.tiles, targetQ, targetR);
  if (!tile) return next;

  let doorJustOpened = false;

  // 문 열기 (시나리오 2+)
  if (tile.terrain === 'door' && !tile.doorOpen) {
    tile.doorOpen = true;
    hero.openedDoor = true;
    if (!next.revealedRooms.includes(2)) {
      doorJustOpened = true;
      next.revealedRooms.push(2);
      addBattleLog(
        next,
        `🚪 ${hero.nameKo}이(가) 문을 열었습니다! 새 방과 적들이 모습을 드러냅니다!`,
        'warn',
      );
      addPopup(next, targetQ, targetR, '방 공개!', 'info');

      const newlyRevealedTypes = Array.from(
        new Set(next.monsters.filter((m) => m.roomId === 2 && m.hp > 0).map((m) => m.monsterType)),
      );
      next.lastRoomReveal = { roomId: 2, newMonsterTypes: newlyRevealedTypes };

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
    tile.terrain = 'floor';
    addBattleLog(next, `⚠️ ${hero.nameKo}이(가) 함정을 밟아 피해 ${dmg}을(를) 입었습니다!`, 'danger');
    addPopup(next, targetQ, targetR, `-${dmg} (함정)`, 'damage');
    applyDamageToHero(next, hero, dmg, '함정', allowDamagePrompt);
  }

  // 위험 지형 밟기
  if (tile.terrain === 'hazard' && !jump) {
    addBattleLog(next, `🔥 ${hero.nameKo}이(가) 뜨거운 석탄 위를 지나 피해 2를 입었습니다.`, 'danger');
    addPopup(next, targetQ, targetR, '-2 (화염)', 'damage');
    applyDamageToHero(next, hero, 2, '위험 지형(뜨거운 석탄)', allowDamagePrompt);
  }

  // 보물 상자 즉시 획득
  if (tile.hasTreasure && !tile.treasureClaimed) {
    tile.treasureClaimed = true;
    const bonusGold = tile.treasureGold ?? 25;
    hero.gold += bonusGold;
    addBattleLog(next, `💎 ${hero.nameKo}이(가) 보물 상자에서 ${bonusGold} 골드를 획득했습니다!`, 'loot');
    addPopup(next, targetQ, targetR, `+${bonusGold}G 보물!`, 'loot');
  }

  // 문 열기 후 남은 이동력이 있으면 계속 이동 가능 (pendingAction에 기록)
  if (doorJustOpened && remainingMove > 0 && next.pendingAction && !hero.exhausted && !next.pendingPrompt) {
    next.pendingAction = {
      ...next.pendingAction,
      remainingMove,
      action: { ...next.pendingAction.action, move: remainingMove },
      phase: 'choose_hex_move',
    };
  } else if (next.pendingAction) {
    next.pendingAction = { ...next.pendingAction, remainingMove: 0 };
  }

  return checkScenarioOutcome(next);
}

/** 사거리 내 공격 가능한 타겟 목록(몬스터 + 파괴 가능 목표물) 반환 */
export function getAttackTargets(
  state: BattleState,
  heroClass: HeroClassId,
  range: number,
  excludeIds: ReadonlyArray<string> = [],
): Array<{ kind: 'monster' | 'objective'; id: string; q: number; r: number; label: string }> {
  const hero = state.heroes.find((h) => h.heroClass === heroClass);
  if (!hero || hero.conditions.includes('disarm') || hero.conditions.includes('stun')) return [];
  const effRange = Math.max(1, range);

  const targets: Array<{ kind: 'monster' | 'objective'; id: string; q: number; r: number; label: string }> = [];

  for (const m of state.monsters) {
    if (m.hp <= 0 || !state.revealedRooms.includes(m.roomId)) continue;
    if (excludeIds.includes(m.uid)) continue;
    if (hexDistance(hero, m) <= effRange) {
      targets.push({ kind: 'monster', id: m.uid, q: m.q, r: m.r, label: m.nameKo });
    }
  }

  for (const t of state.tiles) {
    const objId = `obj-${t.q}-${t.r}`;
    if (excludeIds.includes(objId)) continue;
    if (t.terrain === 'objective' && (t.objectiveHp ?? 0) > 0 && state.revealedRooms.includes(t.roomId)) {
      if (hexDistance(hero, t) <= effRange) {
        targets.push({
          kind: 'objective',
          id: objId,
          q: t.q,
          r: t.r,
          label: t.objectiveLabel ?? '의식의 돌',
        });
      }
    }
  }

  return targets;
}

/** 영웅 공격 실행 (영웅별 독립 보정 덱 · 이득/불리 · 중독/방어 · 상태이상 · 밀치기/당기기) */
export function executeHeroAttack(
  state: BattleState,
  heroClass: HeroClassId,
  targetId: string,
  action: CardHalfAction,
  options?: { itemAdvantage?: boolean; itemPowerPlus?: number; itemPoison?: boolean; itemStun?: boolean; itemRangeOverride?: number },
): BattleState {
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === heroClass);
  if (!hero) return state;

  const scenario = getScenarioById(next.scenarioId);
  const baseAtk = (action.attack ?? 2) + (hero.consumedElementBonus.attack ?? 0) + (options?.itemPowerPlus ?? 0);
  const effRange = options?.itemRangeOverride ?? action.range ?? 1;

  const monster = next.monsters.find((m) => m.uid === targetId);
  const objTile = targetId.startsWith('obj-')
    ? next.tiles.find((t) => `obj-${t.q}-${t.r}` === targetId)
    : undefined;

  if (!monster && !objTile) return next;
  const targetCoord = monster ?? objTile!;
  const dist = hexDistance(hero, targetCoord);

  // 이득/불리 판정 (원거리 사거리 2+ 인접 시 불리)
  let advCount = 0;
  let disadvCount = 0;
  if (hero.conditions.includes('strengthen') || options?.itemAdvantage) advCount += 1;
  if (scenario.rules.allowConditionsAndDisadvantage) {
    if (hero.conditions.includes('muddle')) disadvCount += 1;
    if (effRange >= 2 && dist === 1) disadvCount += 1;
  }
  const modMode: 'normal' | 'advantage' | 'disadvantage' =
    advCount > 0 && disadvCount === 0
      ? 'advantage'
      : disadvCount > 0 && advCount === 0
        ? 'disadvantage'
        : 'normal';

  const modCard = drawModifierResult(next, 'player', hero, modMode);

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
    addBattleLog(
      next,
      `⚔️ ${hero.nameKo} → ${monster.nameKo} (기본 ${baseAtk}, 보정 ${modCard.label}${modMode !== 'normal' ? (modMode === 'advantage' ? ' [이득]' : ' [불리]') : ''}): 피해 ${finalDamage}`,
      modCard.multiplier === 2 ? 'good' : finalDamage === 0 ? 'warn' : 'info',
    );

    if (scenario.rules.allowConditionsAndDisadvantage && modCard.multiplier !== 0 && monster.hp > 0) {
      const condsToAdd = [...(action.conditions ?? [])];
      if (hero.consumedElementBonus.condition) condsToAdd.push(hero.consumedElementBonus.condition);
      if (options?.itemPoison) condsToAdd.push('poison');
      if (options?.itemStun) condsToAdd.push('stun');
      for (const c of condsToAdd) {
        if (!monster.conditions.includes(c)) monster.conditions.push(c);
      }
    }

    // 밀치기 / 끌어당기기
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
          addBattleLog(next, `💥 ${monster.nameKo}이(가) 함정으로 밀려나 피해 ${tdmg}!`, 'good');
          addPopup(next, monster.q, monster.r, `-${tdmg} (함정!)`, 'crit');
          if (monster.hp <= 0) break;
        }
      }
    }

    if (monster.hp <= 0) {
      if (monster.elite) hero.killedElite = true;
      const remainingMonsters = next.monsters.filter((m) => m.hp > 0);
      if (remainingMonsters.length === 0 || monster.isBoss) {
        hero.dealtFinalBlow = true;
      }
      addBattleLog(next, `💀 ${monster.nameKo} 처치 완료!`, 'good');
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
    addBattleLog(
      next,
      `⚔️ ${hero.nameKo} → ${objTile.objectiveLabel ?? '의식의 돌'} (보정 ${modCard.label}): 남은 HP ${objTile.objectiveHp}`,
      'info',
    );
    if (objTile.objectiveHp <= 0) {
      addBattleLog(next, `💥 ${objTile.objectiveLabel ?? '의식의 돌'} 완전히 파괴!`, 'good');
    }
  }

  return checkScenarioOutcome(next);
}

/** 치유 실행 (자신 또는 사거리 내 동료 — 중독 시 해독 우선) */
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

  if (targetClass !== healerClass) {
    healer.healedOrStrengthenedAlly = true;
  }

  if (target.conditions.includes('poison')) {
    target.conditions = target.conditions.filter((c) => c !== 'poison');
    addBattleLog(next, `💚 ${healer.nameKo}의 치유로 ${target.nameKo}의 중독 해독!`, 'good');
    addPopup(next, target.q, target.r, '해독!', 'heal');
  } else {
    const prevHp = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + amount);
    target.conditions = target.conditions.filter((c) => c !== 'wound');
    addBattleLog(
      next,
      `💚 ${healer.nameKo} → ${target.nameKo} 치유 +${target.hp - prevHp} (HP ${target.hp}/${target.maxHp})`,
      'good',
    );
    addPopup(next, target.q, target.r, `+${target.hp - prevHp}`, 'heal');
  }

  if (strengthenAlly && !target.conditions.includes('strengthen')) {
    target.conditions.push('strengthen');
    healer.healedOrStrengthenedAlly = true;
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
    addBattleLog(next, `🛡️ ${hero.nameKo} 이번 라운드 방어 +${action.shield}`, 'good');
    addPopup(next, hero.q, hero.r, `방어 +${action.shield}`, 'info');
  }
  if (action.retaliate) {
    hero.retaliate += action.retaliate;
    addBattleLog(next, `💢 ${hero.nameKo} 이번 라운드 반격 +${action.retaliate}`, 'good');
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
      addBattleLog(next, `🪙 ${hero.nameKo} 주변 루팅으로 ${picked} 골드 획득!`, 'loot');
      addPopup(next, hero.q, hero.r, `+${picked}G`, 'loot');
    }
  }
  if (action.destroyObstacle) {
    const obs = next.tiles.find(
      (t) => t.terrain === 'obstacle' && hexDistance(hero, t) <= 1,
    );
    if (obs) {
      obs.terrain = 'floor';
      addBattleLog(next, `💣 ${hero.nameKo}이(가) 인접 장애물을 폭파해 통로를 열었습니다!`, 'good');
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
  addBattleLog(next, `✨ ${hero.nameKo} 원소 소모 강화 적용!`, 'good');
  return next;
}

/** 상점 장착 아이템 사용 (#001 ~ #013 전수 지원) */
export function useEquippedItem(
  state: BattleState,
  heroClass: HeroClassId,
  itemId: string,
): {
  state: BattleState;
  effectType?:
    | 'advantage'
    | 'move_plus2'
    | 'jump'
    | 'power_plus1'
    | 'poison'
    | 'stun'
    | 'heal3'
    | 'recover1'
    | 'spear_range2'
    | 'armor_shield1'
    | 'shield_item1'
    | 'armor_disadv';
} {
  const item = getItemById(itemId);
  if (!item || item.usage === 'passive') return { state };
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === heroClass);
  if (!hero || hero.usedItems.includes(itemId)) return { state };

  hero.usedItems.push(itemId);
  addBattleLog(next, `🎒 ${hero.nameKo} 장비 [${item.nameKo}] 발동!`, 'good');

  if (item.id === 'item_011') {
    if (hero.conditions.includes('poison')) {
      hero.conditions = hero.conditions.filter((c) => c !== 'poison');
      addPopup(next, hero.q, hero.r, '해독!', 'heal');
    } else {
      const prev = hero.hp;
      hero.hp = Math.min(hero.maxHp, hero.hp + 3);
      hero.conditions = hero.conditions.filter((c) => c !== 'wound');
      addPopup(next, hero.q, hero.r, `+${hero.hp - prev}`, 'heal');
    }
    return { state: next, effectType: 'heal3' };
  }
  if (item.id === 'item_012' && hero.discard.length > 0) {
    if (hero.discard.length === 1) {
      const recovered = hero.discard.pop()!;
      hero.hand.push(recovered);
      addPopup(next, hero.q, hero.r, '카드 +1 회수', 'info');
    } else {
      next.pendingPrompt = { type: 'stamina_potion_pick', heroClass };
    }
    return { state: next, effectType: 'recover1' };
  }
  if (item.id === 'item_001') return { state: next, effectType: 'advantage' };
  if (item.id === 'item_003') {
    hero.roundDefenseBuff.armorShield += 1;
    addPopup(next, hero.q, hero.r, '방어 +1', 'info');
    return { state: next, effectType: 'armor_shield1' };
  }
  if (item.id === 'item_004') {
    hero.roundDefenseBuff.attackerDisadvantage = true;
    addPopup(next, hero.q, hero.r, '적 불리!', 'info');
    return { state: next, effectType: 'armor_disadv' };
  }
  if (item.id === 'item_005') return { state: next, effectType: 'move_plus2' };
  if (item.id === 'item_006') return { state: next, effectType: 'jump' };
  if (item.id === 'item_007') {
    hero.roundDefenseBuff.shieldItem += 1;
    addPopup(next, hero.q, hero.r, '방패 +1', 'info');
    return { state: next, effectType: 'shield_item1' };
  }
  if (item.id === 'item_008') return { state: next, effectType: 'stun' };
  if (item.id === 'item_009') return { state: next, effectType: 'poison' };
  if (item.id === 'item_010') return { state: next, effectType: 'spear_range2' };
  if (item.id === 'item_013') return { state: next, effectType: 'power_plus1' };

  return { state: next };
}

/** 스태미나 물약(#012) 회수할 카드 직접 선택 확정 */
export function resolveStaminaPotionPick(state: BattleState, cardId: string): BattleState {
  if (state.pendingPrompt?.type !== 'stamina_potion_pick') return state;
  const heroClass = state.pendingPrompt.heroClass;
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === heroClass);
  if (!hero || !hero.discard.includes(cardId)) return state;

  hero.discard = hero.discard.filter((id) => id !== cardId);
  hero.hand.push(cardId);
  next.pendingPrompt = null;
  const cName = getCardById(cardId)?.nameKo ?? cardId;
  addBattleLog(next, `🧪 ${hero.nameKo}: 스태미나 물약으로 [${cName}] 손패 회수!`, 'good');
  return next;
}

/** 영웅 턴 완료 (원소 strong 활성화 · 정확한 소실/버림 귀속 · 긴휴식 선택 · 금화 루팅) */
export function finishHeroTurn(
  state: BattleState,
  heroClass: HeroClassId,
  autoRunMonsters = true,
): BattleState {
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === heroClass);
  if (!hero) return state;
  const scenario = getScenarioById(next.scenarioId);

  if (hero.longResting) {
    if (hero.discard.length >= 2) {
      next.pendingPrompt = { type: 'long_rest_pick_loss', heroClass };
      addBattleLog(next, `🛌 ${hero.nameKo}: 긴 휴식 중 소실할 카드 1장을 직접 고르세요.`, 'rule');
      return next;
    }
    return finalizeHeroTurnAfterRest(next, hero, scenario.rules.allowLootAndShop, autoRunMonsters);
  }

  return finalizeHeroTurnAfterRest(next, hero, scenario.rules.allowLootAndShop, autoRunMonsters);
}

/** 긴 휴식 시 소실할 버린 카드 1장 직접 확정 */
export function resolveLongRestLoss(
  state: BattleState,
  lossCardId: string,
  autoRunMonsters = true,
): BattleState {
  if (state.pendingPrompt?.type !== 'long_rest_pick_loss') return state;
  const heroClass = state.pendingPrompt.heroClass;
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === heroClass);
  if (!hero || !hero.discard.includes(lossCardId)) return state;

  hero.discard = hero.discard.filter((id) => id !== lossCardId);
  hero.lost.push(lossCardId);
  hero.hand.push(...hero.discard);
  hero.discard = [];
  next.pendingPrompt = null;

  const scenario = getScenarioById(next.scenarioId);
  return finalizeHeroTurnAfterRest(next, hero, scenario.rules.allowLootAndShop, autoRunMonsters);
}

function finalizeHeroTurnAfterRest(
  next: BattleState,
  hero: HeroActor,
  allowLoot: boolean,
  autoRunMonsters: boolean,
): BattleState {
  if (hero.longResting) {
    if (hero.discard.length === 1) {
      const lostId = hero.discard.shift()!;
      hero.lost.push(lostId);
    }
    // 원작 치유 +2 (중독 시 해독 우선)
    if (hero.conditions.includes('poison')) {
      hero.conditions = hero.conditions.filter((c) => c !== 'poison');
      addBattleLog(next, `🛌 ${hero.nameKo} 긴 휴식 완료: 중독 해독 + 카드·장비 회복!`, 'good');
      addPopup(next, hero.q, hero.r, '긴 휴식(해독)', 'heal');
    } else {
      const prev = hero.hp;
      hero.hp = Math.min(hero.maxHp, hero.hp + 2);
      hero.conditions = hero.conditions.filter((c) => c !== 'wound');
      addBattleLog(
        next,
        `🛌 ${hero.nameKo} 긴 휴식 완료: HP +${hero.hp - prev}, 소모 장비 회복!`,
        'good',
      );
      addPopup(next, hero.q, hero.r, `긴 휴식 +${hero.hp - prev}`, 'heal');
    }
    hero.usedItems = hero.usedItems.filter((id) => getItemById(id)?.usage === 'consumed');
  } else if (hero.selectedCards) {
    for (const cid of hero.selectedCards) {
      hero.hand = hero.hand.filter((x) => x !== cid);
      const card = getCardById(cid);
      const isTopCard = hero.activeTopCardId === cid && !hero.usedBasicTop && Boolean(card?.top.loss);
      const isBotCard =
        hero.activeBottomCardId === cid && !hero.usedBasicBottom && Boolean(card?.bottom.loss);
      if (isTopCard || isBotCard) {
        hero.lost.push(cid);
      } else {
        hero.discard.push(cid);
      }
    }

    if (allowLoot) {
      const tile = getTile(next.tiles, hero.q, hero.r);
      if (tile?.hasCoin) {
        tile.hasCoin = false;
        hero.gold += 2;
        addBattleLog(next, `🪙 ${hero.nameKo}이(가) 금화(2골드)를 주웠습니다.`, 'loot');
        addPopup(next, hero.q, hero.r, '+2G', 'loot');
      }
    }
  }

  // 원작 규칙: 영웅 턴 종료 시 이번 턴 주입된 원소가 즉시 strong 상태로 활성화!
  for (const pel of next.pendingElements) {
    next.elements[pel] = 'strong';
  }
  next.pendingElements = [];

  hero.conditions = hero.conditions.filter((c) => c === 'poison' || c === 'wound');
  hero.selectedCards = null;
  hero.longResting = false;
  hero.activeTopDone = false;
  hero.activeBottomDone = false;
  hero.activeTopCardId = null;
  hero.activeBottomCardId = null;
  hero.usedBasicTop = false;
  hero.usedBasicBottom = false;

  if (next.turnQueue[next.currentTurnIndex]) {
    next.turnQueue[next.currentTurnIndex].done = true;
  }
  next.currentTurnIndex += 1;

  const checked = checkScenarioOutcome(next);
  if (checked.phase !== 'turn_execution') return checked;
  if (checked.currentTurnIndex >= checked.turnQueue.length) {
    return finishRound(checked);
  }
  if (autoRunMonsters) {
    return autoAdvanceIfMonsterTurn(checked);
  }
  return prepareHeroTurnStartIfReady(checked);
}

/** 짧은 휴식 시작 (1장 무작위 추첨 → 재추첨/확정 모달 생성) */
export function startShortRest(state: BattleState, heroClass: HeroClassId): BattleState {
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === heroClass);
  if (!hero || hero.discard.length < 2) return state;

  const rng = createRng(next.seed + next.round * 17 + hero.discard.length);
  const idx = Math.floor(rng() * hero.discard.length);
  const candidateCardId = hero.discard[idx];

  next.pendingPrompt = {
    type: 'short_rest_confirm',
    heroClass,
    candidateCardId,
    rerolled: false,
  };
  return next;
}

/** 짧은 휴식 확인 또는 HP-1 입고 1회 재추첨 */
export function resolveShortRest(state: BattleState, reroll: boolean): BattleState {
  if (state.pendingPrompt?.type !== 'short_rest_confirm') return state;
  const prompt = state.pendingPrompt;
  const next = cloneBattleState(state);
  const hero = next.heroes.find((h) => h.heroClass === prompt.heroClass);
  if (!hero) return state;

  if (reroll && !prompt.rerolled && hero.hp > 1 && hero.discard.length >= 2) {
    hero.hp -= 1;
    hero.minHpReached = Math.min(hero.minHpReached, hero.hp);
    const others = hero.discard.filter((id) => id !== prompt.candidateCardId);
    const rng = createRng(next.seed + next.round * 43 + hero.hp);
    const nextCandidate = others[Math.floor(rng() * others.length)] ?? prompt.candidateCardId;
    next.pendingPrompt = {
      type: 'short_rest_confirm',
      heroClass: hero.heroClass,
      candidateCardId: nextCandidate,
      rerolled: true,
    };
    addBattleLog(next, `♻️ ${hero.nameKo}: HP -1을 내고 짧은 휴식 재추첨!`, 'warn');
    return next;
  }

  hero.discard = hero.discard.filter((id) => id !== prompt.candidateCardId);
  hero.lost.push(prompt.candidateCardId);
  hero.hand.push(...hero.discard);
  hero.discard = [];
  next.pendingPrompt = null;

  const cName = getCardById(prompt.candidateCardId)?.nameKo ?? prompt.candidateCardId;
  addBattleLog(next, `♻️ ${hero.nameKo} 짧은 휴식 완료: [${cName}] 소실 후 나머지 회수!`, 'good');
  return next;
}

/** 하위 호환: 즉시 확정 짧은 휴식 */
export function performShortRest(state: BattleState, heroClass: HeroClassId): BattleState {
  const started = startShortRest(state, heroClass);
  if (started.pendingPrompt?.type !== 'short_rest_confirm') return started;
  return resolveShortRest(started, false);
}

/** 영웅 탈진 검사 */
function checkHeroExhaustion(state: BattleState, hero: HeroActor): void {
  if (hero.hp <= 0) {
    hero.exhausted = true;
    addBattleLog(state, `💀 ${hero.nameKo}이(가) 체력 고갈로 탈진했습니다!`, 'danger');
  }
}

/** UI용: 몬스터 그룹 턴 1개만 순차 실행 (리빌·FX 연출 가능) */
export function executeNextMonsterTurn(
  state: BattleState,
  allowDamagePrompt = true,
): BattleState {
  if (state.phase !== 'turn_execution' || state.currentTurnIndex >= state.turnQueue.length) {
    return state;
  }
  const cur = state.turnQueue[state.currentTurnIndex];
  if (cur.kind !== 'monster_group') return state;

  let next = executeMonsterGroupTurn(state, cur.id as MonsterTypeId, allowDamagePrompt);
  if (next.pendingPrompt) {
    return checkScenarioOutcome(next);
  }

  next.turnQueue[next.currentTurnIndex].done = true;
  next.currentTurnIndex += 1;
  next = checkScenarioOutcome(next);
  if (next.phase !== 'turn_execution') return next;
  if (next.currentTurnIndex >= next.turnQueue.length) {
    return finishRound(next);
  }
  return prepareHeroTurnStartIfReady(next);
}

/** 몬스터 그룹 AI 자동 실행 & 다음 영웅 턴까지 자동 진행 (단위 테스트 및 일괄 진행용) */
export function autoAdvanceIfMonsterTurn(state: BattleState): BattleState {
  let next = state;

  while (
    next.phase === 'turn_execution' &&
    next.currentTurnIndex < next.turnQueue.length
  ) {
    const cur = next.turnQueue[next.currentTurnIndex];
    if (cur.kind === 'hero') {
      const prevIdx = next.currentTurnIndex;
      next = prepareHeroTurnStartIfReady(next);
      if (next.currentTurnIndex === prevIdx) break;
      continue;
    }

    next = executeMonsterGroupTurn(next, cur.id as MonsterTypeId, false);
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

/** 몬스터 AI 이동 — 접근 + 원거리 불리 해소 1칸 후퇴 */
function moveMonsterAI(
  state: BattleState,
  monster: MonsterInstance,
  target: HeroActor,
  steps: number,
  desiredRange: number,
): void {
  for (let i = 0; i < steps; i++) {
    const curDist = hexDistance(monster, target);

    // 원작 AI: 원거리 몬스터가 인접(거리 1)해 불리 패널티를 받으면 함정 피해가 없는 안전한 거리 2 칸으로 1칸 후퇴
    if (desiredRange >= 2 && curDist === 1) {
      const retreatCandidates = HEX_DIRS.map(([dq, dr]) => ({
        q: monster.q + dq,
        r: monster.r + dr,
      })).filter((p) => {
        const tile = getTile(state.tiles, p.q, p.r);
        if (!tile || tile.terrain === 'wall' || tile.terrain === 'obstacle' || tile.terrain === 'objective') return false;
        if (!state.revealedRooms.includes(tile.roomId)) return false;
        if (tile.terrain === 'door' && !tile.doorOpen) return false;
        if (tile.terrain === 'trap' || tile.terrain === 'hazard') return false;
        if (isOccupied(state, p.q, p.r)) return false;
        return hexDistance(p, target) >= 2 && hexDistance(p, target) <= desiredRange;
      });
      if (retreatCandidates.length > 0) {
        monster.q = retreatCandidates[0].q;
        monster.r = retreatCandidates[0].r;
        continue;
      }
    }

    if (curDist <= Math.max(1, desiredRange)) break;

    const candidates = HEX_DIRS.map(([dq, dr]) => ({ q: monster.q + dq, r: monster.r + dr }))
      .filter((p) => {
        const tile = getTile(state.tiles, p.q, p.r);
        if (!tile || tile.terrain === 'wall' || tile.terrain === 'obstacle' || tile.terrain === 'objective') return false;
        if (!state.revealedRooms.includes(tile.roomId)) return false;
        if (tile.terrain === 'door' && !tile.doorOpen) return false;
        if (tile.terrain === 'trap' || tile.terrain === 'hazard') return false;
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
function executeMonsterGroupTurn(
  state: BattleState,
  mType: MonsterTypeId,
  allowDamagePrompt: boolean,
): BattleState {
  const next = cloneBattleState(state);
  next.lastMonsterAttacks = [];
  const mCard = next.monsterRoundCards[mType];
  if (!mCard) return next;
  const scenario = getScenarioById(next.scenarioId);
  const events: string[] = [];

  const units = next.monsters
    .filter(
      (m) =>
        m.hp > 0 &&
        m.monsterType === mType &&
        !m.actedThisRound &&
        next.revealedRooms.includes(m.roomId),
    )
    .sort((a, b) => (a.elite === b.elite ? 0 : a.elite ? -1 : 1));

  if (mCard.infuse && scenario.rules.allowElements && !next.pendingElements.includes(mCard.infuse)) {
    next.pendingElements.push(mCard.infuse);
  }

  for (const m of units) {
    m.actedThisRound = true;

    if (m.conditions.includes('wound')) {
      m.hp = Math.max(0, m.hp - 1);
      addPopup(next, m.q, m.r, '-1 (부상)', 'damage');
      events.push(`${m.nameKo} 부상 피해 -1`);
      if (m.hp <= 0) {
        addBattleLog(next, `🔥 ${m.nameKo}이(가) 부상으로 쓰러졌습니다!`, 'good');
        continue;
      }
    }

    if (m.conditions.includes('stun')) {
      addBattleLog(next, `⚡ ${m.nameKo} 기절 상태로 행동 불가!`, 'good');
      events.push(`${m.nameKo} 기절(행동 스킵)`);
      m.conditions = m.conditions.filter((c) => c === 'poison' || c === 'wound');
      continue;
    }

    if (mCard.shieldBonus) m.roundShield += mCard.shieldBonus;
    if (mCard.healAmount) {
      const prev = m.hp;
      m.hp = Math.min(m.maxHp, m.hp + mCard.healAmount);
      m.conditions = m.conditions.filter((c) => c !== 'wound');
      addPopup(next, m.q, m.r, `+${m.hp - prev}`, 'heal');
    }

    if (mCard.special === 'boss_summon_zealot') {
      const freeAdj = HEX_DIRS.map(([dq, dr]) => ({ q: m.q + dq, r: m.r + dr })).find((p) => {
        const t = getTile(next.tiles, p.q, p.r);
        return t && t.terrain === 'floor' && next.revealedRooms.includes(t.roomId) && !isOccupied(next, p.q, p.r);
      });
      if (freeAdj) {
        const zDef = MONSTERS.zealot;
        next.monsters.push({
          uid: nextUid('m-sum'),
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
        addBattleLog(next, `👹 보스 특수 행동: 광신도 1기 소환!`, 'danger');
        addPopup(next, freeAdj.q, freeAdj.r, '소환!', 'info');
        events.push('광신도 1기 소환');
      }
    }

    const aliveHeroes = next.heroes.filter((h) => !h.exhausted);
    if (aliveHeroes.length === 0) break;
    aliveHeroes.sort((a, b) => hexDistance(m, a) - hexDistance(m, b));
    const focus = aliveHeroes[0];

    const effRange = mCard.rangeOverride ?? Math.max(1, m.baseRange);
    if (mCard.canMove && !m.conditions.includes('immobilize')) {
      const moveAmt = Math.max(0, m.baseMove + mCard.moveMod);
      moveMonsterAI(next, m, focus, moveAmt, effRange);
    }

    if (mCard.canAttack && !m.conditions.includes('disarm')) {
      const maxTargets = mCard.targetCount ?? 1;
      const targets = aliveHeroes
        .filter((h) => hexDistance(m, h) <= effRange)
        .slice(0, maxTargets);

      for (const tHero of targets) {
        const atk = Math.max(0, m.baseAttack + mCard.attackMod);
        const modMode: 'normal' | 'disadvantage' =
          m.conditions.includes('muddle') ||
          tHero.roundDefenseBuff.attackerDisadvantage ||
          (effRange >= 2 && hexDistance(m, tHero) === 1)
            ? 'disadvantage'
            : 'normal';
        const mod = drawModifierResult(next, 'monster', m.nameKo, modMode);
        const hasIronHelmet = tHero.equippedItems.includes('item_002');
        const effectiveMult = mod.multiplier === 2 && hasIronHelmet ? 1 : mod.multiplier;
        const poisonPlus = tHero.conditions.includes('poison') ? 1 : 0;
        const raw = effectiveMult === 0 ? 0 : (atk + poisonPlus + mod.value) * (effectiveMult ?? 1);
        const totalShield =
          tHero.shield + tHero.roundDefenseBuff.armorShield + tHero.roundDefenseBuff.shieldItem;
        const dmg = Math.max(0, raw - totalShield);

        events.push(`${m.nameKo}→${tHero.nameKo} ${dmg}피해(${mod.label})`);
        addBattleLog(
          next,
          `🩸 ${m.nameKo} → ${tHero.nameKo} (기본 ${atk}, 보정 ${mod.label}, 방어 ${totalShield}): 피해 ${dmg}`,
          dmg > 0 ? 'danger' : 'info',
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

        applyDamageToHero(next, tHero, dmg, m.nameKo, allowDamagePrompt, 'monster_queue');

        next.lastMonsterAttacks = next.lastMonsterAttacks ?? [];
        next.lastMonsterAttacks.push({
          id: next.lastMonsterAttacks.length + 1,
          monsterUid: m.uid,
          monsterType: m.monsterType,
          fromQ: m.q,
          fromR: m.r,
          toQ: tHero.q,
          toR: tHero.r,
          heroClass: tHero.heroClass,
          ranged: effRange >= 2,
          damage: dmg,
          isCrit: effectiveMult === 2,
          isMiss: effectiveMult === 0,
        });

        if (mCard.special === 'boss_leech_all' && dmg > 0) {
          m.hp = Math.min(m.maxHp, m.hp + Math.ceil(dmg / 2));
        }
        if (scenario.rules.allowConditionsAndDisadvantage && mod.multiplier !== 0 && mCard.conditions) {
          for (const c of mCard.conditions) {
            if (!tHero.conditions.includes(c)) tHero.conditions.push(c);
          }
        }
        if (tHero.retaliate > 0 && hexDistance(m, tHero) <= 1 && !tHero.exhausted) {
          m.hp = Math.max(0, m.hp - tHero.retaliate);
          addBattleLog(next, `💢 ${tHero.nameKo}의 반격으로 ${m.nameKo}에게 피해 ${tHero.retaliate}!`, 'good');
        }

        if (next.pendingPrompt) {
          next.lastMonsterTurnSummary = { monsterType: mType, card: mCard, events };
          return next;
        }
      }
    }

    m.conditions = m.conditions.filter((c) => c === 'poison' || c === 'wound');
  }

  // 몬스터 그룹 턴 완료 시 몬스터가 주입한 원소 활성화
  for (const pel of next.pendingElements) {
    next.elements[pel] = 'strong';
  }
  next.pendingElements = [];
  next.lastMonsterTurnSummary = { monsterType: mType, card: mCard, events };

  return next;
}

/** 라운드 종료: 원소 감쇠 · 보정/몬스터 덱 셔플 · 몬스터 방어 초기화 · 다음 라운드 준비 */
export function finishRound(state: BattleState): BattleState {
  const next = cloneBattleState(state);

  // 원소 감쇠 (strong → waning → inert) 후 혹시 남은 pendingElements 적용
  const elKeys: ElementType[] = ['fire', 'ice', 'air', 'earth', 'light', 'dark'];
  for (const el of elKeys) {
    if (next.elements[el] === 'strong') next.elements[el] = 'waning';
    else if (next.elements[el] === 'waning') next.elements[el] = 'inert';
  }
  for (const pel of next.pendingElements) {
    next.elements[pel] = 'strong';
  }
  next.pendingElements = [];

  for (const m of next.monsters) {
    m.roundShield = 0;
    m.actedThisRound = false;
  }

  const rng = createRng(next.seed + next.round * 101);
  // 영웅별 독립 보정 덱 셔플 검사
  for (const h of next.heroes) {
    if (h.modDiscard.some((c) => c.shuffle)) {
      h.modDeck = shuffleWithRng([...h.modDeck, ...h.modDiscard], rng);
      h.modDiscard = [];
    }
  }
  if (next.monsterModDiscard.some((c) => c.shuffle)) {
    next.monsterModDeck = shuffleWithRng([...next.monsterModDeck, ...next.monsterModDiscard], rng);
    next.monsterModDiscard = [];
  }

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

  for (const h of next.heroes) {
    if (h.exhausted) continue;
    if (h.hand.length < 2 && h.discard.length < 2) {
      h.exhausted = true;
      addBattleLog(next, `💀 ${h.nameKo}의 카드가 바닥나 탈진했습니다!`, 'danger');
    }
  }

  next.round += 1;
  next.turnQueue = [];
  next.currentTurnIndex = 0;
  next.phase = 'card_select';
  addBattleLog(next, `=== 라운드 ${next.round} 카드 선택 ===`, 'rule');
  return checkScenarioOutcome(next);
}

/** 전투 목표 8종 달성 여부 실제 판정 */
export function evaluateBattleGoals(
  state: BattleState,
): Record<string, { goalId: string; achieved: boolean }> {
  const results: Record<string, { goalId: string; achieved: boolean }> = {};
  const anyTreasureClaimed = state.tiles.some((t) => t.treasureClaimed);

  for (const h of state.heroes) {
    if (!h.battleGoalId) continue;
    let achieved = false;
    const otherMaxGold = Math.max(
      0,
      ...state.heroes.filter((x) => x.heroClass !== h.heroClass).map((x) => x.gold),
    );
    switch (h.battleGoalId) {
      case 'bg_acrobat':
        achieved = h.hand.length + h.discard.length <= 5;
        break;
      case 'bg_altruist':
        achieved = h.healedOrStrengthenedAlly;
        break;
      case 'bg_challenger':
        achieved = h.killedElite;
        break;
      case 'bg_closer':
        achieved = h.dealtFinalBlow;
        break;
      case 'bg_conservator':
        achieved = h.lost.length <= 2;
        break;
      case 'bg_diehard':
        achieved = h.minHpReached > 3;
        break;
      case 'bg_egoist':
        achieved = h.gold > otherMaxGold || anyTreasureClaimed;
        break;
      case 'bg_opener':
        achieved = h.openedDoor;
        break;
    }
    results[h.heroClass] = { goalId: h.battleGoalId, achieved };
  }
  return results;
}

/** 시나리오 승리 / 패배 조건 판정 */
export function checkScenarioOutcome(state: BattleState): BattleState {
  if (state.phase === 'victory' || state.phase === 'defeat') return state;

  if (state.heroes.every((h) => h.exhausted)) {
    const lost = cloneBattleState(state);
    lost.phase = 'defeat';
    lost.pendingPrompt = null;
    lost.pendingAction = null;
    addBattleLog(lost, '💀 모든 용병이 탈진하여 시나리오에 실패했습니다.', 'danger');
    return lost;
  }

  const scenario = getScenarioById(state.scenarioId);
  let won = false;

  if (scenario.id === 4) {
    const objectivesLeft = state.tiles.filter(
      (t) => t.terrain === 'objective' && (t.objectiveHp ?? 0) > 0,
    ).length;
    won = objectivesLeft === 0;
  } else if (scenario.id === 5) {
    const boss = state.monsters.find((m) => m.isBoss);
    won = Boolean(boss && boss.hp <= 0);
  } else {
    won = state.monsters.every((m) => m.hp <= 0);
  }

  if (won) {
    const winState = cloneBattleState(state);
    winState.phase = 'victory';
    winState.pendingPrompt = null;
    winState.pendingAction = null;
    winState.goalResults = evaluateBattleGoals(winState);
    addBattleLog(
      winState,
      `🏆 ${scenario.titleKo} 완벽 승리! (+${scenario.rewardGold}G, +${scenario.rewardXp}XP)`,
      'good',
    );
    return winState;
  }

  return state;
}

/** 캠페인 보상 정산 · 전투 목표 체크 누적 · 전적 기록 */
export function applyVictoryToCampaign(
  campaign: CampaignProgress,
  battle: BattleState,
): CampaignProgress {
  const next: CampaignProgress = JSON.parse(JSON.stringify(campaign)) as CampaignProgress;
  if (!next.heroChecks) next.heroChecks = { rg: 0, ha: 0, de: 0, vw: 0 };
  if (!next.heroPerks) next.heroPerks = { rg: [], ha: [], de: [], vw: [] };
  if (!next.records) next.records = { wins: 0, losses: 0, history: [] };

  const scenario = getScenarioById(battle.scenarioId);
  const won = battle.phase === 'victory';

  if (won) {
    if (!next.completedScenarios.includes(battle.scenarioId)) {
      next.completedScenarios.push(battle.scenarioId);
    }
    if (battle.scenarioId < 5 && next.unlockedScenario <= battle.scenarioId) {
      next.unlockedScenario = (battle.scenarioId + 1) as 1 | 2 | 3 | 4 | 5;
    }

    const goalRes = battle.goalResults ?? evaluateBattleGoals(battle);
    for (const h of battle.heroes) {
      next.heroGold[h.heroClass] = (next.heroGold[h.heroClass] ?? 0) + h.gold + scenario.rewardGold;
      next.heroXp[h.heroClass] = (next.heroXp[h.heroClass] ?? 0) + h.xp + scenario.rewardXp;
      if (goalRes[h.heroClass]?.achieved) {
        next.heroChecks[h.heroClass] = (next.heroChecks[h.heroClass] ?? 0) + 1;
      }
    }
    next.records.wins += 1;
  } else {
    next.records.losses += 1;
  }

  next.records.history = [
    {
      timestamp: Date.now(),
      scenarioId: battle.scenarioId,
      status: won ? 'victory' : 'defeat',
      rounds: battle.round,
      heroes: battle.heroes.map((h) => h.heroClass),
    },
    ...next.records.history.slice(0, 19),
  ];

  return next;
}
