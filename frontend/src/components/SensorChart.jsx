import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div style={{
        background: '#16161a',
        border: '1px solid #27272a',
        borderRadius: '6px',
        padding: '8px 12px',
        fontSize: '12px',
      }}>
        <div style={{ color: '#71717a', marginBottom: '2px' }}>{label}</div>
        <div style={{ color: '#fafafa', fontWeight: 600, fontFamily: 'var(--mono)' }}>
          {payload[0].value} {payload[0].payload.unit || ''}
        </div>
      </div>
    );
  }
  return null;
};

export default function SensorChart({ data = [], color = '#3b82f6' }) {
  const chartData = [...data]
    .reverse()
    .map((d) => ({
      time: new Date(d.recorded_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      value: parseFloat(d.value),
      unit: d.unit,
    }));

  if (chartData.length === 0) {
    return (
      <div className="empty">
        <svg viewBox="0 0 24 24"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
        <p>No sensor data</p>
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
        <defs>
          <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={color} stopOpacity={0.15} />
            <stop offset="95%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" />
        <XAxis dataKey="time" stroke="transparent" tick={{ fill: '#52525b', fontSize: 11 }} />
        <YAxis stroke="transparent" tick={{ fill: '#52525b', fontSize: 11 }} />
        <Tooltip content={<CustomTooltip />} />
        <Area type="monotone" dataKey="value" stroke={color} strokeWidth={1.5} fillOpacity={1} fill="url(#areaGrad)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}
