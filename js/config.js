// تنظیمات برنامه — این فایل را می‌توانید ویرایش کنید.
window.APP_CONFIG = {
  appName: 'یوزی',
  student: { name: 'محمدحسین', grade: 'چهارم دبستان' },

  // ورود خانوادگی. رمز به‌صورت خام ذخیره نشده؛ فقط اثر رمزنگاری‌شده‌ی آن (PBKDF2-SHA256) اینجاست.
  // برای عوض کردن رمز، فایل راهنما (README.md) را ببینید.
  auth: {
    username: 'mohammadhosein',
    salt: '733f8aef2fa9bd14a57117a2ec239e1b',
    iterations: 200000,
    hash: '3630da4b3e0abde587e88c22964120d896d7d4c9c1a6d24bfb8a18042e64e27e',
  },

  // همگام‌سازی ابری (اختیاری): اگر می‌خواهید پیشرفت روی همه‌ی دستگاه‌ها دیده شود،
  // یک پروژه‌ی Supabase بسازید، فایل supabase/schema.sql را اجرا کنید و این دو مقدار را پر کنید.
  cloud: {
    supabaseUrl: '',
    supabaseAnonKey: '',
  },
};
