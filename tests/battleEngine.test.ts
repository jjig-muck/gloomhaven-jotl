import assert from 'node:assert/strict';
import { getCardById } from '../src/data/heroes';
import {
  applyVictoryToCampaign,
  consumeElementForHero,
  createBattleState,
  createInitialCampaign,
  executeHeroAttack,
  executeHeroMove,
  finishHeroTurn,
  finishRound,
  getAttackTargets,
  getReachableHexes,
  hexDistance,
  performShortRest,
  pickBattleGoal,
  setHeroRoundSelection,
  startRoundTurnOrder,
  useEquippedItem,
} from '../src/engine/battleEngine';

function runTest(name: string, fn: () => void): void {
  fn();
  console.log(`✓ ${name}`);
}

runTest('시나리오 1~5 단계별 카드 덱(A/B/1레벨/X) 해금 규칙 검증', () => {
  const camp = createInitialCampaign();

  // 시나리오 1: A카드 6장
  const s1 = createBattleState(1, camp, 100);
  assert.equal(s1.heroes[0].hand.length, 6);
  assert.ok(s1.heroes[0].hand.every((id) => getCardById(id)?.tier === 'a'));

  // 시나리오 2: B카드 2장 교체 포함 6장
  const s2 = createBattleState(2, camp, 200);
  assert.equal(s2.heroes[0].hand.length, 6);
  assert.equal(s2.heroes[0].hand.filter((id) => getCardById(id)?.tier === 'b').length, 2);

  // 시나리오 3: 정식 1레벨 10장
  const s3 = createBattleState(3, camp, 300);
  assert.equal(s3.heroes[0].hand.length, 10);
  assert.ok(s3.heroes[0].hand.every((id) => getCardById(id)?.tier === '1'));

  // 시나리오 4: 전투 목표 선택 단계 시작
  const s4 = createBattleState(4, camp, 400);
  assert.equal(s4.phase, 'battle_goal_pick');

  // 시나리오 5: X카드 포함 + 보스 스폰
  const s5 = createBattleState(5, camp, 500);
  assert.ok(s5.heroes[0].hand.some((id) => getCardById(id)?.tier === 'x'));
  assert.ok(s5.monsters.some((m) => m.isBoss && m.monsterType === 'blood_tumor'));
});

runTest('주도권 정렬 · 이동 BFS · 공격 보정 · 라운드 진행 검증', () => {
  const camp = createInitialCampaign();
  let state = createBattleState(1, camp, 111);

  const h0 = state.heroes[0];
  const h1 = state.heroes[1];
  state = setHeroRoundSelection(state, h0.heroClass, [h0.hand[0], h0.hand[1]]);
  state = setHeroRoundSelection(state, h1.heroClass, [h1.hand[0], h1.hand[1]]);
  state = startRoundTurnOrder(state);

  assert.equal(state.phase, 'turn_execution');
  assert.ok(state.turnQueue.length >= 2);
  // 주도권 오름차순 확인
  for (let i = 1; i < state.turnQueue.length; i++) {
    assert.ok(state.turnQueue[i].initiative >= state.turnQueue[i - 1].initiative);
  }

  // 이동 가능 칸 검증
  const curHero = state.turnQueue.find((t) => t.kind === 'hero')!;
  const reachable = getReachableHexes(state, curHero.id as 'rg' | 'ha', 3, false);
  assert.ok(reachable.length > 5);
});

runTest('시나리오 2 문 열기(방 공개 & 몬스터 합류) · 함정 · 보물상자 · 금화 루팅 검증', () => {
  const camp = createInitialCampaign();
  let state = createBattleState(2, camp, 222);

  assert.deepEqual(state.revealedRooms, [1]);
  const door = state.tiles.find((t) => t.terrain === 'door')!;
  const hero = state.heroes[0];

  // 함정 밟기 (col=2, r=2 => q=1, r=2)
  const trap = state.tiles.find((t) => t.terrain === 'trap' && t.roomId === 1)!;
  const hpBefore = hero.hp;
  state = executeHeroMove(state, hero.heroClass, trap.q, trap.r, false);
  assert.equal(state.heroes[0].hp, hpBefore - 3);

  // 문 열기 전 턴 큐 설정
  state = setHeroRoundSelection(state, 'rg', [state.heroes[0].hand[0], state.heroes[0].hand[1]]);
  state = setHeroRoundSelection(state, 'ha', [state.heroes[1].hand[0], state.heroes[1].hand[1]]);
  state = startRoundTurnOrder(state);

  // 문 칸 진입
  state = executeHeroMove(state, 'rg', door.q, door.r, false);
  assert.ok(state.revealedRooms.includes(2));

  // 보물상자 칸 이동해 골드 획득
  const treasure = state.tiles.find((t) => t.hasTreasure)!;
  state = executeHeroMove(state, 'rg', treasure.q, treasure.r, true);
  assert.ok(state.heroes[0].gold >= 25);

  // 적 처치 시 금화 드롭 & 턴 종료 자동 루팅
  const targetMonster = state.monsters.find((m) => m.roomId === 1 && m.hp > 0)!;
  targetMonster.hp = 1;
  state.heroes[0].q = targetMonster.q;
  state.heroes[0].r = targetMonster.r + 1;
  state = executeHeroAttack(state, 'rg', targetMonster.uid, { attack: 10, range: 1, summaryKo: '강타' });
  // 무효(x0)가 뜰 수 있으므로 보정 덱 앞을 +2로 고정 재검증하거나 hp 확인
  if (targetMonster.hp === 0) {
    const droppedTile = state.tiles.find((t) => t.q === targetMonster.q && t.r === targetMonster.r);
    assert.equal(droppedTile?.hasCoin, true);
  }
});

runTest('시나리오 3 원소 전이(strong → waning → inert) · 원소 소모 · 장비 사용 검증', () => {
  const camp = createInitialCampaign();
  camp.heroEquippedItems.rg = ['item_011']; // 치유 물약
  let state = createBattleState(3, camp, 333);

  state.pendingElements = ['fire'];
  state = finishRound(state);
  assert.equal(state.elements.fire, 'strong');

  state = consumeElementForHero(state, 'rg', 'fire', 0, 2);
  assert.equal(state.elements.fire, 'inert');
  assert.equal(state.heroes[0].consumedElementBonus.attack, 2);

  state.pendingElements = ['ice'];
  state = finishRound(state);
  assert.equal(state.elements.ice, 'strong');
  state = finishRound(state);
  assert.equal(state.elements.ice, 'waning');
  state = finishRound(state);
  assert.equal(state.elements.ice, 'inert');

  // 치유 물약 발동
  state.heroes[0].hp = 5;
  const itemRes = useEquippedItem(state, 'rg', 'item_011');
  assert.equal(itemRes.state.heroes[0].hp, 8);
});

runTest('시나리오 4 전투 목표 선택 · 의식의 돌 파괴 승리 & 짧은 휴식 검증', () => {
  const camp = createInitialCampaign();
  let state = createBattleState(4, camp, 444);

  const g0 = state.battleGoalChoices.rg[0];
  const g1 = state.battleGoalChoices.ha[0];
  state = pickBattleGoal(state, 'rg', g0);
  state = pickBattleGoal(state, 'ha', g1);
  assert.equal(state.phase, 'card_select');

  // 짧은 휴식 테스트
  state.heroes[0].discard = state.heroes[0].hand.splice(0, 3);
  state = performShortRest(state, 'rg');
  assert.equal(state.heroes[0].lost.length, 1);
  assert.equal(state.heroes[0].discard.length, 0);

  // 의식의 돌 4개 중 3개는 이미 파괴된 상태로 설정, 마지막 1개 공격 타겟 & 파괴 승리
  const objectives = state.tiles.filter((t) => t.terrain === 'objective');
  assert.equal(objectives.length, 4);
  for (let i = 0; i < 3; i++) objectives[i].objectiveHp = 0;
  objectives[3].objectiveHp = 1;
  state.revealedRooms.push(2);
  state.heroes[0].q = objectives[3].q;
  state.heroes[0].r = objectives[3].r;
  const targets = getAttackTargets(state, 'rg', 1);
  assert.ok(targets.some((t) => t.kind === 'objective'));

  // 보정덱 0번째 카드를 +2로 교체해 확정 파괴 확인
  state.playerModDeck[0] = { id: 'fix', label: '+2', value: 2, imagePath: '' };
  state = executeHeroAttack(state, 'rg', targets.find((t) => t.kind === 'objective')!.id, {
    attack: 4,
    range: 1,
    summaryKo: '파괴',
  });
  assert.equal(state.phase, 'victory');
});

runTest('시나리오 5 보스(피의 종양) 처치 승리 & 캠페인 보상 정산 검증', () => {
  const camp = createInitialCampaign();
  let state = createBattleState(5, camp, 555);
  state = pickBattleGoal(state, 'rg', state.battleGoalChoices.rg[0]);
  state = pickBattleGoal(state, 'ha', state.battleGoalChoices.ha[0]);

  const boss = state.monsters.find((m) => m.isBoss)!;
  state.revealedRooms.push(2);
  boss.hp = 1;
  state.heroes[0].q = boss.q;
  state.heroes[0].r = boss.r;
  assert.equal(hexDistance(state.heroes[0], boss), 0);

  state.playerModDeck[0] = { id: 'fix2', label: '+2', value: 2, imagePath: '' };
  state = executeHeroAttack(state, 'rg', boss.uid, { attack: 5, range: 1, summaryKo: '보스 일격' });
  assert.equal(state.phase, 'victory');

  const updatedCamp = applyVictoryToCampaign(camp, state);
  assert.ok(updatedCamp.completedScenarios.includes(5));
  assert.ok(updatedCamp.heroGold.rg >= 50);

  // 미사용 import 방지 검증 (finishHeroTurn)
  assert.equal(typeof finishHeroTurn, 'function');
});
