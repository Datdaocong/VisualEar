import { useState, useEffect } from 'react';
import { api } from '../services/api';
import LabelCard from '../components/LabelCard';

export default function LabelsPage() {
  const [events, setEvents] = useState([]);
  const [exportData, setExportData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const evts = await api.getUnlabeledEvents(50);
        setEvents(evts);
      } catch (err) {
        console.error(err);
      }
      setLoading(false);
    }
    load();
  }, []);

  const handleLabel = async (eventId, label) => {
    await api.labelEvent(eventId, label);
    setEvents((prev) => prev.filter((e) => e.id !== eventId));
  };

  const handleExport = async () => {
    try {
      const data = await api.exportEvents();
      setExportData(data);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `training_data_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
    }
  };

  if (loading) return <div className="empty"><p>Loading...</p></div>;

  return (
    <div>
      <div className="page-header page-header-row">
        <div>
          <h2>Training Data</h2>
          <p>Review AI predictions and assign correct labels</p>
        </div>
        <button className="btn btn-ghost" onClick={handleExport}>Export labeled data</button>
      </div>

      <div className="stats-row">
        <div className="stat-card">
          <div className="stat-label">Pending review</div>
          <div className="stat-value amber">{events.length}</div>
        </div>
        {exportData && (
          <div className="stat-card">
            <div className="stat-label">Labeled records</div>
            <div className="stat-value green">{exportData.total_records}</div>
          </div>
        )}
      </div>

      {events.length === 0 ? (
        <div className="panel">
          <div className="empty">
            <svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>
            <p>All events have been labeled</p>
          </div>
        </div>
      ) : (
        <div className="device-list">
          {events.map((event) => (
            <LabelCard key={event.id} event={event} onLabel={handleLabel} />
          ))}
        </div>
      )}
    </div>
  );
}
