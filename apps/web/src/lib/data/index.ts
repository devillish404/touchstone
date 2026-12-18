import { liveSource } from "./live-source";
import type { DataSource } from "./source";

/** The one place screens get data from: API Gateway → Lambda, as the signed-in person. */
export const data: DataSource = liveSource;

export * from "./source";
