const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api"
).replace(/\/+$/, "");

async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return null;
  }

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json();
  }

  if (!response.ok) {
    const detail =
      (data && (data.detail || data.title?.[0] || data.message)) ||
      `Request failed (${response.status})`;
    const error = new Error(detail);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export function getHealth() {
  return request("/health/");
}

export function listTasks() {
  return request("/tasks/");
}

export function createTask(payload) {
  const body = payload instanceof FormData ? payload : JSON.stringify(payload);
  return request("/tasks/", {
    method: "POST",
    body,
  });
}

export function updateTask(id, payload) {
  const body = payload instanceof FormData ? payload : JSON.stringify(payload);
  return request(`/tasks/${id}/`, {
    method: "PATCH",
    body,
  });
}

export function deleteTask(id) {
  return request(`/tasks/${id}/`, {
    method: "DELETE",
  });
}

export { API_BASE_URL };