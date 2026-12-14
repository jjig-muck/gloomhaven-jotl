import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HERO_CLASSES } from '../data/heroes';
import { MONSTERS } from '../data/monsters';
import type { BattleState, HeroClassId } from '../types/game';
import { CONDITION_LABEL_KO, assetUrl } from '../utils/assets';

interface DungeonBoard2DProps {
  state: BattleState;
  reachableKeys: Set<string>;
  attackTargetKeys: Set<string>;
  healTargetHeroMap: Map<string, HeroClassId>;
  activeHeroClass: HeroClassId | null;
  onClickHex: (q: number, r: number) => void;
}

const HEX_SIZE = 38; // Pointy-top 육각 반지름 (px)
const HEX_W = Math.round(Math.sqrt(3) * HEX_SIZE); // ~66px
const HEX_H = HEX_SIZE * 2; // 76px

/** Axial(q, r) → 2D 픽셀 좌표 */
function axialToPixel(q: number, r: number): { x: number; y: number } {
  const x = HEX_SIZE * Math.sqrt(3) * (q + r / 2);
  const y = HEX_SIZE * 1.5 * r;
  return { x, y };
}

/** iOS Safari 안전 순수 HTML+CSS 2D 전술 육각 던전 보드 */
export const DungeonBoard2D: React.FC<DungeonBoard2DProps> = ({
  state,
  reachableKeys,
  attackTargetKeys,
  healTargetHeroMap,
  activeHeroClass,
  onClickHex,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [fitScale, setFitScale] = useState(1);
  const [userZoom, setUserZoom] = useState(1);

  const bounds = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const t of state.tiles) {
      const { x, y } = axialToPixel(t.q, t.r);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const pad = 26;
    const width = maxX - minX + HEX_W + pad * 2;
    const height = maxY - minY + HEX_H + pad * 2;
    return { minX: minX - pad, minY: minY - pad, width, height };
  }, [state.tiles]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const recalc = () => {
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      if (vw <= 0 || vh <= 0) return;
      const s = Math.min((vw - 12) / bounds.width, (vh - 12) / bounds.height, 1.35);
      setFitScale(Math.max(0.45, s));
    };
    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [bounds.width, bounds.height]);

  const effectiveScale = fitScale * userZoom;

  return (
    <div className="jl-board-wrapper">
      <div ref={viewportRef} className="jl-board-viewport">
        <div
          className="jl-board-stage"
          style={{
            width: `${bounds.width * effectiveScale}px`,
            height: `${bounds.height * effectiveScale}px`,
          }}
        >
          <div
            className="jl-board-canvas"
            style={{
              width: `${bounds.width}px`,
              height: `${bounds.height}px`,
              transform: `scale(${effectiveScale})`,
              transformOrigin: 'top left',
            }}
          >
            {/* 1. 육각 타일 바닥 & 지형 토큰 */}
            {state.tiles.map((tile) => {
              const { x, y } = axialToPixel(tile.q, tile.r);
              const left = x - bounds.minX;
              const top = y - bounds.minY;
              const key = `${tile.q},${tile.r}`;
              const revealed = state.revealedRooms.includes(tile.roomId) || tile.terrain === 'door';
              const isReachable = reachableKeys.has(key);
              const isAttackTarget = attackTargetKeys.has(key);
              const isHealTarget = healTargetHeroMap.has(key);
              const clickable = isReachable || isAttackTarget || isHealTarget;

              const heroHere = state.heroes.find((h) => !h.exhausted && h.q === tile.q && h.r === tile.r);
              const monsterHere = state.monsters.find((m) => m.hp > 0 && m.q === tile.q && m.r === tile.r);

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    if (clickable) onClickHex(tile.q, tile.r);
                  }}
                  className={[
                    'jl-hex',
                    `terrain-${tile.terrain}`,
                    revealed ? 'is-revealed' : 'is-hidden',
                    isReachable ? 'is-reachable' : '',
                    isAttackTarget ? 'is-attack-target' : '',
                    isHealTarget ? 'is-heal-target' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{
                    left: `${left}px`,
                    top: `${top}px`,
                    width: `${HEX_W}px`,
                    height: `${HEX_H}px`,
                  }}
                >
                  {/* 지형 실물 토큰 */}
                  {revealed && tile.terrain === 'door' && !tile.doorOpen && (
                    <img
                      src={assetUrl('tokens/gloomhaven/doors/gh-wood-door.png')}
                      alt="문"
                      className="jl-token-img"
                      draggable={false}
                    />
                  )}
                  {revealed && tile.terrain === 'trap' && (
                    <>
                      <img
                        src={assetUrl('tokens/gloomhaven/traps/gh-bear-trap.png')}
                        alt="함정"
                        className="jl-token-img"
                        draggable={false}
                      />
                      <span className="jl-trap-dmg">-{tile.trapDamage ?? 3}</span>
                    </>
                  )}
                  {revealed && tile.terrain === 'hazard' && (
                    <img
                      src={assetUrl('tokens/gloomhaven/hazardous-terrain/gh-hot-coals.png')}
                      alt="위험지형"
                      className="jl-token-img"
                      draggable={false}
                    />
                  )}
                  {revealed && tile.terrain === 'obstacle' && (
                    <img
                      src={assetUrl('tokens/gloomhaven/obstacles/gh-boulder-1.png')}
                      alt="장애물"
                      className="jl-token-img"
                      draggable={false}
                    />
                  )}
                  {revealed && tile.terrain === 'objective' && (tile.objectiveHp ?? 0) > 0 && (
                    <div className="jl-objective-unit">
                      <img
                        src={assetUrl('tokens/gloomhaven/obstacles/gh-altar.png')}
                        alt="의식의 돌"
                        className="jl-token-img"
                        draggable={false}
                      />
                      <span className="jl-unit-hp-bar obj">
                        <i>{tile.objectiveHp}/{tile.objectiveMaxHp}</i>
                      </span>
                    </div>
                  )}

                  {/* 금화 & 보물 상자 */}
                  {revealed && tile.hasCoin && !monsterHere && (
                    <img
                      src={assetUrl('tokens/gloomhaven/treasures/gh-coin-1.png')}
                      alt="금화"
                      className="jl-coin-img"
                      draggable={false}
                    />
                  )}
                  {revealed && tile.hasTreasure && !tile.treasureClaimed && (
                    <img
                      src={assetUrl('tokens/gloomhaven/treasures/gh-treasure.png')}
                      alt="보물상자"
                      className="jl-treasure-img"
                      draggable={false}
                    />
                  )}

                  {/* 영웅 유닛 */}
                  {heroHere && (
                    <div
                      className={`jl-hero-token ${activeHeroClass === heroHere.heroClass ? 'is-active' : ''}`}
                      style={{ borderColor: HERO_CLASSES[heroHere.heroClass].themeColor }}
                    >
                      <span className="jl-hero-short">{heroHere.nameKo.slice(0, 2)}</span>
                      <span className="jl-unit-hp-bar hero">
                        <span
                          className="fill"
                          style={{ width: `${Math.round((heroHere.hp / heroHere.maxHp) * 100)}%` }}
                        />
                        <i>{heroHere.hp}</i>
                      </span>
                    </div>
                  )}

                  {/* 몬스터 스탠디 */}
                  {revealed && monsterHere && (
                    <div
                      className={`jl-monster-standee ${monsterHere.elite ? 'is-elite' : 'is-normal'} ${monsterHere.isBoss ? 'is-boss' : ''}`}
                    >
                      <img
                        src={assetUrl(MONSTERS[monsterHere.monsterType].statImagePath)}
                        alt={monsterHere.nameKo}
                        className="jl-monster-avatar"
                        draggable={false}
                      />
                      <span className="jl-monster-tag">
                        {monsterHere.isBoss ? 'BOSS' : monsterHere.elite ? '정예' : '일반'}
                      </span>
                      <span className="jl-unit-hp-bar monster">
                        <span
                          className="fill"
                          style={{ width: `${Math.round((monsterHere.hp / monsterHere.maxHp) * 100)}%` }}
                        />
                        <i>{monsterHere.hp}</i>
                      </span>
                      {monsterHere.conditions.length > 0 && (
                        <div className="jl-unit-conds">
                          {monsterHere.conditions.slice(0, 2).map((c) => (
                            <span
                              key={c}
                              style={{ backgroundColor: CONDITION_LABEL_KO[c].color }}
                              className="jl-cond-dot"
                              title={CONDITION_LABEL_KO[c].label}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </button>
              );
            })}

            {/* 2. 플로팅 전투 팝업 (데미지/힐/보정카드) */}
            {state.popups.slice(-5).map((pop) => {
              const { x, y } = axialToPixel(pop.q, pop.r);
              return (
                <div
                  key={pop.id}
                  className={`jl-combat-popup tone-${pop.tone}`}
                  style={{
                    left: `${x - bounds.minX + HEX_W / 2}px`,
                    top: `${y - bounds.minY + 6}px`,
                  }}
                >
                  <strong>{pop.text}</strong>
                  {pop.modLabel && <small>{pop.modLabel}</small>}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 보드 우측 상단 줌 조절 */}
      <div className="jl-board-zoom-ctrls">
        <button type="button" onClick={() => setUserZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))}>
          -
        </button>
        <button type="button" onClick={() => setUserZoom(1)}>
          맞춤
        </button>
        <button type="button" onClick={() => setUserZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))}>
          +
        </button>
      </div>
    </div>
  );
};
