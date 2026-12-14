// 마딱 APK 벤치마크 확장: Web Animations API + SVG 기반 영웅 4종·몬스터 고유 전투 모션 FX 엔진
import type { HeroClassId, MonsterTypeId } from '../types/game';

const FX_STORAGE_KEY = 'jl-fx-on';
const SVG_NS = 'http://www.w3.org/2000/svg';

let fxEnabled = true;
try {
  fxEnabled = localStorage.getItem(FX_STORAGE_KEY) !== '0';
} catch {
  fxEnabled = true;
}

const reducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function isFxEnabled(): boolean {
  return fxEnabled && !reducedMotion();
}

export function setFxEnabled(on: boolean): void {
  fxEnabled = on;
  try {
    localStorage.setItem(FX_STORAGE_KEY, on ? '1' : '0');
  } catch {
    /* 저장 실패 무시 */
  }
}

function getFxLayer(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  let layer = document.getElementById('jl-fx-layer');
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'jl-fx-layer';
    document.body.appendChild(layer);
  }
  return layer;
}

function getCenter(el: HTMLElement | null): { x: number; y: number } | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function getMiniMotionTarget(unitEl: HTMLElement | null): HTMLElement | null {
  if (!unitEl) return null;
  return unitEl.querySelector<HTMLElement>('.jl-mini-body') ?? unitEl;
}

/** 손패/바텀시트 카드가 보드로 날아가는 고스트 비행 연출 */
export function flyCardGhost(
  fromEl: HTMLElement | null,
  toRect: DOMRect | { left: number; top: number; width: number; height: number },
  imgSrc: string,
  opts: { dur?: number; tiltDeg?: number } = {},
): void {
  if (!isFxEnabled() || !fromEl || typeof document === 'undefined') return;
  const layer = getFxLayer();
  if (!layer) return;

  const fromRect = fromEl.getBoundingClientRect();
  if (fromRect.width <= 0 || fromRect.height <= 0) return;

  const ghost = document.createElement('img');
  ghost.src = imgSrc;
  ghost.alt = '';
  ghost.className = 'jl-fx-ghost';
  ghost.style.left = `${fromRect.left}px`;
  ghost.style.top = `${fromRect.top}px`;
  ghost.style.width = `${fromRect.width}px`;
  ghost.style.height = `${fromRect.height}px`;
  layer.appendChild(ghost);

  const dx = toRect.left + toRect.width / 2 - (fromRect.left + fromRect.width / 2);
  const dy = toRect.top + toRect.height / 2 - (fromRect.top + fromRect.height / 2);
  const scale = Math.max(0.45, Math.min(1.4, toRect.width / fromRect.width));
  const tilt = opts.tiltDeg ?? 9;

  const anim = ghost.animate(
    [
      { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 0.96 },
      {
        transform: `translate(${dx * 0.55}px, ${dy * 0.55 - 24}px) scale(${scale * 1.12}) rotate(${tilt}deg)`,
        opacity: 1,
        offset: 0.55,
      },
      {
        transform: `translate(${dx}px, ${dy}px) scale(${scale * 0.72}) rotate(${-tilt * 0.4}deg)`,
        opacity: 0,
      },
    ],
    {
      duration: opts.dur ?? 460,
      easing: 'cubic-bezier(0.22, 0.85, 0.36, 1)',
      fill: 'forwards',
    },
  );
  anim.onfinish = () => ghost.remove();
  anim.oncancel = () => ghost.remove();
}

/** 공격자 미니어처 물리 돌진/투척/스매시/캐스팅 모션 */
export function animateUnitLunge(
  unitEl: HTMLElement | null,
  dx: number,
  dy: number,
  style: 'melee' | 'throw' | 'smash' | 'cast',
): void {
  if (!isFxEnabled()) return;
  const target = getMiniMotionTarget(unitEl);
  if (!target) return;

  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;

  if (style === 'melee') {
    const push = Math.min(28, dist * 0.42);
    target.animate(
      [
        { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
        { transform: `translate(${-nx * 7}px, ${-ny * 7}px) scale(0.95) rotate(-5deg)`, offset: 0.22 },
        { transform: `translate(${nx * push}px, ${ny * push - 6}px) scale(1.12) rotate(7deg)`, offset: 0.52 },
        { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
      ],
      { duration: 360, easing: 'cubic-bezier(0.22, 0.85, 0.36, 1)' },
    );
  } else if (style === 'throw') {
    target.animate(
      [
        { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
        { transform: `translate(${-nx * 10}px, ${-ny * 8 - 4}px) scale(1.06) rotate(-14deg)`, offset: 0.28 },
        { transform: `translate(${nx * 12}px, ${ny * 8}px) scale(1.08) rotate(12deg)`, offset: 0.58 },
        { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
      ],
      { duration: 340, easing: 'cubic-bezier(0.22, 0.85, 0.36, 1)' },
    );
  } else if (style === 'smash') {
    const push = Math.min(30, dist * 0.48);
    target.animate(
      [
        { transform: 'translate(0, 0) scale(1)' },
        { transform: `translate(${nx * push * 0.35}px, ${ny * push * 0.35 - 22}px) scale(1.18)`, offset: 0.36 },
        { transform: `translate(${nx * push}px, ${ny * push + 2}px) scale(1.16, 0.92)`, offset: 0.58 },
        { transform: 'translate(0, 0) scale(1)' },
      ],
      { duration: 420, easing: 'cubic-bezier(0.18, 0.9, 0.32, 1)' },
    );
  } else {
    target.animate(
      [
        { transform: 'translate(0, 0) scale(1)', filter: 'brightness(1)' },
        { transform: 'translate(0, -14px) scale(1.1)', filter: 'brightness(1.32) drop-shadow(0 0 14px #c084fc)', offset: 0.45 },
        { transform: 'translate(0, 0) scale(1)', filter: 'brightness(1)' },
      ],
      { duration: 460, easing: 'ease-in-out' },
    );
  }
}

/** 피격자 미니어처 넉백 + 플래시 */
export function animateUnitHit(
  unitEl: HTMLElement | null,
  dx: number,
  dy: number,
  isCrit = false,
): void {
  if (!isFxEnabled()) return;
  const target = getMiniMotionTarget(unitEl);
  if (!target) return;

  const dist = Math.hypot(dx, dy) || 1;
  const kx = (dx / dist) * (isCrit ? 15 : 9);
  const ky = (dy / dist) * (isCrit ? 15 : 9);

  target.animate(
    [
      { transform: 'translate(0, 0)', filter: 'brightness(1)' },
      { transform: `translate(${kx}px, ${ky - 3}px) rotate(${kx >= 0 ? 7 : -7}deg)`, filter: 'brightness(1.9) saturate(1.4)', offset: 0.28 },
      { transform: `translate(${-kx * 0.3}px, ${-ky * 0.3}px)`, filter: 'brightness(1.2)', offset: 0.62 },
      { transform: 'translate(0, 0)', filter: 'brightness(1)' },
    ],
    { duration: isCrit ? 420 : 300, easing: 'ease-out' },
  );
}

/** 폭발/치명타 시 보드 뷰포트 진동 */
export function shakeBoard(intensity = 5): void {
  if (!isFxEnabled() || typeof document === 'undefined') return;
  const vp = document.querySelector<HTMLElement>('.jl-board-viewport');
  if (!vp) return;
  const s = Math.min(10, Math.max(2, intensity));
  vp.animate(
    [
      { transform: 'translate(0, 0)' },
      { transform: `translate(${-s}px, ${s * 0.6}px)` },
      { transform: `translate(${s}px, ${-s * 0.7}px)` },
      { transform: `translate(${-s * 0.6}px, ${-s * 0.4}px)` },
      { transform: `translate(${s * 0.4}px, ${s * 0.3}px)` },
      { transform: 'translate(0, 0)' },
    ],
    { duration: 280, easing: 'ease-out' },
  );
}

/** 다방향 파티클 방출 */
function spawnParticles(
  layer: HTMLElement,
  cx: number,
  cy: number,
  count: number,
  colors: string[],
  opts: { radius?: number; size?: number; dur?: number; shape?: 'spark' | 'shard' | 'orb' } = {},
): void {
  const rad = opts.radius ?? 56;
  const size = opts.size ?? 7;
  const dur = opts.dur ?? 480;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const dist = rad * (0.55 + Math.random() * 0.65);
    const p = document.createElement('div');
    p.className = `jl-fx-particle shape-${opts.shape ?? 'spark'}`;
    const col = colors[i % colors.length];
    p.style.left = `${cx}px`;
    p.style.top = `${cy}px`;
    p.style.width = `${size}px`;
    p.style.height = `${size}px`;
    p.style.background = col;
    p.style.boxShadow = `0 0 10px ${col}`;
    layer.appendChild(p);

    const anim = p.animate(
      [
        { transform: 'translate(-50%, -50%) scale(1.1) rotate(0deg)', opacity: 1 },
        {
          transform: `translate(calc(-50% + ${Math.cos(angle) * dist}px), calc(-50% + ${Math.sin(angle) * dist}px)) scale(0.25) rotate(${i * 45}deg)`,
          opacity: 0,
        },
      ],
      { duration: dur + Math.random() * 140, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
    );
    anim.onfinish = () => p.remove();
    anim.oncancel = () => p.remove();
  }
}

/** SVG 기반 무기/마법 커스텀 아트워크 노드 생성 */
function createFxSvg(size: number, innerMarkup: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', 'jl-fx-svg');
  svg.style.width = `${size}px`;
  svg.style.height = `${size}px`;
  svg.innerHTML = innerMarkup;
  return svg;
}

/** 공격/치유 발사체 광선 연출 (출발 칸 -> 목표 칸) */
export function spawnProjectileFx(
  fromHexEl: HTMLElement | null,
  toHexEl: HTMLElement | null,
  color = '#f97316',
): void {
  if (!isFxEnabled() || !fromHexEl || !toHexEl || typeof document === 'undefined') return;
  const layer = getFxLayer();
  if (!layer) return;

  const p1 = getCenter(fromHexEl);
  const p2 = getCenter(toHexEl);
  if (!p1 || !p2) return;

  const bolt = document.createElement('div');
  bolt.className = 'jl-fx-bolt';
  bolt.style.left = `${p1.x}px`;
  bolt.style.top = `${p1.y}px`;
  bolt.style.background = color;
  bolt.style.boxShadow = `0 0 18px ${color}, 0 0 6px #fff`;
  layer.appendChild(bolt);

  const anim = bolt.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.7)', opacity: 1 },
      { transform: `translate(${p2.x - p1.x}px, ${p2.y - p1.y}px) translate(-50%, -50%) scale(1.4)`, opacity: 0.95, offset: 0.75 },
      { transform: `translate(${p2.x - p1.x}px, ${p2.y - p1.y}px) translate(-50%, -50%) scale(0.4)`, opacity: 0 },
    ],
    { duration: 340, easing: 'cubic-bezier(0.22, 0.85, 0.36, 1)', fill: 'forwards' },
  );
  anim.onfinish = () => bolt.remove();
  anim.oncancel = () => bolt.remove();
}

/** 육각 칸 위 충격파 + 떠오르는 텍스트 팝업 (치명타/피해/치유/루팅) */
export function spawnHexImpactFx(
  hexEl: HTMLElement | null,
  text: string,
  color: string,
  isMajor = false,
): void {
  if (!isFxEnabled() || !hexEl || typeof document === 'undefined') return;
  const layer = getFxLayer();
  if (!layer) return;

  const c = getCenter(hexEl);
  if (!c) return;

  const ring = document.createElement('div');
  ring.className = 'jl-fx-ring';
  ring.style.left = `${c.x}px`;
  ring.style.top = `${c.y}px`;
  ring.style.borderColor = color;
  layer.appendChild(ring);

  const ringAnim = ring.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.35)', opacity: 0.96 },
      { transform: `translate(-50%, -50%) scale(${isMajor ? 2.15 : 1.5})`, opacity: 0 },
    ],
    { duration: isMajor ? 720 : 520, easing: 'ease-out', fill: 'forwards' },
  );
  ringAnim.onfinish = () => ring.remove();
  ringAnim.oncancel = () => ring.remove();

  const pop = document.createElement('div');
  pop.className = `jl-fx-pop ${isMajor ? 'major' : ''}`;
  pop.style.left = `${c.x}px`;
  pop.style.top = `${c.y}px`;
  pop.style.borderColor = color;
  pop.textContent = text;
  layer.appendChild(pop);

  const popAnim = pop.animate(
    [
      { transform: 'translate(-50%, -25%) scale(0.75)', opacity: 0 },
      { transform: 'translate(-50%, -85%) scale(1.06)', opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%, -145%) scale(0.98)', opacity: 0 },
    ],
    {
      duration: isMajor ? 1200 : 920,
      easing: 'cubic-bezier(0.22, 0.85, 0.36, 1)',
      fill: 'forwards',
    },
  );
  popAnim.onfinish = () => pop.remove();
  popAnim.oncancel = () => pop.remove();
}

export interface HeroAttackFxOpts {
  attackerEl?: HTMLElement | null;
  targetEl?: HTMLElement | null;
  ranged: boolean;
  pull?: boolean;
  isCrit: boolean;
  isMiss: boolean;
  modLabel: string;
  damageText?: string;
}

/** 영웅 4종(붉은 경비병·손도끼·파괴자·공허의 감시자) 고유 공격 모션 & FX */
export function spawnHeroAttackMotionFx(
  heroClass: HeroClassId,
  fromHexEl: HTMLElement | null,
  toHexEl: HTMLElement | null,
  opts: HeroAttackFxOpts,
): void {
  if (!isFxEnabled() || typeof document === 'undefined') return;
  const layer = getFxLayer();
  if (!layer) return;

  const p1 = getCenter(fromHexEl) ?? getCenter(opts.attackerEl ?? null);
  const p2 = getCenter(toHexEl) ?? getCenter(opts.targetEl ?? null);
  if (!p1 || !p2) return;

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const impactDelay = opts.ranged ? 220 : 140;

  // 1. 공격자 모션
  const lungeStyle: 'melee' | 'throw' | 'smash' | 'cast' =
    heroClass === 'ha'
      ? 'throw'
      : heroClass === 'de'
        ? 'smash'
        : heroClass === 'vw'
          ? 'cast'
          : opts.ranged
            ? 'throw'
            : 'melee';
  animateUnitLunge(opts.attackerEl ?? null, dx, dy, lungeStyle);

  // 2. 직업별 고유 무기/마법 비주얼 FX
  if (heroClass === 'rg') {
    if (opts.ranged) {
      // 사슬 낫(점선 사슬 라인 + 회전 화염 초승달 낫) 직선 비행 -> 끌기 시 반동
      const dist = Math.max(24, Math.hypot(dx, dy));
      const chain = document.createElement('div');
      chain.className = 'jl-fx-chain';
      chain.style.left = `${p1.x}px`;
      chain.style.top = `${p1.y}px`;
      chain.style.width = `${dist}px`;
      chain.style.transform = `translate(0, -50%) rotate(${angleDeg}deg)`;
      layer.appendChild(chain);
      const cAnim = chain.animate(
        [
          { transform: `translate(0, -50%) rotate(${angleDeg}deg) scaleX(0.1)`, opacity: 0.9 },
          { transform: `translate(0, -50%) rotate(${angleDeg}deg) scaleX(1)`, opacity: 1, offset: 0.55 },
          { transform: `translate(0, -50%) rotate(${angleDeg}deg) scaleX(${opts.pull ? 0.2 : 1})`, opacity: 0 },
        ],
        { duration: 420, easing: 'ease-out', fill: 'forwards' },
      );
      cAnim.onfinish = () => chain.remove();

      const sickle = createFxSvg(
        56,
        `<path d="M22 78 C22 30, 62 12, 86 30 C64 34, 48 52, 42 78 Z" fill="#fb923c" stroke="#fef08a" stroke-width="4"/><circle cx="32" cy="78" r="6" fill="#fde047"/>`,
      );
      sickle.style.left = `${p1.x}px`;
      sickle.style.top = `${p1.y}px`;
      layer.appendChild(sickle);
      const sAnim = sickle.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.7) rotate(0deg)', opacity: 1 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.2) rotate(360deg)`, opacity: 1, offset: 0.58 },
          {
            transform: opts.pull
              ? `translate(calc(-50% + ${dx * 0.25}px), calc(-50% + ${dy * 0.25}px)) scale(0.85) rotate(540deg)`
              : `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.5) rotate(540deg)`,
            opacity: 0,
          },
        ],
        { duration: 420, easing: 'cubic-bezier(0.22, 0.85, 0.36, 1)', fill: 'forwards' },
      );
      sAnim.onfinish = () => sickle.remove();
    } else {
      // 2중 화염 초승달 베기 아크
      const slash = createFxSvg(
        104,
        `<path d="M12 68 Q50 4 90 52 Q54 24 18 78 Z" fill="rgba(251,146,60,0.92)" stroke="#fef08a" stroke-width="3"/><path d="M20 80 Q58 26 92 66 Q58 46 28 88 Z" fill="rgba(239,68,68,0.88)"/>`,
      );
      slash.style.left = `${p2.x}px`;
      slash.style.top = `${p2.y}px`;
      layer.appendChild(slash);
      const anim = slash.animate(
        [
          { transform: `translate(-50%, -50%) rotate(${angleDeg - 65}deg) scale(0.55)`, opacity: 0 },
          { transform: `translate(-50%, -50%) rotate(${angleDeg + 15}deg) scale(1.18)`, opacity: 1, offset: 0.42 },
          { transform: `translate(-50%, -50%) rotate(${angleDeg + 75}deg) scale(1.32)`, opacity: 0 },
        ],
        { duration: 360, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
      );
      anim.onfinish = () => slash.remove();
    }
    setTimeout(() => spawnParticles(layer, p2.x, p2.y, 10, ['#f97316', '#facc15', '#ef4444'], { radius: 52, size: 7 }), impactDelay);
  } else if (heroClass === 'ha') {
    // 720도 회전 쌍날 투척 도끼 포물선 비행
    const axe = createFxSvg(
      52,
      `<rect x="45" y="16" width="10" height="70" rx="4" fill="#92400e" stroke="#f59e0b" stroke-width="2"/><path d="M46 18 C22 10, 12 26, 22 44 L46 38 Z" fill="#e2e8f0" stroke="#38bdf8" stroke-width="3"/><path d="M54 18 C78 10, 88 26, 78 44 L54 38 Z" fill="#cbd5e1" stroke="#38bdf8" stroke-width="3"/>`,
    );
    axe.style.left = `${p1.x}px`;
    axe.style.top = `${p1.y}px`;
    layer.appendChild(axe);
    const arcLift = Math.min(44, Math.max(18, Math.hypot(dx, dy) * 0.2));
    const axeAnim = axe.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.85) rotate(0deg)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5 - arcLift}px)) scale(1.22) rotate(360deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.05) rotate(720deg)`, opacity: 0.95, offset: 0.9 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.6) rotate(780deg)`, opacity: 0 },
      ],
      { duration: 310, easing: 'cubic-bezier(0.22, 0.85, 0.36, 1)', fill: 'forwards' },
    );
    axeAnim.onfinish = () => axe.remove();

    setTimeout(() => {
      const cross = createFxSvg(
        82,
        `<path d="M50 4 L58 42 L96 50 L58 58 L50 96 L42 58 L4 50 L42 42 Z" fill="#e0f2fe" stroke="#38bdf8" stroke-width="3"/>`,
      );
      cross.style.left = `${p2.x}px`;
      cross.style.top = `${p2.y}px`;
      layer.appendChild(cross);
      const ca = cross.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.4) rotate(0deg)', opacity: 1 },
          { transform: 'translate(-50%, -50%) scale(1.15) rotate(25deg)', opacity: 0 },
        ],
        { duration: 280, easing: 'ease-out', fill: 'forwards' },
      );
      ca.onfinish = () => cross.remove();
      spawnParticles(layer, p2.x, p2.y, 8, ['#38bdf8', '#e0f2fe', '#93c5fd'], { radius: 46, size: 6, shape: 'shard' });
    }, impactDelay);
  } else if (heroClass === 'de') {
    // 파괴자 건틀릿 폭발 스매시 + 이중 충격파 + 파편 비산 + 보드 셰이크
    setTimeout(() => {
      shakeBoard(opts.isCrit ? 8 : 5);
      const core = createFxSvg(
        112,
        `<circle cx="50" cy="50" r="34" fill="rgba(249,115,22,0.55)" stroke="#fef08a" stroke-width="5"/><circle cx="50" cy="50" r="18" fill="#fff7ed"/>`,
      );
      core.style.left = `${p2.x}px`;
      core.style.top = `${p2.y}px`;
      layer.appendChild(core);
      const ca = core.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.35)', opacity: 1 },
          { transform: 'translate(-50%, -50%) scale(1.25)', opacity: 0.9, offset: 0.45 },
          { transform: 'translate(-50%, -50%) scale(1.55)', opacity: 0 },
        ],
        { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
      );
      ca.onfinish = () => core.remove();
      spawnHexWaveFx(toHexEl, '#facc15');
      spawnParticles(layer, p2.x, p2.y, 12, ['#f97316', '#facc15', '#94a3b8', '#ea580c'], {
        radius: 68,
        size: 8,
        dur: 540,
        shape: 'shard',
      });
    }, impactDelay);
  } else {
    // 공허의 감시자: 보라 공허 구체 비행 + 회전 마법진 룬 + 암흑 입자
    const orb = document.createElement('div');
    orb.className = 'jl-fx-void-orb';
    orb.style.left = `${p1.x}px`;
    orb.style.top = `${p1.y}px`;
    layer.appendChild(orb);
    const perpX = -dy * 0.16;
    const perpY = dx * 0.16;
    const oa = orb.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.6)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx * 0.5 + perpX}px), calc(-50% + ${dy * 0.5 + perpY}px)) scale(1.35)`, opacity: 1, offset: 0.52 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.9)`, opacity: 0 },
      ],
      { duration: 300, easing: 'ease-in-out', fill: 'forwards' },
    );
    oa.onfinish = () => orb.remove();

    setTimeout(() => {
      const rune = createFxSvg(
        96,
        `<circle cx="50" cy="50" r="40" fill="rgba(147,51,234,0.22)" stroke="#c084fc" stroke-width="3" stroke-dasharray="10 6"/><polygon points="50,14 82,70 18,70" fill="none" stroke="#e9d5ff" stroke-width="2.5"/><circle cx="50" cy="50" r="14" fill="rgba(192,132,252,0.55)"/>`,
      );
      rune.style.left = `${p2.x}px`;
      rune.style.top = `${p2.y}px`;
      layer.appendChild(rune);
      const ra = rune.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.4) rotate(0deg)', opacity: 0.95 },
          { transform: 'translate(-50%, -50%) scale(1.22) rotate(120deg)', opacity: 0 },
        ],
        { duration: 520, easing: 'ease-out', fill: 'forwards' },
      );
      ra.onfinish = () => rune.remove();
      spawnParticles(layer, p2.x, p2.y, 10, ['#c084fc', '#a855f7', '#38bdf8'], {
        radius: 52,
        size: 7,
        shape: 'orb',
      });
    }, impactDelay);
  }

  // 3. 피격 반동 + 충격파 + 데미지/보정 팝업
  const impactColor = opts.isCrit
    ? '#facc15'
    : opts.isMiss
      ? '#94a3b8'
      : heroClass === 'ha'
        ? '#38bdf8'
        : heroClass === 'vw'
          ? '#c084fc'
          : '#f87171';

  setTimeout(() => {
    if (!opts.isMiss) {
      animateUnitHit(opts.targetEl ?? null, dx, dy, opts.isCrit);
      if (opts.isCrit) shakeBoard(6);
    }
    const label = opts.isCrit
      ? `치명타 ×2! ${opts.damageText ?? ''}`.trim()
      : opts.isMiss
        ? '무효 ×0'
        : `${opts.modLabel}${opts.damageText ? ` (${opts.damageText})` : ''}`;
    spawnHexImpactFx(toHexEl, label, impactColor, opts.isCrit);
  }, impactDelay);
}

/** 몬스터 종류별 공격 모션 & FX (근접 발톱 / 원거리·보스 독성·암흑 투사체) */
export function spawnMonsterAttackMotionFx(
  monsterType: MonsterTypeId,
  fromHexEl: HTMLElement | null,
  toHexEl: HTMLElement | null,
  opts: {
    attackerEl?: HTMLElement | null;
    targetEl?: HTMLElement | null;
    ranged: boolean;
    isCrit: boolean;
    isMiss: boolean;
    damageText: string;
  },
): void {
  if (!isFxEnabled() || typeof document === 'undefined') return;
  const layer = getFxLayer();
  if (!layer) return;

  const p1 = getCenter(fromHexEl) ?? getCenter(opts.attackerEl ?? null);
  const p2 = getCenter(toHexEl) ?? getCenter(opts.targetEl ?? null);
  if (!p1 || !p2) return;

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const delay = opts.ranged ? 220 : 140;

  animateUnitLunge(opts.attackerEl ?? null, dx, dy, opts.ranged ? 'cast' : 'melee');

  if (opts.ranged || monsterType === 'blood_tumor') {
    const col = monsterType === 'giant_viper' ? '#4ade80' : monsterType === 'blood_tumor' ? '#ef4444' : '#a855f7';
    spawnProjectileFx(fromHexEl ?? opts.attackerEl ?? null, toHexEl ?? opts.targetEl ?? null, col);
    setTimeout(() => spawnParticles(layer, p2.x, p2.y, 8, [col, '#fca5a5'], { radius: 44, size: 6, shape: 'orb' }), delay);
  } else {
    // 3줄 붉은 발톱/무기 할퀴기 SVG 슬래시
    const claw = createFxSvg(
      88,
      `<path d="M16 24 L84 72 M10 46 L76 86 M32 12 L90 54" stroke="#ef4444" stroke-width="6" stroke-linecap="round"/><path d="M16 24 L84 72 M10 46 L76 86" stroke="#fecaca" stroke-width="2" stroke-linecap="round"/>`,
    );
    claw.style.left = `${p2.x}px`;
    claw.style.top = `${p2.y}px`;
    layer.appendChild(claw);
    const ca = claw.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.55)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1.12)', opacity: 1, offset: 0.45 },
        { transform: 'translate(-50%, -50%) scale(1.25)', opacity: 0 },
      ],
      { duration: 320, easing: 'ease-out', fill: 'forwards' },
    );
    ca.onfinish = () => claw.remove();
  }

  setTimeout(() => {
    if (!opts.isMiss) {
      animateUnitHit(opts.targetEl ?? null, dx, dy, opts.isCrit);
      if (opts.isCrit) shakeBoard(5);
    }
    spawnHexImpactFx(
      toHexEl ?? opts.targetEl ?? null,
      opts.isMiss ? '빗나감' : opts.damageText,
      opts.isCrit ? '#facc15' : opts.isMiss ? '#94a3b8' : '#ef4444',
      opts.isCrit,
    );
  }, delay);
}

/** 치유 시 상승하는 녹색·황금 회복 입자 연출 */
export function spawnHealSparkleFx(toHexEl: HTMLElement | null, amount: number): void {
  if (!isFxEnabled() || !toHexEl || typeof document === 'undefined') return;
  const layer = getFxLayer();
  if (!layer) return;
  const c = getCenter(toHexEl);
  if (!c) return;

  for (let i = 0; i < 8; i++) {
    const sp = document.createElement('div');
    sp.className = 'jl-fx-heal-plus';
    sp.textContent = '+';
    sp.style.left = `${c.x + (Math.random() - 0.5) * 44}px`;
    sp.style.top = `${c.y + 12}px`;
    sp.style.color = i % 2 === 0 ? '#4ade80' : '#fde047';
    layer.appendChild(sp);

    const a = sp.animate(
      [
        { transform: 'translate(-50%, 0) scale(0.8)', opacity: 0 },
        { transform: 'translate(-50%, -22px) scale(1.2)', opacity: 1, offset: 0.35 },
        { transform: 'translate(-50%, -54px) scale(0.9)', opacity: 0 },
      ],
      { duration: 760 + i * 50, easing: 'ease-out', fill: 'forwards' },
    );
    a.onfinish = () => sp.remove();
  }

  spawnHexImpactFx(toHexEl, `치유 +${amount}`, '#4ade80');
}

/** 방어/원소/문 열기 파동 */
export function spawnHexWaveFx(hexEl: HTMLElement | null, color = '#38bdf8'): void {
  if (!isFxEnabled() || !hexEl || typeof document === 'undefined') return;
  const layer = getFxLayer();
  if (!layer) return;

  const c = getCenter(hexEl);
  if (!c) return;

  const wave = document.createElement('div');
  wave.className = 'jl-fx-ring';
  wave.style.left = `${c.x}px`;
  wave.style.top = `${c.y}px`;
  wave.style.borderColor = color;
  wave.style.boxShadow = `0 0 22px ${color}`;
  layer.appendChild(wave);

  const anim = wave.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.45)', opacity: 0.95 },
      { transform: 'translate(-50%, -50%) scale(2.0)', opacity: 0 },
    ],
    { duration: 640, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
  );
  anim.onfinish = () => wave.remove();
  anim.oncancel = () => wave.remove();
}
