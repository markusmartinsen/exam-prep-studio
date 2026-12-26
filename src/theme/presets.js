export const FONT_STACKS = {
  sans: "'Inter', system-ui, -apple-system, sans-serif",
  serif: "'Georgia', 'Cambria', serif",
  mono: "'JetBrains Mono', 'Fira Code', ui-monospace, monospace",
};

export const RADIUS_SCALE = {
  sharp: "4px",
  balanced: "10px",
  rounded: "18px",
};

export const PREBUILT_THEMES = [
  {
    id: "midnight-focus",
    name: "Midnight Focus",
    isBuiltIn: true,
    font: "sans",
    radius: "balanced",
    colors: {
      bgApp: "#0f172a",
      bgSurface: "#1e293b",
      bgElevated: "#293548",
      textPrimary: "#f8fafc",
      textMuted: "#94a3b8",
      accent: "#6366f1",
      border: "#334155",
    },
  },
  {
    id: "nordic-paper",
    name: "Nordic Paper",
    isBuiltIn: true,
    font: "sans",
    radius: "balanced",
    colors: {
      bgApp: "#f7f6f2",
      bgSurface: "#ffffff",
      bgElevated: "#efede6",
      textPrimary: "#1c1917",
      textMuted: "#57534e",
      accent: "#2563eb",
      border: "#e2dfd7",
    },
  },
  {
    id: "cyber-terminal",
    name: "Cyber Terminal",
    isBuiltIn: true,
    font: "mono",
    radius: "sharp",
    colors: {
      bgApp: "#090d0b",
      bgSurface: "#111916",
      bgElevated: "#182621",
      textPrimary: "#e2f7ec",
      textMuted: "#7fa896",
      accent: "#10b981",
      border: "#1f362d",
    },
  },
  {
    id: "matcha-cream",
    name: "Matcha & Cream",
    isBuiltIn: true,
    font: "serif",
    radius: "rounded",
    colors: {
      bgApp: "#f4f1ea",
      bgSurface: "#fbfaf6",
      bgElevated: "#e8e4d8",
      textPrimary: "#263024",
      textMuted: "#5f6f5b",
      accent: "#4f772d",
      border: "#d8d3c4",
    },
  },
  {
    id: "sunset-lofi",
    name: "Sunset Lo-Fi",
    isBuiltIn: true,
    font: "sans",
    radius: "rounded",
    colors: {
      bgApp: "#1a1423",
      bgSurface: "#261d33",
      bgElevated: "#342747",
      textPrimary: "#faf5ff",
      textMuted: "#b9a7cf",
      accent: "#f97316",
      border: "#44345c",
    },
  },
];

// Writes theme tokens to CSS variables on <html> for instant updates
export function applyThemeToDocument(theme) {
  if (!theme) return;
  const root = document.documentElement.style;
  const { colors, font, radius } = theme;

  root.setProperty("--bg-app", colors.bgApp);
  root.setProperty("--bg-surface", colors.bgSurface);
  root.setProperty("--bg-elevated", colors.bgElevated);
  root.setProperty("--text-primary", colors.textPrimary);
  root.setProperty("--text-muted", colors.textMuted);
  root.setProperty("--accent", colors.accent);
  root.setProperty("--border", colors.border);
  root.setProperty("--font-body", FONT_STACKS[font] || FONT_STACKS.sans);
  root.setProperty("--radius", RADIUS_SCALE[radius] || RADIUS_SCALE.balanced);
}

// Calculates WCAG 2.1 contrast ratio between two hex colors
function hexToLuminance(hex) {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return 0;
  const rgb = [0, 2, 4].map((i) => {
    const channel = parseInt(clean.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

export function getContrastRatio(hexA, hexB) {
  const lumA = hexToLuminance(hexA);
  const lumB = hexToLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}