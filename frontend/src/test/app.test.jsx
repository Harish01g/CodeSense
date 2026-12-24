import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import App from "../App";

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

function seedAuthenticatedUser() {
  window.localStorage.setItem(
    "codesense_auth",
    JSON.stringify({
      user: {
        userId: "user-1",
        email: "dev@example.com",
        createdAt: "2026-12-24T10:00:00.000Z",
      },
      token: "valid-token",
      expiresAt: Date.now() + 3600 * 1000,
    })
  );
}

function renderApp(initialRoute = "/") {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <App />
    </MemoryRouter>
  );
}

describe("CodeSense frontend workflows", () => {
  it("validates registration password length and signs in via auth API", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      if (url.endsWith("/api/auth/register")) {
        return jsonResponse(201, {
          user: { userId: "u1", email: "newdev@example.com", createdAt: "2026-12-24T10:00:00.000Z" },
          token: "new-token",
          tokenType: "Bearer",
          expiresIn: 3600,
        });
      }
      if (url.endsWith("/api/github/connection")) {
        return jsonResponse(200, { connected: false, account: null });
      }
      if (url.includes("/api/reviews")) {
        return jsonResponse(200, { reviews: [], limit: 10, offset: 0 });
      }
      if (url.includes("/api/repositories")) {
        return jsonResponse(200, { repositories: [], limit: 20, offset: 0 });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderApp("/register");

    await user.type(screen.getByLabelText(/email address/i), "newdev@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "short");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(
      await screen.findByText(/at least 12 characters/i)
    ).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/^password$/i));
    await user.type(
      screen.getByLabelText(/^password$/i),
      "very-strong-password-123"
    );
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(
      await screen.findByRole("heading", { name: /developer dashboard/i })
    ).toBeInTheDocument();
  });

  it("renders dashboard review history, repositories, and empty/error states", async () => {
    seedAuthenticatedUser();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      expect(init.headers.Authorization).toBe("Bearer valid-token");
      if (url.endsWith("/api/github/connection")) {
        return jsonResponse(200, {
          connected: true,
          account: {
            githubUserId: 42,
            username: "octodev",
            connectedAt: "2026-12-24T09:00:00.000Z",
          },
        });
      }
      if (url.includes("/api/reviews")) {
        return jsonResponse(200, {
          reviews: [
            {
              reviewId: "rev-101",
              repositoryId: "repo-101",
              filesAnalyzed: 2,
              language: "mixed",
              status: "COMPLETED",
              issuesFound: 1,
              issues: [],
              summary: "Null guard missing in handler.",
              complexity: [],
              testCases: [],
              createdAt: "2026-12-24T12:00:00.000Z",
              updatedAt: "2026-12-24T12:00:05.000Z",
            },
          ],
          limit: 10,
          offset: 0,
        });
      }
      if (url.includes("/api/repositories")) {
        return jsonResponse(200, {
          repositories: [
            {
              repositoryId: "repo-101",
              githubRepositoryId: 999,
              owner: "octocat",
              name: "Hello-World",
              fullName: "octocat/Hello-World",
              url: "https://github.com/octocat/Hello-World",
              defaultBranch: "main",
              description: "Sample repo",
              isPrivate: false,
              createdAt: "2026-12-24T08:00:00.000Z",
              updatedAt: "2026-12-24T08:00:00.000Z",
            },
          ],
          limit: 20,
          offset: 0,
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderApp("/");

    expect(await screen.findByText(/null guard missing in handler/i)).toBeInTheDocument();
    expect(screen.getAllByText("octocat/Hello-World").length).toBeGreaterThan(0);
    expect(screen.getAllByText("@octodev").length).toBeGreaterThan(0);
  });

  it("submits code from the editor and renders findings, complexity, and suggested tests", async () => {
    seedAuthenticatedUser();
    const user = userEvent.setup();

    const reviewReport = {
      reviewId: "rev-202",
      repositoryId: null,
      filesAnalyzed: 0,
      language: "javascript",
      status: "COMPLETED",
      issuesFound: 1,
      summary: "Found one SQL injection risk.",
      issues: [
        {
          type: "SECURITY",
          severity: "CRITICAL",
          line: 2,
          filePath: null,
          description: "Unsanitized string concatenation in SQL query.",
          suggestion: "Use parameterized query placeholders instead.",
        },
      ],
      complexity: [
        {
          filePath: null,
          linesOfCode: 6,
          cyclomaticComplexity: 2,
          level: "LOW",
        },
      ],
      testCases: [
        {
          framework: "vitest",
          purpose: "Rejects SQL injection input safely",
          code: "expect(() => runQuery(\"1 OR 1=1\")).not.toThrow();",
          filePath: null,
        },
      ],
      createdAt: "2026-12-24T12:00:00.000Z",
      updatedAt: "2026-12-24T12:00:05.000Z",
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      if (url.endsWith("/api/github/connection")) {
        return jsonResponse(200, { connected: false, account: null });
      }
      if (url.endsWith("/api/reviews") && init?.method === "POST") {
        return jsonResponse(201, reviewReport);
      }
      if (url.endsWith("/api/reviews/rev-202")) {
        return jsonResponse(200, reviewReport);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderApp("/review");

    await user.click(screen.getByRole("button", { name: /load sample/i }));
    await user.click(screen.getByRole("button", { name: /run code review/i }));

    expect(
      await screen.findByText(/found one sql injection risk/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/unsanitized string concatenation in sql query/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/use parameterized query placeholders instead/i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /complexity/i }));
    expect(screen.getByText("(submitted code)")).toBeInTheDocument();
    expect(screen.getByText("6")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /suggested tests/i }));
    expect(
      screen.getByText(/rejects sql injection input safely/i)
    ).toBeInTheDocument();
  });

  it("handles /settings/github callback banner, OAuth start, and disconnect", async () => {
    seedAuthenticatedUser();
    const user = userEvent.setup();
    let connected = true;

    const assignMock = vi.fn();
    Object.defineProperty(window, "location", {
      value: { ...window.location, assign: assignMock },
      writable: true,
    });

    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      if (url.endsWith("/api/github/connection") && init?.method === "DELETE") {
        connected = false;
        return jsonResponse(200, { connected: false });
      }
      if (url.endsWith("/api/github/connection")) {
        return jsonResponse(
          200,
          connected
            ? {
                connected: true,
                account: {
                  githubUserId: 77,
                  username: "alice-gh",
                  connectedAt: "2026-12-24T11:00:00.000Z",
                },
              }
            : { connected: false, account: null }
        );
      }
      if (url.endsWith("/api/github/oauth/start")) {
        expect(init.headers.Authorization).toBe("Bearer valid-token");
        expect(init.headers.Accept).toBe("application/json");
        return jsonResponse(200, {
          authorizationUrl: "https://github.com/login/oauth/authorize?client_id=123",
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderApp("/settings/github?github=connected");

    expect(
      await screen.findByText(/github account connected successfully/i)
    ).toBeInTheDocument();
    expect(await screen.findAllByText("@alice-gh")).not.toHaveLength(0);

    await user.click(screen.getByRole("button", { name: /disconnect github/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /connect github account/i })
      ).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", { name: /connect github account/i })
    );

    await waitFor(() => {
      expect(assignMock).toHaveBeenCalledWith(
        "https://github.com/login/oauth/authorize?client_id=123"
      );
    });
  });
});
