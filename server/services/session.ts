import { auth } from "@/auth";
import {
  resolveTenantContextForSession,
  type TenantContext,
} from "@/server/services/tenancy";

export class AuthenticationRequiredError extends Error {
  constructor() {
    super("Authentication is required");
    this.name = "AuthenticationRequiredError";
  }
}

export async function getCurrentUserContext(): Promise<TenantContext | null> {
  const session = await auth();
  const userId = session?.user?.id;

  if (!userId) {
    return null;
  }

  return resolveTenantContextForSession({
    userId,
    activeTenantId: session.user?.activeTenantId,
    email: session.user?.email,
    name: session.user?.name,
    actorUserId: userId,
  });
}

export async function requireCurrentUserContext() {
  const context = await getCurrentUserContext();

  if (!context) {
    throw new AuthenticationRequiredError();
  }

  return context;
}
