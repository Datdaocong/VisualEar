const API_BASE = 'http://localhost:3000/api';

async function request(endpoint, options = {}) {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Lỗi kết nối API');
  }
  return res.json();
}

export const api = {
  // Health
  health: () => request('/health'),

  // Devices
  getDevices: () => request('/devices'),
  getDevice: (id) => request(`/devices/${id}`),

  // Audio Events
  getEvents: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/events${qs ? `?${qs}` : ''}`);
  },
  getUnlabeledEvents: (limit = 50) => request(`/events/unlabeled?limit=${limit}`),
  labelEvent: (id, label) =>
    request(`/events/${id}/label`, {
      method: 'PATCH',
      body: JSON.stringify({ label }),
    }),
  exportEvents: () => request('/events/export'),

  // Sensor Data
  getSensorData: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/sensor-data${qs ? `?${qs}` : ''}`);
  },
  getLatestSensorData: () => request('/sensor-data/latest'),

  // Alert Rules
  getAlertRules: () => request('/alerts/rules'),
  createAlertRule: (rule) =>
    request('/alerts/rules', {
      method: 'POST',
      body: JSON.stringify(rule),
    }),
};
