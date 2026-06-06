const EVENT_MAP = {
  glass_break: { label: 'Glass break', severity: 'critical' },
  forced_entry: { label: 'Forced entry', severity: 'critical' },
  baby_cry: { label: 'Baby cry', severity: 'warning' },
  dog_bark: { label: 'Dog bark', severity: 'warning' },
  door_knock: { label: 'Door knock', severity: 'info' },
  normal_ambient: { label: 'Ambient', severity: 'info' },
  alarm: { label: 'Alarm', severity: 'critical' },
  raw: { label: 'Raw audio', severity: 'info' },
};

function formatTime(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function EventFeed({ events = [], maxItems = 10 }) {
  const display = events.slice(0, maxItems);

  if (display.length === 0) {
    return (
      <div className="empty">
        <svg viewBox="0 0 24 24"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
        <p>No events yet</p>
      </div>
    );
  }

  return (
    <div className="event-list">
      {display.map((event, idx) => {
        const meta = EVENT_MAP[event.event_type] || EVENT_MAP.raw;
        return (
          <div className="event-row" key={event.id || idx}>
            <div className={`event-indicator ${meta.severity}`}></div>
            <div className="event-body">
              <div className="event-title">{meta.label}</div>
              <div className="event-detail">{event.device_code || event.device_name || '—'}</div>
            </div>
            <div className="event-right">
              {event.confidence && (
                <div className="event-conf">{(event.confidence * 100).toFixed(1)}%</div>
              )}
              <div className="event-time">{formatTime(event.created_at)}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
