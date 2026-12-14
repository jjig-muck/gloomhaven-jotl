// 마딱 APK(fx.js) 벤치마크: Web Animations API 기반 비차단 전투 연출 엔진
const FX_STORAGE_KEY = 'jl-fx-on';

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

/** 공격/치유 발사체 광선 연출 (출발 칸 -> 목표 칸) */
export function spawnProjectileFx(
  fromHexEl: HTMLElement | null,
  toHexEl: HTMLElement | null,
  color = '#f97316',
): void {
  if (!isFxEnabled() || !fromHexEl || !toHexEl || typeof document === 'undefined') return;
  const layer = getFxLayer();
  if (!layer) return;

  const r1 = fromHexEl.getBoundingClientRect();
  const r2 = toHexEl.getBoundingClientRect();
  if (r1.width <= 0 || r2.width <= 0) return;

  const x1 = r1.left + r1.width / 2;
  const y1 = r1.top + r1.height / 2;
  const x2 = r2.left + r2.width / 2;
  const y2 = r2.top + r2.height / 2;

  const bolt = document.createElement('div');
  bolt.className = 'jl-fx-bolt';
  bolt.style.left = `${x1}px`;
  bolt.style.top = `${y1}px`;
  bolt.style.background = color;
  bolt.style.boxShadow = `0 0 18px ${color}, 0 0 6px #fff`;
  layer.appendChild(bolt);

  const anim = bolt.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.7)', opacity: 1 },
      { transform: `translate(${x2 - x1}px, ${y2 - y1}px) translate(-50%, -50%) scale(1.4)`, opacity: 0.95, offset: 0.75 },
      { transform: `translate(${x2 - x1}px, ${y2 - y1}px) translate(-50%, -50%) scale(0.4)`, opacity: 0 },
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

  const rect = hexEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;

  const ring = document.createElement('div');
  ring.className = 'jl-fx-ring';
  ring.style.left = `${cx}px`;
  ring.style.top = `${cy}px`;
  ring.style.borderColor = color;
  layer.appendChild(ring);

  const ringAnim = ring.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.35)', opacity: 0.96 },
      { transform: `translate(-50%, -50%) scale(${isMajor ? 2.1 : 1.5})`, opacity: 0 },
    ],
    { duration: isMajor ? 720 : 520, easing: 'ease-out', fill: 'forwards' },
  );
  ringAnim.onfinish = () => ring.remove();
  ringAnim.oncancel = () => ring.remove();

  const pop = document.createElement('div');
  pop.className = `jl-fx-pop ${isMajor ? 'major' : ''}`;
  pop.style.left = `${cx}px`;
  pop.style.top = `${cy}px`;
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

/** 방어/원소/문 열기 파동 */
export function spawnHexWaveFx(hexEl: HTMLElement | null, color = '#38bdf8'): void {
  if (!isFxEnabled() || !hexEl || typeof document === 'undefined') return;
  const layer = getFxLayer();
  if (!layer) return;

  const rect = hexEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const wave = document.createElement('div');
  wave.className = 'jl-fx-ring';
  wave.style.left = `${rect.left + rect.width / 2}px`;
  wave.style.top = `${rect.top + rect.height / 2}px`;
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
