import {
  AdminAddUserToGroupCommand,
  AdminListGroupsForUserCommand,
  AdminRemoveUserFromGroupCommand,
  CognitoIdentityProviderClient,
} from "@aws-sdk/client-cognito-identity-provider";
import { Role } from "@touchstone/shared";
import type { RoleGroups } from "./handlers";

/**
 * Roles are Cognito groups ("teacher", "student"). With email sign-in, a user's
 * Cognito username is their sub, which is the id the API already has.
 */
export class CognitoRoleGroups implements RoleGroups {
  constructor(
    private readonly userPoolId: string,
    private readonly client = new CognitoIdentityProviderClient({}),
  ) {}

  async get(userId: string): Promise<Role[]> {
    const out = await this.client.send(new AdminListGroupsForUserCommand({ UserPoolId: this.userPoolId, Username: userId }));
    return (out.Groups ?? []).flatMap((g) => {
      const role = Role.safeParse(g.GroupName);
      return role.success ? [role.data] : [];
    });
  }

  async add(userId: string, role: Role): Promise<void> {
    await this.client.send(new AdminAddUserToGroupCommand({ UserPoolId: this.userPoolId, Username: userId, GroupName: role }));
  }

  async remove(userId: string, role: Role): Promise<void> {
    await this.client.send(new AdminRemoveUserFromGroupCommand({ UserPoolId: this.userPoolId, Username: userId, GroupName: role }));
  }
}

/** For tests: groups kept in memory. */
export class MemoryRoleGroups implements RoleGroups {
  readonly groups = new Map<string, Set<Role>>();
  async get(userId: string) {
    return [...(this.groups.get(userId) ?? [])];
  }
  async add(userId: string, role: Role) {
    this.groups.set(userId, new Set([...(this.groups.get(userId) ?? []), role]));
  }
  async remove(userId: string, role: Role) {
    this.groups.get(userId)?.delete(role);
  }
}
