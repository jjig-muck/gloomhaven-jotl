import type { BattleGoalDef, HeroClassId, ItemDef, PerkDef } from '../types/game';

/** 용병별 보정 덱 특전(Perk) 정의 — 전투 목표 체크 3개당 1개 해금 */
export const HERO_PERKS: Record<HeroClassId, PerkDef[]> = {
  rg: [
    {
      id: 'rg_p1',
      labelKo: '[-1] 보정 카드 2장 제거',
      removeValues: [-1, -1],
    },
    {
      id: 'rg_p2',
      labelKo: '[-2] 제거 & [+1] 보정 카드 1장 추가',
      removeValues: [-2],
      addCards: [{ label: '+1', value: 1, imgIdx: 7 }],
    },
    {
      id: 'rg_p3',
      labelKo: '[+0] 2장 제거 & [+1] 2장 추가',
      removeValues: [0, 0],
      addCards: [
        { label: '+1', value: 1, imgIdx: 8 },
        { label: '+1', value: 1, imgIdx: 9 },
      ],
    },
    {
      id: 'rg_p4',
      labelKo: '[+2] 보정 카드 2장 추가 (강타 강화)',
      addCards: [
        { label: '+2', value: 2, imgIdx: 18 },
        { label: '+2', value: 2, imgIdx: 18 },
      ],
    },
  ],
  ha: [
    {
      id: 'ha_p1',
      labelKo: '[-1] 보정 카드 2장 제거',
      removeValues: [-1, -1],
    },
    {
      id: 'ha_p2',
      labelKo: '[+0] 1장 제거 & [+2] 1장 추가',
      removeValues: [0],
      addCards: [{ label: '+2', value: 2, imgIdx: 18 }],
    },
    {
      id: 'ha_p3',
      labelKo: '[+1] 보정 카드 2장 추가',
      addCards: [
        { label: '+1', value: 1, imgIdx: 7 },
        { label: '+1', value: 1, imgIdx: 8 },
      ],
    },
    {
      id: 'ha_p4',
      labelKo: '[-2] 제거 & [+1] 1장 추가',
      removeValues: [-2],
      addCards: [{ label: '+1', value: 1, imgIdx: 10 }],
    },
  ],
  de: [
    {
      id: 'de_p1',
      labelKo: '[-1] 보정 카드 4장 제거 (2쌍)',
      removeValues: [-1, -1, -1, -1],
    },
    {
      id: 'de_p2',
      labelKo: '[-2] 제거 & [+1] 1장 추가',
      removeValues: [-2],
      addCards: [{ label: '+1', value: 1, imgIdx: 7 }],
    },
    {
      id: 'de_p3',
      labelKo: '[+0] 2장 제거 & [+2] 1장 추가',
      removeValues: [0, 0],
      addCards: [{ label: '+2', value: 2, imgIdx: 18 }],
    },
    {
      id: 'de_p4',
      labelKo: '[+1] 보정 카드 2장 추가',
      addCards: [
        { label: '+1', value: 1, imgIdx: 8 },
        { label: '+1', value: 1, imgIdx: 9 },
      ],
    },
  ],
  vw: [
    {
      id: 'vw_p1',
      labelKo: '[-2] 보정 카드 1장 제거',
      removeValues: [-2],
    },
    {
      id: 'vw_p2',
      labelKo: '[-1] 보정 카드 2장 제거',
      removeValues: [-1, -1],
    },
    {
      id: 'vw_p3',
      labelKo: '[+0] 1장 제거 & [+1] 2장 추가',
      removeValues: [0],
      addCards: [
        { label: '+1', value: 1, imgIdx: 7 },
        { label: '+1', value: 1, imgIdx: 8 },
      ],
    },
    {
      id: 'vw_p4',
      labelKo: '[+2] 보정 카드 2장 추가',
      addCards: [
        { label: '+2', value: 2, imgIdx: 18 },
        { label: '+2', value: 2, imgIdx: 18 },
      ],
    },
  ],
};

/** 시나리오 2 완료 후 해금되는 상점 아이템 13종 (공식 사자의 턱 #001~013) */
export const SHOP_ITEMS: ItemDef[] = [
  {
    id: 'item_001',
    number: 1,
    nameKo: '독수리 눈 고글',
    cost: 30,
    slot: 'head',
    usage: 'spent',
    effectKo: '공격 전체에 이득(Advantage) 부여 (사용 시 소모, 긴 휴식 시 회복)',
    imagePath: 'items/jaws-of-the-lion/001-013/jl-001-eagle-eye-goggles.png',
  },
  {
    id: 'item_002',
    number: 2,
    nameKo: '철 투구',
    cost: 10,
    slot: 'head',
    usage: 'passive',
    effectKo: '상시: 적이 뽑은 ×2 보정 카드를 +0으로 무효화',
    imagePath: 'items/jaws-of-the-lion/001-013/jl-002-iron-helmet.png',
  },
  {
    id: 'item_003',
    number: 3,
    nameKo: '사슬 갑옷',
    cost: 20,
    slot: 'body',
    usage: 'spent',
    effectKo: '피격 시 이번 공격에 방어 1 획득 (긴 휴식 시 회복)',
    imagePath: 'items/jaws-of-the-lion/001-013/jl-003-chain-armor.png',
  },
  {
    id: 'item_004',
    number: 4,
    nameKo: '징 박힌 가죽 갑옷',
    cost: 20,
    slot: 'body',
    usage: 'spent',
    effectKo: '피격 시 공격자에게 불리(Disadvantage) 부여 (긴 휴식 시 회복)',
    imagePath: 'items/jaws-of-the-lion/001-013/jl-004-studded-leather.png',
  },
  {
    id: 'item_005',
    number: 5,
    nameKo: '낡은 장화',
    cost: 15,
    slot: 'legs',
    usage: 'spent',
    effectKo: '이동 행동 중 이동력 +2 추가 (긴 휴식 시 회복)',
    imagePath: 'items/jaws-of-the-lion/001-013/jl-005-weathered-boots.png',
  },
  {
    id: 'item_006',
    number: 6,
    nameKo: '날개 달린 신발',
    cost: 20,
    slot: 'legs',
    usage: 'spent',
    effectKo: '이번 이동 행동에 도약(Jump) 부여 (긴 휴식 시 회복)',
    imagePath: 'items/jaws-of-the-lion/001-013/jl-006-winged-shoes.png',
  },
  {
    id: 'item_007',
    number: 7,
    nameKo: '히터 쉴드',
    cost: 20,
    slot: 'hand',
    usage: 'spent',
    effectKo: '피격 시 이번 공격에 방어 1 획득 (긴 휴식 시 회복)',
    imagePath: 'items/jaws-of-the-lion/001-013/jl-007-heater-shield.png',
  },
  {
    id: 'item_008',
    number: 8,
    nameKo: '투척 망치',
    cost: 35,
    slot: 'hand',
    usage: 'consumed',
    effectKo: '원거리 공격 1회에 기절(Stun) 부여 (시나리오당 1회 소비)',
    imagePath: 'items/jaws-of-the-lion/001-013/jl-008-throwing-hammer.png',
  },
  {
    id: 'item_009',
    number: 9,
    nameKo: '독 단검',
    cost: 20,
    slot: 'hand',
    usage: 'spent',
    effectKo: '근접 공격 1회에 중독(Poison) 부여 (긴 휴식 시 회복)',
    imagePath: 'items/jaws-of-the-lion/001-013/jl-009-poison-dagger.png',
  },
  {
    id: 'item_010',
    number: 10,
    nameKo: '철 창',
    cost: 20,
    slot: 'hand',
    usage: 'spent',
    effectKo: '근접 단일 공격을 사거리 2 공격으로 변경 (긴 휴식 시 회복)',
    imagePath: 'items/jaws-of-the-lion/001-013/jl-010-iron-spear.png',
  },
  {
    id: 'item_011',
    number: 11,
    nameKo: '치유 물약',
    cost: 10,
    slot: 'small',
    usage: 'consumed',
    effectKo: '자신 치유 3 실행 (시나리오당 1회 소비)',
    imagePath: 'items/jaws-of-the-lion/001-013/jl-011-healing-potion.png',
  },
  {
    id: 'item_012',
    number: 12,
    nameKo: '스태미나 물약',
    cost: 10,
    slot: 'small',
    usage: 'consumed',
    effectKo: '버린 카드 더미에서 최대 1장을 즉시 손패로 회수 (시나리오당 1회 소비)',
    imagePath: 'items/jaws-of-the-lion/001-013/jl-012-stamina-potion.png',
  },
  {
    id: 'item_013',
    number: 13,
    nameKo: '힘의 물약',
    cost: 10,
    slot: 'small',
    usage: 'consumed',
    effectKo: '이번 공격 행동 전체에 공격력 +1 부여 (시나리오당 1회 소비)',
    imagePath: 'items/jaws-of-the-lion/001-013/jl-013-power-potion.png',
  },
];

/** 시나리오 4부터 도입되는 전투 목표 8종 */
export const BATTLE_GOALS: BattleGoalDef[] = [
  {
    id: 'bg_acrobat',
    nameKo: '곡예사',
    conditionKo: '시나리오 종료 시 자신의 남은 손패+버린 카드 합이 5장 이하',
    checks: 1,
    imagePath: 'battle-goals/jaws-of-the-lion/jl-acrobat.png',
  },
  {
    id: 'bg_altruist',
    nameKo: '이타주의자',
    conditionKo: '시나리오 중 동료를 1회 이상 치유하거나 강화',
    checks: 1,
    imagePath: 'battle-goals/jaws-of-the-lion/jl-altruist.png',
  },
  {
    id: 'bg_challenger',
    nameKo: '도전자',
    conditionKo: '시나리오 중 정예 몬스터를 1마리 이상 직접 처치',
    checks: 1,
    imagePath: 'battle-goals/jaws-of-the-lion/jl-challenger.png',
  },
  {
    id: 'bg_closer',
    nameKo: '마무리 일격',
    conditionKo: '시나리오의 마지막 몬스터(또는 보스)에게 마지막 타격 가하기',
    checks: 1,
    imagePath: 'battle-goals/jaws-of-the-lion/jl-closer.png',
  },
  {
    id: 'bg_conservator',
    nameKo: '보존가',
    conditionKo: '시나리오 종료 시 소실 카드 더미를 2장 이하로 유지',
    checks: 1,
    imagePath: 'battle-goals/jaws-of-the-lion/jl-conservator.png',
  },
  {
    id: 'bg_diehard',
    nameKo: '불굴의 의지',
    conditionKo: '체력이 한 번도 3 이하로 떨어지지 않고 클리어',
    checks: 1,
    imagePath: 'battle-goals/jaws-of-the-lion/jl-diehard.png',
  },
  {
    id: 'bg_egoist',
    nameKo: '탐욕가',
    conditionKo: '동료보다 금화를 더 많이 줍거나 보물 상자 1개 획득',
    checks: 1,
    imagePath: 'battle-goals/jaws-of-the-lion/jl-egoist.png',
  },
  {
    id: 'bg_opener',
    nameKo: '선봉장',
    conditionKo: '닫힌 문을 1개 이상 직접 열기',
    checks: 1,
    imagePath: 'battle-goals/jaws-of-the-lion/jl-opener.png',
  },
];

export function getItemById(id: string): ItemDef | undefined {
  return SHOP_ITEMS.find((x) => x.id === id);
}

export function getBattleGoalById(id: string): BattleGoalDef | undefined {
  return BATTLE_GOALS.find((x) => x.id === id);
}
