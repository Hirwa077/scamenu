
const API_BASE_URL = "/api";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

// Authentication token storage
export const tokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem("scamenu_token");
    } catch {
      return null;
    }
  },

  set(token: string): void {
    localStorage.setItem("scamenu_token", token);
  },

  clear(): void {
    localStorage.removeItem("scamenu_token");
  },
};

async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);

  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const token = tokenStore.get();

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") ?? "";

  const data: unknown = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message =
      typeof data === "object" &&
      data !== null &&
      "message" in data &&
      typeof data.message === "string"
        ? data.message
        : typeof data === "object" &&
            data !== null &&
            "error" in data &&
            typeof data.error === "string"
          ? data.error
          : `Request failed (${response.status})`;

    throw new ApiError(response.status, message);
  }

  return data as T;
}

// Standard API interface: throws errors
export const http = {
  get: <T>(endpoint: string) =>
    request<T>(endpoint),

  post: <T>(endpoint: string, body?: unknown) =>
  request<T>(
    endpoint,
    body === undefined
      ? { method: "POST" }
      : { method: "POST", body: JSON.stringify(body) }
  ),
  
 patch: <T>(endpoint: string, body?: unknown) =>
  request<T>(
    endpoint,
    body === undefined
      ? { method: "PATCH" }
      : { method: "PATCH", body: JSON.stringify(body) }
  ),
  delete: <T>(endpoint: string) =>
    request<T>(endpoint, { method: "DELETE" }),
};

// Safe API interface: returns errors instead of throwing
async function safeRequest<T>(
  operation: () => Promise<T>
): Promise<{ data?: T; error: ApiError | null }> {
  try {
    return {
      data: await operation(),
      error: null,
    };
  } catch (error) {
    return {
      error:
        error instanceof ApiError
          ? error
          : new ApiError(
              0,
              error instanceof Error
                ? error.message
                : "Network request failed"
            ),
    };
  }
}

export const api = {
  get: <T = unknown>(endpoint: string) =>
    safeRequest<T>(() => http.get<T>(endpoint)),

  post: <T = unknown>(endpoint: string, body?: unknown) =>
    safeRequest<T>(() => http.post<T>(endpoint, body)),

  patch: <T = unknown>(endpoint: string, body?: unknown) =>
    safeRequest<T>(() => http.patch<T>(endpoint, body)),

  delete: <T = unknown>(endpoint: string) =>
    safeRequest<T>(() => http.delete<T>(endpoint)),

  upload: <T = unknown>(endpoint: string, formData: FormData) =>
    safeRequest<T>(() =>
      request<T>(endpoint, {
        method: "POST",
        body: formData,
      })
    ),
};

// Uploaded image URLs
export function assetUrl(path: string | null | undefined): string | null {
  if (!path) return null;

  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  if (path.startsWith("/")) {
    return path;
  }

  return `/uploads/${path}`;
}

// Backwards-compatible request helper
export async function apiRequest<T = unknown>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  return request<T>(endpoint, options);
}
