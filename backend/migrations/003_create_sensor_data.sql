-- ============================================================
-- 003: Bảng sensor_data — Time-series cho realtime dashboard
-- ============================================================
-- Lưu dữ liệu sensor (temperature, humidity, db_level...)
-- Phục vụ realtime charts trên frontend
-- ============================================================

CREATE TABLE IF NOT EXISTS sensor_data (
    id              BIGSERIAL    PRIMARY KEY,
    device_id       UUID         REFERENCES devices(id) ON DELETE SET NULL,
    metric          VARCHAR(50)  NOT NULL,                -- temperature, humidity, db_level, battery
    value           DOUBLE PRECISION NOT NULL,
    unit            VARCHAR(20),                          -- °C, %, dB, V
    recorded_at     TIMESTAMPTZ  DEFAULT NOW()
);

-- Query: lấy data theo device + thời gian (realtime chart)
CREATE INDEX IF NOT EXISTS idx_sensor_device_time
    ON sensor_data(device_id, recorded_at DESC);

-- Query: lấy data theo metric (so sánh giữa devices)
CREATE INDEX IF NOT EXISTS idx_sensor_metric_time
    ON sensor_data(metric, recorded_at DESC);
