import { useEffect, useState } from "react";
import {
  BookOpen,
  Calendar,
  CheckSquare,
  FileUp,
  LayoutDashboard,
  Palette,
  Plus,
  Trash2,
} from "lucide-react";
import { useStudyStore } from "./store/useStudyStore";
import { applyThemeToDocument } from "./theme/presets";
import ThemeDrawer from "./components/ThemeDrawer";
import Dashboard from "./views/Dashboard";
import MaterialStudio from "./views/MaterialStudio";
import TaskBoard from "./views/TaskBoard";
import DueDateCalendar from "./views/DueDateCalendar";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "materials", label: "Material Studio", icon: FileUp },
  { id: "tasks", label: "Task Board", icon: CheckSquare },
  { id: "calendar", label: "Due-Date Calendar", icon: Calendar },
];

function getDaysUntil(isoDate) {
  if (!isoDate) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

export default function App() {
  const { state, activeTheme, allThemes, actions } = useStudyStore();
  const [activeView, setActiveView] = useState("dashboard");
  const [selectedCourseId, setSelectedCourseId] = useState(
    state.courses[0]?.id || null
  );
  const [isThemeOpen, setIsThemeOpen] = useState(false);

  const [showAddCourse, setShowAddCourse] = useState(false);
  const [courseName, setCourseName] = useState("");
  const [examDate, setExamDate] = useState("");
  const [subjectStyle, setSubjectStyle] = useState("mixed");

  useEffect(() => {
    applyThemeToDocument(activeTheme);
  }, [activeTheme]);

  const activeCourse =
    state.courses.find((c) => c.id === selectedCourseId) ||
    state.courses[0] ||
    null;

  const courseTopics = activeCourse
    ? state.topics.filter((t) => t.courseId === activeCourse.id)
    : [];
  const courseTasks = activeCourse
    ? state.tasks.filter((t) => t.courseId === activeCourse.id)
    : [];
  const courseMaterials = activeCourse
    ? state.materials.filter((m) => m.courseId === activeCourse.id)
    : [];
  const masteredCount = courseTasks.filter((t) => t.status === "mastered").length;

  const handleCreateCourse = (e) => {
    e.preventDefault();
    if (!courseName.trim()) return;
    const newId = actions.addCourse({ name: courseName, examDate, subjectStyle });
    setSelectedCourseId(newId);
    setCourseName("");
    setExamDate("");
    setShowAddCourse(false);
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <BookOpen size={20} className="accent-icon" />
          <span>ExamPrep Studio</span>
        </div>

        <nav className="nav-list">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`nav-item ${activeView === id ? "active" : ""}`}
              onClick={() => setActiveView(id)}
            >
              <Icon size={17} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-section">
          <div className="section-row">
            <span className="section-label">Courses</span>
            <button
              className="icon-btn small"
              onClick={() => setShowAddCourse((v) => !v)}
              title="Add course"
            >
              <Plus size={15} />
            </button>
          </div>

          {showAddCourse && (
            <form className="mini-form" onSubmit={handleCreateCourse}>
              <input
                type="text"
                placeholder="Course name..."
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                required
              />
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                title="Exam date"
              />
              <select
                value={subjectStyle}
                onChange={(e) => setSubjectStyle(e.target.value)}
              >
                <option value="mixed">Mixed (Theory + Applied)</option>
                <option value="theory">Mostly Theory</option>
                <option value="applied">Coding / Problem-Solving</option>
              </select>
              <button type="submit" className="btn-primary small">
                Add Course
              </button>
            </form>
          )}

          <div className="course-list">
            {state.courses.map((course) => {
              const daysLeft = getDaysUntil(course.examDate);
              const isSelected = activeCourse?.id === course.id;
              return (
                <div
                  key={course.id}
                  className={`course-item ${isSelected ? "active" : ""}`}
                  onClick={() => setSelectedCourseId(course.id)}
                >
                  <span className="course-name">{course.name}</span>
                  <div className="course-meta">
                    {daysLeft !== null && (
                      <span className="pill">
                        {daysLeft > 0
                          ? `${daysLeft}d`
                          : daysLeft === 0
                          ? "Today"
                          : "Past"}
                      </span>
                    )}
                    {state.courses.length > 1 && (
                      <button
                        className="icon-btn small"
                        onClick={(e) => {
                          e.stopPropagation();
                          actions.deleteCourse(course.id);
                        }}
                        title="Delete course"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <button className="theme-trigger" onClick={() => setIsThemeOpen(true)}>
          <Palette size={17} />
          <span>Theme: {activeTheme.name}</span>
        </button>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div>
            <h1>{activeCourse ? activeCourse.name : "Select a Course"}</h1>
            {activeCourse && (
              <p className="muted">
                Style: {activeCourse.subjectStyle} · {masteredCount} of{" "}
                {courseTasks.length} tasks mastered
              </p>
            )}
          </div>
          <button className="btn-secondary" onClick={() => setIsThemeOpen(true)}>
            <Palette size={16} /> Customize Theme
          </button>
        </header>

        <section className="workspace-content">
          {activeView === "dashboard" && (
            <Dashboard
              state={state}
              activeCourse={activeCourse}
              onSelectCourse={(id) => setSelectedCourseId(id)}
              onNavigate={(view) => setActiveView(view)}
              onUpdateTask={actions.updateTask}
              onImportState={actions.importState}
            />
          )}

          {activeView === "materials" && (
            <MaterialStudio
              activeCourse={activeCourse}
              materials={courseMaterials}
              onCommitMaterial={actions.commitMaterialAndTasks}
              onDeleteMaterial={actions.deleteMaterial}
              onGoToBoard={() => setActiveView("tasks")}
            />
          )}

          {activeView === "tasks" && (
            <TaskBoard
              activeCourse={activeCourse}
              topics={courseTopics}
              tasks={courseTasks}
              onAddTask={actions.addTask}
              onUpdateTask={actions.updateTask}
              onDeleteTask={actions.deleteTask}
              onReorderTask={actions.reorderTask}
              onGoToMaterials={() => setActiveView("materials")}
            />
          )}

          {activeView === "calendar" && (
            <DueDateCalendar
              courses={state.courses}
              activeCourse={activeCourse}
              tasks={state.tasks}
              deadlines={state.deadlines}
              onAddDeadline={actions.addDeadline}
              onToggleDeadline={actions.toggleDeadline}
              onDeleteDeadline={actions.deleteDeadline}
              onUpdateTask={actions.updateTask}
              onRebalanceCourse={actions.rebalanceCourseTasks}
            />
          )}
        </section>
      </main>

      <ThemeDrawer
        isOpen={isThemeOpen}
        onClose={() => setIsThemeOpen(false)}
        activeTheme={activeTheme}
        allThemes={allThemes}
        onSelectTheme={actions.setActiveTheme}
        onSaveCustomTheme={actions.saveCustomTheme}
        onDeleteCustomTheme={actions.deleteCustomTheme}
      />
    </div>
  );
}