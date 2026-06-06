import os
import sys
import numpy as np
import librosa
from loguru import logger

# Thêm thư mục hiện tại vào sys.path để core.audio_classifier có thể import config thành công
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from audio_classifier import classify_audio_full, preload_model

# Tải trước các mô hình AI trọng số khi khởi tạo module
logger.info("🧠 Đang tải Lõi AI thực tế (YAMNet + TFLite Custom Model)...")
try:
    preload_model()
    logger.success("🧠 Khởi tạo Lõi AI thành công!")
except Exception as e:
    logger.error(f"❌ Không thể tải Lõi AI: {e}")

def transcribe_audio(audio_path):
    """
    Chuyển đổi giọng nói thành văn bản (STT) - Tạm thời bỏ qua theo yêu cầu nghiệp vụ
    """
    return {
        "text": "",
        "language": "vi",
        "confidence": 0.0
    }

def classify_sound(audio_path):
    """
    Lớp 1 (Core): Phân loại âm thanh lạ bằng lõi YAMNet + TFLite thật
    """
    logger.info(f"🧠 [Lớp 1 - AI Core] Đang phân tích file âm thanh: {audio_path}")
    
    is_url = audio_path.startswith("http://") or audio_path.startswith("https://")
    
    if is_url:
        import requests
        import io
        logger.info(f"📥 [Lớp 1 - AI Core] Đang tải file âm thanh từ URL: {audio_path}")
        try:
            response = requests.get(audio_path, timeout=10)
            response.raise_for_status()
            audio_file = io.BytesIO(response.content)
            logger.info(f"✅ [Lớp 1 - AI Core] Tải file âm thanh thành công ({len(response.content)} bytes)")
        except Exception as e:
            logger.error(f"❌ [Lớp 1 - AI Core] Lỗi khi tải file âm thanh từ URL: {e}")
            return {
                "event_type": "normal_ambient",
                "confidence": 0.0
            }
    else:
        # 1. Kiểm tra sự tồn tại của file âm thanh
        if not os.path.exists(audio_path):
            logger.warning(f"⚠️ [Lớp 1 - AI Core] Không tìm thấy file tại: {audio_path}. Đang thử tìm đường dẫn tương đối...")
            
            # Thử tìm tương đối so với thư mục gốc dự án (broker)
            # Vì đường dẫn có thể được gửi dạng "/uploads/file.wav"
            broker_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
            possible_paths = [
                os.path.join(broker_dir, "backend", audio_path.lstrip("/")),
                os.path.join(broker_dir, audio_path.lstrip("/")),
                audio_path
            ]
            
            found_path = None
            for p in possible_paths:
                if os.path.exists(p):
                    found_path = p
                    logger.info(f"✅ [Lớp 1 - AI Core] Tìm thấy file tại: {p}")
                    break
                    
            if not found_path:
                logger.error(f"❌ [Lớp 1 - AI Core] File âm thanh hoàn toàn không tồn tại trên hệ thống!")
                return {
                    "event_type": "normal_ambient",
                    "confidence": 0.0
                }
            audio_path = found_path
        audio_file = audio_path

    try:
        # 2. Đọc tệp wav và tự động chuẩn hóa về 16000Hz, Mono
        logger.info(f"📥 [Lớp 1 - AI Core] Đang đọc & resample file wav bằng librosa...")
        y, sr = librosa.load(audio_file, sr=16000, mono=True)
        
        # 3. Chuyển đổi tín hiệu float32 [-1.0, 1.0] sang 16-bit signed PCM [-32768, 32767]
        y_int16 = (y * 32767.0).astype(np.int16)
        audio_bytes = y_int16.tobytes()
        
        # 4. Chạy suy luận qua mô hình YAMNet + TFLite
        result = classify_audio_full(audio_bytes)
        
        # 5. Ánh xạ nhãn kết quả về các category của Backend
        event_type = "normal_ambient"
        if result.label == "Glass_Break":
            event_type = "glass_break"
        elif result.label == "Forced_Entry":
            event_type = "forced_entry"
            
        logger.info(f"🎯 [Lớp 1 - AI Core] Kết quả nhận dạng: {result.label} (Confidence: {result.confidence:.2f}) -> {event_type}")
        
        return {
            "event_type": event_type,
            "confidence": float(result.confidence)
        }
        
    except Exception as e:
        logger.error(f"❌ [Lớp 1 - AI Core] Lỗi khi xử lý suy luận âm thanh: {e}")
        return {
            "event_type": "normal_ambient",
            "confidence": 0.0
        }
