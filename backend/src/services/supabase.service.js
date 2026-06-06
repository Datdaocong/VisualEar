const { createClient } = require('@supabase/supabase-js');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

let supabase = null;

if (supabaseUrl && supabaseAnonKey && supabaseUrl !== 'your_supabase_url_here') {
  try {
    supabase = createClient(supabaseUrl, supabaseAnonKey);
    console.log('☁️ Supabase Client đã được khởi tạo thành công!');
  } catch (err) {
    console.error('❌ Lỗi khởi tạo Supabase Client:', err.message);
  }
} else {
  console.warn('⚠️ SUPABASE_URL hoặc SUPABASE_ANON_KEY chưa được cấu hình đúng trong file .env');
}

/**
 * Tải file lên Supabase Storage
 * @param {Buffer} fileBuffer - Buffer dữ liệu tệp tin
 * @param {string} fileName - Tên tệp tin duy nhất
 * @param {string} mimeType - Định dạng tệp tin (mặc định 'audio/wav')
 * @returns {Promise<string|null>} - Trả về Public URL nếu thành công, ngược lại null
 */
async function uploadAudio(fileBuffer, fileName, mimeType = 'audio/wav') {
  if (!supabase) {
    console.warn('⚠️ Supabase chưa được khởi tạo, bỏ qua upload lên cloud và sử dụng chế độ cục bộ.');
    return null;
  }

  try {
    const bucketName = 'audio-uploads';

    // Upload tệp tin lên Supabase Storage Bucket
    const { data, error } = await supabase.storage
      .from(bucketName)
      .upload(fileName, fileBuffer, {
        contentType: mimeType,
        upsert: true
      });

    if (error) {
      throw error;
    }

    // Lấy Public URL của tệp đã upload
    const { data: publicUrlData } = supabase.storage
      .from(bucketName)
      .getPublicUrl(fileName);

    if (publicUrlData && publicUrlData.publicUrl) {
      console.log(`☁️ [Supabase Storage] Đã tải tệp lên Cloud: ${publicUrlData.publicUrl}`);
      return publicUrlData.publicUrl;
    }
    return null;
  } catch (err) {
    console.error('❌ Lỗi khi tải tệp lên Supabase Storage:', err.message);
    console.error('💡 Đảm bảo bạn đã tạo bucket tên là "audio-uploads" và bật chế độ "Public" trên Supabase console!');
    return null;
  }
}

module.exports = {
  supabase,
  uploadAudio
};
