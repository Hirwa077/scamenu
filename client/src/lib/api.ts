// The only place the website talks to the Node API.

const BASE = (import.meta.env["VITE_API_URL"] ?? "").replace(/\/+$/, "");
const TOKEN_KEY = "scamenu.token";

/** The sign-in token lives in localStorage so a refresh keeps you signed in. Storage can be blocked, so every access is guarded. */
export const tokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token: string) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* private mode: the session lasts until the tab closes */
      memoryToken = token;
    }
  },
  clear() {
    memoryToken = null;
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* nothing to clear */
    }
  },
};
let memoryToken: string | null = null;
const currentToken = () => tokenStore.get() ?? memoryToken;

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = currentToken();
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined && !isForm ? { "Content-Type": "application/json" } : {}),
      },
      ...(body === undefined ? {} : { body: isForm ? (body as FormData) : JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError("We could not reach the server. Check your connection and try again.", 0);
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const message = (data as { error?: string } | null)?.error ?? "Something went wrong. Please try again.";
    // An expired or revoked session: forget it and go to the sign-in page.
    if (res.status === 401 && token && !path.startsWith("/auth/login")) {
      tokenStore.clear();
      window.dispatchEvent(new Event("scamenu:signed-out"));
    }
    throw new ApiError(message, res.status);
  }
  return data as T;
}

/** For queries: returns the data, or throws. */
export const http = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {}),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body ?? {}),
  delete: <T>(path: string) => request<T>("DELETE", path),
  upload: <T>(path: string, form: FormData) => request<T>("POST", path, form),
};

export type Result<T = unknown> = { data: T | null; error: { message: string } | null };

async function wrap<T>(run: () => Promise<T>): Promise<Result<T>> {
  try {
    return { data: await run(), error: null };
  } catch (e) {
    return { data: null, error: { message: e instanceof Error ? e.message : "Something went wrong. Please try again." } };
  }
}

/** For writes: never throws, returns { data, error } so useAction can show the outcome. */
export const api = {
  post: <T = unknown>(path: string, body?: unknown) => wrap(() => http.post<T>(path, body)),
  patch: <T = unknown>(path: string, body?: unknown) => wrap(() => http.patch<T>(path, body)),
  delete: <T = unknown>(path: string) => wrap(() => http.delete<T>(path)),
  upload: <T = unknown>(path: string, form: FormData) => wrap(() => http.upload<T>(path, form)),
};

/** Uploaded photos are served by the API; when the API is on another address the link needs its prefix. */
export function assetUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.startsWith("/uploads/") ? `${BASE}${url}` : url;
}
