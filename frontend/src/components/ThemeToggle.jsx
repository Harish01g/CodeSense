import { Moon, Sun } from "lucide-react";
import { useTheme } from "../context/ThemeContext";

export default function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const nextTheme = theme === "dark" ? "light" : "dark";
  const Icon = nextTheme === "light" ? Sun : Moon;
  return (
    <button type="button" className="btn btn-secondary theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${nextTheme} mode`}>
      <Icon size={16} aria-hidden="true" />
      {nextTheme === "light" ? "Light mode" : "Dark mode"}
    </button>
  );
}
