import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Cpu,
  FileText,
  FileUp,
  KeyRound,
  Loader2,
  Plus,
  Settings2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { parseFile, parseRawText } from "../engine/parsers";
import { generateTasksFromSections, METHOD_LABELS } from "../engine/generator";
import { generateTasksWithGemini } from "../engine/aiGenerator";

const KEY_STORAGE = "examprep_gemini_api_key";
const AI_PREFS_STORAGE = "examprep_ai_prefs";

function loadAiPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(AI_PREFS_STORAGE) || "{}");
    return {
      engine: saved.engine || "offline",
      model: saved.model || "gemini-2.5-flash",
      taskCount: Number(saved.taskCount) || 8,
    };
  } catch {
    return { engine: "offline", model: "gemini-2.5-flash", taskCount: 8 };
  }
}

export default function MaterialStudio({
  activeCourse,
  materials,
  onCommitMaterial,
  onDeleteMaterial,
  onGoToBoard,
}) {
  const [inputMode, setInputMode] = useState("upload");
  const [topicName, setTopicName] = useState("");
  const [priority, setPriority] = useState("medium");
  const [rawText, setRawText] = useState("");
  const [materialTitle, setMaterialTitle] = useState("");
  const [sourceType, setSourceType] = useState("text");
  const [parsedSections, setParsedSections] = useState([]);
  const [draftTasks, setDraftTasks] = useState([]);

  // AI settings (stored separately from main study backup)
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(KEY_STORAGE) || "");
  const [aiPrefs, setAiPrefs] = useState(loadAiPrefs);
  const [showAiSettings, setShowAiSettings] = useState(false);

  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");
  const [savedBanner, setSavedBanner] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(AI_PREFS_STORAGE, JSON.stringify(aiPrefs));
    } catch {
      // Ignore storage errors
    }
  }, [aiPrefs]);

  const handleSaveApiKey = (val) => {
    setApiKey(val);
    try {
      if (val.trim()) {
        localStorage.setItem(KEY_STORAGE, val.trim());
      } else {
        localStorage.removeItem(KEY_STORAGE);
      }
    } catch {
      // Ignore storage errors
    }
  };

  if (!activeCourse) {
    return (
      <div className="card">
        <h2>No Course Selected</h2>
        <p className="muted">
          Add or select a course in the left sidebar to import notes.
        </p>
      </div>
    );
  }

  const runGenerator = async (
    sections,
    title,
    type,
    topicLabel,
    forceEngine = null
  ) => {
    const cleanTopic = topicLabel.trim() || title.replace(/\.[^/.]+$/, "");
    const chosenEngine = forceEngine || aiPrefs.engine;

    setParsedSections(sections);
    setMaterialTitle(title);
    setSourceType(type);
    if (!topicName.trim()) setTopicName(cleanTopic);
    setSavedBanner("");
    setError("");

    if (chosenEngine === "gemini") {
      if (!apiKey.trim()) {
        setShowAiSettings(true);
        setError("Paste your Gemini API key in AI Settings, or switch to Offline mode.");
        return;
      }

      setStatusMessage("Gemini is reading your notes and crafting study tasks...");
      try {
        const aiTasks = await generateTasksWithGemini({
          apiKey,
          model: aiPrefs.model,
          sections,
          topicName: cleanTopic,
          courseName: activeCourse.name,
          subjectStyle: activeCourse.subjectStyle,
          examDate: activeCourse.examDate,
          taskCount: aiPrefs.taskCount,
        });
        setDraftTasks(aiTasks);
      } catch (err) {
        setError(err.message || "Gemini request failed.");
      } finally {
        setStatusMessage("");
      }
      return;
    }

    // Offline client-side generator
    const offlineTasks = generateTasksFromSections({
      sections,
      topicName: cleanTopic,
      subjectStyle: activeCourse.subjectStyle,
      examDate: activeCourse.examDate,
    });
    setDraftTasks(offlineTasks);
  };

  const handleFileSelect = async (file) => {
    if (!file) return;
    setError("");
    setStatusMessage("Extracting text from file...");
    try {
      const result = await parseFile(file);
      if (result.sections.length === 0) {
        setStatusMessage("");
        setError(
          "Could not extract readable text from that file. Try pasting text directly."
        );
        return;
      }
      await runGenerator(result.sections, file.name, result.sourceType, topicName);
    } catch (err) {
      setStatusMessage("");
      setError(err.message || "Failed to parse file.");
    }
  };

  const handlePasteGenerate = async (e) => {
    e.preventDefault();
    setError("");
    if (!rawText.trim()) {
      setError("Paste some lecture notes or slides first.");
      return;
    }
    const label = topicName.trim() || "Pasted Lecture Notes";
    const sections = parseRawText(rawText, label);
    await runGenerator(sections, `${label} (Notes)`, "text", label);
  };

  const updateDraft = (tempId, field, value) => {
    setDraftTasks((prev) =>
      prev.map((task) =>
        task.tempId === tempId ? { ...task, [field]: value } : task
      )
    );
  };

  const removeDraft = (tempId) => {
    setDraftTasks((prev) => prev.filter((task) => task.tempId !== tempId));
  };

  const addBlankDraft = () => {
    setDraftTasks((prev) => [
      ...prev,
      {
        tempId: `draft_custom_${Date.now()}`,
        title: "Custom study task",
        prompt: "Write your question, drill, or exercise here...",
        answerHint: "",
        method: "recall",
        difficulty: 2,
        estimatedMins: 15,
        scheduledDate: new Date().toISOString().split("T")[0],
        isCustom: true,
      },
    ]);
  };

  const handleCommit = () => {
    if (draftTasks.length === 0) return;
    onCommitMaterial({
      courseId: activeCourse.id,
      materialTitle: materialTitle || topicName || "Study Material",
      sourceType,
      sections: parsedSections,
      topicName: topicName.trim() || "General",
      priority,
      draftTasks,
    });
    const count = draftTasks.length;
    setSavedBanner(
      `Saved "${topicName || materialTitle}" with ${count} study tasks!`
    );
    setDraftTasks([]);
    setParsedSections([]);
    setRawText("");
    setTopicName("");
  };

  const isBusy = Boolean(statusMessage);

  return (
    <div className="studio-layout">
      {/* Task Generation Engine Bar */}
      <div className="card ai-bar">
        <div className="section-row wrap">
          <div className="badge-row">
            {aiPrefs.engine === "gemini" ? (
              <Sparkles className="accent-icon" size="{18}"/>
            ) : (
              <Cpu className="accent-icon" size="{18}"/>
            )}
            <div>
              <strong>
                Generator:{" "}
                {aiPrefs.engine === "gemini"
                  ? `Gemini AI (${aiPrefs.model})`
                  : "Offline Local Parser"}
              </strong>
              <p className="muted">
                {aiPrefs.engine === "gemini"
                  ? apiKey
                    ? "API key saved locally in this browser."
                    : "API key required — click AI Settings to add yours."
                  : "Runs 100% in your browser with no API key needed."}
              </p>
            </div>
          </div>

          <div className="btn-row wrap">
            <div className="tab-group">
              <button
                type="button"
                className={`tab-btn ${aiPrefs.engine === "offline" ? "active" : ""}`}
                onClick={() => setAiPrefs((p) => ({ ...p, engine: "offline" }))}
              >
                <Cpu size="{14}"/> Offline
              </button>
              <button
                type="button"
                className={`tab-btn ${aiPrefs.engine === "gemini" ? "active" : ""}`}
                onClick={() => {
                  setAiPrefs((p) => ({ ...p, engine: "gemini" }));
                  if (!apiKey) setShowAiSettings(true);
                }}
              >
                <Sparkles size="{14}"/> Gemini AI
              </button>
            </div>

            <button
              type="button"
              className="btn-secondary small"
              onClick={() => setShowAiSettings((v) => !v)}
            >
              <Settings2 size="{14}"/> AI Settings
            </button>
          </div>
        </div>

        {showAiSettings && (
          <div className="ai-settings-panel">
            <div className="edit-grid">
              <label>
                <span className="field-label">
                  Gemini API Key (from Google AI Studio)
                </span>
                <div className="search-box">
                  <KeyRound className="muted" size="{14}"/>
                  <input
                    type="password"
                    placeholder="AIza..."
                    value={apiKey}
                    onChange={(e) => handleSaveApiKey(e.target.value)}
                  />
                </div>
              </label>

              <label>
                <span className="field-label">Gemini Model</span>
                <select
                  value={aiPrefs.model}
                  onChange={(e) =>
                    setAiPrefs((p) => ({ ...p, model: e.target.value }))
                  }
                >
                  <option value="gemini-2.5-flash">
                    gemini-2.5-flash (Fast & Free-tier friendly)
                  </option>
                  <option value="gemini-2.5-pro">
                    gemini-2.5-pro (Deeper reasoning)
                  </option>
                  <option value="gemini-2.5-flash-lite">
                    gemini-2.5-flash-lite (Ultra fast)
                  </option>
                </select>
              </label>

              <label>
                <span className="field-label">Tasks per Upload</span>
                <input
                  type="number"
                  min={3}
                  max={20}
                  value={aiPrefs.taskCount}
                  onChange={(e) =>
                    setAiPrefs((p) => ({
                      ...p,
                      taskCount: Number(e.target.value) || 8,
                    }))
                  }
                />
              </label>
            </div>

            <p className="muted">
              Your key stays strictly inside this browser&apos;s local storage
              and is never saved to GitHub or included in JSON backups.
            </p>
          </div>
        )}
      </div>

      {/* Input Card */}
      <div className="card">
        <div className="section-row wrap">
          <div>
            <h2>Material Studio</h2>
            <p className="muted">
              Import slides or notes for <strong>{activeCourse.name}</strong> (
              {activeCourse.subjectStyle} style).
            </p>
          </div>
          <div className="tab-group">
            <button
              className={`tab-btn ${inputMode === "upload" ? "active" : ""}`}
              onClick={() => setInputMode("upload")}
            >
              <FileUp size="{15}"/> Upload File
            </button>
            <button
              className={`tab-btn ${inputMode === "paste" ? "active" : ""}`}
              onClick={() => setInputMode("paste")}
            >
              <FileText size="{15}"/> Paste Notes
            </button>
          </div>
        </div>

        <div className="control-row">
          <label>
            <span className="field-label">Topic / Lecture Name</span>
            <input
              type="text"
              placeholder="e.g., Lecture 05 - Dynamic Programming"
              value={topicName}
              onChange={(e) => setTopicName(e.target.value)}
            />
          </label>
          <label>
            <span className="field-label">Topic Priority</span>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            >
              <option value="high">High Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="low">Low Priority</option>
            </select>
          </label>
        </div>

        {inputMode === "upload" ? (
          <label
            className={`dropzone ${isBusy ? "disabled" : ""}`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!isBusy) handleFileSelect(e.dataTransfer.files?.[0]);
            }}
          >
            {isBusy ? (
              <Loader2 className="accent-icon spin" size="{28}"/>
            ) : (
              <FileUp className="accent-icon" size="{28}"/>
            )}
            <strong>
              {isBusy
                ? statusMessage
                : "Drop a .pdf, .pptx, .md, or .txt file here, or click to browse"}
            </strong>
            <span className="muted">
              {aiPrefs.engine === "gemini"
                ? "Extracts text locally, then sends text to Gemini API"
                : "Processed 100% locally in your browser"}
            </span>
            <input
              type="file"
              accept=".txt,.md,.pdf,.pptx"
              hidden
              disabled={isBusy}
              onChange={(e) => {
                handleFileSelect(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        ) : (
          <form className="paste-form" onSubmit={handlePasteGenerate}>
            <textarea
              rows={8}
              placeholder={
                "Paste lecture notes, definitions, or slide outlines...\n\nTip: Works in English, Norwegian, or any language your notes are in."
              }
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              disabled={isBusy}
            />
            <button type="submit" className="btn-primary" disabled={isBusy}>
              {isBusy ? (
                <>
                  <Loader2 className="spin" size="{16}"/> {statusMessage}
                </>
              ) : (
                <>
                  <Sparkles size="{16}"/> Analyze Notes & Generate Tasks
                </>
              )}
            </button>
          </form>
        )}

        {error && (
          <div className="alert error wrap">
            <span>{error}</span>
            {parsedSections.length > 0 && aiPrefs.engine === "gemini" && (
              <button
                type="button"
                className="btn-secondary small"
                onClick={() =>
                  runGenerator(
                    parsedSections,
                    materialTitle,
                    sourceType,
                    topicName,
                    "offline"
                  )
                }
              >
                Use Offline Generator Instead
              </button>
            )}
          </div>
        )}

        {savedBanner && (
          <div className="alert success">
            <CheckCircle2 size="{17}"/>
            <span>{savedBanner}</span>
            <button className="btn-secondary small" onClick={onGoToBoard}>
              View Task Board
            </button>
          </div>
        )}
      </div>

      {/* Review & Customize Generated Tasks */}
      {draftTasks.length > 0 && (
        <div className="card">
          <div className="section-row wrap">
            <div>
              <h3>Review & Customize Generated Tasks ({draftTasks.length})</h3>
              <p className="muted">
                Extracted {parsedSections.length} sections from{" "}
                <strong>{materialTitle}</strong>. Edit, re-tag, or remove any
                task before adding to your study plan.
              </p>
            </div>
            <div className="btn-row wrap">
              <button
                type="button"
                className="btn-secondary small"
                disabled={isBusy}
                onClick={() =>
                  runGenerator(
                    parsedSections,
                    materialTitle,
                    sourceType,
                    topicName
                  )
                }
              >
                <Sparkles size="{14}"/> Regenerate
              </button>
              <button className="btn-secondary small" onClick={addBlankDraft}>
                <Plus size="{14}"/> Add Task
              </button>
              <button className="btn-primary" onClick={handleCommit}>
                Save & Add {draftTasks.length} Tasks
              </button>
            </div>
          </div>

          <div className="draft-list">
            {draftTasks.map((draft) => (
              <div key={draft.tempId} className="draft-card">
                <div className="draft-top">
                  <input
                    type="text"
                    value={draft.title}
                    onChange={(e) =>
                      updateDraft(draft.tempId, "title", e.target.value)
                    }
                    aria-label="Task title"
                  />
                  <button
                    className="icon-btn"
                    onClick={() => removeDraft(draft.tempId)}
                    title="Remove draft"
                  >
                    <Trash2 size="{15}"/>
                  </button>
                </div>

                <textarea
                  rows={2}
                  value={draft.prompt}
                  onChange={(e) =>
                    updateDraft(draft.tempId, "prompt", e.target.value)
                  }
                  placeholder="Study prompt or question..."
                />

                <input
                  type="text"
                  value={draft.answerHint}
                  onChange={(e) =>
                    updateDraft(draft.tempId, "answerHint", e.target.value)
                  }
                  placeholder="Self-check hint / expected answer..."
                />

                <div className="draft-meta">
                  <select
                    value={draft.method}
                    onChange={(e) =>
                      updateDraft(draft.tempId, "method", e.target.value)
                    }
                  >
                    {Object.entries(METHOD_LABELS).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={draft.difficulty}
                    onChange={(e) =>
                      updateDraft(
                        draft.tempId,
                        "difficulty",
                        Number(e.target.value)
                      )
                    }
                  >
                    <option value={1}>Easy (1)</option>
                    <option value={2}>Medium (2)</option>
                    <option value={3}>Hard (3)</option>
                  </select>

                  <input
                    type="number"
                    min={5}
                    max={120}
                    step={5}
                    value={draft.estimatedMins}
                    onChange={(e) =>
                      updateDraft(
                        draft.tempId,
                        "estimatedMins",
                        Number(e.target.value)
                      )
                    }
                    title="Estimated minutes"
                  />

                  <input
                    type="date"
                    value={draft.scheduledDate || ""}
                    onChange={(e) =>
                      updateDraft(draft.tempId, "scheduledDate", e.target.value)
                    }
                    title="Scheduled study date"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Imported Materials Library */}
      <div className="card">
        <h3>Imported Materials ({materials.length})</h3>
        {materials.length === 0 ? (
          <p className="muted">
            No files or notes imported for this course yet.
          </p>
        ) : (
          <div className="material-list">
            {materials.map((mat) => (
              <div key={mat.id} className="material-row">
                <div>
                  <strong>{mat.title}</strong>
                  <p className="muted">
                    {mat.sourceType.toUpperCase()} · {mat.sections.length}{" "}
                    sections · Added{" "}
                    {new Date(mat.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <button
                  className="icon-btn"
                  onClick={() => onDeleteMaterial(mat.id)}
                  title="Remove material record"
                >
                  <Trash2 size="{15}"/>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}