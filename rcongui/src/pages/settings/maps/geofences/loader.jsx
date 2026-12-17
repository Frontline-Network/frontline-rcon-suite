import { cmd } from "@/utils/fetchUtils";

export const loader = ({ request }) => cmd.GET_GEOFENCES(request.signal);
