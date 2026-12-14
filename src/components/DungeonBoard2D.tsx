import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HERO_CLASSES } from '../data/heroes';
import type { BattleState, HeroActor, HeroClassId, MonsterInstance } from '../types/game';
import { CONDITION_LABEL_KO, assetUrl } from '../utils/assets';
import type { HoverPreviewPayload } from './HoverPreviewOverlay';

interface DungeonBoard2DProps {
  state: BattleState;
  reachableKeys: Set<string>;
  attackTargetKeys: Set<string>;
  disadvantageTargetKeys?: Set<string>;
  healTargetHeroMap: Map<string, HeroClassId>;
  activeHeroClass: HeroClassId | null;
  onClickHex: (q: number, r: number) => void;
  onInspectHex?: (q: number, r: number) => void;
  onHoverUnit?: (payload: HoverPreviewPayload | null) => void;
}

const HEX_SIZE = 38; // Pointy-top 육각 반지름 (px)
const HEX_W = Math.round(Math.sqrt(3) * HEX_SIZE); // ~66px
const HEX_H = HEX_SIZE * 2; // 76px

/** Axial(q, r) -> 2D 픽셀 좌표 (타일 좌상단 기준) */
function axialToPixel(q: number, r: number): { x: number; y: number } {
  const x = HEX_SIZE * Math.sqrt(3) * (q + r / 2);
  const y = HEX_SIZE * 1.5 * r;
  return { x, y };
}

/** 타일 좌상단 기준 6각 꼭짓점 SVG polygon points 생성 */
function buildHexPoints(left: number, top: number): string {
  const pts: Array<[number, number]> = [
    [left + HEX_W * 0.5, top],
    [left + HEX_W, top + HEX_H * 0.25],
    [left + HEX_W, top + HEX_H * 0.75],
    [left + HEX_W * 0.5, top + HEX_H],
    [left, top + HEX_H * 0.75],
    [left, top + HEX_H * 0.25],
  ];
  return pts.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
}

type BoardUnitItem =
  | { kind: 'hero'; q: number; r: number; hero: HeroActor }
  | { kind: 'monster'; q: number; r: number; monster: MonsterInstance };

/** 실물 시나리오 북 아트워크 + SVG 정밀 육각 격자 + 2.5D 입체 미니어처·스탠디 던전 보드 */
export const DungeonBoard2D: React.FC<DungeonBoard2DProps> = ({
  state,
  reachableKeys,
  attackTargetKeys,
  disadvantageTargetKeys,
  healTargetHeroMap,
  activeHeroClass,
  onClickHex,
  onInspectHex,
  onHoverUnit,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [fitScale, setFitScale] = useState(1);
  const [userZoom, setUserZoom] = useState(1);

  const unitHoldTimerRef = useRef<number | null>(null);
  const unitSuppressClickRef = useRef(false);
  const unitTouchHoldActiveRef = useRef(false);

  useEffect(() => {
    const cancelHold = () => {
      if (unitHoldTimerRef.current !== null) {
        window.clearTimeout(unitHoldTimerRef.current);
        unitHoldTimerRef.current = null;
      }
      if (unitTouchHoldActiveRef.current) {
        unitTouchHoldActiveRef.current = false;
        onHoverUnit?.(null);
      }
    };
    window.addEventListener('pointerup', cancelHold);
    window.addEventListener('pointercancel', cancelHold);
    return () => {
      if (unitHoldTimerRef.current !== null) window.clearTimeout(unitHoldTimerRef.current);
      window.removeEventListener('pointerup', cancelHold);
      window.removeEventListener('pointercancel', cancelHold);
    };
  }, [onHoverUnit]);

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
    const padSide = 28;
    const padTop = 52; // 맨 윗줄 3D 미니어처 머리 여유 확보
    const padBottom = 28;
    const width = maxX - minX + HEX_W + padSide * 2;
    const height = maxY - minY + HEX_H + padTop + padBottom;
    return { minX: minX - padSide, minY: minY - padTop, width, height };
  }, [state.tiles]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const recalc = () => {
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      if (vw <= 0 || vh <= 0) return;
      const s = Math.min((vw - 10) / bounds.width, (vh - 10) / bounds.height, 1.6);
      setFitScale(Math.max(0.38, s));
    };
    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [bounds.width, bounds.height]);

  // 2.5D 깊이 정렬: r 오름차순(위->아래), 동일 r은 q 오름차순
  const sortedUnits = useMemo<BoardUnitItem[]>(() => {
    const list: BoardUnitItem[] = [];
    for (const h of state.heroes) {
      if (!h.exhausted) {
        list.push({ kind: 'hero', q: h.q, r: h.r, hero: h });
      }
    }
    for (const m of state.monsters) {
      if (m.hp > 0) {
        const tile = state.tiles.find((t) => t.q === m.q && t.r === m.r);
        const roomRevealed = state.revealedRooms.includes(tile?.roomId ?? m.roomId);
        if (roomRevealed) {
          list.push({ kind: 'monster', q: m.q, r: m.r, monster: m });
        }
      }
    }
    list.sort((a, b) => (a.r !== b.r ? a.r - b.r : a.q - b.q));
    return list;
  }, [state.heroes, state.monsters, state.revealedRooms, state.tiles]);

  const effectiveScale = fitScale * userZoom;
  const isTargeting =
    reachableKeys.size > 0 || attackTargetKeys.size > 0 || healTargetHeroMap.size > 0;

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
            {/* Layer 0: 시나리오 전용 고해상도 탑다운 보드게임 맵 일러스트 */}
            <img
              src={assetUrl(`maps/scenario-${state.scenarioId}.jpg`)}
              alt={`시나리오 ${state.scenarioId} 던전 맵`}
              className="jl-scenario-map-bg"
              draggable={false}
            />
            <div className="jl-map-vignette" aria-hidden="true" />

            {/* Layer 1: 실물 시나리오 북 인쇄 스타일 2중 정밀 SVG 육각 격자 */}
            <svg
              viewBox={`0 0 ${bounds.width} ${bounds.height}`}
              className="jl-hex-grid-svg"
              aria-hidden="true"
            >
              {state.tiles.map((tile) => {
                const { x, y } = axialToPixel(tile.q, tile.r);
                const left = x - bounds.minX;
                const top = y - bounds.minY;
                const pts = buildHexPoints(left, top);
                const revealed = state.revealedRooms.includes(tile.roomId) || tile.terrain === 'door';
                const key = `${tile.q},${tile.r}`;
                const isReach = reachableKeys.has(key);
                const isAtk = attackTargetKeys.has(key);
                const isHeal = healTargetHeroMap.has(key);

                let stroke = revealed
                  ? 'rgba(253, 224, 150, 0.48)'
                  : 'rgba(148, 163, 184, 0.22)';
                let strokeW = 1.3;
                if (isReach) {
                  stroke = '#4ade80';
                  strokeW = 2.6;
                } else if (isAtk) {
                  stroke = '#f87171';
                  strokeW = 2.8;
                } else if (isHeal) {
                  stroke = '#2dd4bf';
                  strokeW = 2.6;
                }

                return (
                  <g key={`svg-${key}`}>
                    <polygon
                      points={pts}
                      fill="none"
                      stroke="rgba(0, 0, 0, 0.68)"
                      strokeWidth={strokeW + 1.8}
                      strokeLinejoin="round"
                    />
                    <polygon
                      points={pts}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={strokeW}
                      strokeLinejoin="round"
                    />
                  </g>
                );
              })}
            </svg>

            {/* Layer 2: 반투명 육각 타일 히트 영역 · 안개 장막 · 바닥 토큰 */}
            {state.tiles.map((tile) => {
              const { x, y } = axialToPixel(tile.q, tile.r);
              const left = x - bounds.minX;
              const top = y - bounds.minY;
              const key = `${tile.q},${tile.r}`;
              const revealed = state.revealedRooms.includes(tile.roomId) || tile.terrain === 'door';
              const isReachable = reachableKeys.has(key);
              const isAttackTarget = attackTargetKeys.has(key);
              const isHealTarget = healTargetHeroMap.has(key);
              const isCandidate = isReachable || isAttackTarget || isHealTarget;

              const hasFloorInspectable =
                revealed &&
                Boolean(
                  tile.terrain === 'objective' ||
                    tile.terrain === 'trap' ||
                    tile.terrain === 'hazard' ||
                    tile.terrain === 'door' ||
                    tile.hasTreasure ||
                    tile.hasCoin,
                );

              return (
                <button
                  key={key}
                  type="button"
                  data-hex-key={key}
                  aria-label={`육각칸 ${key}`}
                  onClick={() => {
                    if (isCandidate) {
                      onClickHex(tile.q, tile.r);
                    } else if (!isTargeting && hasFloorInspectable && onInspectHex) {
                      onInspectHex(tile.q, tile.r);
                    }
                  }}
                  className={[
                    'jl-hex',
                    `terrain-${tile.terrain}`,
                    revealed ? 'is-revealed' : 'is-hidden',
                    isReachable ? 'is-reachable cand-move' : '',
                    isAttackTarget ? 'is-attack-target cand-atk' : '',
                    isHealTarget ? 'is-heal-target cand-heal' : '',
                    isTargeting && !isCandidate ? 'is-dimmed' : '',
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
                  {revealed && tile.terrain === 'door' && !tile.doorOpen && (
                    <img
                      src={assetUrl('pixel/tokens/door.png')}
                      alt="문"
                      className="jl-token-img is-pixel"
                      draggable={false}
                    />
                  )}
                  {revealed && tile.terrain === 'trap' && (
                    <>
                      <img
                        src={assetUrl('pixel/tokens/trap.png')}
                        alt="함정"
                        className="jl-token-img is-pixel"
                        draggable={false}
                      />
                      <span className="jl-trap-dmg">-{tile.trapDamage ?? 3}</span>
                    </>
                  )}
                  {revealed && tile.terrain === 'hazard' && (
                    <img
                      src={assetUrl('pixel/tokens/hazard.png')}
                      alt="위험지형"
                      className="jl-token-img is-pixel"
                      draggable={false}
                    />
                  )}
                  {revealed && tile.terrain === 'obstacle' && (
                    <img
                      src={assetUrl('pixel/tokens/obstacle.png')}
                      alt="장애물"
                      className="jl-token-img is-pixel"
                      draggable={false}
                    />
                  )}
                  {revealed && tile.terrain === 'objective' && (tile.objectiveHp ?? 0) > 0 && (
                    <div className="jl-objective-unit">
                      <img
                        src={assetUrl('pixel/tokens/objective.png')}
                        alt="의식의 돌"
                        className="jl-token-img is-pixel"
                        draggable={false}
                      />
                      <span className="jl-unit-hp-bar obj">
                        <i>
                          {tile.objectiveHp}/{tile.objectiveMaxHp}
                        </i>
                      </span>
                    </div>
                  )}

                  {revealed && tile.hasCoin && (
                    <img
                      src={assetUrl('pixel/tokens/coin.png')}
                      alt="금화"
                      className="jl-coin-img is-pixel"
                      draggable={false}
                    />
                  )}
                  {revealed && tile.hasTreasure && !tile.treasureClaimed && (
                    <img
                      src={assetUrl('pixel/tokens/treasure.png')}
                      alt="보물상자"
                      className="jl-treasure-img is-pixel"
                      draggable={false}
                    />
                  )}
                </button>
              );
            })}

            {/* Layer 2.5: 2.5D 깊이 정렬 영웅 미니어처 & 몬스터 입체 스탠디 레이어 */}
            <div className="jl-units-layer">
              {sortedUnits.map((unit) => {
                const { x, y } = axialToPixel(unit.q, unit.r);
                const left = x - bounds.minX + HEX_W / 2;
                const top = y - bounds.minY + HEX_H * 0.72;
                const key = `${unit.q},${unit.r}`;
                const isAttackTarget = attackTargetKeys.has(key);
                const isHealTarget = healTargetHeroMap.has(key);
                const isReachable = reachableKeys.has(key);
                const isCandidate = isAttackTarget || isHealTarget || isReachable;
                const isDisadvTarget = Boolean(disadvantageTargetKeys?.has(key));

                if (unit.kind === 'hero') {
                  const h = unit.hero;
                  const def = HERO_CLASSES[h.heroClass];
                  const isActive = activeHeroClass === h.heroClass;
                  const zIndex = 20 + unit.r * 2 + (isActive || isHealTarget ? 1 : 0);
                  const previewPayload: HoverPreviewPayload = { kind: 'hero_unit', hero: h };

                  return (
                    <button
                      key={`hero-${h.heroClass}`}
                      type="button"
                      data-hero-class={h.heroClass}
                      data-unit-hex={key}
                      aria-label={`${h.nameKo} HP ${h.hp}`}
                      className={[
                        'jl-unit-mini',
                        'is-hero',
                        isActive ? 'is-active' : '',
                        isHealTarget ? 'is-target-heal' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      style={{ left: `${left}px`, top: `${top}px`, zIndex }}
                      onContextMenu={(e) => e.preventDefault()}
                      onPointerEnter={(e) => {
                        if (e.pointerType === 'mouse') onHoverUnit?.(previewPayload);
                      }}
                      onPointerLeave={(e) => {
                        if (e.pointerType === 'mouse') onHoverUnit?.(null);
                      }}
                      onPointerDown={(e) => {
                        if (e.pointerType === 'mouse') return;
                        unitSuppressClickRef.current = false;
                        if (unitHoldTimerRef.current !== null) window.clearTimeout(unitHoldTimerRef.current);
                        unitHoldTimerRef.current = window.setTimeout(() => {
                          unitTouchHoldActiveRef.current = true;
                          unitSuppressClickRef.current = true;
                          onHoverUnit?.(previewPayload);
                        }, 160);
                      }}
                      onPointerUp={(e) => {
                        if (e.pointerType === 'mouse') return;
                        if (unitHoldTimerRef.current !== null) {
                          window.clearTimeout(unitHoldTimerRef.current);
                          unitHoldTimerRef.current = null;
                        }
                        if (unitTouchHoldActiveRef.current) {
                          unitTouchHoldActiveRef.current = false;
                          onHoverUnit?.(null);
                        }
                      }}
                      onPointerCancel={() => {
                        if (unitHoldTimerRef.current !== null) {
                          window.clearTimeout(unitHoldTimerRef.current);
                          unitHoldTimerRef.current = null;
                        }
                        unitTouchHoldActiveRef.current = false;
                        onHoverUnit?.(null);
                      }}
                      onClick={() => {
                        if (unitSuppressClickRef.current) {
                          unitSuppressClickRef.current = false;
                          return;
                        }
                        onHoverUnit?.(null);
                        if (isCandidate) {
                          onClickHex(unit.q, unit.r);
                        } else if (!isTargeting && onInspectHex) {
                          onInspectHex(unit.q, unit.r);
                        }
                      }}
                    >
                      <div className="jl-mini-body">
                        {isActive && <span className="jl-mini-turn-aura" aria-hidden="true" />}
                        <span
                          className="jl-mini-plinth is-hero"
                          style={{ ['--plinth-color' as string]: def.themeColor }}
                          aria-hidden="true"
                        />
                        <div className="jl-pixel-frame-box is-hero">
                          <img
                            src={assetUrl(`pixel/hero-${h.heroClass}.png`)}
                            alt={h.nameKo}
                            className="jl-pixel-strip"
                            style={{ animationDelay: `${((unit.q * 7 + unit.r * 13) % 4) * -0.22}s` }}
                            draggable={false}
                          />
                        </div>
                        <div className="jl-mini-hud">
                          {h.shield > 0 && <span className="jl-mini-badge shield">🛡{h.shield}</span>}
                          {h.conditions.length > 0 && (
                            <div className="jl-unit-conds">
                              {h.conditions.slice(0, 2).map((c) => (
                                <span
                                  key={c}
                                  style={{ backgroundColor: CONDITION_LABEL_KO[c].color }}
                                  className="jl-cond-dot"
                                  title={CONDITION_LABEL_KO[c].label}
                                />
                              ))}
                            </div>
                          )}
                          <span className="jl-unit-hp-bar hero">
                            <span
                              className="fill"
                              style={{ width: `${Math.round((h.hp / h.maxHp) * 100)}%` }}
                            />
                            <i>{h.hp}</i>
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                }

                const m = unit.monster;
                const zIndex = 20 + unit.r * 2 + (isAttackTarget ? 1 : 0);
                const roundCard = state.monsterRoundCards[m.monsterType];
                const previewPayload: HoverPreviewPayload = {
                  kind: 'monster_unit',
                  monster: m,
                  roundCard,
                };

                return (
                  <button
                    key={m.uid}
                    type="button"
                    data-monster-uid={m.uid}
                    data-unit-hex={key}
                    aria-label={`${m.nameKo} HP ${m.hp}`}
                    className={[
                      'jl-unit-mini',
                      'is-monster',
                      m.isBoss ? 'is-boss' : m.elite ? 'is-elite' : 'is-normal',
                      isAttackTarget ? 'is-target-atk' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ left: `${left}px`, top: `${top}px`, zIndex }}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') onHoverUnit?.(previewPayload);
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType === 'mouse') onHoverUnit?.(null);
                    }}
                    onPointerDown={(e) => {
                      if (e.pointerType === 'mouse') return;
                      unitSuppressClickRef.current = false;
                      if (unitHoldTimerRef.current !== null) window.clearTimeout(unitHoldTimerRef.current);
                      unitHoldTimerRef.current = window.setTimeout(() => {
                        unitTouchHoldActiveRef.current = true;
                        unitSuppressClickRef.current = true;
                        onHoverUnit?.(previewPayload);
                      }, 160);
                    }}
                    onPointerUp={(e) => {
                      if (e.pointerType === 'mouse') return;
                      if (unitHoldTimerRef.current !== null) {
                        window.clearTimeout(unitHoldTimerRef.current);
                        unitHoldTimerRef.current = null;
                      }
                      if (unitTouchHoldActiveRef.current) {
                        unitTouchHoldActiveRef.current = false;
                        onHoverUnit?.(null);
                      }
                    }}
                    onPointerCancel={() => {
                      if (unitHoldTimerRef.current !== null) {
                        window.clearTimeout(unitHoldTimerRef.current);
                        unitHoldTimerRef.current = null;
                      }
                      unitTouchHoldActiveRef.current = false;
                      onHoverUnit?.(null);
                    }}
                    onClick={() => {
                      if (unitSuppressClickRef.current) {
                        unitSuppressClickRef.current = false;
                        return;
                      }
                      onHoverUnit?.(null);
                      if (isCandidate) {
                        onClickHex(unit.q, unit.r);
                      } else if (!isTargeting && onInspectHex) {
                        onInspectHex(unit.q, unit.r);
                      }
                    }}
                  >
                    <div className="jl-mini-body">
                      <span
                        className={`jl-mini-plinth ${m.isBoss ? 'is-boss' : m.elite ? 'is-elite' : 'is-normal'}`}
                        aria-hidden="true"
                      />
                      <div className={`jl-pixel-frame-box ${m.isBoss ? 'is-boss' : 'is-monster'}`}>
                        <img
                          src={assetUrl(`pixel/monster-${m.monsterType}.png`)}
                          alt={m.nameKo}
                          className="jl-pixel-strip"
                          style={{ animationDelay: `${((unit.q * 7 + unit.r * 13) % 4) * -0.22}s` }}
                          draggable={false}
                        />
                      </div>
                      {isDisadvTarget && <span className="jl-disadv-badge">불리!</span>}
                      <div className="jl-mini-hud">
                        <span className={`jl-mini-tier-tag ${m.isBoss ? 'boss' : m.elite ? 'elite' : ''}`}>
                          {m.isBoss ? 'BOSS' : m.elite ? '정예' : '일반'}
                        </span>
                        {m.conditions.length > 0 && (
                          <div className="jl-unit-conds">
                            {m.conditions.slice(0, 2).map((c) => (
                              <span
                                key={c}
                                style={{ backgroundColor: CONDITION_LABEL_KO[c].color }}
                                className="jl-cond-dot"
                                title={CONDITION_LABEL_KO[c].label}
                              />
                            ))}
                          </div>
                        )}
                        <span className="jl-unit-hp-bar monster">
                          <span
                            className="fill"
                            style={{ width: `${Math.round((m.hp / m.maxHp) * 100)}%` }}
                          />
                          <i>{m.hp}</i>
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Layer 3: 플로팅 전투 팝업 */}
            {state.popups.slice(-5).map((pop) => {
              const { x, y } = axialToPixel(pop.q, pop.r);
              return (
                <div
                  key={pop.id}
                  className={`jl-combat-popup tone-${pop.tone}`}
                  style={{
                    left: `${x - bounds.minX + HEX_W / 2}px`,
                    top: `${Math.max(26, y - bounds.minY - 6)}px`,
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

      {/* 보드 우상단 줌 */}
      <div className="jl-board-zoom-ctrls">
        <button
          type="button"
          onClick={() => setUserZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))}
          title="축소"
        >
          -
        </button>
        <button type="button" onClick={() => setUserZoom(1)} title="화면 맞춤">
          맞춤
        </button>
        <button
          type="button"
          onClick={() => setUserZoom((z) => Math.min(1.65, +(z + 0.15).toFixed(2)))}
          title="확대"
        >
          +
        </button>
      </div>
    </div>
  );
};
