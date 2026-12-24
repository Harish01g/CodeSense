import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  authApi,
  configureApiClient,
  DEFAULT_API_BASE_URL,
  getApiBaseUrl,
  githubApi,
  repositoriesApi,
  reviewsApi,
} from "../services/api";

function jsonResponse(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name) =>
        name.toLowerCase() === "content-type" ? "application/json" : null,
    },
    json: async () => payload,
  };
}

describe("api service module", () => {
  beforeEach(() => {
    configureApiClient({
      getToken: () => "test-jwt-token",
      onUnauthorized: vi.fn(),
    });
  });

  it("uses http://localhost:5000 as the default backend URL", () => {
    expect(DEFAULT_API_BASE_URL).toBe("http://localhost:5000");
    expect(getApiBaseUrl()).toBe("http://localhost:5000");
  });

  it("calls /api/auth/register without an Authorization header", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse(201, {
        user: { userId: "u1", email: "dev@example.com" },
        token: "jwt-123",
        tokenType: "Bearer",
        expiresIn: 3600,
      })
    );

    const res = await authApi.register({
      email: "dev@example.com",
      password: "super-secure-password",
    });

    expect(res.token).toBe("jwt-123");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:5000/api/auth/register");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBeUndefined();
  });

  it("requests /api/github/oauth/start with Bearer token and Accept: application/json", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse(200, {
        authorizationUrl: "https://github.com/login/oauth/authorize?state=abc",
      })
    );

    const res = await githubApi.startOAuth();

    expect(res.authorizationUrl).toBe(
      "https://github.com/login/oauth/authorize?state=abc"
    );
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:5000/api/github/oauth/start");
    expect(init.headers.Authorization).toBe("Bearer test-jwt-token");
    expect(init.headers.Accept).toBe("application/json");
  });

  it("supports repository creation, listing, and starting a repository review", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        jsonResponse(201, {
          repositoryId: "repo-1",
          fullName: "octocat/Hello-World",
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(201, {
          reviewId: "rev-1",
          repositoryId: "repo-1",
          status: "COMPLETED",
        })
      );

    const repo = await repositoriesApi.add("https://github.com/octocat/Hello-World");
    expect(repo.repositoryId).toBe("repo-1");

    const review = await repositoriesApi.startReview("repo-1");
    expect(review.reviewId).toBe("rev-1");

    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:5000/api/repositories"
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      "http://localhost:5000/api/repositories/repo-1/reviews"
    );
    expect(fetchMock.mock.calls[1][1].method).toBe("POST");
  });

  it("throws ApiError with details and invokes onUnauthorized on 401", async () => {
    const onUnauthorized = vi.fn();
    configureApiClient({ getToken: () => "expired-token", onUnauthorized });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse(401, {
        error: {
          code: "INVALID_TOKEN",
          message: "The access token is invalid or expired.",
        },
      })
    );

    await expect(reviewsApi.list()).rejects.toMatchObject({
      name: "ApiError",
      status: 401,
      code: "INVALID_TOKEN",
    });
    expect(onUnauthorized).toHaveBeenCalledWith("INVALID_TOKEN");

    const err = new ApiError("Failed", { status: 502, code: "ANALYSIS_FAILED", details: { reviewId: "r1" } });
    expect(err.details.reviewId).toBe("r1");
  });
});
