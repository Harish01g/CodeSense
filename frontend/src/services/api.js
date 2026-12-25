export const DEFAULT_API_BASE_URL = "http://localhost:5000";

export function getApiBaseUrl() {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === "string" && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, "");
  }
  if (import.meta.env.PROD) {
    throw new ApiError("Set VITE_API_BASE_URL to the deployed CodeSense API URL.", { code: "CONFIGURATION_ERROR" });
  }
  return DEFAULT_API_BASE_URL;
}

export class ApiError extends Error {
  constructor(message, { status = 0, code = "REQUEST_FAILED", details = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let authTokenProvider = () => null;
let unauthorizedHandler = () => {};

export function configureApiClient({ getToken, onUnauthorized }) {
  if (typeof getToken === "function") {
    authTokenProvider = getToken;
  }
  if (typeof onUnauthorized === "function") {
    unauthorizedHandler = onUnauthorized;
  }
}

async function request(path, options = {}) {
  const {
    method = "GET",
    body,
    headers = {},
    auth = true,
    signal,
  } = options;

  const url = `${getApiBaseUrl()}${path}`;
  const requestHeaders = {
    Accept: "application/json",
    ...headers,
  };

  if (body !== undefined && !requestHeaders["Content-Type"]) {
    requestHeaders["Content-Type"] = "application/json";
  }

  if (auth) {
    const token = authTokenProvider();
    if (token) {
      requestHeaders.Authorization = `Bearer ${token}`;
    }
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw error;
    }
    throw new ApiError(
      "Could not reach the CodeSense backend. Check that the API server is running.",
      { status: 0, code: "NETWORK_ERROR" }
    );
  }

  const contentType = response.headers?.get("content-type") || "";
  let payload = null;
  if (contentType.includes("application/json")) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const apiError = payload?.error;
    const message =
      apiError?.message ||
      `Request failed with status ${response.status}.`;
    const code = apiError?.code || `HTTP_${response.status}`;
    const details = apiError?.details || null;

    if (response.status === 401 && auth) {
      unauthorizedHandler(code);
    }

    throw new ApiError(message, {
      status: response.status,
      code,
      details,
    });
  }

  return payload;
}

export const authApi = {
  register({ email, password }) {
    return request("/api/auth/register", {
      method: "POST",
      body: { email, password },
      auth: false,
    });
  },
  login({ email, password }) {
    return request("/api/auth/login", {
      method: "POST",
      body: { email, password },
      auth: false,
    });
  },
};

export const profileApi = {
  get(signal) { return request("/api/profile", { signal }); },
  update({ displayName }) { return request("/api/profile", { method: "PATCH", body: { displayName } }); },
  changePassword({ currentPassword, newPassword }) { return request("/api/profile/password", { method: "POST", body: { currentPassword, newPassword } }); },
};

export const githubApi = {
  getConnection(signal) {
    return request("/api/github/connection", { signal });
  },
  startOAuth() {
    return request("/api/github/oauth/start", {
      headers: { Accept: "application/json" },
    });
  },
  disconnect() {
    return request("/api/github/connection", {
      method: "DELETE",
    });
  },
};

export const repositoriesApi = {
  list({ limit = 20, offset = 0, signal } = {}) {
    const params = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });
    return request(`/api/repositories?${params.toString()}`, { signal });
  },
  getById(id, signal) {
    return request(`/api/repositories/${encodeURIComponent(id)}`, { signal });
  },
  add(url) {
    return request("/api/repositories", {
      method: "POST",
      body: { url },
    });
  },
  startReview(repositoryId) {
    return request(`/api/repositories/${encodeURIComponent(repositoryId)}/reviews`, {
      method: "POST",
    });
  },
};

export const reviewsApi = {
  list({ limit = 20, offset = 0, q = "", status = "", signal } = {}) {
    const params = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    return request(`/api/reviews?${params.toString()}`, { signal });
  },
  getById(id, signal) {
    return request(`/api/reviews/${encodeURIComponent(id)}`, { signal });
  },
  submit({ language, code }) {
    return request("/api/reviews", {
      method: "POST",
      body: { language, code },
    });
  },
};
