import { fixtureSource } from "./fixture-source";
import type { DataSource } from "./source";

/**
 * The one place screens get data from. Fixture mode only for now; the live
 * source (API Gateway → Lambda) plugs in here behind the same functions.
 */
export const data: DataSource = fixtureSource;

export * from "./source";
