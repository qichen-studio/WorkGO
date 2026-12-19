const BASE = '/api';

let unauthorizedHandler = null;
export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

async function request(path, { method = 'GET', body, form } = {}) {
  const init = {
    method,
    credentials: 'same-origin',
    headers: {},
  };
  if (form) {
    init.body = form;
  } else if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  const res = await fetch(BASE + path, init);
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }
  if (!res.ok) {
    if (res.status === 401 && unauthorizedHandler) unauthorizedHandler();
    const err = new Error((data && data.error) || `请求失败 (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  setupStatus: () => request('/setup/status'),
  setup: (payload) => request('/setup', { method: 'POST', body: payload }),
  login: (username, password) => request('/auth/login', { method: 'POST', body: { username, password } }),
  logout: () => request('/auth/logout', { method: 'POST', body: {} }),
  me: () => request('/auth/me'),
  meta: () => request('/meta'),
  users: () => request('/users'),
  stats: () => request('/stats'),

  adminUsers: () => request('/admin/users'),
  createUser: (payload) => request('/admin/users', { method: 'POST', body: payload }),
  updateUser: (id, payload) => request(`/admin/users/${id}`, { method: 'PATCH', body: payload }),
  deleteUser: (id) => request(`/admin/users/${id}`, { method: 'DELETE' }),

  profile: () => request('/settings/profile'),
  updateProfile: (payload) => request('/settings/profile', { method: 'PATCH', body: payload }),
  testBark: (key) => request('/settings/profile/test-bark', { method: 'POST', body: { key } }),
  system: () => request('/settings/system'),
  updateSystem: (payload) => request('/settings/system', { method: 'PATCH', body: payload }),
  testEmail: (to) => request('/settings/system/test-email', { method: 'POST', body: { to } }),

  tickets: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 'all') qs.set(k, v);
    });
    return request(`/tickets${qs.toString() ? `?${qs.toString()}` : ''}`);
  },
  ticket: (id) => request(`/tickets/${id}`),
  createTicket: (payload) => request('/tickets', { method: 'POST', body: payload }),
  patchTicket: (id, payload) => request(`/tickets/${id}`, { method: 'PATCH', body: payload }),
  deleteTicket: (id) => request(`/tickets/${id}`, { method: 'DELETE' }),
  addComment: (id, payload) => request(`/tickets/${id}/comments`, { method: 'POST', body: payload }),
  uploadAttachment: (id, file) => {
    const form = new FormData();
    form.append('file', file);
    return request(`/tickets/${id}/attachments`, { method: 'POST', form });
  },
  attachmentUrl: (ticketId, attachmentId) => `${BASE}/tickets/${ticketId}/attachments/${attachmentId}`,
  deleteAttachment: (ticketId, attachmentId) => request(`/tickets/${ticketId}/attachments/${attachmentId}`, { method: 'DELETE' }),
};
