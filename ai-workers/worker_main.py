import os
import ssl
import time
import logging
import sys
import io
import paho.mqtt.client as mqtt
from dotenv import load_dotenv

# Thiết lập mã hóa UTF-8 cho console Windows
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8')

# Import các lớp chức năng
from listener import BrokerListener
from publisher import BrokerPublisher
from core.analyzer import classify_sound

# Cấu hình logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s [%(levelname)s]: %(message)s')

# Load ENV từ thư mục gốc
env_path = os.path.join(os.path.dirname(__file__), '../.env')
load_dotenv(env_path)

MQTT_URL = os.getenv("MQTT_URL", "mqtts://s0b7d811.ala.asia-southeast1.emqxsl.com:8883")
# Parse host và port từ MQTT_URL (ví dụ mqtts://host:port)
host = MQTT_URL.replace("mqtts://", "").replace("mqtt://", "").split(":")[0]
port = int(MQTT_URL.split(":")[-1]) if ":" in MQTT_URL.replace("mqtts://", "").replace("mqtt://", "") else 8883

MQTT_USER_CLASSIFIER = os.getenv("MQTT_USER_CLASSIFIER", "ai_classifier")
MQTT_PASS_CLASSIFIER = os.getenv("MQTT_PASS_CLASSIFIER", "ai_classifier_pass")

def main():
    logging.info("🧠 Khởi động hệ thống Classifier Worker 3 Lớp...")
    
    # Cấu hình Client MQTT theo chuẩn API v2 mới của paho-mqtt
    client = mqtt.Client(
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
        client_id="ai_classifier_worker"
    )
    client.username_pw_set(MQTT_USER_CLASSIFIER, MQTT_PASS_CLASSIFIER)
    
    # Cấu hình SSL/TLS (Bắt buộc cho EMQX Cloud)
    client.tls_set(cert_reqs=ssl.CERT_NONE)
    client.tls_insecure_set(True)
    
    # Khởi tạo Publisher (Lớp 3)
    publisher = BrokerPublisher(client)
    
    # Định nghĩa luồng xử lý chính khi nhận file âm thanh (Kết hợp Lớp 1 và Lớp 3)
    def process_audio(device_code, audio_file_path, event_id):
        # Lớp 1: Gọi Core AI phân loại âm thanh
        result = classify_sound(audio_file_path)
        
        # Lớp 3: Publish kết quả lên Broker
        publisher.publish_classify_result(
            device_code=device_code,
            event_type=result["event_type"],
            confidence=result["confidence"],
            event_id=event_id
        )
        
    # Khởi tạo Listener (Lớp 2)
    listener = BrokerListener(client, process_audio)
    
    # Đăng ký callbacks
    def on_connect(client, userdata, flags, reason_code, properties=None):
        if reason_code == 0:
            logging.info("📶 Kết nối MQTT Broker thành công!")
            listener.start_listening()
        else:
            logging.error(f"❌ Kết nối MQTT Broker thất bại, reason_code={reason_code}")
            
    def on_message(client, userdata, msg):
        listener.handle_message(msg.topic, msg.payload.decode('utf-8'))
        
    client.on_connect = on_connect
    client.on_message = on_message
    
    logging.info(f"🔌 Đang kết nối tới broker tại {host}:{port}...")
    client.connect(host, port, keepalive=60)
    
    try:
        client.loop_forever()
    except KeyboardInterrupt:
        logging.info("👋 Đang tắt Classifier Worker...")

if __name__ == "__main__":
    main()
