const mqtt = require('mqtt');
const pool = require('../config/database');
const telegramService = require('./telegram.service');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const mqttUrl = process.env.MQTT_URL;
const options = {
  username: process.env.MQTT_USERNAME,
  password: process.env.MQTT_PASSWORD,
  clientId: process.env.MQTT_CLIENT_ID || 'backend_main',
  rejectUnauthorized: false, // Bỏ qua xác thực chứng chỉ CA
};

let client = null;

function connect() {
  if (!mqttUrl) {
    console.error('❌ MQTT_URL chưa được cấu hình!');
    return;
  }

  console.log(`📶 Đang kết nối tới MQTT Broker tại: ${mqttUrl}...`);
  client = mqtt.connect(mqttUrl, options);

  client.on('connect', () => {
    console.log('📶 Kết nối MQTT Broker thành công!');
    
    // Đăng ký nhận tin nhắn từ các topic hệ thống
    client.subscribe([
      'device/status/+',
      'sensor/data/+',
      'audio/raw/+',
      'ai/stt/result/+',
      'ai/classify/result/+',
      'alert/+/+',
    ], (err) => {
      if (err) {
        console.error('❌ Lỗi đăng ký nhận tin (subscribe):', err.message);
      } else {
        console.log('📝 Đã subscribe thành công các topics hệ thống.');
      }
    });
  });

  client.on('message', async (topic, message) => {
    try {
      const payload = JSON.parse(message.toString());
      console.log(`📥 Nhận tin nhắn từ topic [${topic}]:`, payload);
      
      const topicParts = topic.split('/');
      const category = topicParts[0];
      const subCategory = topicParts[1];
      const deviceCode = topicParts[2];
      
      if (category === 'device' && subCategory === 'status') {
        await handleDeviceStatus(deviceCode, payload);
      } else if (category === 'sensor' && subCategory === 'data') {
        await handleSensorData(deviceCode, payload);
      } else if (category === 'audio' && subCategory === 'raw') {
        await handleAudioRaw(deviceCode, payload);
      } else if (category === 'ai' && subCategory === 'stt' && topicParts[2] === 'result') {
        const devCode = topicParts[3];
        await handleSTTResult(devCode, payload);
      } else if (category === 'ai' && subCategory === 'classify' && topicParts[2] === 'result') {
        const devCode = topicParts[3];
        await handleClassifyResult(devCode, payload);
      } else if (category === 'alert') {
        const severity = topicParts[1];
        const devCode = topicParts[2];
        await handleAlert(devCode, severity, payload);
      }
    } catch (err) {
      console.error('❌ Lỗi xử lý MQTT message:', err.message);
    }
  });

  client.on('error', (err) => {
    console.error('❌ Lỗi kết nối MQTT Client:', err.message);
  });

  client.on('close', () => {
    console.log('📶 Kết nối tới MQTT Broker đã bị đóng.');
  });
}

// ──────────────────────────────────────────────
// CÁC HÀM XỬ LÝ (HANDLERS)
// ──────────────────────────────────────────────

async function handleDeviceStatus(deviceCode, payload) {
  const status = payload.status || 'offline';
  try {
    const res = await pool.query(
      `UPDATE devices SET status = $1, last_seen = NOW() WHERE device_code = $2 RETURNING *`,
      [status, deviceCode]
    );
    if (res.rowCount === 0) {
      console.warn(`⚠️ Không tìm thấy thiết bị trong DB với code: ${deviceCode}`);
    } else {
      console.log(`✅ Đã cập nhật trạng thái thiết bị [${deviceCode}] thành: ${status}`);
    }
  } catch (err) {
    console.error('❌ Lỗi handleDeviceStatus:', err.message);
  }
}

async function handleSensorData(deviceCode, payload) {
  const { metric, value, unit } = payload;
  try {
    const res = await pool.query(
      `INSERT INTO sensor_data (device_id, metric, value, unit)
       SELECT id, $1, $2, $3 FROM devices WHERE device_code = $4 RETURNING *`,
      [metric, value, unit, deviceCode]
    );
    if (res.rowCount === 0) {
      console.warn(`⚠️ Không thể lưu dữ liệu: Không tìm thấy thiết bị [${deviceCode}]`);
    } else {
      console.log(`✅ Đã lưu dữ liệu cảm biến cho [${deviceCode}]: ${metric} = ${value} ${unit || ''}`);
    }
  } catch (err) {
    console.error('❌ Lỗi handleSensorData:', err.message);
  }
}

async function handleAudioRaw(deviceCode, payload) {
  const { audio_file_path } = payload;
  try {
    const res = await pool.query(
      `INSERT INTO audio_events (device_id, event_type, audio_file_path)
       SELECT id, 'raw', $1 FROM devices WHERE device_code = $2 RETURNING id`,
      [audio_file_path, deviceCode]
    );
    if (res.rowCount === 0) {
      console.warn(`⚠️ Không thể lưu audio event: Không tìm thấy thiết bị [${deviceCode}]`);
    } else {
      const eventId = res.rows[0].id;
      console.log(`✅ Đã khởi tạo sự kiện âm thanh cho [${deviceCode}]. ID = ${eventId}`);
      
      // Gửi yêu cầu phân tích tới AI Worker kèm theo event_id chính xác từ Database
      publish('ai/classify/request', {
        event_id: eventId,
        audio_file_path: audio_file_path,
        device_code: deviceCode
      });
    }
  } catch (err) {
    console.error('❌ Lỗi handleAudioRaw:', err.message);
  }
}

async function handleSTTResult(deviceCode, payload) {
  const { event_id, stt_text } = payload;
  try {
    let query = '';
    let params = [];

    if (event_id) {
      query = `UPDATE audio_events SET stt_text = $1 WHERE id = $2 RETURNING *`;
      params = [stt_text, event_id];
    } else {
      // Tự động tìm sự kiện thô 'raw' mới nhất của thiết bị để cập nhật
      query = `
        UPDATE audio_events 
        SET stt_text = $1 
        WHERE id = (
          SELECT ae.id FROM audio_events ae
          JOIN devices d ON ae.device_id = d.id
          WHERE d.device_code = $2 AND ae.event_type = 'raw'
          ORDER BY ae.created_at DESC LIMIT 1
        ) RETURNING *`;
      params = [stt_text, deviceCode];
    }

    const res = await pool.query(query, params);
    if (res.rowCount === 0) {
      console.warn(`⚠️ Không tìm thấy sự kiện phù hợp để cập nhật kết quả STT cho thiết bị: ${deviceCode}`);
    } else {
      console.log(`✅ Đã cập nhật STT dịch âm thanh cho [${deviceCode}]: "${stt_text}"`);
    }
  } catch (err) {
    console.error('❌ Lỗi handleSTTResult:', err.message);
  }
}

async function handleClassifyResult(deviceCode, payload) {
  const { event_id, event_type, confidence } = payload;
  try {
    let query = '';
    let params = [];

    if (event_id) {
      query = `UPDATE audio_events SET event_type = $1, confidence = $2 WHERE id = $3 RETURNING *`;
      params = [event_type, confidence, event_id];
    } else {
      // Cập nhật sự kiện mới nhất
      query = `
        UPDATE audio_events 
        SET event_type = $1, confidence = $2 
        WHERE id = (
          SELECT ae.id FROM audio_events ae
          JOIN devices d ON ae.device_id = d.id
          WHERE d.device_code = $3
          ORDER BY ae.created_at DESC LIMIT 1
        ) RETURNING *`;
      params = [event_type, confidence, deviceCode];
    }

    const res = await pool.query(query, params);
    if (res.rowCount === 0) {
      console.warn(`⚠️ Không tìm thấy sự kiện phù hợp để cập nhật kết quả phân loại cho: ${deviceCode}`);
      return;
    }

    const event = res.rows[0];
    console.log(`✅ Đã cập nhật phân loại sự kiện cho [${deviceCode}]: ${event_type} (${(confidence*100).toFixed(1)}%)`);

    // Lấy thông tin thiết bị
    const devRes = await pool.query(`SELECT * FROM devices WHERE id = $1`, [event.device_id]);
    const device = devRes.rows[0];

    // Chạy bộ lọc Alert Rules kiểm tra
    await checkAlertRules(event, device);

  } catch (err) {
    console.error('❌ Lỗi handleClassifyResult:', err.message);
  }
}

async function checkAlertRules(event, device) {
  if (!device) {
    console.warn(`⚠️ Thiết bị không tồn tại cho sự kiện ID: ${event.id}. Bỏ qua kiểm tra Alert Rules.`);
    return;
  }
  try {
    // Tìm các alert rules hoạt động khớp với sự kiện này
    const ruleRes = await pool.query(
      `SELECT * FROM alert_rules 
       WHERE event_type = $1 AND is_active = true AND $2 >= min_confidence`,
      [event.event_type, event.confidence]
    );

    if (ruleRes.rowCount === 0) {
      return; // Không khớp rule nào
    }

    const rule = ruleRes.rows[0];
    const now = new Date();
    
    // Kiểm tra thời gian Cooldown
    if (rule.last_triggered_at) {
      const diffSeconds = Math.floor((now - new Date(rule.last_triggered_at)) / 1000);
      if (diffSeconds < rule.cooldown_seconds) {
        console.log(`⏳ Bỏ qua gửi cảnh báo [${rule.name}] do trong thời gian giãn cách (${diffSeconds}/${rule.cooldown_seconds}s)`);
        return;
      }
    }

    console.log(`🚨 Kích hoạt quy tắc cảnh báo: [${rule.name}]!`);

    // Gửi Telegram alert
    const tempEvent = { ...event, severity: rule.severity };
    const teleSent = await telegramService.sendAlert(tempEvent, device);

    // Thiết lập cấu hình LED và cảm biến rung dựa trên mức độ nghiêm trọng (severity)
    let ledColor = '#0000ff'; // Mặc định xanh dương cho thông tin
    let ledMode = 'solid';    // Sáng liên tục
    let vibrationMode = 'off'; // Tắt rung
    
    if (rule.severity === 'critical') {
      ledColor = '#ff0000';   // Màu đỏ cảnh báo khẩn cấp
      ledMode = 'blink_fast';  // Nháy nhanh
      vibrationMode = 'strong';// Rung mạnh liên tục
    } else if (rule.severity === 'warning') {
      ledColor = '#ff7f00';   // Màu cam/hổ phách
      ledMode = 'blink_slow';  // Nháy chậm
      vibrationMode = 'medium';// Rung vừa/ngắt quãng
    } else if (rule.severity === 'info') {
      ledColor = '#0000ff';   // Màu xanh dương
      ledMode = 'solid';
      vibrationMode = 'weak';  // Rung nhẹ báo hiệu
    }

    const commandPayload = {
      action: 'alarm_on',
      reason: rule.name,
      severity: rule.severity,
      led: {
        color: ledColor,
        mode: ledMode
      },
      vibration: {
        mode: vibrationMode
      },
      duration_seconds: 15 // Tự động tắt cảnh báo sau 15 giây nếu không nhận được lệnh mới
    };
    let commandSent = false;
    
    if (client && client.connected) {
      client.publish(`cmd/${device.device_code}`, JSON.stringify(commandPayload));
      console.log(`🔌 Đã gửi lệnh điều khiển IoT [cmd/${device.device_code}]:`, JSON.stringify(commandPayload, null, 2));
      commandSent = true;
    }

    // Ghi nhận trạng thái gửi Alert & Command vào sự kiện âm thanh
    await pool.query(
      `UPDATE audio_events 
       SET severity = $1, telegram_sent = $2, telegram_sent_at = NOW(), command_sent = $3 
       WHERE id = $4`,
      [rule.severity, teleSent, commandSent ? JSON.stringify(commandPayload) : null, event.id]
    );

    // Cập nhật lại thời điểm kích hoạt của Rule
    await pool.query(
      `UPDATE alert_rules SET last_triggered_at = NOW() WHERE id = $1`,
      [rule.id]
    );

  } catch (err) {
    console.error('❌ Lỗi kiểm tra quy tắc alert rules:', err.message);
  }
}

async function handleAlert(deviceCode, severity, payload) {
  console.log(`📢 Nhận tin nhắn từ AI Event Processor [alert/${severity}/${deviceCode}]:`, payload);
}

function publish(topic, payload) {
  if (client && client.connected) {
    client.publish(topic, JSON.stringify(payload));
  } else {
    console.warn('⚠️ MQTT Client chưa kết nối, không thể publish.');
  }
}

module.exports = {
  connect,
  publish,
};
