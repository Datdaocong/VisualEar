const fastify = require('fastify')({ logger: true });
const cors = require('@fastify/cors');
const multipart = require('@fastify/multipart');
const fastifyStatic = require('@fastify/static');
const path = require('path');
const fs = require('fs');

// Tải cấu hình môi trường từ thư mục gốc của dự án
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const pool = require('./config/database');
const mqttService = require('./services/mqtt.service');
const apiRoutes = require('./routes/api');

async function start() {
  try {
    // 1. Cấu hình CORS để chuẩn bị cho dashboard gọi API
    await fastify.register(cors, {
      origin: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    });

    // 2. Đăng ký Multipart plugin để nhận file upload
    await fastify.register(multipart, {
      limits: {
        fileSize: 10 * 1024 * 1024, // Giới hạn 10MB
      }
    });

    // 3. Tự động tạo thư mục uploads nếu chưa tồn tại
    const uploadsDir = path.resolve(__dirname, '../uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    // 4. Đăng ký Static plugin để phục vụ các file âm thanh qua đường dẫn tĩnh /uploads/
    await fastify.register(fastifyStatic, {
      root: uploadsDir,
      prefix: '/uploads/', // URL truy cập: http://localhost:3000/uploads/file.wav
    });

    // 5. Đăng ký REST API routes
    await fastify.register(apiRoutes, { prefix: '/api' });

    // 6. Kết nối đến MQTT Broker (EMQX Cloud)
    mqttService.connect();

    // 7. Bắt đầu lắng nghe các kết nối HTTP
    const port = process.env.PORT || 3000;
    const address = await fastify.listen({ port: parseInt(port, 10), host: '0.0.0.0' });
    console.log(`🚀 Fastify Server đang chạy tại: ${address}`);


  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

// Xử lý tắt ứng dụng an toàn (Graceful Shutdown)
const gracefulShutdown = async () => {
  console.log('\n🔌 Đang tắt hệ thống an toàn...');
  
  try {
    await pool.end();
    console.log('🐘 Đã ngắt kết nối PostgreSQL Pool.');
  } catch (err) {
    console.error('❌ Lỗi khi đóng PostgreSQL Pool:', err.message);
  }

  process.exit(0);
};

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);

start();
