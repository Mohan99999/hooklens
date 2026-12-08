export type ApiError = { code: string; message: string; requestId?: string };
export type ApiResponse<T> =
  | { success: true; data: T; error: null }
  | { success: false; data: T | null; error: ApiError };

export type ReadyData = {
  status: "ready" | "unavailable";
  checks: { name: string; status: "up" | "down"; ms: number }[];
};

export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

/** /health/ready answers 503 with details when a dependency is down, so 503 is parsed, not thrown. */
export async function fetchReady(signal?: AbortSignal): Promise<ReadyData> {
  const res = await fetch(`${API_URL}/health/ready`, { signal });
  const body = (await res.json()) as ApiResponse<ReadyData>;
  if (body.data) return body.data;
  throw new Error(body.error?.message ?? `Unexpected response (${res.status})`);
}
