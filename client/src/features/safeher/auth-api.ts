// Client for the SafeHer authentication API (staff sign-in only: survivors never need an account).
// Security notes:
//  - The session lives in an HttpOnly cookie that page scripts cannot read.
//  - The CSRF token is kept in memory only (never in localStorage or sessionStorage).
//  - The server base URL must use the same host name as this site (localhost, not 127.0.0.1)
//    so the browser sends the session cookie.

export type AuthRole = "ADMIN" | "ORGANIZATION";

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: AuthRole;
  organization: { id: string; slug: string; name: string } | null;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

const API_URL: string = (import.meta.env["VITE_API_URL"] as string | undefined) ?? "http://localhost:4000";

let csrfToken: string | null = null;

async function call(path: string, method: "GET" | "POST", body?: unknown, keepalive = false): Promise<Response> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET" && csrfToken) headers["X-CSRF-Token"] = csrfToken;
  const init: RequestInit = { method, credentials: "include", headers, keepalive };
  if (body !== undefined) init.body = JSON.stringify(body);
  return fetch(`${API_URL}/api${path}`, init);
}

async function toApiError(res: Response): Promise<ApiError> {
  try {
    const data = (await res.json()) as { error?: { code?: string; message?: string } };
    return new ApiError(res.status, data.error?.code ?? "ERROR", data.error?.message ?? "Request failed.");
  } catch {
    return new ApiError(res.status, "ERROR", "Request failed.");
  }
}

export async function login(email: string, password: string): Promise<AuthUser> {
  const res = await call("/auth/login", "POST", { email, password });
  if (!res.ok) throw await toApiError(res);
  const data = (await res.json()) as { user: AuthUser; csrfToken: string };
  csrfToken = data.csrfToken;
  return data.user;
}

/** Returns the signed-in user, or null when signed out or the server cannot be reached. */
export async function fetchSession(): Promise<AuthUser | null> {
  try {
    const res = await call("/auth/me", "GET");
    if (!res.ok) {
      csrfToken = null;
      return null;
    }
    const data = (await res.json()) as { user: AuthUser; csrfToken: string };
    csrfToken = data.csrfToken;
    return data.user;
  } catch {
    return null;
  }
}

export async function logout(options: { keepalive?: boolean } = {}): Promise<void> {
  try {
    let res = await call("/auth/logout", "POST", undefined, options.keepalive ?? false);
    if (res.status === 403) {
      // Stale CSRF token (for example after a page reload): refresh it once and retry.
      await fetchSession();
      res = await call("/auth/logout", "POST", undefined, options.keepalive ?? false);
    }
  } catch {
    // The server is unreachable; the local session is cleared regardless.
  } finally {
    csrfToken = null;
  }
}
