import { useMemo, useState } from "react";
import {
  AlertCircle,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const DEADLINE_TYPES = {
  exam: { label: "Exam", color: "#ef4444" },
  assignment: { label: "Assignment", color: "#f59e0b" },
  presentation: { label: "Presentation", color: "#8b5cf6" },
  quiz: { label: "Quiz", color: "#06b6d4" },
  custom: { label: "Deadline", color: "#10b981" },
};

function toLocalISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseLocalISO(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function getMonday(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0 = Sun, 1 = Mon ...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function buildMonthGrid(year, month) {
  const firstOfMonth = new Date(year, month, 1);
  const start = getMonday(firstOfMonth);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(start);
    cellDate.setDate(start.getDate() + i);
    cells.push({
      date: cellDate,
      iso: toLocalISO(cellDate),
      inMonth: cellDate.getMonth() === month,
    });
  }
  return cells;
}

function buildWeekGrid(anchorDate) {
  const start = getMonday(anchorDate);
  const cells = [];
  for (let i = 0; i < 7; i++) {
    const cellDate = new Date(start);
    cellDate.setDate(start.getDate() + i);
    cells.push({
      date: cellDate,
      iso: toLocalISO(cellDate),
      inMonth: true,
    });
  }
  return cells;
}

export default function DueDateCalendar({
  courses,
  activeCourse,
  tasks,
  deadlines,
  onAddDeadline,
  onToggleDeadline,
  onDeleteDeadline,
  onUpdateTask,
  onRebalanceCourse,
}) {
  const todayISO = useMemo(() => toLocalISO(new Date()), []);
  const [viewMode, setViewMode] = useState("month"); // "month" | "week"
  const [scope, setScope] = useState("all"); // "all" | "course"
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [selectedISO, setSelectedISO] = useState(todayISO);

  // Add Due Date form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [dlTitle, setDlTitle] = useState("");
  const [dlType, setDlType] = useState("assignment");
  const [dlCourseId, setDlCourseId] = useState(
    activeCourse?.id || courses[0]?.id || ""
  );
  const [dlDate, setDlDate] = useState(todayISO);
  const [dlTime, setDlTime] = useState("09:00");
  const [dlNotes, setDlNotes] = useState("");
  const [syncExamDate, setSyncExamDate] = useState(true);

  const [rebalanceMsg, setRebalanceMsg] = useState("");

  const courseNameMap = useMemo(() => {
    const map = new Map();
    courses.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [courses]);

  const visibleDeadlines = useMemo(() => {
    if (scope === "course" && activeCourse) {
      return deadlines.filter((d) => d.courseId === activeCourse.id);
    }
    return deadlines;
  }, [deadlines, scope, activeCourse]);

  const visibleTasks = useMemo(() => {
    if (scope === "course" && activeCourse) {
      return tasks.filter((t) => t.courseId === activeCourse.id);
    }
    return tasks;
  }, [tasks, scope, activeCourse]);

  // Index deadlines and study tasks by YYYY-MM-DD for O(1) lookup
  const itemsByDate = useMemo(() => {
    const map = new Map();
    const ensure = (iso) => {
      if (!map.has(iso)) map.set(iso, { deadlines: [], tasks: [] });
      return map.get(iso);
    };

    visibleDeadlines.forEach((dl) => {
      if (dl.date) ensure(dl.date).deadlines.push(dl);
    });

    visibleTasks.forEach((task) => {
      const targetDate = task.dueDate || task.scheduledDate;
      if (targetDate) ensure(targetDate).tasks.push(task);
    });

    return map;
  }, [visibleDeadlines, visibleTasks]);

  const overdueTasks = useMemo(
    () =>
      visibleTasks.filter((t) => {
        const d = t.dueDate || t.scheduledDate;
        return d && d < todayISO && t.status !== "mastered";
      }),
    [visibleTasks, todayISO]
  );

  const calendarCells = useMemo(() => {
    if (viewMode === "week") {
      return buildWeekGrid(cursorDate);
    }
    return buildMonthGrid(cursorDate.getFullYear(), cursorDate.getMonth());
  }, [viewMode, cursorDate]);

  const selectedItems = itemsByDate.get(selectedISO) || {
    deadlines: [],
    tasks: [],
  };

  const navigate = (direction) => {
    setCursorDate((prev) => {
      const next = new Date(prev);
      if (viewMode === "week") {
        next.setDate(prev.getDate() + direction * 7);
      } else {
        next.setMonth(prev.getMonth() + direction, 1);
      }
      return next;
    });
  };

  const jumpToToday = () => {
    const now = new Date();
    setCursorDate(now);
    setSelectedISO(toLocalISO(now));
  };

  const openAddForSelectedDay = () => {
    setDlDate(selectedISO);
    setDlCourseId(activeCourse?.id || courses[0]?.id || "");
    setShowAddForm(true);
  };

  const handleCreateDeadline = (e) => {
    e.preventDefault();
    if (!dlTitle.trim() || !dlDate) return;
    onAddDeadline({
      courseId: dlCourseId || activeCourse?.id || courses[0]?.id,
      title: dlTitle,
      type: dlType,
      date: dlDate,
      time: dlTime,
      notes: dlNotes,
      syncCourseExamDate: dlType === "exam" && syncExamDate,
    });
    setSelectedISO(dlDate);
    setDlTitle("");
    setDlNotes("");
    setShowAddForm(false);
  };

  const handleRebalance = () => {
    if (!activeCourse) return;
    const count = onRebalanceCourse(activeCourse.id);
    setRebalanceMsg(
      count > 0
        ? `Rebalanced ${count} unmastered tasks for ${activeCourse.name} leading up to your exam.`
        : `No unmastered tasks left to rebalance for ${activeCourse.name}.`
    );
    setTimeout(() => setRebalanceMsg(""), 4500);
  };

  const headerTitle =
    viewMode === "month"
      ? cursorDate.toLocaleDateString(undefined, {
          month: "long",
          year: "numeric",
        })
      : (() => {
          const first = calendarCells[0].date;
          const last = calendarCells[6].date;
          return `${first.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          })} – ${last.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
          })}`;
        })();

  const selectedDateLabel = parseLocalISO(selectedISO).toLocaleDateString(
    undefined,
    { weekday: "long", month: "long", day: "numeric" }
  );

  return (
    <div className="calendar-layout">
      {/* Calendar Controls Header */}
      <div className="card">
        <div className="section-row wrap">
          <div className="calendar-nav-group">
            <button
              className="icon-btn"
              onClick={() => navigate(-1)}
              aria-label="Previous period"
            >
              <ChevronLeft size={18} />
            </button>
            <h2 className="calendar-title">{headerTitle}</h2>
            <button
              className="icon-btn"
              onClick={() => navigate(1)}
              aria-label="Next period"
            >
              <ChevronRight size={18} />
            </button>
            <button className="btn-secondary small" onClick={jumpToToday}>
              Today
            </button>
          </div>

          <div className="btn-row wrap">
            <div className="tab-group">
              <button
                className={`tab-btn ${scope === "all" ? "active" : ""}`}
                onClick={() => setScope("all")}
              >
                All Courses
              </button>
              <button
                className={`tab-btn ${scope === "course" ? "active" : ""}`}
                onClick={() => setScope("course")}
                disabled={!activeCourse}
              >
                Active Course
              </button>
            </div>

            <div className="tab-group">
              <button
                className={`tab-btn ${viewMode === "month" ? "active" : ""}`}
                onClick={() => setViewMode("month")}
              >
                Month
              </button>
              <button
                className={`tab-btn ${viewMode === "week" ? "active" : ""}`}
                onClick={() => setViewMode("week")}
              >
                Week
              </button>
            </div>

            {activeCourse && (
              <button
                className="btn-secondary small"
                onClick={handleRebalance}
                title="Spread unmastered tasks evenly before the exam date"
              >
                <RefreshCw size={14} /> Rebalance Plan
              </button>
            )}

            <button
              className="btn-primary small"
              onClick={openAddForSelectedDay}
            >
              <Plus size={15} /> Add Due Date
            </button>
          </div>
        </div>

        {rebalanceMsg && (
          <div className="alert success">
            <Check size={16} />
            <span>{rebalanceMsg}</span>
          </div>
        )}

        {/* Add Due Date Inline Form */}
        {showAddForm && (
          <form className="create-task-panel" onSubmit={handleCreateDeadline}>
            <div className="section-row">
              <h3>Add Due Date</h3>
              <button
                type="button"
                className="icon-btn small"
                onClick={() => setShowAddForm(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="edit-grid">
              <input
                type="text"
                placeholder="Title (e.g., Midterm Exam, Lab 3 Hand-in)"
                value={dlTitle}
                onChange={(e) => setDlTitle(e.target.value)}
                required
              />
              <select
                value={dlType}
                onChange={(e) => setDlType(e.target.value)}
              >
                {Object.entries(DEADLINE_TYPES).map(([key, cfg]) => (
                  <option key={key} value={key}>
                    {cfg.label}
                  </option>
                ))}
              </select>
              <select
                value={dlCourseId}
                onChange={(e) => setDlCourseId(e.target.value)}
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={dlDate}
                onChange={(e) => setDlDate(e.target.value)}
                required
              />
              <input
                type="time"
                value={dlTime}
                onChange={(e) => setDlTime(e.target.value)}
              />
            </div>

            <input
              type="text"
              placeholder="Notes (e.g., room number, permitted aids, chapters covered)..."
              value={dlNotes}
              onChange={(e) => setDlNotes(e.target.value)}
            />

            {dlType === "exam" && (
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={syncExamDate}
                  onChange={(e) => setSyncExamDate(e.target.checked)}
                />
                <span>
                  Also update the course&apos;s main exam countdown to this date
                </span>
              </label>
            )}

            <div className="btn-row">
              <button type="submit" className="btn-primary small">
                Save Due Date
              </button>
              <button
                type="button"
                className="btn-secondary small"
                onClick={() => setShowAddForm(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Overdue / Needs Rescheduling Tray */}
      {overdueTasks.length > 0 && (
        <div className="card overdue-tray">
          <div className="section-row wrap">
            <div className="badge-row">
              <AlertCircle size={18} className="warn-icon" />
              <h3>Needs Rescheduling ({overdueTasks.length})</h3>
              <span className="muted">
                Unmastered study tasks scheduled before today.
              </span>
            </div>
          </div>
          <div className="overdue-list">
            {overdueTasks.map((task) => (
              <div key={task.id} className="overdue-row">
                <div>
                  <strong>{task.title}</strong>
                  <p className="muted">
                    {courseNameMap.get(task.courseId)} · Was set for{" "}
                    {task.dueDate || task.scheduledDate}
                  </p>
                </div>
                <div className="btn-row">
                  <button
                    className="btn-secondary small"
                    onClick={() =>
                      onUpdateTask(task.id, { scheduledDate: todayISO })
                    }
                  >
                    Move to Today
                  </button>
                  <input
                    type="date"
                    className="compact-date"
                    value={task.scheduledDate || ""}
                    onChange={(e) =>
                      onUpdateTask(task.id, { scheduledDate: e.target.value })
                    }
                    title="Pick a new study date"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Split: Calendar Grid + Day Inspector */}
      <div className="calendar-split">
        <div className="card calendar-grid-card">
          <div className="weekday-row">
            {WEEKDAYS.map((day) => (
              <div key={day} className="weekday-label">
                {day}
              </div>
            ))}
          </div>

          <div
            className={`calendar-grid ${
              viewMode === "week" ? "week-mode" : "month-mode"
            }`}
          >
            {calendarCells.map((cell) => {
              const dayItems = itemsByDate.get(cell.iso) || {
                deadlines: [],
                tasks: [],
              };
              const isToday = cell.iso === todayISO;
              const isSelected = cell.iso === selectedISO;
              const totalMins = dayItems.tasks.reduce(
                (sum, t) => sum + (Number(t.estimatedMins) || 0),
                0
              );

              return (
                <div
                  key={cell.iso}
                  className={`calendar-cell ${
                    cell.inMonth ? "" : "outside-month"
                  } ${isToday ? "is-today" : ""} ${
                    isSelected ? "is-selected" : ""
                  }`}
                  onClick={() => setSelectedISO(cell.iso)}
                >
                  <div className="cell-header">
                    <span className="day-number">{cell.date.getDate()}</span>
                    {viewMode === "week" && totalMins > 0 && (
                      <span className="workload-tag">{totalMins}m</span>
                    )}
                  </div>

                  <div className="cell-items">
                    {/* Hard deadlines first */}
                    {dayItems.deadlines.map((dl) => {
                      const cfg = DEADLINE_TYPES[dl.type] || DEADLINE_TYPES.custom;
                      return (
                        <div
                          key={dl.id}
                          className={`cal-deadline-pill ${
                            dl.completed ? "done" : ""
                          }`}
                          style={{ background: cfg.color }}
                          title={`${cfg.label}: ${dl.title}`}
                        >
                          <Flag size={10} />
                          <span>{dl.title}</span>
                        </div>
                      );
                    })}

                    {/* Study tasks underneath */}
                    {dayItems.tasks
                      .slice(0, viewMode === "week" ? 8 : 3)
                      .map((task) => (
                        <div
                          key={task.id}
                          className={`cal-task-pill status-${task.status}`}
                          title={`${task.title} (${task.estimatedMins}m)`}
                        >
                          <span className="status-dot" />
                          <span>{task.title}</span>
                        </div>
                      ))}

                    {viewMode === "month" && dayItems.tasks.length > 3 && (
                      <span className="more-count">
                        +{dayItems.tasks.length - 3} more
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Day Inspector Panel */}
        <aside className="card day-inspector">
          <div className="section-row">
            <div>
              <span className="section-label">Day Inspector</span>
              <h3>{selectedDateLabel}</h3>
            </div>
            <button
              className="btn-secondary small"
              onClick={openAddForSelectedDay}
            >
              <Plus size={14} /> Due Date
            </button>
          </div>

          <div className="inspector-section">
            <span className="section-label">
              Deadlines ({selectedItems.deadlines.length})
            </span>
            {selectedItems.deadlines.length === 0 ? (
              <p className="muted">No hard due dates on this day.</p>
            ) : (
              <div className="inspector-list">
                {selectedItems.deadlines.map((dl) => {
                  const cfg = DEADLINE_TYPES[dl.type] || DEADLINE_TYPES.custom;
                  return (
                    <div
                      key={dl.id}
                      className={`inspector-deadline ${
                        dl.completed ? "done" : ""
                      }`}
                      style={{ borderLeftColor: cfg.color }}
                    >
                      <div className="section-row">
                        <span
                          className="deadline-type-tag"
                          style={{ color: cfg.color }}
                        >
                          {cfg.label}
                          {dl.time ? ` · ${dl.time}` : ""}
                        </span>
                        <div className="btn-row">
                          <button
                            className="icon-btn small"
                            onClick={() => onToggleDeadline(dl.id)}
                            title={
                              dl.completed
                                ? "Mark incomplete"
                                : "Mark completed"
                            }
                          >
                            <Check size={14} />
                          </button>
                          <button
                            className="icon-btn small"
                            onClick={() => onDeleteDeadline(dl.id)}
                            title="Delete due date"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                      <strong>{dl.title}</strong>
                      <span className="muted">
                        {courseNameMap.get(dl.courseId) || "Course"}
                      </span>
                      {dl.notes && <p className="muted">{dl.notes}</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="inspector-section">
            <span className="section-label">
              Planned Study Tasks ({selectedItems.tasks.length})
            </span>
            {selectedItems.tasks.length === 0 ? (
              <p className="muted">No study tasks scheduled for this day.</p>
            ) : (
              <div className="inspector-list">
                {selectedItems.tasks.map((task) => (
                  <div key={task.id} className="inspector-task">
                    <div className="section-row">
                      <strong
                        className={
                          task.status === "mastered" ? "line-through" : ""
                        }
                      >
                        {task.title}
                      </strong>
                      <button
                        className={`check-circle ${
                          task.status === "mastered" ? "checked" : ""
                        }`}
                        onClick={() =>
                          onUpdateTask(task.id, {
                            status:
                              task.status === "mastered"
                                ? "not-started"
                                : "mastered",
                          })
                        }
                        title="Toggle mastered"
                      >
                        <Check size={13} />
                      </button>
                    </div>

                    <div className="meta-chips">
                      <span className="meta-chip">
                        <CalendarIcon size={12} />{" "}
                        {courseNameMap.get(task.courseId)}
                      </span>
                      <span className="meta-chip">
                        <Clock size={12} /> {task.estimatedMins}m
                      </span>
                    </div>

                    <label className="reschedule-row">
                      <span className="muted">Reschedule:</span>
                      <input
                        type="date"
                        value={task.scheduledDate || ""}
                        onChange={(e) =>
                          onUpdateTask(task.id, {
                            scheduledDate: e.target.value || null,
                          })
                        }
                      />
                    </label>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}