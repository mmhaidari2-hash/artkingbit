import React, { useCallback, useEffect, useState } from 'react';
import api from '../api';

type Job = {
  id: string;
  type: string;
  status: string;
  payload?: any;
  result?: any;
  created_at?: string;
  updated_at?: string;
};

export default function JobList({ token }: { token: string | null }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchJobs = useCallback(async () => {
    if (!token) {
      setJobs([]);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get('/ai/list', token);
      setJobs(res.jobs || []);
    } catch (err) {
      console.error('Fetch jobs error', err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (token) fetchJobs();
    const t = setInterval(() => {
      if (token) fetchJobs();
    }, 5000);
    return () => clearInterval(t);
  }, [token, fetchJobs]);

  return (
    <div>
      <div style={{ marginBottom: 8 }}>
        <button onClick={fetchJobs} disabled={loading || !token}>
          Refresh
        </button>
      </div>

      {!token ? <div>Please login to see jobs</div> : null}

      <div className="job-list">
        {jobs.length === 0 && token ? <div>No jobs yet</div> : null}
        {jobs.map((j) => (
          <div key={j.id} className="job">
            <div><strong>{j.type}</strong> — {j.status}</div>
            <div className="meta">id: {j.id} • created: {j.created_at}</div>
            <details>
              <summary>payload</summary>
              <pre>{JSON.stringify(j.payload, null, 2)}</pre>
            </details>
            <details>
              <summary>result</summary>
              <pre>{JSON.stringify(j.result, null, 2)}</pre>
            </details>
          </div>
        ))}
      </div>
    </div>
  );
}
