export default function DeviceCard({ device }) {
  const isOnline = device.status === 'online';
  const lastSeen = device.last_seen
    ? new Date(device.last_seen).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
    : '—';

  return (
    <div className="device-item">
      <div className="device-row">
        <div>
          <div className="device-name">{device.name}</div>
          <div className="device-code">{device.device_code}</div>
        </div>
        <span className={`badge ${isOnline ? 'badge-green' : 'badge-red'}`}>
          <span className="dot"></span>
          {isOnline ? 'Online' : 'Offline'}
        </span>
      </div>
      <div className="device-meta">
        <span>{device.location || 'Chưa xác định vị trí'}</span>
        <span>Lần cuối: {lastSeen}</span>
      </div>
    </div>
  );
}
