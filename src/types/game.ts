// 글룸헤이븐: 사자의 턱 — 핵심 게임 타입 정의

/** 4인 용병 직업 ID */
export type HeroClassId = 'rg' | 'ha' | 'de' | 'vw';

/** 6대 원소 타입 */
export type ElementType = 'fire' | 'ice' | 'air' | 'earth' | 'light' | 'dark';

/** 원소 충전 상태 */
export type ElementCharge = 'inert' | 'waning' | 'strong';

/** 상태 이상 / 버프 타입 */
export type ConditionType =
  | 'poison'
  | 'wound'
  | 'stun'
  | 'disarm'
  | 'immobilize'
  | 'muddle'
  | 'strengthen';

/** 육각 지형 종류 */
export type HexTerrain =
  | 'floor'
  | 'wall'
  | 'door'
  | 'trap'
  | 'hazard'
  | 'obstacle'
  | 'objective';

/** 던전 맵 위의 개별 육각 칸 */
export interface HexTile {
  q: number;
  r: number;
  roomId: number;
  terrain: HexTerrain;
  doorOpen?: boolean;
  trapDamage?: number;
  hasCoin?: boolean;
  hasTreasure?: boolean;
  treasureClaimed?: boolean;
  treasureGold?: number;
  objectiveHp?: number;
  objectiveMaxHp?: number;
  objectiveLabel?: string;
}

/** 능력 카드 상단 또는 하단 반쪽 행동 명세 */
export interface CardHalfAction {
  move?: number;
  jump?: boolean;
  attack?: number;
  range?: number;
  targetCount?: number;
  heal?: number;
  healRange?: number;
  shield?: number;
  retaliate?: number;
  push?: number;
  pull?: number;
  loot?: number;
  infuse?: ElementType;
  consume?: ElementType;
  consumeBonusAttack?: number;
  consumeBonusMove?: number;
  consumeCondition?: ConditionType;
  conditions?: ConditionType[];
  allyStrengthen?: boolean;
  destroyObstacle?: boolean;
  xp?: number;
  loss?: boolean;
  summaryKo: string;
}

/** 캐릭터 능력 카드 정의 */
export interface AbilityCardDef {
  id: string;
  heroClass: HeroClassId;
  tier: 'a' | 'b' | '1' | 'x';
  replacesA?: string; // B카드가 대체하는 A카드 ID
  nameKo: string;
  nameEn: string;
  initiative: number;
  imagePath: string;
  top: CardHalfAction;
  bottom: CardHalfAction;
}

/** 영웅 직업 정의 */
export interface HeroClassDef {
  id: HeroClassId;
  nameKo: string;
  nameEn: string;
  roleKo: string;
  maxHp: number;
  handLimit: number;
  themeColor: string;
  matImagePath: string;
  backImagePath: string;
}

/** 몬스터 종류 ID */
export type MonsterTypeId =
  | 'vermling_raider'
  | 'zealot'
  | 'giant_viper'
  | 'stone_golem'
  | 'blood_tumor';

/** 몬스터 능력 카드 */
export interface MonsterAbilityCardDef {
  id: string;
  monsterType: MonsterTypeId;
  isBasic: boolean;
  initiative: number;
  shuffle: boolean;
  imagePath: string;
  summaryKo: string;
  moveMod: number; // canMove로 이동 여부 제어
  canMove: boolean;
  attackMod: number;
  canAttack: boolean;
  rangeOverride?: number;
  targetCount?: number;
  shieldBonus?: number;
  healAmount?: number;
  conditions?: ConditionType[];
  infuse?: ElementType;
  special?: 'boss_summon_zealot' | 'boss_leech_all';
}

/** 몬스터 기본 스탯 & 덱 */
export interface MonsterDef {
  id: MonsterTypeId;
  nameKo: string;
  nameEn: string;
  isBoss?: boolean;
  statImagePath: string;
  backImagePath: string;
  normal: { maxHp: number; move: number; attack: number; range: number; shield: number };
  elite: { maxHp: number; move: number; attack: number; range: number; shield: number };
  basicDeck: MonsterAbilityCardDef[];
  fullDeck: MonsterAbilityCardDef[];
}

/** 공격 보정 카드 */
export interface AttackModifierCard {
  id: string;
  label: string;
  value: number;
  multiplier?: 0 | 2;
  shuffle?: boolean;
  imagePath: string;
}

/** 상점 아이템 정의 */
export interface ItemDef {
  id: string;
  number: number;
  nameKo: string;
  cost: number;
  slot: 'head' | 'body' | 'legs' | 'hand' | 'small';
  usage: 'spent' | 'consumed' | 'passive';
  effectKo: string;
  imagePath: string;
}

/** 전투 목표 정의 */
export interface BattleGoalDef {
  id: string;
  nameKo: string;
  conditionKo: string;
  checks: number;
  imagePath: string;
}

/** 용병 특전(Perk) 정의 — 체크 3개당 1개 해금 */
export interface PerkDef {
  id: string;
  labelKo: string;
  removeValues?: number[];
  addCards?: Array<{ label: string; value: number; imgIdx: number }>;
}

/** 시나리오별 해금 규칙 (원작 5단계 튜토리얼) */
export interface ScenarioRulesUnlock {
  cardTier: 'a' | 'b' | '1' | '1x';
  allowDoorsAndTraps: boolean;
  allowLootAndShop: boolean;
  allowElements: boolean;
  allowConditionsAndDisadvantage: boolean;
  allowBattleGoals: boolean;
  allowObjectives: boolean;
  hasBoss: boolean;
}

/** 시나리오 몬스터 초기 스폰 명세 */
export interface MonsterSpawnSpec {
  monsterType: MonsterTypeId;
  elite: boolean;
  q: number;
  r: number;
  roomId: number;
}

/** 시나리오 정의 */
export interface ScenarioDef {
  id: 1 | 2 | 3 | 4 | 5;
  titleKo: string;
  subtitleKo: string;
  difficultyStars: number;
  newRulesBadges: string[];
  tutorialTips: string[];
  goalTextKo: string;
  rewardGold: number;
  rewardXp: number;
  rules: ScenarioRulesUnlock;
  heroStarts: Array<{ q: number; r: number }>;
  tiles: HexTile[];
  spawns: MonsterSpawnSpec[];
}

/** 영웅 피격 방어 장비 버프 */
export interface HeroRoundDefenseBuff {
  armorShield: number;
  shieldItem: number;
  attackerDisadvantage: boolean;
}

/** 전투 중 영웅 런타임 상태 */
export interface HeroActor {
  heroClass: HeroClassId;
  nameKo: string;
  hp: number;
  maxHp: number;
  q: number;
  r: number;
  shield: number;
  retaliate: number;
  conditions: ConditionType[];
  xp: number;
  gold: number;
  hand: string[];
  discard: string[];
  lost: string[];
  selectedCards: [string, string] | null;
  longResting: boolean;
  initiative: number;
  exhausted: boolean;
  equippedItems: string[];
  usedItems: string[]; // 'spent' 또는 'consumed' 상태 기록
  activeTopDone: boolean;
  activeBottomDone: boolean;
  activeTopCardId: string | null;
  activeBottomCardId: string | null;
  usedBasicTop: boolean;
  usedBasicBottom: boolean;
  modDeck: AttackModifierCard[];
  modDiscard: AttackModifierCard[];
  roundDefenseBuff: HeroRoundDefenseBuff;
  consumedElementBonus: { move: number; attack: number; condition?: ConditionType };
  battleGoalId: string | null;
  // 전투 목표 실제 판정용 트래커
  minHpReached: number;
  healedOrStrengthenedAlly: boolean;
  killedElite: boolean;
  openedDoor: boolean;
  dealtFinalBlow: boolean;
}

/** 전투 중 몬스터 인스턴스 */
export interface MonsterInstance {
  uid: string;
  monsterType: MonsterTypeId;
  nameKo: string;
  elite: boolean;
  isBoss?: boolean;
  hp: number;
  maxHp: number;
  baseMove: number;
  baseAttack: number;
  baseRange: number;
  baseShield: number;
  roundShield: number;
  q: number;
  r: number;
  roomId: number;
  conditions: ConditionType[];
  actedThisRound: boolean;
}

/** 턴 타임라인 엔트리 */
export interface TurnEntry {
  kind: 'hero' | 'monster_group';
  id: string; // heroClass 또는 monsterType
  label: string;
  initiative: number;
  done: boolean;
}

/** 몬스터 개별 공격 FX 추적 이벤트 */
export interface MonsterAttackEvent {
  id: number;
  monsterUid: string;
  monsterType: MonsterTypeId;
  fromQ: number;
  fromR: number;
  toQ: number;
  toR: number;
  heroClass: HeroClassId;
  ranged: boolean;
  damage: number;
  isCrit: boolean;
  isMiss: boolean;
}

/** 플로팅 팝업 이벤트 (데미지/힐/보정카드) */
export interface CombatPopup {
  id: string;
  q: number;
  r: number;
  text: string;
  tone: 'damage' | 'heal' | 'loot' | 'crit' | 'miss' | 'info';
  modLabel?: string;
  modImage?: string;
}

/** 색상 구분 전투 로그 엔트리 */
export interface BattleLogEntry {
  id: string;
  round: number;
  message: string;
  tone: 'info' | 'good' | 'warn' | 'danger' | 'loot' | 'rule';
}

/** 영웅이 카드 상·하단 중 실행하려고 고른 보드 타겟팅 액션 모드 */
export interface PendingHeroAction {
  heroClass: HeroClassId;
  cardId: string;
  half: 'top' | 'bottom';
  useBasicFallback: boolean;
  action: CardHalfAction;
  remainingMove?: number;
  remainingTargets?: number;
  attackedTargetIds?: string[];
  itemRangeOverride?: number;
  phase: 'choose_hex_move' | 'choose_target_attack' | 'choose_target_heal';
}

/** 플레이어 직접 선택이 필요한 모달/바텀시트 인터랙션 */
export type PendingBattlePrompt =
  | {
      type: 'short_rest_confirm';
      heroClass: HeroClassId;
      candidateCardId: string;
      rerolled: boolean;
    }
  | {
      type: 'long_rest_pick_loss';
      heroClass: HeroClassId;
    }
  | {
      type: 'stamina_potion_pick';
      heroClass: HeroClassId;
    }
  | {
      type: 'damage_negation_choice';
      heroClass: HeroClassId;
      sourceLabel: string;
      incomingDamage: number;
      postHp: number;
      resumeAction?: 'finish_hero_turn' | 'monster_queue';
    };

/** 전체 전투 상태 */
export interface BattleState {
  scenarioId: 1 | 2 | 3 | 4 | 5;
  phase: 'battle_goal_pick' | 'card_select' | 'turn_execution' | 'victory' | 'defeat';
  round: number;
  tiles: HexTile[];
  revealedRooms: number[];
  heroes: HeroActor[];
  monsters: MonsterInstance[];
  elements: Record<ElementType, ElementCharge>;
  pendingElements: ElementType[];
  monsterModDeck: AttackModifierCard[];
  monsterModDiscard: AttackModifierCard[];
  monsterRoundCards: Partial<Record<MonsterTypeId, MonsterAbilityCardDef>>;
  monsterDecks: Partial<Record<MonsterTypeId, string[]>>;
  turnQueue: TurnEntry[];
  currentTurnIndex: number;
  pendingAction: PendingHeroAction | null;
  pendingPrompt: PendingBattlePrompt | null;
  battleGoalChoices: Record<string, string[]>;
  goalResults?: Record<string, { goalId: string; achieved: boolean }>;
  logs: BattleLogEntry[];
  lastModDraw: {
    actor: string;
    card: AttackModifierCard;
    advantageCard?: AttackModifierCard;
    mode: 'normal' | 'advantage' | 'disadvantage';
  } | null;
  lastMonsterTurnSummary?: {
    monsterType: MonsterTypeId;
    card: MonsterAbilityCardDef;
    events: string[];
  } | null;
  lastMonsterAttacks?: MonsterAttackEvent[];
  lastRoomReveal?: {
    roomId: number;
    newMonsterTypes: MonsterTypeId[];
  } | null;
  popups: CombatPopup[];
  seed: number;
}

/** 캠페인 전적 기록 */
export interface BattleRecordEntry {
  timestamp: number;
  scenarioId: 1 | 2 | 3 | 4 | 5;
  status: 'victory' | 'defeat';
  rounds: number;
  heroes: HeroClassId[];
}

/** 로컬 스토리지 저장용 캠페인 진행 상태 */
export interface CampaignProgress {
  selectedHeroes: [HeroClassId, HeroClassId];
  completedScenarios: number[];
  unlockedScenario: 1 | 2 | 3 | 4 | 5;
  sandboxUnlockAll: boolean;
  heroGold: Record<HeroClassId, number>;
  heroXp: Record<HeroClassId, number>;
  heroChecks: Record<HeroClassId, number>;
  heroPerks: Record<HeroClassId, string[]>;
  heroOwnedItems: Record<HeroClassId, string[]>;
  heroEquippedItems: Record<HeroClassId, string[]>;
  records: {
    wins: number;
    losses: number;
    history: BattleRecordEntry[];
  };
}
