// ساخت اثر رمزنگاری‌شده‌ی رمز تازه برای js/config.js
// اجرا:  node tools/make-hash.mjs      (رمز را می‌پرسد و جایی ذخیره نمی‌کند)
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';

const rl = createInterface({ input: process.stdin, output: process.stdout });
const password = (await rl.question('رمز تازه (دست‌کم ۸ نویسه): ')).trim();
rl.close();
if (password.length < 8) {
  console.error('رمز باید دست‌کم ۸ نویسه باشد.');
  process.exit(1);
}
const iterations = 200000;
const salt = randomBytes(16);
const hash = pbkdf2Sync(password, salt, iterations, 32, 'sha256');
console.log('\nاین سه خط را در بخش auth فایل js/config.js جایگزین کنید:\n');
console.log(`    salt: '${salt.toString('hex')}',`);
console.log(`    iterations: ${iterations},`);
console.log(`    hash: '${hash.toString('hex')}',`);
