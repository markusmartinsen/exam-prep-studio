import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  LayoutGrid,
  List,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { METHOD_LABELS } from "../engine/generator";

const STATUS_CONFIG = {
  "not-started": { label: "Not Started", score: 0 },
  "needs-review": { label: "Needs Review", score: 40 },
  mastered: { label: "Mastered", score: 100 },
};

const DIFFICULTY_LABELS = {
  1: "Easy",
  2: "Medium",
  3: "Hard",
};

function calculateMastery(taskList) {
  if (taskList.length === 0) return 0;
  const total = taskList.reduce(
    (sum, t) => sum + (STATUS_CONFIG[t.status]?.score ?? 0),
    0
  );
  return Math.round(total / taskList.length);
}

export default function TaskBoard({
  activeCourse,
  topics,
  tasks,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onReorderTask,
  onGoToMaterials,
}) {
  const [viewMode, setViewMode] = useState("grouped"); // "grouped" | "kanban"
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");
  const [difficultyFilter, setDifficultyFilter] = useState("all");

  // Manual task creation form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTask, setNewTask] = useState({
    topicId: "",
    newTopicName: "",
    title: "",
    prompt: "",
    answerHint: "",
    method: "recall",
    difficulty: 2,
    estimatedMins: 15,
    scheduledDate: new Date().toISOString().split("T")[0],
    dueDate: "",
  });

  // Inline editing state
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [editDraft, setEditDraft] = useState(null);

  // Study Mode session state
  const [studyQueue, setStudyQueue] = useState([]);
  const [studyIndex, setStudyIndex] = useState(0);
  const [isStudyOpen, setIsStudyOpen] = useState(false);
  const [sessionDone, setSessionDone] = useState(false);
  const [attemptText, setAttemptText] = useState("");
  const [showHint, setShowHint] = useState(false);

  // Drag-and-drop state for Kanban
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [dragOverStatus, setDragOverStatus] = useState(null);

  const sortedTasks = useMemo(
    () => [...tasks].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedTasks.filter((task) => {
      if (statusFilter !== "all" && task.status !== statusFilter) return false;
      if (methodFilter !== "all" && task.method !== methodFilter) return false;
      if (
        difficultyFilter !== "all" &&
        Number(task.difficulty) !== Number(difficultyFilter)
      ) {
        return false;
      }
      if (q) {
        const topicName =
          topics.find((t) => t.id === task.topicId)?.name.toLowerCase() || "";
        const hay =
          `${task.title} ${task.prompt} ${task.answerHint} ${topicName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sortedTasks, search, statusFilter, methodFilter, difficultyFilter, topics]);

  const activeStudyTaskId = studyQueue[studyIndex] || null;
  const studyingTask = useMemo(
    () => tasks.find((t) => t.id === activeStudyTaskId) || null,
    [tasks, activeStudyTaskId]
  );

  useEffect(() => {
    setAttemptText("");
    setShowHint(false);
  }, [activeStudyTaskId, isStudyOpen]);

  const groupedByTopic = useMemo(() => {
    const groups = [];
    const seenTopicIds = new Set();

    topics.forEach((topic) => {
      const topicTasks = filteredTasks.filter((t) => t.topicId === topic.id);
      if (topicTasks.length > 0) {
        groups.push({ topic, tasks: topicTasks });
        seenTopicIds.add(topic.id);
      }
    });

    const ungrouped = filteredTasks.filter((t) => !seenTopicIds.has(t.topicId));
    if (ungrouped.length > 0) {
      groups.push({
        topic: { id: "ungrouped", name: "General", priority: "medium" },
        tasks: ungrouped,
      });
    }
    return groups;
  }, [topics, filteredTasks]);

  if (!activeCourse) {
    return (
      <div className="card">
        <h2>No Course Selected</h2>
        <p className="muted">
          Add or select a course in the sidebar to manage study tasks.
        </p>
      </div>
    );
  }

  const getTopicName = (topicId) =>
    topics.find((t) => t.id === topicId)?.name || "General";

  // Launch a study session starting at a specific task or all unmastered tasks
  const openStudySession = (startTaskId = null) => {
    let queueIds = [];
    if (startTaskId) {
      queueIds = filteredTasks.map((t) => t.id);
      const startIdx = Math.max(0, queueIds.indexOf(startTaskId));
      setStudyQueue(queueIds);
      setStudyIndex(startIdx);
    } else {
      const unmastered = filteredTasks.filter((t) => t.status !== "mastered");
      queueIds = (unmastered.length > 0 ? unmastered : filteredTasks).map(
        (t) => t.id
      );
      setStudyQueue(queueIds);
      setStudyIndex(0);
    }
    if (queueIds.length === 0) return;
    setSessionDone(false);
    setIsStudyOpen(true);
  };

  const closeStudySession = () => {
    setIsStudyOpen(false);
    setSessionDone(false);
  };

  const handleStudyDecision = (nextStatus) => {
    if (!studyingTask) return;
    onUpdateTask(studyingTask.id, { status: nextStatus });

    if (studyIndex + 1 < studyQueue.length) {
      setStudyIndex((i) => i + 1);
    } else {
      setSessionDone(true);
    }
  };

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    if (!newTask.title.trim()) return;
    const useNewTopic = newTask.topicId === "__new__" || topics.length === 0;

    onAddTask({
      courseId: activeCourse.id,
      topicId: useNewTopic ? null : newTask.topicId || topics[0]?.id,
      newTopicName: useNewTopic
        ? newTask.newTopicName.trim() || "Custom Tasks"
        : "",
      title: newTask.title,
      prompt: newTask.prompt || newTask.title,
      answerHint: newTask.answerHint,
      method: newTask.method,
      difficulty: Number(newTask.difficulty),
      estimatedMins: Number(newTask.estimatedMins) || 15,
      scheduledDate: newTask.scheduledDate || null,
      dueDate: newTask.dueDate || null,
    });

    setNewTask({
      topicId: topics[0]?.id || "",
      newTopicName: "",
      title: "",
      prompt: "",
      answerHint: "",
      method: "recall",
      difficulty: 2,
      estimatedMins: 15,
      scheduledDate: new Date().toISOString().split("T")[0],
      dueDate: "",
    });
    setShowCreateForm(false);
  };

  const startEditing = (task) => {
    setEditingTaskId(task.id);
    setEditDraft({
      title: task.title,
      prompt: task.prompt,
      answerHint: task.answerHint || "",
      topicId: task.topicId || "",
      method: task.method || "recall",
      difficulty: task.difficulty || 2,
      estimatedMins: task.estimatedMins || 15,
      scheduledDate: task.scheduledDate || "",
      dueDate: task.dueDate || "",
      status: task.status || "not-started",
    });
  };

  const saveEdit = (e) => {
    e.preventDefault();
    if (!editDraft?.title.trim()) return;
    onUpdateTask(editingTaskId, {
      ...editDraft,
      difficulty: Number(editDraft.difficulty),
      estimatedMins: Number(editDraft.estimatedMins) || 15,
      scheduledDate: editDraft.scheduledDate || null,
      dueDate: editDraft.dueDate || null,
    });
    setEditingTaskId(null);
    setEditDraft(null);
  };

  const handleDropOnColumn = (targetStatus) => {
    if (draggedTaskId) {
      onUpdateTask(draggedTaskId, { status: targetStatus });
    }
    setDraggedTaskId(null);
    setDragOverStatus(null);
  };

  const renderTaskCard = (task, { showTopicTag = false, compact = false } = {}) => {
    const isEditing = editingTaskId === task.id;

    if (isEditing && editDraft) {
      return (
        <form key={task.id} className="task-card editing" onSubmit={saveEdit}>
          <input
            type="text"
            value={editDraft.title}
            onChange={(e) =>
              setEditDraft({ ...editDraft, title: e.target.value })
            }
            placeholder="Task title"
            required
          />
          <textarea
            rows={2}
            value={editDraft.prompt}
            onChange={(e) =>
              setEditDraft({ ...editDraft, prompt: e.target.value })
            }
            placeholder="Study prompt or question..."
          />
          <input
            type="text"
            value={editDraft.answerHint}
            onChange={(e) =>
              setEditDraft({ ...editDraft, answerHint: e.target.value })
            }
            placeholder="Answer / self-check hint"
          />
          <div className="edit-grid">
            <select
              value={editDraft.topicId}
              onChange={(e) =>
                setEditDraft({ ...editDraft, topicId: e.target.value })
              }
            >
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <select
              value={editDraft.method}
              onChange={(e) =>
                setEditDraft({ ...editDraft, method: e.target.value })
              }
            >
              {Object.entries(METHOD_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <select
              value={editDraft.difficulty}
              onChange={(e) =>
                setEditDraft({
                  ...editDraft,
                  difficulty: Number(e.target.value),
                })
              }
            >
              <option value={1}>Easy (1)</option>
              <option value={2}>Medium (2)</option>
              <option value={3}>Hard (3)</option>
            </select>
            <input
              type="number"
              min={5}
              max={180}
              step={5}
              value={editDraft.estimatedMins}
              onChange={(e) =>
                setEditDraft({ ...editDraft, estimatedMins: e.target.value })
              }
              title="Estimated minutes"
            />
            <input
              type="date"
              value={editDraft.scheduledDate}
              onChange={(e) =>
                setEditDraft({ ...editDraft, scheduledDate: e.target.value })
              }
              title="Planned study date"
            />
            <input
              type="date"
              value={editDraft.dueDate}
              onChange={(e) =>
                setEditDraft({ ...editDraft, dueDate: e.target.value })
              }
              title="Hard due date (optional)"
            />
          </div>
          <div className="btn-row">
            <button type="submit" className="btn-primary small">
              <Check size={14} /> Save Changes
            </button>
            <button
              type="button"
              className="btn-secondary small"
              onClick={() => {
                setEditingTaskId(null);
                setEditDraft(null);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      );
    }

    return (
      <div
        key={task.id}
        className={`task-card status-${task.status} ${
          compact ? "compact" : ""
        } ${draggedTaskId === task.id ? "dragging" : ""}`}
        draggable={viewMode === "kanban"}
        onDragStart={() => setDraggedTaskId(task.id)}
        onDragEnd={() => {
          setDraggedTaskId(null);
          setDragOverStatus(null);
        }}
      >
        <div className="task-card-header">
          <div className="task-kicker">
            <span className="kicker-method">
              {METHOD_LABELS[task.method] || task.method}
            </span>
            <span className="kicker-dot">·</span>
            <span className={`kicker-diff diff-${task.difficulty}`}>
              {DIFFICULTY_LABELS[task.difficulty] || "Medium"}
            </span>
            {showTopicTag && (
              <>
                <span className="kicker-dot">·</span>
                <span className="kicker-topic">{getTopicName(task.topicId)}</span>
              </>
            )}
          </div>

          <div className="task-actions">
            {!compact && (
              <>
                <button
                  className="icon-btn small"
                  onClick={() => onReorderTask(task.id, -1)}
                  title="Move up"
                >
                  <ChevronUp size={15} />
                </button>
                <button
                  className="icon-btn small"
                  onClick={() => onReorderTask(task.id, 1)}
                  title="Move down"
                >
                  <ChevronDown size={15} />
                </button>
              </>
            )}
            <button
              className="icon-btn small"
              onClick={() => startEditing(task)}
              title="Edit task"
            >
              <Pencil size={14} />
            </button>
            <button
              className="icon-btn small"
              onClick={() => onDeleteTask(task.id)}
              title="Delete task"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>

        <h4 className="task-title">{task.title}</h4>
        <p className="task-prompt clamp-2">{task.prompt}</p>

        <div className="task-card-footer">
          <div className="meta-chips">
            <span className="meta-chip">
              <Clock size={13} /> {task.estimatedMins}m
            </span>
            {task.scheduledDate && (
              <span className="meta-chip">
                <Calendar size={13} /> {task.scheduledDate}
              </span>
            )}
            {task.dueDate && (
              <span className="meta-chip due">Due {task.dueDate}</span>
            )}
          </div>

          <div className="btn-row">
            {!compact && (
              <select
                className="status-select"
                value={task.status}
                onChange={(e) =>
                  onUpdateTask(task.id, { status: e.target.value })
                }
                aria-label="Task status"
              >
                <option value="not-started">Not Started</option>
                <option value="needs-review">Needs Review</option>
                <option value="mastered">Mastered</option>
              </select>
            )}

            <button
              className="btn-primary small"
              onClick={() => openStudySession(task.id)}
            >
              <Play size={13} /> Study
            </button>
          </div>
        </div>
      </div>
    );
  };

  const progressPercent =
    studyQueue.length > 0
      ? Math.round(((studyIndex + (sessionDone ? 1 : 0)) / studyQueue.length) * 100)
      : 0;

  return (
    <div className="board-layout">
      {/* Toolbar & Filters */}
      <div className="card">
        <div className="section-row wrap">
          <div>
            <h2>Task Board</h2>
            <p className="muted">
              {filteredTasks.length} of {tasks.length} tasks shown ·{" "}
              {calculateMastery(tasks)}% course mastery
            </p>
          </div>

          <div className="btn-row wrap">
            {filteredTasks.length > 0 && (
              <button
                className="btn-primary"
                onClick={() => openStudySession(null)}
              >
                <Play size={15} /> Start Study Session
              </button>
            )}

            <div className="tab-group">
              <button
                className={`tab-btn ${viewMode === "grouped" ? "active" : ""}`}
                onClick={() => setViewMode("grouped")}
              >
                <List size={15} /> By Topic
              </button>
              <button
                className={`tab-btn ${viewMode === "kanban" ? "active" : ""}`}
                onClick={() => setViewMode("kanban")}
              >
                <LayoutGrid size={15} /> Kanban
              </button>
            </div>

            <button
              className="btn-secondary"
              onClick={() => setShowCreateForm((v) => !v)}
            >
              <Plus size={16} /> Custom Task
            </button>
          </div>
        </div>

        <div className="filter-bar">
          <div className="search-box">
            <Search size={15} className="muted" />
            <input
              type="text"
              placeholder="Search tasks, prompts, or topics..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="not-started">Not Started</option>
            <option value="needs-review">Needs Review</option>
            <option value="mastered">Mastered</option>
          </select>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
          >
            <option value="all">All Methods</option>
            {Object.entries(METHOD_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value)}
          >
            <option value="all">All Difficulties</option>
            <option value="1">Easy (1)</option>
            <option value="2">Medium (2)</option>
            <option value="3">Hard (3)</option>
          </select>
        </div>

        {/* Manual Custom Task Form */}
        {showCreateForm && (
          <form className="create-task-panel" onSubmit={handleCreateSubmit}>
            <div className="section-row">
              <h3>New Custom Study Task</h3>
              <button
                type="button"
                className="icon-btn small"
                onClick={() => setShowCreateForm(false)}
              >
                <X size={16} />
              </button>
            </div>

            <input
              type="text"
              placeholder="Task title (e.g., Implement Dijkstra with a Min-Heap)"
              value={newTask.title}
              onChange={(e) =>
                setNewTask({ ...newTask, title: e.target.value })
              }
              required
            />

            <textarea
              rows={2}
              placeholder="Prompt / exercise instructions..."
              value={newTask.prompt}
              onChange={(e) =>
                setNewTask({ ...newTask, prompt: e.target.value })
              }
            />

            <input
              type="text"
              placeholder="Self-check hint or key answer (hidden during Study Mode until revealed)"
              value={newTask.answerHint}
              onChange={(e) =>
                setNewTask({ ...newTask, answerHint: e.target.value })
              }
            />

            <div className="edit-grid">
              <select
                value={
                  topics.length === 0
                    ? "__new__"
                    : newTask.topicId || topics[0]?.id
                }
                onChange={(e) =>
                  setNewTask({ ...newTask, topicId: e.target.value })
                }
              >
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    Topic: {t.name}
                  </option>
                ))}
                <option value="__new__">+ Create New Topic</option>
              </select>

              {(newTask.topicId === "__new__" || topics.length === 0) && (
                <input
                  type="text"
                  placeholder="New topic name..."
                  value={newTask.newTopicName}
                  onChange={(e) =>
                    setNewTask({ ...newTask, newTopicName: e.target.value })
                  }
                  required
                />
              )}

              <select
                value={newTask.method}
                onChange={(e) =>
                  setNewTask({ ...newTask, method: e.target.value })
                }
              >
                {Object.entries(METHOD_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>

              <select
                value={newTask.difficulty}
                onChange={(e) =>
                  setNewTask({
                    ...newTask,
                    difficulty: Number(e.target.value),
                  })
                }
              >
                <option value={1}>Easy (1)</option>
                <option value={2}>Medium (2)</option>
                <option value={3}>Hard (3)</option>
              </select>

              <input
                type="number"
                min={5}
                max={180}
                step={5}
                value={newTask.estimatedMins}
                onChange={(e) =>
                  setNewTask({ ...newTask, estimatedMins: e.target.value })
                }
                title="Estimated minutes"
              />

              <input
                type="date"
                value={newTask.scheduledDate}
                onChange={(e) =>
                  setNewTask({ ...newTask, scheduledDate: e.target.value })
                }
                title="Planned study date"
              />

              <input
                type="date"
                value={newTask.dueDate}
                onChange={(e) =>
                  setNewTask({ ...newTask, dueDate: e.target.value })
                }
                title="Optional due date"
              />
            </div>

            <div className="btn-row">
              <button type="submit" className="btn-primary">
                Add Task to Board
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowCreateForm(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Empty States */}
      {tasks.length === 0 ? (
        <div className="card empty-state">
          <h3>No study tasks for {activeCourse.name} yet</h3>
          <p className="muted">
            Import lecture slides or notes in Material Studio, or create a
            manual task above.
          </p>
          <button className="btn-primary" onClick={onGoToMaterials}>
            Go to Material Studio
          </button>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="card empty-state">
          <h3>No tasks match your filters</h3>
          <button
            className="btn-secondary"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
              setMethodFilter("all");
              setDifficultyFilter("all");
            }}
          >
            <RotateCcw size={14} /> Reset Filters
          </button>
        </div>
      ) : viewMode === "grouped" ? (
        /* Topic-Grouped View */
        <div className="topic-group-list">
          {groupedByTopic.map(({ topic, tasks: groupTasks }) => {
            const mastery = calculateMastery(groupTasks);
            return (
              <div key={topic.id} className="card">
                <div className="topic-header">
                  <div>
                    <div className="badge-row">
                      <h3>{topic.name}</h3>
                      <span
                        className={`badge prio-${topic.priority || "medium"}`}
                      >
                        {(topic.priority || "medium").toUpperCase()}
                      </span>
                    </div>
                    <p className="muted">
                      {groupTasks.length} tasks · {mastery}% mastery
                    </p>
                  </div>
                  <div className="mastery-bar-wrap">
                    <div className="mastery-bar">
                      <div
                        className="mastery-fill"
                        style={{ width: `${mastery}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="task-stack">
                  {groupTasks.map((task) => renderTaskCard(task))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Drag-and-Drop Kanban View */
        <div className="kanban-grid">
          {Object.entries(STATUS_CONFIG).map(([statusKey, cfg]) => {
            const colTasks = filteredTasks.filter(
              (t) => t.status === statusKey
            );
            return (
              <div
                key={statusKey}
                className={`kanban-col ${
                  dragOverStatus === statusKey ? "drag-over" : ""
                }`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverStatus(statusKey);
                }}
                onDragLeave={() => setDragOverStatus(null)}
                onDrop={() => handleDropOnColumn(statusKey)}
              >
                <div className="kanban-col-header">
                  <h3>{cfg.label}</h3>
                  <span className="pill">{colTasks.length}</span>
                </div>
                <div className="task-stack">
                  {colTasks.length === 0 ? (
                    <p className="muted kanban-empty">Drop tasks here</p>
                  ) : (
                    colTasks.map((task) =>
                      renderTaskCard(task, {
                        showTopicTag: true,
                        compact: true,
                      })
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Focused Study Mode Modal */}
      {isStudyOpen && (
        <div className="modal-backdrop" onClick={closeStudySession}>
          <div className="study-modal" onClick={(e) => e.stopPropagation()}>
            {/* Progress Track */}
            <div className="study-progress-track">
              <div
                className="study-progress-fill"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {sessionDone || !studyingTask ? (
              <div className="study-complete">
                <CheckCircle2 size={42} className="success-icon" />
                <h2>Study Session Complete</h2>
                <p className="muted">
                  You reviewed all {studyQueue.length} tasks in this queue.
                </p>
                <button className="btn-primary" onClick={closeStudySession}>
                  Back to Task Board
                </button>
              </div>
            ) : (
              <>
                <div className="study-topbar">
                  <div className="study-breadcrumb">
                    <span>{getTopicName(studyingTask.topicId)}</span>
                    <span className="kicker-dot">·</span>
                    <span>
                      Card {studyIndex + 1} of {studyQueue.length}
                    </span>
                  </div>
                  <button
                    className="icon-btn"
                    onClick={closeStudySession}
                    aria-label="Close study mode"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="study-body">
                  <div className="study-meta-line">
                    <span className="kicker-method">
                      {METHOD_LABELS[studyingTask.method] || studyingTask.method}
                    </span>
                    <span className="kicker-dot">·</span>
                    <span className={`kicker-diff diff-${studyingTask.difficulty}`}>
                      {DIFFICULTY_LABELS[studyingTask.difficulty] || "Medium"}
                    </span>
                    <span className="kicker-dot">·</span>
                    <span className="muted">
                      ~{studyingTask.estimatedMins} min
                    </span>
                  </div>

                  <h2 className="study-heading">{studyingTask.title}</h2>
                  <div className="study-prompt-box">{studyingTask.prompt}</div>

                  <textarea
                    className="study-scratchpad"
                    rows={4}
                    placeholder="Recall from memory: jot down your explanation, formula, or answer here..."
                    value={attemptText}
                    onChange={(e) => setAttemptText(e.target.value)}
                  />

                  {!showHint ? (
                    <button
                      type="button"
                      className="reveal-btn"
                      onClick={() => setShowHint(true)}
                    >
                      <Eye size={16} /> Reveal Self-Check Answer
                    </button>
                  ) : (
                    <div className="hint-card">
                      <div className="section-row">
                        <span className="hint-label">Self-Check Reference</span>
                        <button
                          type="button"
                          className="icon-btn small"
                          onClick={() => setShowHint(false)}
                          title="Hide answer"
                        >
                          <EyeOff size={14} />
                        </button>
                      </div>
                      <p>
                        {studyingTask.answerHint || (
                          <span className="muted">
                            No answer hint saved yet—edit this task on the board
                            to add one.
                          </span>
                        )}
                      </p>
                    </div>
                  )}
                </div>

                <div className="study-modal-footer">
                  <div className="btn-row">
                    <button
                      className="btn-secondary small"
                      disabled={studyIndex === 0}
                      onClick={() => setStudyIndex((i) => Math.max(0, i - 1))}
                    >
                      <ArrowLeft size={14} /> Prev
                    </button>
                    <button
                      className="btn-secondary small"
                      disabled={studyIndex >= studyQueue.length - 1}
                      onClick={() =>
                        setStudyIndex((i) =>
                          Math.min(studyQueue.length - 1, i + 1)
                        )
                      }
                    >
                      Skip <ArrowRight size={14} />
                    </button>
                  </div>

                  <div className="btn-row">
                    <button
                      className="btn-review"
                      onClick={() => handleStudyDecision("needs-review")}
                    >
                      Needs Review
                    </button>
                    <button
                      className="btn-mastered"
                      onClick={() => handleStudyDecision("mastered")}
                    >
                      <Check size={15} /> Mastered
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}