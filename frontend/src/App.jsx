import { useCallback, useEffect, useMemo, useState } from "react";
import {
  API_BASE_URL,
  createTask,
  deleteTask,
  getHealth,
  listTasks,
  updateTask,
} from "./api.js";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "completed", label: "Completed" },
];

export default function App() {
  const [tasks, setTasks] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [health, setHealth] = useState({ state: "checking", label: "Checking API…" });

  // New task form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [savingId, setSavingId] = useState(null);

  const checkHealth = useCallback(async () => {
    try {
      const data = await getHealth();
      if (data?.status === "ok") {
        setHealth({ state: "ok", label: "API connected" });
      } else {
        setHealth({ state: "error", label: "API unhealthy" });
      }
    } catch {
      setHealth({ state: "error", label: "API offline" });
    }
  }, []);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listTasks();
      setTasks(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Could not load tasks from the API.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
    loadTasks();
  }, [checkHealth, loadTasks]);

  const counts = useMemo(() => {
    const completed = tasks.filter((t) => t.completed).length;
    return {
      all: tasks.length,
      active: tasks.length - completed,
      completed,
    };
  }, [tasks]);

  const visibleTasks = useMemo(() => {
    if (filter === "active") return tasks.filter((t) => !t.completed);
    if (filter === "completed") return tasks.filter((t) => t.completed);
    return tasks;
  }, [tasks, filter]);

  async function handleAdd(e) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    setSubmitting(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("title", trimmedTitle);
      formData.append("description", description.trim());
      formData.append("completed", "false");
      if (file) {
        formData.append("attachment", file);
      }

      const created = await createTask(formData);
      setTasks((prev) => [created, ...prev]);
      setTitle("");
      setDescription("");
      setFile(null);
      setFileInputKey((k) => k + 1);
    } catch (err) {
      setError(err.message || "Could not create task.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggle(task) {
    setError("");
    setSavingId(task.id);
    try {
      const updated = await updateTask(task.id, { completed: !task.completed });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
    } catch (err) {
      setError(err.message || "Could not update task.");
    } finally {
      setSavingId(null);
    }
  }

  function startEdit(task) {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditDescription(task.description || "");
    setError("");
  }

  function cancelEdit() {
    setEditingId(null);
    setEditTitle("");
    setEditDescription("");
  }

  async function handleSaveEdit(e, id) {
    e.preventDefault();
    const trimmedTitle = editTitle.trim();
    if (!trimmedTitle) return;

    setSavingId(id);
    setError("");
    try {
      const updated = await updateTask(id, {
        title: trimmedTitle,
        description: editDescription.trim(),
      });
      setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
      cancelEdit();
    } catch (err) {
      setError(err.message || "Could not save changes.");
    } finally {
      setSavingId(null);
    }
  }

  async function handleDelete(id) {
    setSavingId(id);
    setError("");
    try {
      await deleteTask(id);
      setTasks((prev) => prev.filter((t) => t.id !== id));
      if (editingId === id) cancelEdit();
    } catch (err) {
      setError(err.message || "Could not delete task.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <main className="page">
      <header className="header">
        <div>
          <h1>Tasks</h1>
          <p className="subtitle">Connected to {API_BASE_URL}</p>
        </div>
        <button
          type="button"
          className={`status-badge status-${health.state}`}
          onClick={() => {
            checkHealth();
            loadTasks();
          }}
          title="Click to refresh API status and tasks"
        >
          <span className="status-dot" aria-hidden="true" />
          {health.label}
        </button>
      </header>

      <form className="card add-form" onSubmit={handleAdd}>
        <div className="field">
          <label htmlFor="task-title">Title</label>
          <input
            id="task-title"
            type="text"
            placeholder="e.g. Deploy backend container"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="task-description">Description (optional)</label>
          <textarea
            id="task-description"
            placeholder="Add a short note..."
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="task-file">Attachment (optional)</label>
          <input
            key={fileInputKey}
            id="task-file"
            type="file"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
        </div>
        <div className="form-actions">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting || !title.trim()}
          >
            {submitting ? "Adding…" : "Add task"}
          </button>
        </div>
      </form>

      {error && (
        <div className="alert" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="btn-link"
            onClick={() => {
              setError("");
              loadTasks();
            }}
          >
            Retry
          </button>
        </div>
      )}

      <section className="card list-section" aria-label="Task list">
        <div className="toolbar">
          <div className="tabs" role="tablist" aria-label="Filter tasks">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                className={`tab ${filter === f.id ? "tab-active" : ""}`}
                onClick={() => setFilter(f.id)}
              >
                {f.label} <span className="count">{counts[f.id]}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={loadTasks}
            disabled={loading}
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p className="empty-state">Loading tasks…</p>
        ) : visibleTasks.length === 0 ? (
          <p className="empty-state">
            {tasks.length === 0
              ? "No tasks yet. Add your first task above."
              : `No ${filter} tasks.`}
          </p>
        ) : (
          <ul className="task-list">
            {visibleTasks.map((task) => {
              const isEditing = editingId === task.id;
              const isBusy = savingId === task.id;

              return (
                <li
                  key={task.id}
                  className={`task-item ${task.completed ? "is-completed" : ""}`}
                >
                  {isEditing ? (
                    <form
                      className="edit-form"
                      onSubmit={(e) => handleSaveEdit(e, task.id)}
                    >
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        maxLength={200}
                        aria-label="Edit task title"
                        required
                        autoFocus
                      />
                      <textarea
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        rows={2}
                        placeholder="Description (optional)"
                        aria-label="Edit task description"
                      />
                      <div className="edit-actions">
                        <button
                          type="submit"
                          className="btn btn-primary"
                          disabled={isBusy || !editTitle.trim()}
                        >
                          {isBusy ? "Saving…" : "Save"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={cancelEdit}
                          disabled={isBusy}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <label className="task-check">
                        <input
                          type="checkbox"
                          checked={task.completed}
                          onChange={() => handleToggle(task)}
                          disabled={isBusy}
                        />
                        <span className="task-content">
                          <span className="task-title">{task.title}</span>
                          {task.description && (
                            <span className="task-desc">{task.description}</span>
                          )}
                          {task.attachment && (
                            <a
                              href={task.attachment}
                              target="_blank"
                              rel="noreferrer"
                              className="task-attachment"
                              onClick={(e) => e.stopPropagation()}
                            >
                              Open attachment
                            </a>
                          )}
                        </span>
                      </label>
                      <div className="task-actions">
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => startEdit(task)}
                          disabled={isBusy}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger"
                          onClick={() => handleDelete(task.id)}
                          disabled={isBusy}
                        >
                          Delete
                        </button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}