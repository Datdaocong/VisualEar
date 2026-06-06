"""
config.py — Central configuration for VisualEar AI Server

Focus: Chỉ nhận diện 2 loại âm thanh nguy hiểm:
  1. Glass_Break  — Tiếng kính vỡ (cửa sổ, kính cường lực)
  2. Forced_Entry — Tiếng cửa bị đập/phá dữ dội (gõ mạnh, đạp, va chạm cực mạnh)
"""

from pathlib import Path

# PROJECT PATHS
BASE_DIR = Path(__file__).parent
AUDIO_SAMPLES_DIR    = BASE_DIR / "audio_samples"
TRAINING_DATA_DIR    = BASE_DIR / "training_data"
CUSTOM_MODEL_DIR     = BASE_DIR / "custom_model"

AUDIO_SAMPLES_DIR.mkdir(exist_ok=True)
TRAINING_DATA_DIR.mkdir(exist_ok=True)
CUSTOM_MODEL_DIR.mkdir(exist_ok=True)

# ─────────────────────────────────────────────────────────
# UDP RECEIVER (audio stream from ESP32-S3)
# ─────────────────────────────────────────────────────────
UDP_HOST             = "0.0.0.0"
UDP_PORT             = 5005
AUDIO_SAMPLE_RATE    = 16000       # Hz
AUDIO_CHANNELS       = 1           # Mono
AUDIO_SAMPLE_WIDTH   = 2           # Bytes per sample (PCM 16-bit)

AUDIO_BUFFER_SECONDS = 0.5
AUDIO_CHUNK_SIZE     = int(AUDIO_SAMPLE_RATE * AUDIO_CHANNELS * AUDIO_SAMPLE_WIDTH * AUDIO_BUFFER_SECONDS)

UDP_PACKET_SIZE      = 1024        # bytes per UDP datagram

# ─────────────────────────────────────────────────────────
# YAMNET MODEL (Backbone pretrained — Google)
# ─────────────────────────────────────────────────────────
YAMNET_MODEL_URL            = "https://tfhub.dev/google/yamnet/1"
YAMNET_CONFIDENCE_THRESHOLD = 0.35   # Ngưỡng thấp hơn để bắt tốt hơn 2 âm thanh mục tiêu

# ─────────────────────────────────────────────────────────
# LABEL MAPPING — Chỉ 2 nhãn mục tiêu + Silence
# ─────────────────────────────────────────────────────────
# YAMNet raw label → VisualEar system label
# Tất cả nhãn không có trong mapping → "Silence" (bỏ qua)
YAMNET_LABEL_MAPPING = {
    # Custom model direct labels
    "Glass_Break": "Glass_Break",
    "Forced_Entry": "Forced_Entry",
    "Background": "Silence",  # Map background to Silence

    # ══════════════════════════════════════════
    # GLASS_BREAK — Tiếng kính vỡ
    # ══════════════════════════════════════════
    "Glass":                "Glass_Break",
    "Breaking":             "Glass_Break",
    "Shatter":              "Glass_Break",
    "Crack":                "Glass_Break",
    "Fracture":             "Glass_Break",
    "Crunch":               "Glass_Break",
    "Crackle":              "Glass_Break",
    "Chink, clink":         "Glass_Break",

    # ══════════════════════════════════════════
    # FORCED_ENTRY — Cửa bị đập/phá dữ dội
    # (va đập cực mạnh, gõ dồn dập, đạp cửa)
    # ══════════════════════════════════════════
    "Bang":                 "Forced_Entry",
    "Slam":                 "Forced_Entry",
    "Crash":                "Forced_Entry",
    "Thump, thud":          "Forced_Entry",
    "Whack, thwack":        "Forced_Entry",
    "Smash":                "Forced_Entry",
    "Burst, pop":           "Forced_Entry",
    "Clatter":              "Forced_Entry",
    "Knock":                "Forced_Entry",   # Gõ mạnh (phân biệt qua intensity/onset)
    "Wood":                 "Forced_Entry",
    "Door":                 "Forced_Entry",
    "Crushing":             "Forced_Entry",
    "Impact":               "Forced_Entry",

    # ══════════════════════════════════════════
    # SILENCE — Bỏ qua (không alert)
    # ══════════════════════════════════════════
    "Silence":              "Silence",
    "White noise":          "Silence",
    "Pink noise":           "Silence",
    "Hum":                  "Silence",
    "Static":               "Silence",
    "Noise":                "Silence",
    "Speech":               "Silence",
    "Music":                "Silence",
    "Singing":              "Silence",
    "Conversation":         "Silence",
}

YAMNET_DEFAULT_LABEL = "Silence"

# ─────────────────────────────────────────────────────────
# ALERT LEVELS — Chỉ 2 loại nguy hiểm
# ─────────────────────────────────────────────────────────

# CRITICAL: Kính vỡ → nguy hiểm tức thì, cảnh báo ngay
CRITICAL_RISK_SOUNDS = {"Glass_Break"}

# HIGH: Cửa bị phá → nguy hiểm cao, alert ngay
HIGH_RISK_SOUNDS = {"Forced_Entry"}

# Không còn MEDIUM / LOW — hệ thống chỉ alert hoặc im lặng
MEDIUM_RISK_SOUNDS: set = set()
LOW_RISK_SOUNDS: set = set()

# Priority selection
RISK_LEVEL_PRIORITY = {
    "CRITICAL": 4,
    "HIGH":     3,
    "MEDIUM":   2,
    "LOW":      1,
    "SAFE":     0,
}

# ─────────────────────────────────────────────────────────
# LABEL RISK SCORES (0.0 – 1.0)
# ─────────────────────────────────────────────────────────
LABEL_RISK_SCORES: dict[str, float] = {
    "Glass_Break":  1.0,   # Kính vỡ = CRITICAL
    "Forced_Entry": 0.9,   # Cửa bị phá = HIGH
    "Silence":      0.0,
}
LABEL_RISK_SCORE_DEFAULT = 0.0   # Âm thanh không xác định → bỏ qua

# ─────────────────────────────────────────────────────────
# DANGER SCORING WEIGHTS
# ─────────────────────────────────────────────────────────
DANGER_SCORE_WEIGHTS = {
    "label_risk":  0.40,   # Label quan trọng nhất
    "confidence":  0.25,   # YAMNet confidence
    "intensity":   0.20,   # RMS energy (cường độ âm)
    "transient":   0.15,   # Onset strength (tính đột ngột)
}

# ─────────────────────────────────────────────────────────
# CONFIDENCE THRESHOLDS tuỳ chỉnh theo từng loại âm
# ─────────────────────────────────────────────────────────
LABEL_CONFIDENCE_THRESHOLDS = {
    "Glass_Break":  0.25,   # Nhạy hơn với kính vỡ (âm phức tạp, YAMNet dễ miss)
    "Forced_Entry": 0.30,   # Nhạy với va đập mạnh
}

# ─────────────────────────────────────────────────────────
# DANGER THRESHOLDS → Danger Level
# ─────────────────────────────────────────────────────────
DANGER_THRESHOLDS = {
    "CRITICAL":  0.70,   # ≥70% → Cảnh báo khẩn cấp ngay
    "HIGH":      0.50,   # ≥50% → Cảnh báo ngay
    "MEDIUM":    0.30,   # ≥30% → Log
    "LOW":       0.10,
    "SAFE":      0.00,
}

# Audio intensity override — nếu âm thanh đủ mạnh và đột ngột,
# bỏ qua ngưỡng confidence (đảm bảo không bỏ sót)
AUDIO_INTENSITY_OVERRIDE_THRESHOLD = 0.45   # RMS
AUDIO_ONSET_OVERRIDE_THRESHOLD     = 0.50   # Onset strength

# ─────────────────────────────────────────────────────────
# CUSTOM MODEL PATH (nếu đã train custom model)
# ─────────────────────────────────────────────────────────
CUSTOM_MODEL_PATH = CUSTOM_MODEL_DIR / "model.h5"
USE_CUSTOM_MODEL  = CUSTOM_MODEL_PATH.exists()   # Tự động dùng nếu đã có

# ─────────────────────────────────────────────────────────
# MQTT (optional)
# ─────────────────────────────────────────────────────────
MQTT_ENABLED       = False
MQTT_BROKER_HOST   = "localhost"
MQTT_BROKER_PORT   = 1883
MQTT_KEEPALIVE     = 60
MQTT_CLIENT_ID     = "visualear_ai_server"
MQTT_TOPIC_CONTROL = "visualear/hardware/control"
