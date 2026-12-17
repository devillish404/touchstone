import { z } from "zod";
import { Id } from "./common";

/**
 * People. Both roles log in with Cognito.
 * In the demo every account (name, email) is mock data. The only real data
 * in the project is the answer scripts, and they never carry a name.
 */

export const Role = z.enum(["teacher", "student"]);
export type Role = z.infer<typeof Role>;

export const User = z.object({
  id: Id, // Cognito sub
  role: Role,
  displayName: z.string().min(1).max(100),
  email: z.email(),
});
export type User = z.infer<typeof User>;
