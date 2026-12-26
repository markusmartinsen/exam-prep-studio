import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Download,
  FileUp,
  Flag,
  Play,
  Upload,
} from "lucide-react";

const STATUS_SCORE = {
  "not-started": 0,
  "needs-review": 40,
  mastered: 100,
};

function toLocalISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDaysUntil(isoDate) {
  if (!isoDate) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

function computeMastery(taskList) {
  if (taskList.length === 0) return 0;
  const total = taskList.reduce(
    (sum, t) => sum + (STATUS_SCORE[t.status] ?? 0),
    0
  );
  return Math.round(total / taskList.length);
}

export default function Dashboard({
  state,
  activeCourse,
  onSelectCourse,
  onNavigate,
  onUpdateTask,
  onImportState,
}) {
  const fileInputRef = useRef(null);
  const [backupMsg, setBackupMsg] = useState("");
  const todayISO = useMemo(() => toLocalISO(new Date()), []);

  const courseTasks = useMemo(
    () =>
      activeCourse
        ? state.tasks.filter((t) => t.courseId === activeCourse.id)
        : [],
    [state.tasks, activeCourse]
  );

  const courseTopics = useMemo(
    () =>
      activeCourse
        ? state.topics.filter((t) => t.courseId === activeCourse.id)
        : [],
    [state.topics, activeCourse]
  );

  const masteryPct = computeMastery(courseTasks);
  const masteredCount = courseTasks.filter((t) => t.status === "mastered").length;
  const reviewCount = courseTasks.filter((t) => t.status === "needs-review").length;
  const notStartedCount = courseTasks.filter(
    (t) => t.status === "not-started"
  ).length;
  const remainingMins = courseTasks
    .filter((t) => t.status !== "mastered")
    .reduce((sum, t) => sum + (Number(t.estimatedMins) || 0), 0);

  // Weak Topics Spotlight: topics sorted by lowest mastery score
  const weakTopics = useMemo(() => {
    return courseTopics
      .map((topic) => {
        const tTasks = courseTasks.filter((t) => t.topicId === topic.id);
        return {
          ...topic,
          taskCount: tTasks.length,
          mastery: computeMastery(tTasks),
          remaining: tTasks.filter((t) => t.status !== "mastered").length,
        };
      })
      .filter((t) => t.taskCount > 0 && t.mastery < 100)
      .sort((a, b) => a.mastery - b.mastery)
      .slice(0, 4);
  }, [courseTopics, courseTasks]);

  // Up Next Today: overdue + scheduled for today + highest priority unmastered
  const upNextTasks = useMemo(() => {
    const unmastered = courseTasks.filter((t) => t.status !== "mastered");
    const dueOrToday = unmastered.filter(
      (t) => (t.dueDate || t.scheduledDate) <= todayISO
    );
    const upcoming = unmastered
      .filter((t) => (t.dueDate || t.scheduledDate) > todayISO)
      .sort((a, b) =>
        (a.scheduledDate || "9999").localeCompare(b.scheduledDate || "9999")
      );
    return [...dueOrToday, ...upcoming].slice(0, 5);
  }, [courseTasks, todayISO]);

  // Upcoming Deadlines across all courses
  const upcomingDeadlines = useMemo(() => {
    const courseMap = new Map(state.courses.map((c) => [c.id, c.name]));
    return state.deadlines
      .filter((d) => !d.completed && d.date >= todayISO)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5)
      .map((d) => ({
        ...d,
        courseName: courseMap.get(d.courseId) || "Course",
        daysLeft: getDaysUntil(d.date),
      }));
  }, [state.deadlines, state.courses, todayISO]);

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `examprep-backup-${todayISO}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMsg("Backup downloaded!");
    setTimeout(() => setBackupMsg(""), 3000);
  };

  const handleImportJSON = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed.courses) || !Array.isArray(parsed.tasks)) {
        throw new Error("Invalid backup file format.");
      }
      onImportState(parsed);
      setBackupMsg("Study data restored successfully!");
    } catch (err) {
      setBackupMsg(`Import failed: ${err.message}`);
    } finally {
      e.target.value = "";
      setTimeout(() => setBackupMsg(""), 4000);
    }
  };

  const examDaysLeft = activeCourse ? getDaysUntil(activeCourse.examDate) : null;

  return (
    <div className="dashboard-layout">
      {/* Top Hero Card: Mastery Ring + Quick Stats */}
      <div className="card hero-card">
        <div className="hero-left">
          <div
            className="mastery-ring"
            style={{
              background: `conic-gradient(var(--accent) ${
                masteryPct * 3.6
              }deg, var(--bg-elevated) 0deg)`,
            }}
          >
            <div className="mastery-ring-inner">
              <strong>{masteryPct}%</strong>
              <span className="muted">Mastery</span>
            </div>
          </div>

          <div className="hero-info">
            <span className="section-label">Active Course Readiness</span>
            <h2>{activeCourse ? activeCourse.name : "No Course Selected"}</h2>
            <p className="muted">
              {examDaysLeft !== null
                ? examDaysLeft > 0
                  ? `Exam in ${examDaysLeft} days (${activeCourse.examDate})`
                  : examDaysLeft === 0
                  ? "Exam is today!"
                  : `Exam date passed (${activeCourse.examDate})`
                : "No exam date set yet — add one in the Calendar."}
            </p>
            <div className="btn-row wrap">
              <button
                className="btn-primary small"
                onClick={() => onNavigate("tasks")}
              >
                <Play size={14} /> Open Task Board
              </button>
              <button
                className="btn-secondary small"
                onClick={() => onNavigate("materials")}
              >
                <FileUp size={14} /> Import Notes
              </button>
              <button
                className="btn-secondary small"
                onClick={() => onNavigate("calendar")}
              >
                <Calendar size={14} /> Due-Date Calendar
              </button>
            </div>
          </div>
        </div>

        <div className="hero-metrics">
          <div className="stat-box">
            <span className="muted">Mastered</span>
            <strong className="text-green">{masteredCount}</strong>
          </div>
          <div className="stat-box">
            <span className="muted">Needs Review</span>
            <strong className="text-amber">{reviewCount}</strong>
          </div>
          <div className="stat-box">
            <span className="muted">Not Started</span>
            <strong>{notStartedCount}</strong>
          </div>
          <div className="stat-box">
            <span className="muted">Est. Time Left</span>
            <strong>
              {remainingMins >= 60
                ? `${(remainingMins / 60).toFixed(1)}h`
                : `${remainingMins}m`}
            </strong>
          </div>
        </div>
      </div>

      {/* Main Two-Column Grid */}
      <div className="dashboard-grid">
        {/* Left Column: Up Next + Weak Topics */}
        <div className="dash-col">
          <div className="card">
            <div className="section-row">
              <h3>Up Next Study Queue</h3>
              <button
                className="icon-btn small"
                onClick={() => onNavigate("tasks")}
                title="View all tasks"
              >
                <ArrowRight size={16} />
              </button>
            </div>

            {upNextTasks.length === 0 ? (
              <p className="muted">
                All tasks for this course are mastered! Import new materials or
                add a practice drill.
              </p>
            ) : (
              <div className="queue-list">
                {upNextTasks.map((task) => {
                  const taskDate = task.dueDate || task.scheduledDate;
                  const isOverdue = taskDate && taskDate < todayISO;
                  return (
                    <div key={task.id} className="queue-row">
                      <button
                        className="check-circle"
                        onClick={() =>
                          onUpdateTask(task.id, { status: "mastered" })
                        }
                        title="Mark mastered"
                      >
                        <Check size={13} />
                      </button>
                      <div className="queue-main">
                        <strong>{task.title}</strong>
                        <div className="meta-chips">
                          <span className="meta-chip">
                            <Clock size={12} /> {task.estimatedMins}m
                          </span>
                          {taskDate && (
                            <span
                              className={`meta-chip ${isOverdue ? "due" : ""}`}
                            >
                              {isOverdue ? `Overdue (${taskDate})` : taskDate}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="card">
            <div className="section-row">
              <div className="badge-row">
                <AlertTriangle size={17} className="warn-icon" />
                <h3>Weak Topics Spotlight</h3>
              </div>
              <button
                className="btn-secondary small"
                onClick={() => onNavigate("tasks")}
              >
                Drill Topics
              </button>
            </div>

            {weakTopics.length === 0 ? (
              <p className="muted">
                No weak topics flagged right now—great work!
              </p>
            ) : (
              <div className="weak-list">
                {weakTopics.map((topic) => (
                  <div key={topic.id} className="weak-row">
                    <div className="section-row">
                      <strong>{topic.name}</strong>
                      <span className="muted">
                        {topic.mastery}% ({topic.remaining} left)
                      </span>
                    </div>
                    <div className="mastery-bar">
                      <div
                        className="mastery-fill"
                        style={{ width: `${topic.mastery}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Upcoming Deadlines + All Courses + Backup */}
        <div className="dash-col">
          <div className="card">
            <div className="section-row">
              <h3>Upcoming Deadlines</h3>
              <button
                className="btn-secondary small"
                onClick={() => onNavigate("calendar")}
              >
                Open Calendar
              </button>
            </div>

            {upcomingDeadlines.length === 0 ? (
              <p className="muted">
                No upcoming deadlines scheduled. Add exams or assignments in the
                Due-Date Calendar.
              </p>
            ) : (
              <div className="deadline-list">
                {upcomingDeadlines.map((dl) => (
                  <div key={dl.id} className="deadline-row">
                    <div>
                      <div className="badge-row">
                        <Flag size={13} className="accent-icon" />
                        <strong>{dl.title}</strong>
                      </div>
                      <p className="muted">
                        {dl.courseName} · {dl.date}
                        {dl.time ? ` at ${dl.time}` : ""}
                      </p>
                    </div>
                    <span className="pill">
                      {dl.daysLeft === 0 ? "Today" : `${dl.daysLeft}d`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <h3>All Courses Overview</h3>
            <div className="course-overview-list">
              {state.courses.map((course) => {
                const cTasks = state.tasks.filter(
                  (t) => t.courseId === course.id
                );
                const cMastery = computeMastery(cTasks);
                const isSelected = activeCourse?.id === course.id;
                return (
                  <div
                    key={course.id}
                    className={`course-overview-row ${
                      isSelected ? "selected" : ""
                    }`}
                    onClick={() => onSelectCourse(course.id)}
                  >
                    <div className="section-row">
                      <strong>{course.name}</strong>
                      <span className="muted">
                        {cMastery}% · {cTasks.length} tasks
                      </span>
                    </div>
                    <div className="mastery-bar">
                      <div
                        className="mastery-fill"
                        style={{ width: `${cMastery}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card">
            <h3>Backup & Portability</h3>
            <p className="muted">
              Your study plan lives in your browser. Export a JSON snapshot to
              back it up or move to another device.
            </p>
            <div className="btn-row wrap">
              <button
                className="btn-secondary small"
                onClick={handleExportJSON}
              >
                <Download size={14} /> Export JSON Backup
              </button>
              <button
                className="btn-secondary small"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={14} /> Import Backup
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                hidden
                onChange={handleImportJSON}
              />
            </div>
            {backupMsg && <p className="muted">{backupMsg}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}