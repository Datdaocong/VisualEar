import json
import logging

class BrokerPublisher:
    """
    Lớp 3: Broker Publisher
    Nhiệm vụ: Nhận kết quả từ Lớp 1 (Core AI), định dạng JSON kết quả
    và đẩy lên topic ai/classify/result/{device_code} trên Broker.
    """
    def __init__(self, client):
        self.client = client

    def publish_classify_result(self, device_code, event_type, confidence, event_id=None):
        topic = f"ai/classify/result/{device_code}"
        payload = {
            "event_type": event_type,
            "confidence": confidence
        }
        if event_id is not None:
            payload["event_id"] = event_id
            
        payload_json = json.dumps(payload)
        logging.info(f"📤 [Lớp 3 - Publisher] Gửi kết quả phân loại lên topic [{topic}]: {payload_json}")
        self.client.publish(topic, payload_json, qos=1)
