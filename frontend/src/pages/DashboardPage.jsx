import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { useMqtt } from '../hooks/useMqtt';
import StatsCard from '../components/StatsCard';
import DeviceCard from '../components/DeviceCard';
import EventFeed from '../components/EventFeed';
import SensorChart from '../components/SensorChart';

export default function DashboardPage() {
  const [devices, setDevices] = useState([]);
  const [events, setEvents] = useState([]);
  const [sensorData, setSensorData] = useState([]);
  const [loading, setLoading] = useState(true);
  const { messages } = useMqtt();

  useEffect(() => {
    async function load() {
      try {
        const [devs, evts, sensors] = await Promise.all([
          api.getDevices(),
          api.getEvents({ limit: 20 }),
          api.getSensorData({ limit: 50 }),
        ]);
        setDevices(devs);
        setEvents(evts);
        setSensorData(sensors);
      } catch (err) {
        console.error('Error loading data:', err);
      }
      setLoading(false);
    }
    load();
  }, []);

  useEffect(() => {
    if (messages.length === 0) return;
    const { topic, payload } = messages[0];

    if (topic.startsWith('device/status/')) {
      const code = topic.split('/')[2];
      setDevices((prev) =>
        prev.map((d) => d.device_code === code ? { ...d, status: payload.status, last_seen: new Date().toISOString() } : d)
      );
    } else if (topic.startsWith('ai/classify/result/')) {
      const code = topic.split('/')[3];
      setEvents((prev) => [{
        id: 'rt_' + Date.now(),
        event_type: payload.event_type,
        confidence: payload.confidence,
        device_code: code,
        created_at: new Date().toISOString(),
      }, ...prev].slice(0, 50));
    } else if (topic.startsWith('sensor/data/')) {
      const code = topic.split('/')[2];
      setSensorData((prev) => [{
        id: 'rt_' + Date.now(),
        metric: payload.metric,
        value: payload.value,
        unit: payload.unit,
        device_code: code,
        recorded_at: new Date().toISOString(),
      }, ...prev].slice(0, 100));
    }
  }, [messages]);

  const online = devices.filter((d) => d.status === 'online').length;
  const critical = events.filter((e) => e.severity === 'critical').length;

  if (loading) {
    return <div className="empty"><p>Loading...</p></div>;
  }

  return (
    <div>
      <div className="page-header">
        <h2>Overview</h2>
        <p>System monitoring — realtime data</p>
      </div>

      <div className="stats-row">
        <StatsCard value={devices.length} label="Total devices" />
        <StatsCard value={online} label="Online" color="green" />
        <StatsCard value={events.length} label="AI events" />
        <StatsCard value={critical} label="Critical alerts" color={critical > 0 ? 'red' : ''} />
      </div>

      <div className="section">
        <div className="section-head">
          <span className="section-title">Devices</span>
          <span className="section-meta">{devices.length} registered</span>
        </div>
        <div className="device-list">
          {devices.map((d) => <DeviceCard key={d.id} device={d} />)}
        </div>
      </div>

      <div className="grid-2-1">
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">Sensor data</span>
          </div>
          <SensorChart data={sensorData} color="#3b82f6" />
        </div>

        <div className="panel" style={{ maxHeight: 360, overflow: 'auto' }}>
          <div className="panel-head">
            <span className="panel-title">Recent events</span>
          </div>
          <EventFeed events={events} maxItems={8} />
        </div>
      </div>
    </div>
  );
}
