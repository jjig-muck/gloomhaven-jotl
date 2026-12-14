import type { ConditionType, ElementType } from '../types/game';

/** GitHub Pages 하위 경로 호환 에셋 경로 반환 */
export function assetUrl(relPath: string): string {
  return `./assets/${relPath}`;
}

export const ELEMENT_META: Record<ElementType, { labelKo: string; color: string; symbol: string }> = {
  fire: { labelKo: '화염', color: '#ef4444', symbol: '🔥' },
  ice: { labelKo: '냉기', color: '#38bdf8', symbol: '❄️' },
  air: { labelKo: '바람', color: '#cbd5e1', symbol: '💨' },
  earth: { labelKo: '대지', color: '#84cc16', symbol: '🪨' },
  light: { labelKo: '빛', color: '#facc15', symbol: '☀️' },
  dark: { labelKo: '어둠', color: '#a855f7', symbol: '🌑' },
};

export const CONDITION_LABEL_KO: Record<ConditionType, { label: string; color: string }> = {
  poison: { label: '중독', color: '#4ade80' },
  wound: { label: '부상', color: '#f97316' },
  stun: { label: '기절', color: '#60a5fa' },
  disarm: { label: '무장해제', color: '#94a3b8' },
  immobilize: { label: '이동불가', color: '#f87171' },
  muddle: { label: '혼란', color: '#c084fc' },
  strengthen: { label: '강화', color: '#fbbf24' },
};
