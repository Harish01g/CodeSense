export const MAX_CODE_LENGTH = 100_000;
export const MAX_LANGUAGE_LENGTH = 50;
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_UTF8_BYTES = 72;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getUtf8ByteLength(value) {
  return new TextEncoder().encode(value).length;
}

export function validateEmail(email) {
  const normalized = email.trim().toLowerCase();
  if (!normalized || normalized.length > 254 || !EMAIL_PATTERN.test(normalized)) {
    return "Provide a valid email address of at most 254 characters.";
  }
  return null;
}

export function validatePassword(password, { isRegistration = false } = {}) {
  if (typeof password !== "string" || password.length === 0) {
    return "Password is required.";
  }
  if (isRegistration && password.length < MIN_PASSWORD_LENGTH) {
    return `Password must contain at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (getUtf8ByteLength(password) > MAX_PASSWORD_UTF8_BYTES) {
    return `Password must be at most ${MAX_PASSWORD_UTF8_BYTES} UTF-8 bytes.`;
  }
  return null;
}

export function isValidGitHubRepoUrl(value) {
  if (typeof value !== "string" || value.length > 300) return false;
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    return false;
  }
  if (
    url.protocol !== "https:" ||
    url.hostname !== "github.com" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    return false;
  }
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length !== 2) return false;
  const owner = parts[0];
  const name = parts[1].replace(/\.git$/i, "");
  return (
    /^[A-Za-z0-9-]{1,39}$/.test(owner) &&
    /^[A-Za-z0-9._-]{1,100}$/.test(name) &&
    name !== "." &&
    name !== ".."
  );
}

export function formatDateTime(isoString) {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatRelativeTime(isoString) {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "—";
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (abs < 60) return rtf.format(diffSeconds, "second");
  const diffMinutes = Math.round(diffSeconds / 60);
  if (Math.abs(diffMinutes) < 60) return rtf.format(diffMinutes, "minute");
  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 24) return rtf.format(diffHours, "hour");
  const diffDays = Math.round(diffHours / 24);
  return rtf.format(diffDays, "day");
}

export const SEVERITY_ORDER = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

export function countBySeverity(issues = []) {
  const counts = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
  for (const issue of issues) {
    const key = String(issue?.severity || "").toUpperCase();
    if (key in counts) counts[key] += 1;
  }
  return counts;
}

export const LANGUAGE_OPTIONS = [
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "python", label: "Python" },
  { value: "java", label: "Java" },
  { value: "go", label: "Go" },
  { value: "rust", label: "Rust" },
  { value: "cpp", label: "C++" },
  { value: "c", label: "C" },
  { value: "csharp", label: "C#" },
  { value: "php", label: "PHP" },
  { value: "ruby", label: "Ruby" },
  { value: "sql", label: "SQL" },
  { value: "swift", label: "Swift" },
  { value: "kotlin", label: "Kotlin" },
];

export const SAMPLE_SNIPPETS = {
  javascript: `export async function fetchUserProfile(userId, apiClient) {
  const query = "SELECT * FROM users WHERE id = " + userId;
  const user = await apiClient.query(query);
  if (!user) {
    return user.email;
  }
  return {
    id: user.id,
    email: user.email
  };
}`,
  python: `def calculate_discount(items, user_tier):
    total = 0
    for i in range(len(items)):
        total += items[i]["price"] * items[i]["qty"]
    if user_tier == "vip":
        return total * 0.8
    elif user_tier == "standard":
        return total
    return total`,
  java: `public class TokenValidator {
    public boolean isTokenValid(String expected, String provided) {
        if (provided == null) {
            return expected.equals(provided);
        }
        return expected == provided;
    }
}`,
};
