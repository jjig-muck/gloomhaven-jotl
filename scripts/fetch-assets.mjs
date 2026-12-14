// any2cards/worldhaven 저장소에서 글룸헤이븐: 사자의 턱 실물 PNG 에셋을 다운로드하고 무결성을 검증하는 스크립트
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'https://raw.githubusercontent.com/any2cards/worldhaven/master/images/';
const OUT_DIR = path.resolve(process.cwd(), 'public', 'assets');

const ASSETS = [
  // 1. 4인 캐릭터 매트
  'character-mats/jaws-of-the-lion/jl-red-guard-front.png',
  'character-mats/jaws-of-the-lion/jl-hatchet-front.png',
  'character-mats/jaws-of-the-lion/jl-demolitionist-front.png',
  'character-mats/jaws-of-the-lion/jl-voidwarden-front.png',

  // 2. 붉은 경비병 (RG) — A6 + B2 + 1레벨10 + X3 + 뒷면
  'character-ability-cards/jaws-of-the-lion/rg/jl-a-blinding-sickle.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-a-desert-night.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-a-flaming-sickle.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-a-shield-spikes.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-a-shocking-advance.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-a-twirling-stabs.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-b-desert-night.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-b-flaming-sickle.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-blinding-sickle.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-desert-night.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-flaming-sickle.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-shield-spikes.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-shocking-advance.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-twirling-stabs.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-flame-shroud.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-healing-sands.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-shield-of-the-desert.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-swift-strength.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-blade-dance.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-precision-strike.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-warrior-of-the-sun.png',
  'character-ability-cards/jaws-of-the-lion/rg/jl-rg-back.png',

  // 3. 손도끼 (HA) — A6 + B2 + 1레벨10 + X3 + 뒷면
  'character-ability-cards/jaws-of-the-lion/ha/jl-a-center-mass.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-a-close-cuts.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-a-disorienting-barrage.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-a-double-throw.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-a-second-wind.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-a-stopping-power.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-b-center-mass.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-b-close-cuts.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-center-mass.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-close-cuts.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-disorienting-barrage.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-double-throw.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-second-wind.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-stopping-power.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-follow-through.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-power-pitch.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-retrieval.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-the-favorite.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-care-package.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-extra-lift.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-fancy-hat.png',
  'character-ability-cards/jaws-of-the-lion/ha/jl-ha-back.png',

  // 4. 파괴자 (DE) — A6 + B2 + 1레벨9 + X3 + 뒷면
  'character-ability-cards/jaws-of-the-lion/de/jl-a-explosive-blitz.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-a-implode.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-a-knock-out-the-support.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-a-one-two-punch.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-a-piston-punch.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-a-the-big-one.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-b-one-two-punch.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-b-the-big-one.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-explosive-blitz.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-implode.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-knock-out-the-support.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-one-two-punch.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-piston-punch.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-the-big-one.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-crushing-weight.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-explode.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-windup.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-level.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-lobbed-charge.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-rubble.png',
  'character-ability-cards/jaws-of-the-lion/de/jl-de-back.png',

  // 5. 공허의 감시자 (VW) — A6 + B2 + 1레벨11 + X3 + 뒷면
  'character-ability-cards/jaws-of-the-lion/vw/jl-a-black-boon.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-a-gift-of-the-void.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-a-lure-of-the-void.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-a-suggestion.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-a-turn-out-the-lights.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-a-wicked-scratch.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-b-lure-of-the-void.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-b-wicked-scratch.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-black-boon.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-gift-of-the-void.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-lure-of-the-void.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-suggestion.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-turn-out-the-lights.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-wicked-scratch.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-close-to-the-abyss.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-freeze-the-soul.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-grasp-of-doom.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-master-influence.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-signs-of-the-void.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-cold-embrace.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-resigned-frenzy.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-sap-warmth.png',
  'character-ability-cards/jaws-of-the-lion/vw/jl-vw-back.png',

  // 6. 공격 보정 덱 (플레이어 기본 20장 p1 + 몬스터 20장 + 뒷면)
  ...Array.from({ length: 20 }, (_, i) => `attack-modifiers/gloomhaven/base/player/gh-am-p1-${String(i + 1).padStart(2, '0')}.png`),
  'attack-modifiers/gloomhaven/base/player/gh-am-p1-back.png',
  ...Array.from({ length: 20 }, (_, i) => `attack-modifiers/jaws-of-the-lion/base/monster/jl-am-m-${String(i + 1).padStart(2, '0')}.png`),
  'attack-modifiers/jaws-of-the-lion/base/monster/jl-am-m-back.png',

  // 7. 몬스터 스탯 카드
  'monster-stat-cards/jaws-of-the-lion/jl-vermling-raider-0.png',
  'monster-stat-cards/jaws-of-the-lion/jl-zealot-0.png',
  'monster-stat-cards/jaws-of-the-lion/jl-giant-viper-0.png',
  'monster-stat-cards/jaws-of-the-lion/jl-stone-golem-0.png',
  'monster-stat-cards/jaws-of-the-lion/jl-blood-tumor-0.png',

  // 8. 몬스터 능력 카드 (기초 + 정식 + 보스)
  ...Array.from({ length: 4 }, (_, i) => `monster-ability-cards/jaws-of-the-lion/vermling-raider/jl-ma-bvr-${i + 1}.png`),
  ...Array.from({ length: 8 }, (_, i) => `monster-ability-cards/jaws-of-the-lion/vermling-raider/jl-ma-vr-${i + 1}.png`),
  'monster-ability-cards/jaws-of-the-lion/vermling-raider/jl-ma-vr-back.png',
  ...Array.from({ length: 4 }, (_, i) => `monster-ability-cards/jaws-of-the-lion/zealot/jl-ma-bzl-${i + 1}.png`),
  ...Array.from({ length: 8 }, (_, i) => `monster-ability-cards/jaws-of-the-lion/zealot/jl-ma-zl-${i + 1}.png`),
  'monster-ability-cards/jaws-of-the-lion/zealot/jl-ma-zl-back.png',
  ...Array.from({ length: 4 }, (_, i) => `monster-ability-cards/jaws-of-the-lion/giant-viper/jl-ma-bgv-${i + 1}.png`),
  'monster-ability-cards/jaws-of-the-lion/giant-viper/jl-ma-bgv-back.png',
  ...Array.from({ length: 8 }, (_, i) => `monster-ability-cards/jaws-of-the-lion/stone-golem/jl-ma-sg-${i + 1}.png`),
  'monster-ability-cards/jaws-of-the-lion/stone-golem/jl-ma-sg-back.png',
  ...Array.from({ length: 8 }, (_, i) => `monster-ability-cards/jaws-of-the-lion/boss/jl-ma-bo-${i + 1}.png`),
  'monster-ability-cards/jaws-of-the-lion/boss/jl-ma-bo-back.png',

  // 9. 상점 아이템 001~013
  'items/jaws-of-the-lion/001-013/jl-001-eagle-eye-goggles.png',
  'items/jaws-of-the-lion/001-013/jl-002-iron-helmet.png',
  'items/jaws-of-the-lion/001-013/jl-003-chain-armor.png',
  'items/jaws-of-the-lion/001-013/jl-004-studded-leather.png',
  'items/jaws-of-the-lion/001-013/jl-005-weathered-boots.png',
  'items/jaws-of-the-lion/001-013/jl-006-winged-shoes.png',
  'items/jaws-of-the-lion/001-013/jl-007-heater-shield.png',
  'items/jaws-of-the-lion/001-013/jl-008-throwing-hammer.png',
  'items/jaws-of-the-lion/001-013/jl-009-poison-dagger.png',
  'items/jaws-of-the-lion/001-013/jl-010-iron-spear.png',
  'items/jaws-of-the-lion/001-013/jl-011-healing-potion.png',
  'items/jaws-of-the-lion/001-013/jl-012-stamina-potion.png',
  'items/jaws-of-the-lion/001-013/jl-013-power-potion.png',

  // 10. 전투 목표 8종
  'battle-goals/jaws-of-the-lion/jl-acrobat.png',
  'battle-goals/jaws-of-the-lion/jl-altruist.png',
  'battle-goals/jaws-of-the-lion/jl-challenger.png',
  'battle-goals/jaws-of-the-lion/jl-closer.png',
  'battle-goals/jaws-of-the-lion/jl-conservator.png',
  'battle-goals/jaws-of-the-lion/jl-diehard.png',
  'battle-goals/jaws-of-the-lion/jl-egoist.png',
  'battle-goals/jaws-of-the-lion/jl-opener.png',
  'battle-goals/jaws-of-the-lion/jl-battle-goals-back.png',

  // 11. 던전 토큰
  'tokens/gloomhaven/doors/gh-wood-door.png',
  'tokens/gloomhaven/traps/gh-bear-trap.png',
  'tokens/gloomhaven/treasures/gh-coin-1.png',
  'tokens/gloomhaven/treasures/gh-treasure.png',
  'tokens/gloomhaven/obstacles/gh-boulder-1.png',
  'tokens/gloomhaven/obstacles/gh-altar.png',
  'tokens/gloomhaven/hazardous-terrain/gh-hot-coals.png',
  'tokens/gloomhaven/difficult-terrain/gh-rubble.png',
];

async function downloadOne(rel) {
  const dest = path.join(OUT_DIR, rel);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) {
    return fs.statSync(dest).size;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const res = await fetch(`${BASE_URL}${rel}`);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${rel}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length === 0) throw new Error(`0바이트 파일: ${rel}`);
  fs.writeFileSync(dest, buf);
  return buf.length;
}

async function main() {
  console.log(`총 ${ASSETS.length}개 사자의 턱 실물 에셋 다운로드를 시작합니다...`);
  let total = 0;
  const concurrency = 8;
  const queue = [...ASSETS];
  const failures = [];

  async function worker() {
    while (queue.length > 0) {
      const rel = queue.shift();
      try {
        total += await downloadOne(rel);
      } catch (e) {
        failures.push(e instanceof Error ? e.message : String(e));
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  if (failures.length > 0) {
    console.error('다운로드 실패 목록:\n' + failures.join('\n'));
    process.exit(1);
  }
  console.log(`완료! ${ASSETS.length}개 실물 PNG 다운로드 성공 (${(total / 1024 / 1024).toFixed(2)} MB)`);
}

main();
