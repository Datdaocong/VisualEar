import { useEffect, useRef, useState } from 'react';
import { connectMqtt, onMqttMessage, isMqttConnected } from '../services/mqtt';

export function useMqtt() {
  const [connected, setConnected] = useState(false);
  const [messages, setMessages] = useState([]);
  const idRef = useRef('mqtt_hook_' + Date.now());

  useEffect(() => {
    const client = connectMqtt();

    const checkConnection = setInterval(() => {
      setConnected(isMqttConnected());
    }, 2000);

    const unsubscribe = onMqttMessage(idRef.current, (topic, payload) => {
      setMessages((prev) => [{ topic, payload, timestamp: new Date() }, ...prev].slice(0, 100));
    });

    // Check initially
    setTimeout(() => setConnected(isMqttConnected()), 1000);

    return () => {
      clearInterval(checkConnection);
      unsubscribe();
    };
  }, []);

  return { connected, messages };
}
