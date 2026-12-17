import { isLive } from "@/lib/config";

import { fixtureSource } from "./fixture-source";
import { liveSource } from "./live-source";
import type { DataSource } from "./source";

/**
 * The one place screens get data from. NEXT_PUBLIC_DATA_MODE picks the source:
 * fixture (synthetic demo, no AWS; the default) or live (API Gateway → Lambda).
 */
export const data: DataSource = isLive ? liveSource : fixtureSource;

export * from "./source";
