import { useEffect, useState } from "react";
import { AlertTriangle, Check, Trash2, X } from "lucide-react";
import { applyThemeToDocument, getContrastRatio } from "../theme/presets";

const COLOR_FIELDS = [
  { key: "bgApp", label: "App Background" },
  { key: "bgSurface", label: "Cards & Sidebar" },
  { key: "bgElevated", label: "Elevated Inputs" },
  { key: "textPrimary", label: "Primary Text" },
  { key: "textMuted", label: "Muted Text" },
  { key: "accent", label: "Accent Color" },
  { key: "border", label: "Borders" },
];

export default function ThemeDrawer({
  isOpen,
  onClose,
  activeTheme,
  allThemes,
  onSelectTheme,
  onSaveCustomTheme,
  onDeleteCustomTheme,
}) {
  const [draft, setDraft] = useState(activeTheme);
  const [customName, setCustomName] = useState("");

  useEffect(() => {
    if (isOpen) {
      setDraft(activeTheme);
      setCustomName(
        activeTheme.isBuiltIn ? `${activeTheme.name} Custom` : activeTheme.name
      );
    }
  }, [isOpen, activeTheme]);

  if (!isOpen) return null;

  const contrast = getContrastRatio(draft.colors.bgApp, draft.colors.textPrimary);
  const isLowContrast = contrast < 4.5;

  const updateDraft = (next) => {
    setDraft(next);
    applyThemeToDocument(next);
  };

  const handleClose = () => {
    applyThemeToDocument(activeTheme);
    onClose();
  };

  const handleColorChange = (key, value) => {
    updateDraft({
      ...draft,
      colors: { ...draft.colors, [key]: value },
    });
  };

  const handleSaveCustom = (e) => {
    e.preventDefault();
    if (!customName.trim()) return;
    onSaveCustomTheme({
      ...draft,
      name: customName.trim(),
    });
    onClose();
  };

  return (
    <div className="drawer-backdrop" onClick={handleClose}>
      <aside className="theme-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <h2>Theme Studio</h2>
            <p className="muted">Pick a preset or craft your own look.</p>
          </div>
          <button
            className="icon-btn"
            onClick={handleClose}
            aria-label="Close theme studio"
          >
            <X size={18} />
          </button>
        </div>

        <section className="drawer-section">
          <h3>Themes</h3>
          <div className="theme-grid">
            {allThemes.map((theme) => {
              const selected = theme.id === activeTheme.id;
              return (
                <div
                  key={theme.id}
                  className={`theme-card ${selected ? "selected" : ""}`}
                  onClick={() => {
                    onSelectTheme(theme.id);
                    setDraft(theme);
                  }}
                >
                  <div className="swatch-row">
                    <span style={{ background: theme.colors.bgApp }} />
                    <span style={{ background: theme.colors.bgSurface }} />
                    <span style={{ background: theme.colors.accent }} />
                    <span style={{ background: theme.colors.textPrimary }} />
                  </div>
                  <div className="theme-card-footer">
                    <span>{theme.name}</span>
                    {!theme.isBuiltIn && (
                      <button
                        className="icon-btn small"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCustomTheme(theme.id);
                        }}
                        title="Delete custom theme"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="drawer-section">
          <div className="section-row">
            <h3>Customize Colors</h3>
            <span className={`contrast-pill ${isLowContrast ? "warn" : "ok"}`}>
              {isLowContrast ? <AlertTriangle size={13} /> : <Check size={13} />}
              Contrast {contrast}:1
            </span>
          </div>

          <div className="color-grid">
            {COLOR_FIELDS.map(({ key, label }) => (
              <label key={key} className="color-control">
                <span>{label}</span>
                <input
                  type="color"
                  value={draft.colors[key]}
                  onChange={(e) => handleColorChange(key, e.target.value)}
                />
              </label>
            ))}
          </div>
        </section>

        <section className="drawer-section">
          <h3>Typography & Corners</h3>
          <div className="control-row">
            <label>
              <span>Font</span>
              <select
                value={draft.font}
                onChange={(e) => updateDraft({ ...draft, font: e.target.value })}
              >
                <option value="sans">Clean Sans</option>
                <option value="serif">Editorial Serif</option>
                <option value="mono">Dev Mono</option>
              </select>
            </label>
            <label>
              <span>Corners</span>
              <select
                value={draft.radius}
                onChange={(e) =>
                  updateDraft({ ...draft, radius: e.target.value })
                }
              >
                <option value="sharp">Sharp</option>
                <option value="balanced">Balanced</option>
                <option value="rounded">Rounded</option>
              </select>
            </label>
          </div>
        </section>

        <form className="drawer-footer" onSubmit={handleSaveCustom}>
          <input
            type="text"
            placeholder="Custom theme name..."
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            required
          />
          <button type="submit" className="btn-primary">
            Save Custom Theme
          </button>
        </form>
      </aside>
    </div>
  );
}