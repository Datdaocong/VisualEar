-- ============================================================
-- 002: Bảng audio_events — AI results + Labeled training data
-- ============================================================
-- Phục vụ 2 mục đích:
--   1. Realtime frontend: hiển thị events, alerts
--   2. Training data: lưu dữ liệu có nhãn để retrain model
-- ============================================================

CREATE TABLE IF NOT EXISTS audio_events (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id           UUID REFERENCES devices(id) ON DELETE SET NULL,

    -- ── AI Results ──────────────────────────────
    event_type          VARCHAR(50)  NOT NULL,            -- glass_break, speech, alarm, dog_bark...
    confidence          FLOAT,                            -- 0.0 → 1.0
    stt_text            TEXT,                              -- Kết quả Speech-to-Text từ Whisper
    audio_file_path     VARCHAR(500),                     -- Path file audio gốc

    -- ── Labeled Data (cho Training) ─────────────
    label               VARCHAR(100),                     -- Nhãn đã verify bởi người dùng
    label_verified      BOOLEAN      DEFAULT false,       -- Đã verify chưa
    label_verified_by   VARCHAR(100),                     -- Ai đã verify
    label_verified_at   TIMESTAMPTZ,                      -- Verify lúc nào

    -- ── Alert + Command Tracking ────────────────
    severity            VARCHAR(20)  DEFAULT 'info'       -- critical, warning, info
                        CHECK (severity IN ('critical','warning','info')),
    telegram_sent       BOOLEAN      DEFAULT false,
    telegram_sent_at    TIMESTAMPTZ,
    command_sent        JSONB,                             -- Lệnh đã gửi cho IoT: {"action":"alarm_on"}

    -- ── Metadata ────────────────────────────────
    metadata            JSONB        DEFAULT '{}',
    created_at          TIMESTAMPTZ  DEFAULT NOW()
);

-- Indexes cho realtime frontend queries
CREATE INDEX IF NOT EXISTS idx_audio_events_device
    ON audio_events(device_id);
CREATE INDEX IF NOT EXISTS idx_audio_events_type
    ON audio_events(event_type);
CREATE INDEX IF NOT EXISTS idx_audio_events_severity
    ON audio_events(severity) WHERE severity IN ('critical','warning');
CREATE INDEX IF NOT EXISTS idx_audio_events_time
    ON audio_events(created_at DESC);

-- Index cho training data workflow: query nhanh events chưa gán nhãn
CREATE INDEX IF NOT EXISTS idx_audio_events_unlabeled
    ON audio_events(label_verified, created_at DESC) WHERE label_verified = false;

-- Index cho export labeled data
CREATE INDEX IF NOT EXISTS idx_audio_events_labeled
    ON audio_events(label_verified, event_type) WHERE label_verified = true;
