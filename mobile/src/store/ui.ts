import { create } from 'zustand';

/** Small, non-persisted UI state (which overlay is open). */
interface UiState {
  twOpen: boolean;
  twMode: 'nudge' | 'chat';
  matchId: string | null;
  openTw: (mode: 'nudge' | 'chat') => void;
  closeTw: () => void;
  showMatch: (id: string) => void;
  hideMatch: () => void;
}

export const useUi = create<UiState>()((set) => ({
  twOpen: false,
  twMode: 'nudge',
  matchId: null,
  openTw: (twMode) => set({ twOpen: true, twMode }),
  closeTw: () => set({ twOpen: false }),
  showMatch: (matchId) => set({ matchId }),
  hideMatch: () => set({ matchId: null }),
}));
