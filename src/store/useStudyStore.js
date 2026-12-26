import { useEffect, useMemo, useState } from "react";
import { PREBUILT_THEMES } from "../theme/presets";

const STORAGE_KEY = "exam_prep_studio_v1";

function toLocalISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function daysFromToday(offsetDays) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return toLocalISO(date);
}

const INITIAL_STATE = {
  courses: [
    {
      id: "crs_demo_1",
      name: "Algorithms & Data Structures",
      examDate: daysFromToday(18),
      subjectStyle: "mixed",
      accentColor: "#6366f1",
    },
  ],
  materials: [],
  topics: [
    {
      id: "top_demo_1",
      courseId: "crs_demo_1",
      materialIds: [],
      name: "Graph Traversal (BFS & DFS)",
      priority: "high",
    },
  ],
  tasks: [
    {
      id: "tsk_demo_1",
      courseId: "crs_demo_1",
      topicId: "top_demo_1",
      title: "Compare BFS vs. DFS memory trade-offs",
      prompt: "Explain in your own words when BFS uses more memory than DFS.",
      answerHint:
        "BFS stores an entire frontier level in a queue; DFS follows one branch on a stack.",
      method: "explain",
      difficulty: 2,
      estimatedMins: 15,
      status: "not-started",
      scheduledDate: daysFromToday(2),
      dueDate: null,
      order: 0,
      isCustom: false,
    },
    {
      id: "tsk_demo_2",
      courseId: "crs_demo_1",
      topicId: "top_demo_1",
      title: "Trace shortest path on an unweighted graph",
      prompt: "Fill in the queue states at each step starting from node A.",
      answerHint:
        "Mark nodes visited when enqueueing to avoid duplicate queue entries.",
      method: "practice",
      difficulty: 3,
      estimatedMins: 20,
      status: "needs-review",
      scheduledDate: daysFromToday(4),
      dueDate: null,
      order: 1,
      isCustom: false,
    },
  ],
  deadlines: [
    {
      id: "dl_demo_1",
      courseId: "crs_demo_1",
      title: "Final Written Exam",
      type: "exam",
      date: daysFromToday(18),
      time: "09:00",
      notes: "Covers Lectures 1 to 10",
      completed: false,
    },
  ],
  theme: {
    activeThemeId: "midnight-focus",
    customThemes: [],
  },
};

export function useStudyStore() {
  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : INITIAL_STATE;
    } catch {
      return INITIAL_STATE;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error("Failed to save study data:", err);
    }
  }, [state]);

  const allThemes = useMemo(
    () => [...PREBUILT_THEMES, ...(state.theme.customThemes || [])],
    [state.theme.customThemes]
  );

  const activeTheme = useMemo(
    () =>
      allThemes.find((t) => t.id === state.theme.activeThemeId) ||
      PREBUILT_THEMES[0],
    [allThemes, state.theme.activeThemeId]
  );

  const actions = {
    addCourse({ name, examDate, subjectStyle }) {
      const id = `crs_${Date.now()}`;
      const newCourse = {
        id,
        name: name.trim(),
        examDate,
        subjectStyle: subjectStyle || "mixed",
        accentColor: "#6366f1",
      };

      setState((prev) => ({
        ...prev,
        courses: [...prev.courses, newCourse],
        deadlines: examDate
          ? [
              ...prev.deadlines,
              {
                id: `dl_${Date.now()}`,
                courseId: id,
                title: `${newCourse.name} Exam`,
                type: "exam",
                date: examDate,
                time: "09:00",
                notes: "",
                completed: false,
              },
            ]
          : prev.deadlines,
      }));
      return id;
    },

    deleteCourse(courseId) {
      setState((prev) => ({
        ...prev,
        courses: prev.courses.filter((c) => c.id !== courseId),
        materials: prev.materials.filter((m) => m.courseId !== courseId),
        topics: prev.topics.filter((t) => t.courseId !== courseId),
        tasks: prev.tasks.filter((t) => t.courseId !== courseId),
        deadlines: prev.deadlines.filter((d) => d.courseId !== courseId),
      }));
    },

    commitMaterialAndTasks({
      courseId,
      materialTitle,
      sourceType,
      sections,
      topicName,
      priority = "medium",
      draftTasks,
    }) {
      const now = Date.now();
      const materialId = `mat_${now}`;

      setState((prev) => {
        const existingTopic = prev.topics.find(
          (t) =>
            t.courseId === courseId &&
            t.name.toLowerCase() === topicName.trim().toLowerCase()
        );

        const topicId = existingTopic ? existingTopic.id : `top_${now}`;
        const nextTopics = existingTopic
          ? prev.topics.map((t) =>
              t.id === topicId
                ? { ...t, materialIds: [...t.materialIds, materialId], priority }
                : t
            )
          : [
              ...prev.topics,
              {
                id: topicId,
                courseId,
                materialIds: [materialId],
                name: topicName.trim(),
                priority,
              },
            ];

        const newMaterial = {
          id: materialId,
          courseId,
          title: materialTitle.trim(),
          sourceType,
          sections,
          createdAt: new Date().toISOString(),
        };

        const baseOrder = prev.tasks.filter((t) => t.courseId === courseId).length;
        const newTasks = draftTasks.map((draft, idx) => ({
          id: `tsk_${now}_${idx}`,
          courseId,
          topicId,
          title: draft.title.trim(),
          prompt: draft.prompt.trim(),
          answerHint: draft.answerHint?.trim() || "",
          method: draft.method || "recall",
          difficulty: Number(draft.difficulty) || 2,
          estimatedMins: Number(draft.estimatedMins) || 15,
          status: "not-started",
          scheduledDate: draft.scheduledDate || null,
          dueDate: null,
          order: baseOrder + idx,
          isCustom: Boolean(draft.isCustom),
        }));

        return {
          ...prev,
          materials: [newMaterial, ...prev.materials],
          topics: nextTopics,
          tasks: [...prev.tasks, ...newTasks],
        };
      });
    },

    deleteMaterial(materialId) {
      setState((prev) => ({
        ...prev,
        materials: prev.materials.filter((m) => m.id !== materialId),
        topics: prev.topics.map((t) => ({
          ...t,
          materialIds: t.materialIds.filter((id) => id !== materialId),
        })),
      }));
    },

    addTask({
      courseId,
      topicId,
      newTopicName,
      title,
      prompt,
      answerHint,
      method = "recall",
      difficulty = 2,
      estimatedMins = 15,
      scheduledDate = null,
      dueDate = null,
    }) {
      const now = Date.now();
      setState((prev) => {
        let resolvedTopicId = topicId;
        let nextTopics = prev.topics;

        if (!resolvedTopicId) {
          const cleanName = (newTopicName || "General").trim();
          const existing = prev.topics.find(
            (t) =>
              t.courseId === courseId &&
              t.name.toLowerCase() === cleanName.toLowerCase()
          );
          if (existing) {
            resolvedTopicId = existing.id;
          } else {
            resolvedTopicId = `top_${now}`;
            nextTopics = [
              ...prev.topics,
              {
                id: resolvedTopicId,
                courseId,
                materialIds: [],
                name: cleanName,
                priority: "medium",
              },
            ];
          }
        }

        const nextOrder = prev.tasks.filter((t) => t.courseId === courseId).length;
        const created = {
          id: `tsk_${now}`,
          courseId,
          topicId: resolvedTopicId,
          title: title.trim(),
          prompt: (prompt || title).trim(),
          answerHint: (answerHint || "").trim(),
          method,
          difficulty: Number(difficulty) || 2,
          estimatedMins: Number(estimatedMins) || 15,
          status: "not-started",
          scheduledDate: scheduledDate || null,
          dueDate: dueDate || null,
          order: nextOrder,
          isCustom: true,
        };

        return {
          ...prev,
          topics: nextTopics,
          tasks: [...prev.tasks, created],
        };
      });
    },

    updateTask(taskId, updates) {
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((task) =>
          task.id === taskId ? { ...task, ...updates } : task
        ),
      }));
    },

    deleteTask(taskId) {
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((task) => task.id !== taskId),
      }));
    },

    reorderTask(taskId, direction) {
      setState((prev) => {
        const target = prev.tasks.find((t) => t.id === taskId);
        if (!target) return prev;

        const siblings = prev.tasks
          .filter(
            (t) => t.courseId === target.courseId && t.topicId === target.topicId
          )
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

        const idx = siblings.findIndex((t) => t.id === taskId);
        const swapIdx = idx + direction;
        if (swapIdx < 0 || swapIdx >= siblings.length) return prev;

        const reordered = [...siblings];
        [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];

        const orderMap = new Map();
        reordered.forEach((item, i) => orderMap.set(item.id, i));

        return {
          ...prev,
          tasks: prev.tasks.map((t) =>
            orderMap.has(t.id) ? { ...t, order: orderMap.get(t.id) } : t
          ),
        };
      });
    },

    // Phase 4: Deadlines & Smart Rebalancing
    addDeadline({
      courseId,
      title,
      type = "assignment",
      date,
      time = "",
      notes = "",
      syncCourseExamDate = false,
    }) {
      const created = {
        id: `dl_${Date.now()}`,
        courseId,
        title: title.trim(),
        type,
        date,
        time,
        notes: notes.trim(),
        completed: false,
      };

      setState((prev) => ({
        ...prev,
        deadlines: [...prev.deadlines, created],
        courses: syncCourseExamDate
          ? prev.courses.map((c) =>
              c.id === courseId ? { ...c, examDate: date } : c
            )
          : prev.courses,
      }));
    },

    toggleDeadline(deadlineId) {
      setState((prev) => ({
        ...prev,
        deadlines: prev.deadlines.map((d) =>
          d.id === deadlineId ? { ...d, completed: !d.completed } : d
        ),
      }));
    },

    deleteDeadline(deadlineId) {
      setState((prev) => ({
        ...prev,
        deadlines: prev.deadlines.filter((d) => d.id !== deadlineId),
      }));
    },

    rebalanceCourseTasks(courseId) {
      const course = state.courses.find((c) => c.id === courseId);
      const unmastered = state.tasks.filter(
        (t) => t.courseId === courseId && t.status !== "mastered"
      );
      if (unmastered.length === 0) return 0;

      const prioRank = { high: 0, medium: 1, low: 2 };
      const topicPrio = new Map(
        state.topics.map((t) => [t.id, prioRank[t.priority] ?? 1])
      );

      // Prioritize Needs Review & High-Priority topics earlier
      const ordered = [...unmastered].sort((a, b) => {
        const pDiff = (topicPrio.get(a.topicId) ?? 1) - (topicPrio.get(b.topicId) ?? 1);
        if (pDiff !== 0) return pDiff;
        if (a.status !== b.status) return a.status === "needs-review" ? -1 : 1;
        return (a.order ?? 0) - (b.order ?? 0);
      });

      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      let availableDays = 7;

      if (course?.examDate) {
        const [y, m, d] = course.examDate.split("-").map(Number);
        const exam = new Date(y, m - 1, d);
        const diff = Math.floor((exam - today) / (1000 * 60 * 60 * 24));
        // Reserve last 2 days for weak-topic review buffer when possible
        availableDays = Math.max(1, diff > 3 ? diff - 2 : Math.max(1, diff));
      }

      const dateMap = new Map();
      ordered.forEach((task, idx) => {
        const offset =
          ordered.length <= 1
            ? 1
            : Math.max(1, Math.round(((idx + 1) / ordered.length) * availableDays));
        const target = new Date(today);
        target.setDate(today.getDate() + offset);
        dateMap.set(task.id, toLocalISO(target));
      });

      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          dateMap.has(t.id) ? { ...t, scheduledDate: dateMap.get(t.id) } : t
        ),
      }));

      return ordered.length;
    },

    importState(imported) {
      setState({
        courses: imported.courses || [],
        materials: imported.materials || [],
        topics: imported.topics || [],
        tasks: imported.tasks || [],
        deadlines: imported.deadlines || [],
        theme: imported.theme || {
          activeThemeId: "midnight-focus",
          customThemes: [],
        },
      });
    },

    setActiveTheme(themeId) {
      setState((prev) => ({
        ...prev,
        theme: { ...prev.theme, activeThemeId: themeId },
      }));
    },

    saveCustomTheme(themeObj) {
      const id =
        themeObj.id && !themeObj.isBuiltIn ? themeObj.id : `custom_${Date.now()}`;
      const savedTheme = { ...themeObj, id, isBuiltIn: false };

      setState((prev) => {
        const exists = prev.theme.customThemes.some((t) => t.id === id);
        const nextCustom = exists
          ? prev.theme.customThemes.map((t) => (t.id === id ? savedTheme : t))
          : [...prev.theme.customThemes, savedTheme];

        return {
          ...prev,
          theme: { activeThemeId: id, customThemes: nextCustom },
        };
      });
    },

    deleteCustomTheme(themeId) {
      setState((prev) => {
        const nextCustom = prev.theme.customThemes.filter((t) => t.id !== themeId);
        const nextActive =
          prev.theme.activeThemeId === themeId
            ? "midnight-focus"
            : prev.theme.activeThemeId;
        return {
          ...prev,
          theme: { activeThemeId: nextActive, customThemes: nextCustom },
        };
      });
    },
  };

  return { state, activeTheme, allThemes, actions };
}