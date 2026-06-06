const TelegramBot = require('node-telegram-bot-api');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const token = process.env.TELEGRAM_BOT_TOKEN;
const defaultChatId = process.env.TELEGRAM_GROUP_CHAT_ID;

let bot = null;

if (token && token !== 'your_bot_token_here') {
  try {
    // Chỉ chạy ở chế độ gửi tin (không polling nhận tin để tiết kiệm tài nguyên)
    bot = new TelegramBot(token, { polling: false });
    console.log('🤖 Telegram Bot "rooid" đã được khởi tạo!');
  } catch (err) {
    console.error('❌ Lỗi khởi tạo Telegram Bot:', err.message);
  }
} else {
  console.warn('⚠️ TELEGRAM_BOT_TOKEN chưa được cấu hình đúng trong file .env');
}

/**
 * Gửi tin nhắn text thông thường bằng Markdown
 */
async function sendMessage(text, chatId = defaultChatId) {
  if (!bot) {
    console.warn('⚠️ Bot chưa được khởi tạo, không thể gửi tin nhắn.');
    return false;
  }
  try {
    let formattedChatId = chatId;
    // Chuyển sang số nếu là chuỗi số thuần túy
    if (typeof chatId === 'string' && /^-?\d+$/.test(chatId)) {
      formattedChatId = parseInt(chatId, 10);
    }

    await bot.sendMessage(formattedChatId, text, { parse_mode: 'Markdown' });
    return true;
  } catch (err) {
    console.error('❌ Lỗi gửi tin nhắn Telegram:', err.message);
    
    // Hỗ trợ sửa lỗi phổ biến: Quên dấu trừ (-) đối với Group ID
    if (err.message.includes('chat not found') && !chatId.toString().startsWith('-')) {
      console.error(`💡 Mẹo: ID nhóm Telegram thường là số âm. Hãy thử thêm dấu trừ (ví dụ: -${chatId} hoặc -100${chatId}) vào biến TELEGRAM_GROUP_CHAT_ID trong file .env!`);
    }
    return false;
  }
}

/**
 * Định dạng và gửi tin nhắn cảnh báo
 * @param {Object} event - Thông tin sự kiện âm thanh
 * @param {Object} device - Thông tin thiết bị phát hiện
 */
async function sendAlert(event, device) {
  const deviceName = device ? device.name : 'Không rõ thiết bị';
  const deviceCode = device ? device.device_code : 'N/A';
  const severity = event.severity || 'info';
  const confidencePercent = event.confidence ? (event.confidence * 100).toFixed(1) : 'N/A';
  const timeStr = event.created_at ? new Date(event.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : new Date().toLocaleString('vi-VN');
  
  let emoji = '🔵';
  let severityText = 'THÔNG TIN CHUNG';
  if (severity === 'critical') {
    emoji = '🔴';
    severityText = 'CẢNH BÁO KHẨN CẤP';
  } else if (severity === 'warning') {
    emoji = '🟡';
    severityText = 'CẢNH BÁO';
  }

  const cleanText = event.stt_text ? event.stt_text.trim() : '';

  const message = `${emoji} *${severityText} — ${event.event_type.toUpperCase()}*
📍 *Thiết bị:* ${deviceName} (${deviceCode})
🕐 *Thời gian:* ${timeStr}
📊 *Độ tin cậy:* ${confidencePercent}%
🗣️ *Dịch âm thanh (STT):* ${cleanText ? `_${cleanText}_` : '_Không có giọng nói/Không dịch được_'}
⚡ *Hành động:* Hệ thống đã ghi nhận${event.command_sent ? ` và gửi lệnh điều khiển IoT.` : `.`}`;

  return await sendMessage(message);
}

module.exports = {
  sendMessage,
  sendAlert,
};
