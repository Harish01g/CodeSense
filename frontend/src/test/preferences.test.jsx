import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import App from "../App";
import { reportMarkdown } from "../utils/reportExport";

function response(data) {
  return { ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => data };
}

function seedSession() {
  localStorage.setItem("codesense_auth", JSON.stringify({
    user: { userId: "u1", email: "dev@example.com" }, token: "test-token", expiresAt: Date.now() + 3600000,
  }));
}

function app(path) {
  return render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
}

describe("workspace preferences", () => {
  it("persists the theme across app mounts", async () => {
    const user = userEvent.setup();
    const view = app("/login");
    await user.click(screen.getByRole("button", { name: "Switch to light mode" }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem("codesense_theme")).toBe("light");
    view.unmount();
    app("/login");
    expect(screen.getByRole("button", { name: "Switch to dark mode" })).toBeInTheDocument();
  });

  it("loads and saves a profile and updates the sidebar", async () => {
    seedSession();
    const user = userEvent.setup();
    const profile = { userId: "u1", email: "dev@example.com", displayName: null, createdAt: "2026-12-24T10:00:00Z" };
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, options) => {
      if (url.endsWith("/api/github/connection")) return response({ connected: false });
      if (url.endsWith("/api/profile")) {
        expect(options.headers.Authorization).toBe("Bearer test-token");
        return response(options.method === "PATCH" ? { ...profile, displayName: JSON.parse(options.body).displayName } : profile);
      }
      throw Error("Unexpected request");
    });
    app("/profile");
    const input = await screen.findByLabelText("Display name");
    await user.type(input, "Harish");
    await user.click(screen.getByRole("button", { name: "Save profile" }));
    expect(await screen.findByText("Profile saved.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Harish" })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("codesense_auth")).user.displayName).toBe("Harish");
  });

  it("passes history filters to the API", async () => {
    seedSession();
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      if (url.endsWith("/api/github/connection")) return response({ connected: false });
      if (url.includes("/api/reviews?")) return response({ reviews: [] });
      throw Error("Unexpected request");
    });
    app("/history");
    await screen.findByText("No reviews found");
    await user.type(screen.getByLabelText("Search summary or language"), "java");
    await user.click(screen.getByRole("button", { name: "Search" }));
    await user.selectOptions(screen.getByLabelText("Status"), "FAILED");
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url.includes("q=java") && url.includes("status=FAILED"))).toBe(true));
  });

  it("changes a password after confirming it", async () => {
    seedSession();
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, options) => {
      if (url.endsWith("/api/github/connection")) return response({ connected: false });
      if (url.endsWith("/api/profile")) return response({ email: "dev@example.com", displayName: null, createdAt: "2026-12-24" });
      if (url.endsWith("/api/profile/password")) {
        expect(JSON.parse(options.body)).toEqual({ currentPassword: "old-password-123", newPassword: "new-password-123" });
        return response({ message: "Password updated." });
      }
      throw Error("Unexpected request");
    });
    app("/profile");
    await screen.findByLabelText("Display name");
    await user.type(screen.getByLabelText("Current password"), "old-password-123");
    await user.type(screen.getByLabelText("New password"), "new-password-123");
    await user.type(screen.getByLabelText("Confirm new password"), "new-password-123");
    await user.click(screen.getByRole("button", { name: "Update password" }));
    expect(await screen.findByText("Password updated.")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith("/api/profile/password"))).toBe(true);
  });

  it("exports findings and safely fences suggested test code", () => {
    const markdown = reportMarkdown({
      reviewId: "r1", status: "COMPLETED", language: "java", createdAt: "today",
      summary: "One issue", issues: [{ severity: "HIGH", type: "BUG", line: 3, description: "Bad input", suggestion: "Validate input" }],
      testCases: [{ framework: "JUnit", purpose: "Check input", code: "text ``` text" }],
    });
    expect(markdown).toContain("Validate input");
    expect(markdown).toContain("Line: 3");
    expect(markdown).toContain("~~~~".replace(/~/g, String.fromCharCode(96)));
  });
});
