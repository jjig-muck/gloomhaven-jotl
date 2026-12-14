import type { HexTerrain, HexTile, ScenarioDef } from '../types/game';

/** 직사각 육각 방 생성 헬퍼 (pointy-top offset → axial 좌표 변환) */
function makeGrid(
  cols: number,
  rows: number,
  roomFor: (col: number, row: number) => number,
  terrainOverrides: Record<string, Partial<HexTile>> = {},
): HexTile[] {
  const tiles: HexTile[] = [];
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const q = col - Math.floor(r / 2);
      const key = `${col},${r}`;
      const ov = terrainOverrides[key] ?? {};
      const roomId = ov.roomId ?? roomFor(col, r);
      if (roomId <= 0) continue; // 방 바깥 빈 공간 제외
      tiles.push({
        q,
        r,
        roomId,
        terrain: (ov.terrain ?? 'floor') as HexTerrain,
        doorOpen: ov.doorOpen,
        trapDamage: ov.trapDamage,
        hasCoin: ov.hasCoin,
        hasTreasure: ov.hasTreasure,
        treasureGold: ov.treasureGold,
        objectiveHp: ov.objectiveHp,
        objectiveMaxHp: ov.objectiveMaxHp,
        objectiveLabel: ov.objectiveLabel,
      });
    }
  }
  return tiles;
}

/** (col, r) 좌표를 axial (q, r)로 변환 */
function ax(col: number, r: number): { q: number; r: number } {
  return { q: col - Math.floor(r / 2), r };
}

/** 원작 글룸헤이븐: 사자의 턱 5단계 튜토리얼 시나리오 정의 */
export const SCENARIOS: ScenarioDef[] = [
  // =========================================================================
  // 시나리오 1: 도로변 매복 (기초 전투)
  // =========================================================================
  {
    id: 1,
    titleKo: '시나리오 1. 도로변 매복',
    subtitleKo: '튜토리얼 1단계 — 카드 선택·주도권·이동과 공격 기초',
    difficultyStars: 1,
    newRulesBadges: ['A카드 6장', '주도권 순서', '상단/하단 행동', '기본 공격2/이동2', '휴식'],
    tutorialTips: [
      '매 라운드 손패에서 카드 2장을 고르세요. 첫 번째 카드 숫자가 낮을수록 먼저 행동합니다!',
      '내 차례엔 고른 2장 중 한 장의 상단(위) + 다른 한 장의 하단(아래)을 실행합니다.',
      '상황이 안 맞으면 상단은 [기본 공격 2], 하단은 [기본 이동 2]로 대체할 수 있습니다.',
      '손패가 1장 이하가 되면 [짧은 휴식] 또는 [긴 휴식]으로 버린 카드를 회수하세요(1장 소실).',
    ],
    goalTextKo: '버믈링 약탈자 3마리를 모두 처치하세요.',
    rewardGold: 15,
    rewardXp: 5,
    rules: {
      cardTier: 'a',
      allowDoorsAndTraps: false,
      allowLootAndShop: false,
      allowElements: false,
      allowConditionsAndDisadvantage: false,
      allowBattleGoals: false,
      allowObjectives: false,
      hasBoss: false,
    },
    heroStarts: [ax(0, 1), ax(0, 3)],
    tiles: makeGrid(6, 5, () => 1, {
      '2,2': { terrain: 'obstacle' },
      '3,1': { terrain: 'obstacle' },
    }),
    spawns: [
      { monsterType: 'vermling_raider', elite: false, ...ax(4, 1), roomId: 1 },
      { monsterType: 'vermling_raider', elite: false, ...ax(4, 3), roomId: 1 },
      { monsterType: 'vermling_raider', elite: false, ...ax(5, 2), roomId: 1 },
    ],
  },

  // =========================================================================
  // 시나리오 2: 벽의 구멍 (문·함정·보물·B카드)
  // =========================================================================
  {
    id: 2,
    titleKo: '시나리오 2. 벽의 구멍',
    subtitleKo: '튜토리얼 2단계 — 문 열기 · 함정 · 금화 루팅 · B카드 교체',
    difficultyStars: 2,
    newRulesBadges: ['B카드 2장 교체', '문 열기(방 공개)', '함정 피해', '금화 루팅 & 보물상자'],
    tutorialTips: [
      '문(🚪) 칸으로 이동하면 닫힌 방이 즉시 열리며 새 몬스터들이 행동 순서에 합류합니다!',
      '함정(⚠️)을 밟으면 피해 3을 입고 함정이 사라집니다. 도약(Jump)이나 밀치기로 활용하세요.',
      '몬스터를 처치하면 금화가 떨어집니다. 턴 종료 시 서 있는 칸의 금화는 자동 루팅됩니다!',
      '클리어 시 마을 상점이 열려 13종의 장비를 구매·장착할 수 있습니다.',
    ],
    goalTextKo: '두 방의 모든 버믈링 약탈자를 처치하세요. (우측 방에 보물 상자 존재)',
    rewardGold: 20,
    rewardXp: 8,
    rules: {
      cardTier: 'b',
      allowDoorsAndTraps: true,
      allowLootAndShop: true,
      allowElements: false,
      allowConditionsAndDisadvantage: false,
      allowBattleGoals: false,
      allowObjectives: false,
      hasBoss: false,
    },
    heroStarts: [ax(0, 1), ax(0, 3)],
    tiles: makeGrid(
      9,
      5,
      (col) => (col < 4 ? 1 : col === 4 ? 0 : 2),
      {
        '4,2': { roomId: 1, terrain: 'door', doorOpen: false },
        '2,2': { roomId: 1, terrain: 'trap', trapDamage: 3 },
        '6,1': { roomId: 2, terrain: 'trap', trapDamage: 3 },
        '6,3': { roomId: 2, terrain: 'obstacle' },
        '8,2': { roomId: 2, terrain: 'floor', hasTreasure: true, treasureGold: 25 },
      },
    ),
    spawns: [
      { monsterType: 'vermling_raider', elite: false, ...ax(3, 1), roomId: 1 },
      { monsterType: 'vermling_raider', elite: false, ...ax(3, 3), roomId: 1 },
      { monsterType: 'vermling_raider', elite: true, ...ax(7, 2), roomId: 2 },
      { monsterType: 'vermling_raider', elite: false, ...ax(7, 0), roomId: 2 },
      { monsterType: 'vermling_raider', elite: false, ...ax(7, 4), roomId: 2 },
    ],
  },

  // =========================================================================
  // 시나리오 3: 검은 배 (정식 1레벨 덱 · 원소 · 상태이상 · 위험지형)
  // =========================================================================
  {
    id: 3,
    titleKo: '시나리오 3. 검은 배',
    subtitleKo: '튜토리얼 3단계 — 정식 1레벨 덱 · 6대 원소 · 상태이상 & 불리',
    difficultyStars: 3,
    newRulesBadges: ['정식 1레벨 덱 전체', '원소 주입/소모', '중독·부상·기절', '원거리 인접 불리', '위험 지형'],
    tutorialTips: [
      '이제 정식 1레벨 카드 전체를 사용합니다! 카드의 원소 주입(🔥❄️💨🪨☀️🌑) 후 다음 라운드에 소모해 강화 효과를 발동하세요.',
      '원거리 공격으로 바로 인접한 적을 쏘면 자동으로 불리(보정 카드 2장 중 나쁜 것)가 적용됩니다!',
      '중독은 받는 피해를 +1 늘리고 치유를 방해합니다. 부상은 매 턴 시작 시 피해 1을 줍니다.',
      '뜨거운 석탄(위험 지형)을 밟으면 피해 2를 입습니다(도약으로 회피 가능).',
    ],
    goalTextKo: '선착장과 선실의 광신도와 거대 독사를 모두 소탕하세요.',
    rewardGold: 25,
    rewardXp: 10,
    rules: {
      cardTier: '1',
      allowDoorsAndTraps: true,
      allowLootAndShop: true,
      allowElements: true,
      allowConditionsAndDisadvantage: true,
      allowBattleGoals: false,
      allowObjectives: false,
      hasBoss: false,
    },
    heroStarts: [ax(0, 1), ax(0, 3)],
    tiles: makeGrid(
      9,
      5,
      (col) => (col < 4 ? 1 : col === 4 ? 0 : 2),
      {
        '4,2': { roomId: 1, terrain: 'door', doorOpen: false },
        '2,1': { roomId: 1, terrain: 'hazard' },
        '2,3': { roomId: 1, terrain: 'obstacle' },
        '6,2': { roomId: 2, terrain: 'hazard' },
        '7,1': { roomId: 2, terrain: 'trap', trapDamage: 3 },
        '8,4': { roomId: 2, terrain: 'floor', hasTreasure: true, treasureGold: 30 },
      },
    ),
    spawns: [
      { monsterType: 'zealot', elite: false, ...ax(3, 1), roomId: 1 },
      { monsterType: 'giant_viper', elite: false, ...ax(3, 3), roomId: 1 },
      { monsterType: 'zealot', elite: true, ...ax(7, 2), roomId: 2 },
      { monsterType: 'giant_viper', elite: true, ...ax(6, 4), roomId: 2 },
      { monsterType: 'zealot', elite: false, ...ax(8, 1), roomId: 2 },
    ],
  },

  // =========================================================================
  // 시나리오 4: 돌의 의식 (전투 목표 · 의식의 돌 파괴 · 돌 골렘)
  // =========================================================================
  {
    id: 4,
    titleKo: '시나리오 4. 돌의 의식',
    subtitleKo: '튜토리얼 4단계 — 전투 목표 · 파괴 목표물 · 정식 몬스터 8장 덱',
    difficultyStars: 4,
    newRulesBadges: ['전투 목표 2택1', '의식의 돌(목표물) 파괴', '정식 몬스터 덱', '돌 골렘(방어1~2)'],
    tutorialTips: [
      '시나리오 시작 시 비밀 전투 목표 2장 중 1장을 고르세요. 조건을 지켜 클리어하면 체크 표시를 얻습니다!',
      '이번 목표는 적을 다 잡는 게 아니라, 빛나는 [의식의 돌] 4개(각 HP 6)를 모두 파괴하는 것입니다!',
      '방어력이 높은 [돌 골렘]이 등장합니다. 피해가 방어에 막히므로 고화력 공격이나 부상/밀치기 함정을 활용하세요.',
    ],
    goalTextKo: '던전 내 4개의 [의식의 돌] 목표물을 모두 파괴하면 즉시 승리합니다!',
    rewardGold: 30,
    rewardXp: 12,
    rules: {
      cardTier: '1',
      allowDoorsAndTraps: true,
      allowLootAndShop: true,
      allowElements: true,
      allowConditionsAndDisadvantage: true,
      allowBattleGoals: true,
      allowObjectives: true,
      hasBoss: false,
    },
    heroStarts: [ax(0, 2), ax(1, 4)],
    tiles: makeGrid(
      9,
      5,
      (col) => (col < 4 ? 1 : col === 4 ? 0 : 2),
      {
        '4,2': { roomId: 1, terrain: 'door', doorOpen: false },
        '2,0': { roomId: 1, terrain: 'objective', objectiveHp: 6, objectiveMaxHp: 6, objectiveLabel: '의식의 돌 1' },
        '2,4': { roomId: 1, terrain: 'objective', objectiveHp: 6, objectiveMaxHp: 6, objectiveLabel: '의식의 돌 2' },
        '3,2': { roomId: 1, terrain: 'trap', trapDamage: 3 },
        '6,1': { roomId: 2, terrain: 'obstacle' },
        '7,0': { roomId: 2, terrain: 'objective', objectiveHp: 6, objectiveMaxHp: 6, objectiveLabel: '의식의 돌 3' },
        '7,4': { roomId: 2, terrain: 'objective', objectiveHp: 6, objectiveMaxHp: 6, objectiveLabel: '의식의 돌 4' },
        '8,2': { roomId: 2, terrain: 'floor', hasTreasure: true, treasureGold: 35 },
      },
    ),
    spawns: [
      { monsterType: 'zealot', elite: false, ...ax(3, 1), roomId: 1 },
      { monsterType: 'stone_golem', elite: false, ...ax(3, 3), roomId: 1 },
      { monsterType: 'stone_golem', elite: true, ...ax(6, 2), roomId: 2 },
      { monsterType: 'zealot', elite: true, ...ax(8, 1), roomId: 2 },
      { monsterType: 'zealot', elite: false, ...ax(8, 3), roomId: 2 },
    ],
  },

  // =========================================================================
  // 시나리오 5: 더 깊은 이해 (최종 보스전: 피의 종양)
  // =========================================================================
  {
    id: 5,
    titleKo: '시나리오 5. 더 깊은 이해',
    subtitleKo: '튜토리얼 최종장 — X카드 해금 & 보스 [피의 종양] 결전',
    difficultyStars: 5,
    newRulesBadges: ['고유 X카드 합류', '보스전: 피의 종양', '소환·광역 흡혈 패턴'],
    tutorialTips: [
      '모든 규칙이 완전 해금되었습니다! X카드가 덱에 합류하고, 보스 [피의 종양]과의 최종 결전이 시작됩니다.',
      '보스는 특수 카드 1(광신도 소환)과 특수 카드 2(전 영웅 광역 흡혈)를 사용합니다.',
      '광신도 처리에 너무 시간을 끌면 카드가 소진되므로, 보스에게 화력을 집중해 HP 24를 깎아 쓰러뜨리세요!',
    ],
    goalTextKo: '제단 방의 보스 [피의 종양]을 처치하면 캠페인 최종 승리!',
    rewardGold: 50,
    rewardXp: 20,
    rules: {
      cardTier: '1x',
      allowDoorsAndTraps: true,
      allowLootAndShop: true,
      allowElements: true,
      allowConditionsAndDisadvantage: true,
      allowBattleGoals: true,
      allowObjectives: false,
      hasBoss: true,
    },
    heroStarts: [ax(0, 1), ax(0, 3)],
    tiles: makeGrid(
      9,
      5,
      (col) => (col < 4 ? 1 : col === 4 ? 0 : 2),
      {
        '4,2': { roomId: 1, terrain: 'door', doorOpen: false },
        '2,2': { roomId: 1, terrain: 'hazard' },
        '5,1': { roomId: 2, terrain: 'trap', trapDamage: 3 },
        '5,3': { roomId: 2, terrain: 'trap', trapDamage: 3 },
        '7,1': { roomId: 2, terrain: 'obstacle' },
        '7,3': { roomId: 2, terrain: 'obstacle' },
        '8,0': { roomId: 2, terrain: 'floor', hasTreasure: true, treasureGold: 40 },
      },
    ),
    spawns: [
      { monsterType: 'zealot', elite: false, ...ax(3, 1), roomId: 1 },
      { monsterType: 'zealot', elite: false, ...ax(3, 3), roomId: 1 },
      { monsterType: 'blood_tumor', elite: true, ...ax(8, 2), roomId: 2 },
      { monsterType: 'stone_golem', elite: false, ...ax(6, 2), roomId: 2 },
    ],
  },
];

export function getScenarioById(id: 1 | 2 | 3 | 4 | 5): ScenarioDef {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}
