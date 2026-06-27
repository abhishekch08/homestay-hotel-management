"use client";

import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  function toggleTheme() {
    const root = document.documentElement;
    const nextTheme = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = nextTheme;
    localStorage.setItem("anjali-theme", nextTheme);
  }

  return (
    <button className="icon-button theme-toggle" type="button" onClick={toggleTheme} aria-label="Toggle dark mode" title="Toggle dark mode">
      <Moon className="theme-icon theme-icon-light" size={17} aria-hidden="true" />
      <Sun className="theme-icon theme-icon-dark" size={17} aria-hidden="true" />
    </button>
  );
}
