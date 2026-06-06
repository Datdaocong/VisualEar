-- ============================================================
-- 001: Bảng devices — Registry thiết bị IoT
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS devices (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_code     VARCHAR(50)  UNIQUE NOT NULL,       -- "esp32-01"
    name            VARCHAR(200) NOT NULL,               -- "Mic Phòng Khách"
    type            VARCHAR(50)  NOT NULL                 -- microphone, sensor, speaker, gateway
                    CHECK (type IN ('microphone','sensor','speaker','gateway')),
    location        VARCHAR(200),                        -- "Phòng khách tầng 1"
    mqtt_username   VARCHAR(100) UNIQUE NOT NULL,        -- MQTT auth username
    mqtt_password   VARCHAR(255) NOT NULL,               -- MQTT auth password
    status          VARCHAR(20)  DEFAULT 'offline'       -- online, offline, error
                    CHECK (status IN ('online','offline','error')),
    last_seen       TIMESTAMPTZ,
    config          JSONB        DEFAULT '{}',           -- Device-specific config JSON
    created_at      TIMESTAMPTZ  DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  DEFAULT NOW()
);

-- Index cho query theo status (dashboard realtime)
CREATE INDEX IF NOT EXISTS idx_devices_status ON devices(status);

-- ── Device demo ────────────────────────────────
INSERT INTO devices (device_code, name, type, location, mqtt_username, mqtt_password)
VALUES
    ('esp32-01', 'Mic Phòng Khách', 'microphone', 'Phòng khách tầng 1', 'device_esp32-01', 'dev_esp32_pass')
ON CONFLICT (device_code) DO NOTHING;
