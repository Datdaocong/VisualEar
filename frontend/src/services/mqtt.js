import mqtt from 'mqtt';

const MQTT_WSS_URL = 'wss://s0b7d811.ala.asia-southeast1.emqxsl.com:8084/mqtt';
const MQTT_USERNAME = 'dashboard_viewer';
const MQTT_PASSWORD = 'dashboard_viewer_pass';

let client = null;
const listeners = new Map();

export function connectMqtt() {
  if (client && client.connected) return client;

  client = mqtt.connect(MQTT_WSS_URL, {
    username: MQTT_USERNAME,
    password: MQTT_PASSWORD,
    clientId: 'dashboard_' + Date.now(),
    reconnectPeriod: 5000,
    connectTimeout: 10000,
    rejectUnauthorized: false,
  });

  client.on('connect', () => {
    console.log('📶 MQTT WebSocket kết nối thành công!');
    client.subscribe([
      'device/status/#',
      'sensor/data/#',
      'ai/classify/result/#',
      'audio/raw/#',
    ], { qos: 0 });
  });

  client.on('message', (topic, message) => {
    try {
      const payload = JSON.parse(message.toString());
      // Notify all registered listeners
      listeners.forEach((callback) => {
        callback(topic, payload);
      });
    } catch (e) {
      console.error('Lỗi parse MQTT message:', e);
    }
  });

  client.on('error', (err) => {
    console.error('❌ MQTT error:', err.message);
  });

  client.on('close', () => {
    console.log('📶 MQTT kết nối đã đóng.');
  });

  return client;
}

export function onMqttMessage(id, callback) {
  listeners.set(id, callback);
  return () => listeners.delete(id);
}

export function disconnectMqtt() {
  if (client) {
    client.end();
    client = null;
  }
}

export function isMqttConnected() {
  return client && client.connected;
}
