// Use Vercel's same-origin /api rewrites in production and Vite's local
// proxy in development. An optional VITE_API_BASE_URL may override the
// complete API prefix, e.g. https://api.example.com/api.
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");

export interface User {
  id?: number;
  name: string;
  email: string;
  role?: string;
}
export interface LoginResult {
  token: string;
  user: User;
}
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}
export function getToken(): string | null {
  return localStorage.getItem("quietfit_token");
}
export function getCachedUser(): User | null {
  try {
    const user = JSON.parse(localStorage.getItem("quietfit_user") || "null");
    return user && typeof user.name === "string" ? user : null;
  } catch {
    return null;
  }
}
export function saveSession(result: LoginResult) {
  localStorage.setItem("quietfit_token", result.token);
  localStorage.setItem("quietfit_user", JSON.stringify(result.user));
}
export function clearSession() {
  localStorage.removeItem("quietfit_token");
  localStorage.removeItem("quietfit_user");
}
export async function api<T>(path: string, options: RequestInit = {}, authenticated = false): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body) headers.set("Content-Type", "application/json");
  if (authenticated) {
    const token = getToken();
    if (!token) throw new ApiError(401, "Please sign in.");
    headers.set("Authorization", `Bearer ${token}`);
  }
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const content = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(response.status, content?.message || `Request failed (${response.status}).`);
  }
  if (content === null) throw new Error("The server returned an invalid response.");
  return content as T;
}
