import React, { Suspense, useEffect, useState } from 'react';
import JobList from './components/JobList';
import ManualRecords, { useManualRecords } from './components/ManualRecords';
import InstallBar from './pwa/InstallBar';
import api from './api';

const LoginWeb3 = React.lazy(() => import('./components/LoginWeb3'));

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const { records, setRecords } = useManualRecords();

  useEffect(() => {
    const t = localStorage.getItem('akb_token');
    if (t) setToken(t);
  }, []);

  const handleLogin = (newToken: string) => {
    setToken(newToken);
    localStorage.setItem('akb_token', newToken);
  };

  const handleLogout = () => {
    setToken(null);
    localStorage.removeItem('akb_token');
  };

  return (
    <div className="app">
      <header>
        <h1>ArtKingBit AI Jobs Dashboard</h1>
        <div className="auth">
          {token ? (
            <button onClick={handleLogout}>Logout</button>
          ) : (
            <Suspense fallback={<button type="button" disabled>Loading wallet…</button>}>
              <LoginWeb3 onLogin={handleLogin} />
            </Suspense>
          )}
        </div>
      </header>

      <InstallBar records={records} />

      <main>
        <section>
          <h2>Enqueue Valuation</h2>
          <EnqueueSample token={token} />
        </section>

        <section>
          <h2>Jobs</h2>
          <JobList token={token} />
        </section>

        <section>
          <h2>Manual records</h2>
          <ManualRecords records={records} onChange={setRecords} />
        </section>
      </main>
    </div>
  );
}

function EnqueueSample({ token }: { token: string | null }) {
  const [loading, setLoading] = useState(false);
  const enqueue = async () => {
    if (!token) {
      alert('Please login with Web3 first.');
      return;
    }
    setLoading(true);
    try {
      const artwork = { title: 'Demo Sunset', description: 'A demo painting for valuation', metadata: { style: 'impressionism' } };
      const res = await api.post('/ai/valuate', { artwork }, token);
      alert('Enqueued job: ' + res.job.id);
    } catch (err: any) {
      alert('Enqueue failed: ' + (err?.message || JSON.stringify(err)));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <button onClick={enqueue} disabled={loading}>
        {loading ? 'Enqueuing...' : 'Enqueue Valuation'}
      </button>
    </div>
  );
}
