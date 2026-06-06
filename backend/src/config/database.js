const { Pool } = require('pg');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const connectionString = process.env.DATABASE_URL;

const pool = new Pool(connectionString ? {
  connectionString,
  ssl: connectionString.includes('supabase.co') || connectionString.includes('neon.tech') || connectionString.includes('aws') || connectionString.includes('elephantsql') ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
} : {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME || 'broker_db',
  user: process.env.DB_USER || 'broker',
  password: process.env.DB_PASSWORD || 'broker_pass_2026',
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

// Kiểm thử kết nối ban đầu
pool.query('SELECT NOW()', (err, res) => {
  if (err) {
    console.error('❌ Lỗi kết nối PostgreSQL:', err.message);
  } else {
    console.log('🐘 Kết nối PostgreSQL thành công!');
  }
});

module.exports = pool;
