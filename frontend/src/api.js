const BASE = import.meta.env.VITE_API_BASE || '/api';

async function request(path, { method = 'GET', body } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }
  if (!response.ok) {
    const error = new Error(data.message || `请求失败（HTTP ${response.status}）`);
    error.code = data.error || 'REQUEST_FAILED';
    error.status = response.status;
    throw error;
  }
  return data;
}

export const api = {
  overview: () => request('/overview'),
  health: () => request('/health'),
  products: (params = {}) => request(`/products?${new URLSearchParams(params).toString()}`),
  product: (id) => request(`/products/${encodeURIComponent(id)}`),
  registerProduct: (body) => request('/products', { method: 'POST', body }),
  addEvent: (id, body) => request(`/products/${encodeURIComponent(id)}/events`, { method: 'POST', body }),
  notarizations: (params = {}) => request(`/notarizations?${new URLSearchParams(params).toString()}`),
  createNotarization: (body) => request('/notarizations', { method: 'POST', body }),
  verify: (hash) => request('/verify', { method: 'POST', body: { hash } }),
  steps: () => request('/steps'),
  orgs: () => request('/orgs'),
  docTypes: () => request('/doc-types'),
  blocks: (params = {}) => request(`/blocks?${new URLSearchParams(params).toString()}`),
  block: (number, nodeId) => request(`/blocks/${number}${nodeId ? `?nodeId=${nodeId}` : ''}`),
  transactions: (params = {}) => request(`/transactions?${new URLSearchParams(params).toString()}`),
  nodes: () => request('/nodes'),
  toggleNode: (nodeId, online) => request(`/nodes/${nodeId}/status`, { method: 'POST', body: { online } }),
  setConsensus: (paused) => request('/consensus', { method: 'POST', body: { paused } }),
  validateChain: () => request('/chain/validate'),
  chainInfo: () => request('/chain/info'),
};
