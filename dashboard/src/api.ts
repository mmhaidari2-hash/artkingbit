import axios from 'axios';

const client = axios.create({
  baseURL: import.meta.env.VITE_API_BASE || '/api',
  headers: { 'Content-Type': 'application/json' }
});

client.interceptors.response.use(
  (res) => res,
  (err) => {
    const fromApi = err.response?.data?.error;
    return Promise.reject(new Error(fromApi || err.message || 'Request failed'));
  }
);

function authHeaders(token?: string) {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const api = {
  async post(path: string, body: unknown, token?: string) {
    const res = await client.post(path, body, { headers: authHeaders(token) });
    return res.data;
  },
  async get(path: string, token?: string) {
    const res = await client.get(path, { headers: authHeaders(token) });
    return res.data;
  }
};

export default api;
