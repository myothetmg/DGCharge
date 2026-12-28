import { appConfig } from "../config/app";

export interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  meta: unknown;
  error: {
    code: string;
    message: string;
    details?: unknown;
  } | null;
  request_id?: string;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T | null> {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new Error("Invalid API path");
  }

  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");

  if (options.body) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(
    `${appConfig.apiBase}${path}`,
    {
      ...options,
      headers,
      cache: "no-store",
      credentials: "same-origin"
    }
  );

  const result = await response.json() as ApiEnvelope<T>;

  if (!response.ok || result.success !== true) {
    throw new Error(
      result.error?.message ?? "API request failed"
    );
  }

  return result.data;
}

export async function checkBackend(): Promise<boolean> {
  try {
    const response = await fetch(
      `${appConfig.apiBase}/health`,
      { cache: "no-store" }
    );
    return response.ok;
  } catch {
    return false;
  }
}