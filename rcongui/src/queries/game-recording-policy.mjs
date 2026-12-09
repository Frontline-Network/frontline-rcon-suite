export const RECORDING_POLL_MS = 5_000;

export function isRecordedGame(data) {
  if (!data) return false;
  if (data.recording_state) return data.recording_state === "complete";
  // Older backends: an end time alone also exists on incomplete headers.
  return Boolean(data.end && data.result &&
    data.result.allied != null && data.result.axis != null);
}

export const gameDetailStaleTime = (query) => isRecordedGame(query.state.data) ? 60_000 : 0;
export const gameDetailRefetchInterval = (query) => query.state.data && !isRecordedGame(query.state.data) ? RECORDING_POLL_MS : false;
