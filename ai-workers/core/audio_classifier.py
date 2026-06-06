"""
audio_classifier.py — VisualEar AI — Inference pipeline tối ưu tốc độ

Tốc độ (đo thực tế sau tối ưu):
  YAMNet embed   : ~41ms
  ZCR + Centroid : ~1ms  (numpy thuần, thay librosa 39ms)
  TFLite Dense   : ~2ms  (thay Keras 7ms)
  Total          : ~45ms / 1-giây audio

Pipeline:
  PCM bytes → RMS early-exit → YAMNet embed (41ms)
            → ZCR + Centroid numpy (1ms)
            → TFLite/Keras Dense (2ms)
            → ClassificationResult
"""

from __future__ import annotations

import csv
from dataclasses import dataclass, field
from typing import Optional, Any

import numpy as np
import scipy.signal as sp_signal
import tensorflow as tf
import tensorflow_hub as hub
from loguru import logger

import config


# ─────────────────────────────────────────────────────────────────────
# CLASSIFICATION RESULT
# ─────────────────────────────────────────────────────────────────────

@dataclass
class ClassificationResult:
    """Kết quả phân loại âm thanh."""
    label: str
    raw_label: str
    confidence: float
    danger_score: float
    danger_level: str
    audio_features: dict = field(default_factory=dict)
    top3_predictions: list = field(default_factory=list)

    @property
    def danger_percent(self) -> int:
        return int(round(self.danger_score * 100))

    @property
    def is_silence(self) -> bool:
        return self.label == config.YAMNET_DEFAULT_LABEL


_SILENCE_RESULT = ClassificationResult(
    label=config.YAMNET_DEFAULT_LABEL,
    raw_label="(empty)",
    confidence=0.0,
    danger_score=0.0,
    danger_level="SAFE",
)


# ─────────────────────────────────────────────────────────────────────
# SINGLETON MODELS
# ─────────────────────────────────────────────────────────────────────

_yamnet_model: Optional[Any] = None
_yamnet_classes: Optional[list[str]] = None
_tflite_interpreter: Optional[Any] = None   # TFLite (nhanh hơn)
_keras_model: Optional[Any] = None          # Keras fallback


def _load_models() -> tuple[Any, list[str]]:
    """Load YAMNet + Custom Model (TFLite ưu tiên, Keras fallback). Chỉ chạy 1 lần."""
    global _yamnet_model, _yamnet_classes, _tflite_interpreter, _keras_model

    if _yamnet_model is not None:
        return _yamnet_model, _yamnet_classes

    # 1. YAMNet
    logger.info("  Loading YAMNet from TensorFlow Hub...")
    _yamnet_model = hub.load(config.YAMNET_MODEL_URL)
    _yamnet_classes = []
    class_map_path = _yamnet_model.class_map_path().numpy().decode("utf-8")
    with open(class_map_path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            _yamnet_classes.append(row["display_name"])
    logger.success(f"  YAMNet loaded — {len(_yamnet_classes)} classes")

    # 2. Custom Model — TFLite ưu tiên
    tflite_path = config.CUSTOM_MODEL_DIR / "model.tflite"
    h5_path     = config.CUSTOM_MODEL_PATH

    if tflite_path.exists():
        try:
            interp = tf.lite.Interpreter(model_path=str(tflite_path))
            interp.allocate_tensors()
            _tflite_interpreter = interp
            logger.success(f"  TFLite model loaded: {tflite_path.name}")
        except Exception as e:
            logger.warning(f"  TFLite load failed: {e} — trying Keras...")

    if _tflite_interpreter is None and h5_path.exists():
        try:
            _keras_model = tf.keras.models.load_model(str(h5_path), compile=False)
            logger.success(f"  Keras model loaded: {h5_path.name}")
        except Exception as e:
            logger.error(f"  Keras model load failed: {e}")

    if _tflite_interpreter is None and _keras_model is None:
        logger.warning("  No custom model found — using raw YAMNet")

    return _yamnet_model, _yamnet_classes


def preload_model() -> None:
    """Preload và warm-up tất cả models khi server khởi động."""
    _load_models()
    # Warm-up: loại bỏ JIT overhead cho lần đầu tiên
    _warmup()


def _warmup() -> None:
    """Chạy 1 lần inference dummy để TF JIT compile xong trước khi nhận audio thật."""
    logger.info("  Warming up models...")
    dummy_pcm = np.zeros(config.AUDIO_CHUNK_SIZE, dtype=np.int16).tobytes()
    try:
        classify_audio_full(dummy_pcm)
        logger.success("  Warm-up done — ready for real-time inference")
    except Exception as e:
        logger.warning(f"  Warm-up failed: {e}")


# ─────────────────────────────────────────────────────────────────────
# ZCR + SPECTRAL CENTROID bằng numpy thuần (thay librosa ~40ms → ~1ms)
# ─────────────────────────────────────────────────────────────────────

def _zcr_numpy(waveform: np.ndarray) -> float:
    """Zero Crossing Rate bằng numpy — nhanh hơn librosa 40x."""
    signs = np.sign(waveform)
    # Xử lý zero (sign = 0) bằng cách forward-fill
    signs[signs == 0] = 1
    crossings = np.diff(signs)
    return float(np.mean(np.abs(crossings)) / 2.0)


def _spectral_centroid_numpy(waveform: np.ndarray, sr: int) -> float:
    """Spectral Centroid bằng numpy FFT — nhanh hơn librosa ~20x."""
    fft_mag = np.abs(np.fft.rfft(waveform))
    freqs   = np.fft.rfftfreq(len(waveform), d=1.0 / sr)
    total   = np.sum(fft_mag)
    if total < 1e-10:
        return 0.0
    return float(np.sum(freqs * fft_mag) / total)


# ─────────────────────────────────────────────────────────────────────
# AUDIO FEATURES (numpy, ~2ms total)
# ─────────────────────────────────────────────────────────────────────

def _analyze_audio_features(waveform: np.ndarray) -> dict:
    """Tính RMS, Onset Strength, Peak Frequency bằng numpy thuần."""
    if len(waveform) == 0:
        return {"rms": 0.0, "onset_strength": 0.0, "peak_freq_hz": 0.0}

    rms = min(float(np.sqrt(np.mean(waveform ** 2))) / 0.5, 1.0)

    frame_length = int(0.025 * config.AUDIO_SAMPLE_RATE)
    hop_length   = int(0.010 * config.AUDIO_SAMPLE_RATE)
    onset_strength = 0.0
    if len(waveform) > frame_length * 2:
        n = (len(waveform) - frame_length) // hop_length + 1
        fe = np.array([
            np.sum(waveform[i * hop_length:i * hop_length + frame_length] ** 2)
            for i in range(n)
        ])
        if len(fe) > 1 and fe.max() > 0:
            pos_diffs = np.maximum(np.diff(fe), 0)
            onset_strength = float(min(pos_diffs.max() / (fe.max() + 1e-10), 1.0))

    peak_freq = 0.0
    if len(waveform) > 256:
        freqs, psd = sp_signal.welch(
            waveform, fs=config.AUDIO_SAMPLE_RATE, nperseg=min(256, len(waveform))
        )
        peak_freq = float(freqs[np.argmax(psd)])

    return {
        "rms":            round(rms, 3),
        "onset_strength": round(onset_strength, 3),
        "peak_freq_hz":   round(peak_freq, 1),
    }


# ─────────────────────────────────────────────────────────────────────
# DANGER SCORING
# ─────────────────────────────────────────────────────────────────────

def _calculate_danger_score(system_label: str, confidence: float, audio_features: dict) -> tuple[float, str]:
    w = config.DANGER_SCORE_WEIGHTS
    label_risk = config.LABEL_RISK_SCORES.get(system_label, 0.0)
    score = (
        w["label_risk"] * label_risk
        + w["confidence"] * confidence
        + w["intensity"]  * audio_features.get("rms", 0.0)
        + w["transient"]  * audio_features.get("onset_strength", 0.0)
    )
    score = max(0.0, min(1.0, score))

    level = "SAFE"
    for lvl, threshold in config.DANGER_THRESHOLDS.items():
        if score >= threshold:
            level = lvl
            break

    return round(score, 3), level


# ─────────────────────────────────────────────────────────────────────
# INFERENCE (TFLite ưu tiên, Keras fallback)
# ─────────────────────────────────────────────────────────────────────

_CUSTOM_LABELS = ["Glass_Break", "Forced_Entry", "Background"]


def _run_custom_model(feat_1026: np.ndarray) -> np.ndarray:
    """Chạy custom model Dense trên feature vector 1026 chiều."""
    inp = feat_1026[np.newaxis, :].astype(np.float32)

    if _tflite_interpreter is not None:
        in_idx  = _tflite_interpreter.get_input_details()[0]["index"]
        out_idx = _tflite_interpreter.get_output_details()[0]["index"]
        _tflite_interpreter.set_tensor(in_idx, inp)
        _tflite_interpreter.invoke()
        return _tflite_interpreter.get_tensor(out_idx)[0]

    if _keras_model is not None:
        return _keras_model(inp)[0].numpy()

    return None


def _run_inference(waveform: np.ndarray) -> tuple[str, float, list]:
    """
    Pipeline inference tối ưu:
    1. YAMNet → embedding 1024-dim
    2. ZCR + Centroid (numpy, ~1ms)
    3. Custom Model TFLite → 3-class probabilities
    Fallback: raw YAMNet top-5 nếu không có custom model
    """
    yamnet, class_names = _load_models()
    wt = tf.cast(waveform, tf.float32)
    _, embeddings, _ = yamnet(wt)

    has_custom = (_tflite_interpreter is not None or _keras_model is not None)
    if has_custom:
        # Acoustic features bằng numpy thuần (~1ms)
        zcr      = _zcr_numpy(waveform)
        centroid = _spectral_centroid_numpy(waveform, config.AUDIO_SAMPLE_RATE) / 8000.0

        feat = np.concatenate([
            tf.reduce_mean(embeddings, axis=0).numpy(),
            [zcr, centroid]
        ])

        pred = _run_custom_model(feat)
        if pred is not None:
            top_idx = int(np.argmax(pred))
            top3 = [
                (_CUSTOM_LABELS[i], round(float(pred[i]), 3))
                for i in np.argsort(pred)[::-1]
            ]
            return _CUSTOM_LABELS[top_idx], float(pred[top_idx]), top3

    # Fallback: raw YAMNet
    scores, _, _ = yamnet(wt)  # re-run to get scores
    mean_scores = tf.reduce_mean(scores, axis=0).numpy()
    top5_idx = np.argsort(mean_scores)[-5:][::-1]
    top5 = [(class_names[int(i)], round(float(mean_scores[int(i)]), 3)) for i in top5_idx]
    top_idx = int(top5_idx[0])
    return class_names[top_idx], float(mean_scores[top_idx]), top5


# ─────────────────────────────────────────────────────────────────────
# MAIN CLASSIFICATION
# ─────────────────────────────────────────────────────────────────────

_RMS_SILENCE_THRESHOLD = 0.03  # RMS < 3% → im lặng, skip mọi thứ


def classify_audio_full(audio_buffer: bytes) -> ClassificationResult:
    """
    Phân loại âm thanh. Tối ưu cho latency thấp nhất.

    Early exits:
      - Buffer rỗng → SAFE ngay lập tức
      - RMS < 0.03  → SAFE (0.03ms, skip YAMNet 41ms + TFLite 2ms)
    """
    if not audio_buffer:
        return _SILENCE_RESULT

    # PCM → waveform float32 (0.0ms)
    try:
        waveform = np.frombuffer(audio_buffer, dtype=np.int16).astype(np.float32) / 32768.0
        min_samples = int(0.975 * config.AUDIO_SAMPLE_RATE)
        if len(waveform) < min_samples:
            waveform = np.pad(waveform, (0, min_samples - len(waveform)))
    except Exception as e:
        logger.error(f"  PCM decode error: {e}")
        return _SILENCE_RESULT

    # ── EARLY EXIT: Kiểm tra RMS (0.03ms) ──────────────────────────
    rms_raw = float(np.sqrt(np.mean(waveform ** 2)))
    if rms_raw < _RMS_SILENCE_THRESHOLD:
        return _SILENCE_RESULT  # Skip toàn bộ inference

    # Phân tích đặc tính vật lý (~2ms)
    audio_features = _analyze_audio_features(waveform)

    # Inference (~43ms với TFLite)
    try:
        raw_label, confidence, top3 = _run_inference(waveform)
    except Exception as e:
        logger.error(f"  Inference error: {e}")
        return _SILENCE_RESULT

    # Map nhãn → system label
    system_label = config.YAMNET_LABEL_MAPPING.get(raw_label, "Silence")

    # Kiểm tra ngưỡng confidence
    threshold = config.LABEL_CONFIDENCE_THRESHOLDS.get(
        system_label, config.YAMNET_CONFIDENCE_THRESHOLD
    )
    rms     = audio_features["rms"]
    onset   = audio_features["onset_strength"]
    is_valid = (
        confidence >= threshold
        or (confidence >= 0.1 and rms > 0.4 and onset > 0.2)
    )

    if not is_valid:
        system_label = "Silence"
        confidence   = 0.0

    # Danger score
    danger_score, danger_level = _calculate_danger_score(
        system_label, confidence, audio_features
    )

    logger.info(
        f"  [{raw_label}] → [{system_label}] "
        f"(conf={confidence:.2f}, danger={danger_score:.0%} [{danger_level}])"
    )

    return ClassificationResult(
        label=system_label,
        raw_label=raw_label,
        confidence=confidence,
        danger_score=danger_score,
        danger_level=danger_level,
        audio_features=audio_features,
        top3_predictions=top3[:3],
    )


def process_audio_classification(audio_buffer: bytes) -> str:
    """Backward-compatible: trả về nhãn dạng str."""
    return classify_audio_full(audio_buffer).label
