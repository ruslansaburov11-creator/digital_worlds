// Calls the server-side APIs (user-api / commerce-api) as the signed-in user. The server decides who the user is
// from the token; nothing here sends a user id.
import { functionsBase, supabase } from "./supabase";

export class ApiError extends Error {
  status: number;
  code: string;
  /** safe, non-secret details the server attached to the error (e.g. why a Telegram check failed) */
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function callApi<T = unknown>(
  fn: "user-api" | "commerce-api" | "admin-api" | "telegram-api",
  method: "GET" | "POST" | "PATCH",
  path: string,
  body?: unknown,
): Promise<T> {
  if (!supabase) throw new ApiError(0, "not_configured", "Сервис временно недоступен.");
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError(401, "unauthenticated", "Нужно войти в аккаунт.");
  let res: Response;
  try {
    res = await fetch(`${functionsBase}/${fn}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined && method !== "GET" ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError(0, "network", "Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.");
  }
  let json: { data?: T; error?: { code?: string; message?: string; details?: unknown } } | null = null;
  try {
    json = await res.json();
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    throw new ApiError(res.status, json?.error?.code ?? "error", json?.error?.message ?? "Что-то пошло не так.", json?.error?.details);
  }
  return json?.data as T;
}
