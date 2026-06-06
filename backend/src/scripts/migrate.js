const pool = require('../config/database');
const fs = require('fs');
const path = require('path');

async function runMigrations() {
  console.log('🔄 Bắt đầu chạy các tệp tin Migration SQL...');
  const migrationsDir = path.resolve(__dirname, '../../migrations');
  
  try {
    const files = fs.readdirSync(migrationsDir)
      .filter(file => file.endsWith('.sql'))
      .sort(); // Đảm bảo chạy đúng thứ tự: 001, 002, 003...
    
    for (const file of files) {
      console.log(`⏳ Đang chạy: ${file}`);
      const filePath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(filePath, 'utf8');
      
      await pool.query(sql);
      console.log(`✅ Hoàn thành: ${file}`);
    }
    
    console.log('🎉 Tất cả các tệp tin Migration đã được thực thi thành công trên database!');
  } catch (err) {
    console.error('❌ Lỗi khi chạy Migration:', err.message);
  } finally {
    try {
      await pool.end();
      console.log('🔌 Đã ngắt kết nối PostgreSQL Pool.');
    } catch (e) {
      // Bỏ qua lỗi đóng kết nối
    }
  }
}

runMigrations();
