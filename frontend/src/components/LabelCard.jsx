import { useState } from 'react';

const LABELS = [
  { value: 'glass_break', label: 'Glass break' },
  { value: 'baby_cry', label: 'Baby cry' },
  { value: 'dog_bark', label: 'Dog bark' },
  { value: 'door_knock', label: 'Door knock' },
  { value: 'alarm', label: 'Alarm' },
  { value: 'normal_ambient', label: 'Ambient noise' },
];

export default function LabelCard({ event, onLabel }) {
  const [picked, setPicked] = useState(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!picked) return;
    setSaving(true);
    try { await onLabel(event.id, picked); } catch (e) { console.error(e); }
    setSaving(false);
  };

  return (
    <div className="label-card">
      <div className="label-header">
        <h4>{event.device_name || event.device_code}</h4>
        <span className="badge badge-blue">{event.event_type}</span>
      </div>

      <div style={{ marginBottom: '12px' }}>
        <div className="label-row">
          <span className="label-key">Confidence</span>
          <span className="label-val mono">{event.confidence ? (event.confidence * 100).toFixed(1) + '%' : '—'}</span>
        </div>
        <div className="label-row">
          <span className="label-key">File</span>
          <span className="label-val mono" style={{ fontSize: '11px', color: 'var(--text-4)' }}>{event.audio_file_path || '—'}</span>
        </div>
        <div className="label-row">
          <span className="label-key">Time</span>
          <span className="label-val">{event.created_at ? new Date(event.created_at).toLocaleString('vi-VN') : '—'}</span>
        </div>
      </div>

      <div className="label-options">
        {LABELS.map((l) => (
          <button key={l.value} className={`label-opt ${picked === l.value ? 'picked' : ''}`} onClick={() => setPicked(l.value)}>
            {l.label}
          </button>
        ))}
      </div>

      <button className="btn btn-success btn-sm" onClick={handleSave} disabled={!picked || saving} style={{ width: '100%' }}>
        {saving ? 'Saving...' : 'Confirm label'}
      </button>
    </div>
  );
}
