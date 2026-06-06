const pool = require('../config/database');
const telegramService = require('../services/telegram.service');
const mqttService = require('../services/mqtt.service');
const supabaseService = require('../services/supabase.service');
const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');

module.exports = async function (fastify, opts) {
  // 1. Health check
  fastify.get('/health', async (request, reply) => {
    try {
      const res = await pool.query('SELECT NOW()');
      return { status: 'OK', database: 'connected', time: res.rows[0].now };
    } catch (err) {
      reply.status(500);
      return { status: 'ERROR', database: 'disconnected', error: err.message };
    }
  });

  // 1b. POST /upload - Thiết bị IoT upload file âm thanh
  fastify.post('/upload', async (request, reply) => {
    try {
      const data = await request.file();
      if (!data) {
        reply.status(400);
        return { error: 'Không tìm thấy tệp âm thanh tải lên' };
      }

      const deviceCode = data.fields.device_code ? data.fields.device_code.value : 'unknown_device';
      const ext = path.extname(data.filename) || '.wav';
      const filename = `${deviceCode}_${Date.now()}${ext}`;

      // Đọc tệp thành Buffer để upload hoặc ghi đĩa
      const fileBuffer = await data.toBuffer();

      let audioUrl;
      let relativePath;

      // Cố gắng upload lên Cloud Storage của Supabase trước
      const cloudUrl = await supabaseService.uploadAudio(fileBuffer, filename, data.mimetype);

      if (cloudUrl) {
        audioUrl = cloudUrl;
        relativePath = cloudUrl;
      } else {
        // Fallback: lưu cục bộ nếu chưa cấu hình Supabase
        const targetPath = path.resolve(__dirname, '../../uploads', filename);
        await fs.promises.writeFile(targetPath, fileBuffer);

        relativePath = `/uploads/${filename}`;
        const host = request.headers.host || 'localhost:3000';
        const protocol = request.headers['x-forwarded-proto'] || 'http';
        audioUrl = `${protocol}://${host}${relativePath}`;
      }

      // Lấy hoặc tự động tạo thiết bị trong DB
      let devRes = await pool.query('SELECT id FROM devices WHERE device_code = $1', [deviceCode]);
      let deviceId;
      if (devRes.rowCount === 0) {
        const insertDev = await pool.query(
          `INSERT INTO devices (name, device_code, status) 
           VALUES ($1, $2, 'online') RETURNING id`,
          [`Thiết bị ${deviceCode}`, deviceCode]
        );
        deviceId = insertDev.rows[0].id;
      } else {
        deviceId = devRes.rows[0].id;
      }

      // Lưu event raw vào DB
      const eventRes = await pool.query(
        `INSERT INTO audio_events (device_id, event_type, audio_file_path)
         VALUES ($1, 'raw', $2) RETURNING id`,
        [deviceId, relativePath]
      );
      const eventId = eventRes.rows[0].id;

      // Gửi MQTT request phân tích tới AI Worker
      mqttService.publish('ai/classify/request', {
        event_id: eventId,
        audio_url: audioUrl,
        device_code: deviceCode
      });

      console.log(`📥 [API Upload] Thiết bị [${deviceCode}] đã tải lên thành công. Event ID: ${eventId}, URL: ${audioUrl}`);

      reply.status(201);
      return {
        success: true,
        event_id: eventId,
        audio_url: audioUrl
      };
    } catch (err) {
      reply.status(500);
      return { error: `Lỗi xử lý tải lên: ${err.message}` };
    }
  });


  // 2. GET /devices - Danh sách thiết bị
  fastify.get('/devices', async (request, reply) => {
    try {
      const res = await pool.query('SELECT * FROM devices ORDER BY name ASC');
      return res.rows;
    } catch (err) {
      reply.status(500);
      return { error: err.message };
    }
  });

  // 3. GET /devices/:id - Chi tiết thiết bị
  fastify.get('/devices/:id', async (request, reply) => {
    const { id } = request.params;
    try {
      const res = await pool.query('SELECT * FROM devices WHERE id = $1', [id]);
      if (res.rowCount === 0) {
        reply.status(404);
        return { error: 'Không tìm thấy thiết bị' };
      }
      return res.rows[0];
    } catch (err) {
      reply.status(500);
      return { error: err.message };
    }
  });

  // 4. GET /events - Danh sách audio events
  fastify.get('/events', async (request, reply) => {
    const { severity, event_type, start_date, end_date, limit = 50, offset = 0 } = request.query;
    try {
      let query = `
        SELECT ae.*, d.name as device_name, d.device_code 
        FROM audio_events ae
        LEFT JOIN devices d ON ae.device_id = d.id
        WHERE 1=1
      `;
      const params = [];
      let paramCount = 1;

      if (severity) {
        query += ` AND ae.severity = $${paramCount}`;
        params.push(severity);
        paramCount++;
      }
      if (event_type) {
        query += ` AND ae.event_type = $${paramCount}`;
        params.push(event_type);
        paramCount++;
      }
      if (start_date) {
        query += ` AND ae.created_at >= $${paramCount}`;
        params.push(new Date(start_date));
        paramCount++;
      }
      if (end_date) {
        query += ` AND ae.created_at <= $${paramCount}`;
        params.push(new Date(end_date));
        paramCount++;
      }

      query += ` ORDER BY ae.created_at DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
      params.push(parseInt(limit, 10), parseInt(offset, 10));

      const res = await pool.query(query, params);
      return res.rows;
    } catch (err) {
      reply.status(500);
      return { error: err.message };
    }
  });

  // 5. GET /events/unlabeled - Danh sách sự kiện chưa gán nhãn
  fastify.get('/events/unlabeled', async (request, reply) => {
    const { limit = 50 } = request.query;
    try {
      const res = await pool.query(
        `SELECT ae.*, d.name as device_name, d.device_code 
         FROM audio_events ae
         LEFT JOIN devices d ON ae.device_id = d.id
         WHERE ae.label_verified = false AND ae.event_type != 'raw'
         ORDER BY ae.created_at DESC LIMIT $1`,
        [parseInt(limit, 10)]
      );
      return res.rows;
    } catch (err) {
      reply.status(500);
      return { error: err.message };
    }
  });

  // 6. PATCH /events/:id/label - Gán nhãn sự kiện (để huấn luyện lại AI model)
  fastify.patch('/events/:id/label', async (request, reply) => {
    const { id } = request.params;
    const { label, verified_by = 'admin_dashboard' } = request.body || {};

    if (!label) {
      reply.status(400);
      return { error: 'Trường label là bắt buộc' };
    }

    try {
      const res = await pool.query(
        `UPDATE audio_events 
         SET label = $1, label_verified = true, label_verified_by = $2, label_verified_at = NOW() 
         WHERE id = $3 RETURNING *`,
        [label, verified_by, id]
      );
      
      if (res.rowCount === 0) {
        reply.status(404);
        return { error: 'Không tìm thấy sự kiện âm thanh' };
      }
      return { message: 'Đã gán nhãn sự kiện thành công', event: res.rows[0] };
    } catch (err) {
      reply.status(500);
      return { error: err.message };
    }
  });

  // 7. GET /events/export - Xuất dữ liệu đã gán nhãn
  fastify.get('/events/export', async (request, reply) => {
    try {
      const res = await pool.query(
        `SELECT ae.id, ae.audio_file_path, ae.label, ae.event_type as ai_predicted, ae.confidence 
         FROM audio_events ae
         WHERE ae.label_verified = true AND ae.label IS NOT NULL`
      );
      return {
        total_records: res.rowCount,
        exported_at: new Date(),
        data: res.rows
      };
    } catch (err) {
      reply.status(500);
      return { error: err.message };
    }
  });

  // 8. GET /sensor-data - Truy vấn dữ liệu cảm biến
  fastify.get('/sensor-data', async (request, reply) => {
    const { device_id, metric, limit = 100 } = request.query;
    try {
      let query = `
        SELECT sd.*, d.name as device_name, d.device_code
        FROM sensor_data sd
        LEFT JOIN devices d ON sd.device_id = d.id
        WHERE 1=1
      `;
      const params = [];
      let paramCount = 1;

      if (device_id) {
        query += ` AND sd.device_id = $${paramCount}`;
        params.push(device_id);
        paramCount++;
      }
      if (metric) {
        query += ` AND sd.metric = $${paramCount}`;
        params.push(metric);
        paramCount++;
      }

      query += ` ORDER BY sd.recorded_at DESC LIMIT $${paramCount}`;
      params.push(parseInt(limit, 10));

      const res = await pool.query(query, params);
      return res.rows;
    } catch (err) {
      reply.status(500);
      return { error: err.message };
    }
  });

  // 9. GET /sensor-data/latest - Dữ liệu cảm biến mới nhất
  fastify.get('/sensor-data/latest', async (request, reply) => {
    try {
      const res = await pool.query(`
        SELECT DISTINCT ON (device_id, metric) 
          sd.id, sd.device_id, sd.metric, sd.value, sd.unit, sd.recorded_at,
          d.name as device_name, d.device_code
        FROM sensor_data sd
        LEFT JOIN devices d ON sd.device_id = d.id
        ORDER BY device_id, metric, recorded_at DESC
      `);
      return res.rows;
    } catch (err) {
      reply.status(500);
      return { error: err.message };
    }
  });

  // 10. POST /telegram/test - Test gửi Telegram alert lên group
  fastify.post('/telegram/test', async (request, reply) => {
    try {
      const testEvent = {
        event_type: 'test_alert',
        confidence: 0.985,
        stt_text: 'Xin chào, đây là tin nhắn kiểm thử chức năng cảnh báo của VisualEar từ Backend!',
        severity: 'critical',
        created_at: new Date()
      };
      const testDevice = {
        name: 'Hệ thống Trung tâm',
        device_code: 'server-main'
      };

      const sent = await telegramService.sendAlert(testEvent, testDevice);
      if (sent) {
        return { success: true, message: 'Đã gửi tin nhắn test lên Telegram.' };
      } else {
        reply.status(500);
        return { success: false, message: 'Gửi tin nhắn test thất bại. Hãy kiểm tra console log để sửa cấu hình Chat ID.' };
      }
    } catch (err) {
      reply.status(500);
      return { error: err.message };
    }
  });

  // 11. GET /alerts/rules - Xem luật cảnh báo
  fastify.get('/alerts/rules', async (request, reply) => {
    try {
      const res = await pool.query('SELECT * FROM alert_rules ORDER BY created_at DESC');
      return res.rows;
    } catch (err) {
      reply.status(500);
      return { error: err.message };
    }
  });

  // 12. POST /alerts/rules - Tạo mới luật cảnh báo
  fastify.post('/alerts/rules', async (request, reply) => {
    const { name, event_type, min_confidence = 0.8, severity = 'warning', telegram_chat_id = 0 } = request.body || {};
    if (!name || !event_type) {
      reply.status(400);
      return { error: 'Trường name và event_type là bắt buộc' };
    }

    try {
      const res = await pool.query(
        `INSERT INTO alert_rules (name, event_type, min_confidence, severity, telegram_chat_id)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [name, event_type, parseFloat(min_confidence), severity, parseInt(telegram_chat_id, 10)]
      );
      return { message: 'Đã tạo alert rule mới thành công', rule: res.rows[0] };
    } catch (err) {
      reply.status(500);
      return { error: err.message };
    }
  });
};
