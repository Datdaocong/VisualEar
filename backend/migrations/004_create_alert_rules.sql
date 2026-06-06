-- ============================================================
-- 004: Bảng alert_rules — Config alert → Telegram
-- ============================================================
-- Quy tắc: khi event_type match + confidence >= min_confidence
-- → gửi thông báo lên nhóm Telegram sản phẩm
-- ============================================================

CREATE TABLE IF NOT EXISTS alert_rules (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                VARCHAR(200) NOT NULL,
    event_type          VARCHAR(50)  NOT NULL,             -- Loại event trigger
    min_confidence      FLOAT        DEFAULT 0.8,          -- Ngưỡng confidence tối thiểu
    severity            VARCHAR(20)  NOT NULL               -- critical, warning, info
                        CHECK (severity IN ('critical','warning','info')),
    telegram_chat_id    BIGINT       NOT NULL,             -- Chat ID nhóm sản phẩm
    cooldown_seconds    INT          DEFAULT 300,           -- Tránh spam: 5 phút giữa 2 alert cùng loại
    is_active           BOOLEAN      DEFAULT true,
    last_triggered_at   TIMESTAMPTZ,
    created_at          TIMESTAMPTZ  DEFAULT NOW()
);

-- ── Alert rules demo ────────────────────────────
-- ⚠️ telegram_chat_id = 0 → cần cập nhật bằng chat ID thật của nhóm sản phẩm
INSERT INTO alert_rules (name, event_type, min_confidence, severity, telegram_chat_id)
VALUES
    ('Phát hiện kính vỡ',    'glass_break', 0.80, 'critical', 0),
    ('Phát hiện chuông báo', 'alarm',       0.75, 'critical', 0),
    ('Phát hiện tiếng chó',  'dog_bark',    0.85, 'warning',  0),
    ('Phát hiện giọng nói',  'speech',      0.90, 'info',     0)
ON CONFLICT DO NOTHING;
