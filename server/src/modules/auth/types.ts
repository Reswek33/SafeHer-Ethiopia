import type { Role, UserRecord } from "../../store/types.js";

export interface AuthContext {
  user: UserRecord;
  sessionId: string;
  csrfToken: string;
}

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  organization: { id: string; slug: string; name: string } | null;
}

/** Explicit allow-list of account fields that may leave the server. Never includes passwordHash. */
export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    organization: user.organization
      ? { id: user.organization.id, slug: user.organization.slug, name: user.organization.name }
      : null,
  };
}
