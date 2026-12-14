import { createInitialCampaign } from '../engine/battleEngine';
import type { BattleState, CampaignProgress, HeroClassId } from '../types/game';

const CAMPAIGN_KEY_V2 = 'jotl_campaign_v2';
const CAMPAIGN_KEY_V1 = 'jotl_campaign_v1';
const ACTIVE_BATTLE_KEY = 'jotl_active_battle_v1';

export interface SavedBattleSummary {
  savedAt: number;
  scenarioId: 1 | 2 | 3 | 4 | 5;
  round: number;
  heroes: HeroClassId[];
}

export function loadCampaignProgress(): CampaignProgress {
  const base = createInitialCampaign();
  try {
    const rawV2 = localStorage.getItem(CAMPAIGN_KEY_V2);
    const raw = rawV2 ?? localStorage.getItem(CAMPAIGN_KEY_V1);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<CampaignProgress>;
    return {
      ...base,
      ...parsed,
      heroGold: { ...base.heroGold, ...parsed.heroGold },
      heroXp: { ...base.heroXp, ...parsed.heroXp },
      heroChecks: { ...base.heroChecks, ...parsed.heroChecks },
      heroPerks: { ...base.heroPerks, ...parsed.heroPerks },
      heroOwnedItems: { ...base.heroOwnedItems, ...parsed.heroOwnedItems },
      heroEquippedItems: { ...base.heroEquippedItems, ...parsed.heroEquippedItems },
      records: {
        wins: parsed.records?.wins ?? 0,
        losses: parsed.records?.losses ?? 0,
        history: Array.isArray(parsed.records?.history) ? parsed.records.history : [],
      },
    };
  } catch {
    return base;
  }
}

export function saveCampaignProgress(campaign: CampaignProgress): void {
  try {
    localStorage.setItem(CAMPAIGN_KEY_V2, JSON.stringify(campaign));
  } catch {
    /* 저장 실패 무시 */
  }
}

export function saveActiveBattle(state: BattleState): void {
  try {
    if (state.phase === 'victory' || state.phase === 'defeat') {
      localStorage.removeItem(ACTIVE_BATTLE_KEY);
      return;
    }
    const payload = {
      savedAt: Date.now(),
      state,
    };
    localStorage.setItem(ACTIVE_BATTLE_KEY, JSON.stringify(payload));
  } catch {
    /* 저장 실패 무시 */
  }
}

export function clearActiveBattle(): void {
  try {
    localStorage.removeItem(ACTIVE_BATTLE_KEY);
  } catch {
    /* 무시 */
  }
}

export function loadActiveBattle(): { summary: SavedBattleSummary; state: BattleState } | null {
  try {
    const raw = localStorage.getItem(ACTIVE_BATTLE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; state?: BattleState };
    if (!parsed.state || !Array.isArray(parsed.state.heroes) || !Array.isArray(parsed.state.tiles)) {
      return null;
    }
    return {
      summary: {
        savedAt: parsed.savedAt ?? Date.now(),
        scenarioId: parsed.state.scenarioId,
        round: parsed.state.round,
        heroes: parsed.state.heroes.map((h) => h.heroClass),
      },
      state: parsed.state,
    };
  } catch {
    return null;
  }
}
