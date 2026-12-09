import { useQuery } from '@tanstack/react-query';
import { read } from './api';
export const playerLanguageKey = playerId => ['player-language', playerId];
export function usePlayerLanguage(playerId, enabled = true) {
  return useQuery({ queryKey: playerLanguageKey(playerId), enabled: enabled && !!playerId,
    queryFn: () => read('get_player_language', { player_id: playerId }),
    staleTime: 30000, retry: false, refetchOnWindowFocus: false });
}
