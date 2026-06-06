import json
import logging

class BrokerListener:
    """
    Lớp 2: Broker Listener
    Nhiệm vụ: Đăng ký nhận tin nhắn từ topic audio/raw/+, parse dữ liệu JSON
    và gọi callback để chuyển dữ liệu sang Lớp 1 (Core AI).
    """
    def __init__(self, client, on_audio_received_callback):
        self.client = client
        self.on_audio_received_callback = on_audio_received_callback

    def start_listening(self):
        topic = "ai/classify/request"
        self.client.subscribe(topic, qos=1)
        logging.info(f"📝 [Lớp 2 - Listener] Đã subscribe thành công topic: {topic}")

    def handle_message(self, topic, payload_str):
        try:
            # Parse payload
            payload = json.loads(payload_str)
            device_code = payload.get("device_code")
            audio_path = payload.get("audio_url") or payload.get("audio_file_path")
            event_id = payload.get("event_id")  # UUID truyền từ database backend
            
            if not device_code or not audio_path:
                logging.warning(f"⚠️ [Lớp 2 - Listener] Bỏ qua bản tin vì thiếu thông tin: {payload_str}")
                return
                
            logging.info(f"📥 [Lớp 2 - Listener] Nhận yêu cầu phân tích sự kiện [{event_id}] từ thiết bị [{device_code}]: {audio_path}")
            
            # Kích hoạt callback xử lý của Core AI (truyền audio_path có thể là file hoặc URL)
            self.on_audio_received_callback(device_code, audio_path, event_id)

            
        except json.JSONDecodeError:
            logging.error(f"❌ [Lớp 2 - Listener] Lỗi parse JSON payload: {payload_str}")
        except Exception as e:
            logging.error(f"❌ [Lớp 2 - Listener] Lỗi xử lý tin nhắn: {str(e)}")
