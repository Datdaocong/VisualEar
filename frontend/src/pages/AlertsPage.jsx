import { useState, useEffect } from 'react';
import { api } from '../services/api';
import EventFeed from '../components/EventFeed';

export default function AlertsPage() {
  const [events, setEvents] = useState([]);
  const [rules, setRules] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [evts, rls] = await Promise.all([
          api.getEvents({ limit: 50 }),
          api.getAlertRules(),
        ]);
        setEvents(evts);
        setRules(rls);
      } catch (err) {
        console.error(err);
      }
      setLoading(false);
    }
    load();
  }, []);

  const filtered = filter === 'all' ? events : events.filter((e) => e.severity === filter || e.event_type === filter);
  const criticalCount = events.filter((e) => e.severity === 'critical').length;
  const warningCount = events.filter((e) => e.severity === 'warning').length;

  if (loading) return <div className="empty"><p>Loading...</p></div>;

  return (
    <div>
      <div className="page-header">
        <h2>Alerts</h2>
        <p>Event history and alert rules</p>
      </div>

      <div className="stats-row">
        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => setFilter('critical')}>
          <div className="stat-label">Critical</div>
          <div className="stat-value red">{criticalCount}</div>
        </div>
        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => setFilter('warning')}>
          <div className="stat-label">Warning</div>
          <div className="stat-value amber">{warningCount}</div>
        </div>
        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => setFilter('all')}>
          <div className="stat-label">Total events</div>
          <div className="stat-value">{events.length}</div>
        </div>
      </div>

      <div className="grid-2-1">
        <div className="panel" style={{ maxHeight: 600, overflow: 'auto' }}>
          <div className="panel-head">
            <span className="panel-title">Events ({filtered.length})</span>
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">All</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="glass_break">Glass break</option>
              <option value="baby_cry">Baby cry</option>
              <option value="dog_bark">Dog bark</option>
            </select>
          </div>
          <EventFeed events={filtered} maxItems={30} />
        </div>

        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">Alert rules</span>
          </div>
          {rules.length === 0 ? (
            <div className="empty"><p>No rules configured</p></div>
          ) : (
            <div>
              {rules.map((rule) => (
                <div className="rule-item" key={rule.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div className="rule-name">{rule.name}</div>
                    <span className={`badge ${rule.severity === 'critical' ? 'badge-red' : rule.severity === 'warning' ? 'badge-amber' : 'badge-neutral'}`}>
                      {rule.severity}
                    </span>
                  </div>
                  <div className="rule-meta">
                    {rule.event_type} · ≥{(rule.min_confidence * 100).toFixed(0)}% · {rule.cooldown_seconds}s cooldown · {rule.is_active ? 'active' : 'disabled'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
