export type ApiError = { code: string; message: string; requestId?: string };

export type ApiResponse<T> =
  | { success: true; data: T; error: null }
  | { success: false; data: null; error: ApiError };

export const ok = <T>(data: T): ApiResponse<T> => ({ success: true, data, error: null });

export const fail = (code: string, message: string, requestId?: string): ApiResponse<never> => ({
  success: false,
  data: null,
  error: { code, message, ...(requestId ? { requestId } : {}) },
});
