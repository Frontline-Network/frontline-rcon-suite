import { cmd } from "@/utils/fetchUtils"
import { getDemoMapLayers, isFakeMode } from "@/mirage/demo-data"

export const loader = async () => {
    const rotation = isFakeMode()
      ? { maps: getDemoMapLayers().slice(0, 3), current_index: 0, next_index: 1 }
      : await cmd.GET_MAP_ROTATION()
    return { rotation }
}
