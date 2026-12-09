import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { useGlobalStore } from '@/stores/global-state';
import { cmd } from '@/utils/fetchUtils';
import { copy } from './copy';

// Profile responses do not embed comments; every profile surface uses this source.
export function usePlayerNotes(playerId, enabled = true) {
  const { permissions } = useAuth();
  const server = useGlobalStore(state => state.serverState?.server_number);
  const canRead = !!permissions?.is_superuser || !!permissions?.permissions?.some(p => p.permission === 'can_view_player_comments');
  const canWrite = !!permissions?.is_superuser || !!permissions?.permissions?.some(p => p.permission === 'can_add_player_comments');
  const queryKey = ['player', 'comments', playerId, server];
  const query = useQuery({ queryKey, enabled: enabled && canRead && !!playerId,
    queryFn: async ({ signal }) => {
      const result = await cmd.GET_PLAYER_COMMENTS({ params: { player_id: playerId }, signal, throwRouteError: false });
      if (!Array.isArray(result)) throw new Error(copy('Die Antwort enthält keine lesbare Notizliste.'));
      return result;
    }, retry: false, staleTime: 30000, refetchOnWindowFocus: false });
  return { ...query, data: canRead && Array.isArray(query.data) ? query.data : [], canRead, canWrite, queryKey };
}
