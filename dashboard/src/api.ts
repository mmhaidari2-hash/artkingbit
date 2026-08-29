import axios from 'axios';

const client = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' }
});

const api = {
  async post(path: string, body: any, token?: string) {
    const headers: any = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await client.post(path, body, { headers });
    return res.data;
  },
  async get(path: string, token?: string) {
    const headers: any = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await client.get(path, { headers });
    return res.data;
  }
};

export default api;
