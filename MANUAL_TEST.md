# راهنمای تست دستی مرورگر و پورت preview

پورت‌ها ثابت‌اند:

| سرویس | آدرس | نقش |
|---|---|---|
| Backend | http://127.0.0.1:4000 | API |
| Swagger | http://127.0.0.1:4000/docs | مستندات زنده |
| Vite dev | http://localhost:5173 | توسعه با HMR |
| Vite preview | http://localhost:4173 | بیلد پروداکشن + همان پروکسی `/api` |
| Redis (اختیاری در dev) | `redis://127.0.0.1:6379` | nonce، rate-limit، صف |

در `vite` و `vite preview` مرورگر به `/api/...` می‌زند (same-origin). Vite پیشوند را برمی‌دارد و به `VITE_API_TARGET` (پیش‌فرض `http://127.0.0.1:4000`) فوروارد می‌کند. CORS برای این مسیر دخیل نیست؛ فقط وقتی مهم است که داشبورد مستقیم به پورت ۴۰۰۰ برود.

ورود SIWE دامنه را از `window.location.host` می‌گیرد. سرور همان دامنه را با `APP_DOMAIN` می‌سنجد. برای تست روی preview باید `APP_DOMAIN=localhost:4173` باشد؛ برای Vite dev همان `localhost:5173`.

---

## ۰. یک‌بار قبل از تست

از ریشهٔ ریپو:

```powershell
cd C:\Users\Mehdi\Downloads\artkingbit-main
npm run env:dev
```

اگر `backend/.env` از قبل نباشد، همین اسکریپت آن را برای بوت محلی می‌سازد (کلیدهای ساختگی Supabase). برای ورود واقعی و SIWE همان فایل را با کلیدهای پروژه عوض کنید.

یا دستی:

```powershell
Copy-Item backend\.env.example backend\.env -ErrorAction SilentlyContinue
```

`backend/.env` را با مقادیر واقعی Supabase پر کنید. `JWT_SECRET` حداقل ۳۲ کاراکتر باشد:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

برای تست preview این سه خط را در `backend/.env` بگذارید:

```
APP_DOMAIN=localhost:4173
CORS_ORIGINS=http://localhost:5173,http://localhost:4173
PORT=4000
```

`REDIS_URL` را می‌توانید تنظیم‌شده بگذارید. اگر Redis پاسخ ندهد، nonce و rate-limit خودکار به حافظه می‌روند و API بالا می‌ماند.

اگر `dashboard/.env` ندارید لازم نیست بسازید. پروکسی به‌طور پیش‌فرض به `http://127.0.0.1:4000` می‌رود.

### جایگذاری نهایی کلیدهای Supabase

`npm run env:dev` سه مقدار ساختگی می‌گذارد تا API بدون پروژهٔ واقعی بالا بیاید. ورود ایمیل، SIWE (بعد از امضا) و enqueue job بدون کلید واقعی fail می‌شوند.

در داشبورد پروژهٔ Supabase → Settings → API:

| متغیر در `backend/.env` | از داشبورد | نکته |
|---|---|---|
| `SUPABASE_URL` | Project URL | شبیه `https://xxxx.supabase.co` |
| `SUPABASE_ANON_KEY` | `anon` `public` | فقط برای `/auth/signup` و `/auth/login` |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role` | محرمانه؛ هرگز به داشبورد یا اکستنشن نرود |

سپس اسکیما را یک‌بار روی همان پروژه اجرا کنید: `backend/db/schema.sql` (SQL Editor یا `psql`). این جدول‌ها، RLS، تریگر `auth.users` → `public.users` و `ai_jobs` را می‌سازد.

بعد از ذخیره، ترمینال API را ببندید و دوباره `npm run dev:backend` بزنید تا `dotenv` مقادیر جدید را بخواند. داشبورد کلید Supabase نمی‌خواهد.

---

## ۱. بالا آوردن سرویس‌ها

سه ترمینال جدا، همه از ریشهٔ ریپو.

**ترمینال A — API**

```powershell
npm run dev:backend
```

باید ببینید: `ArtKingBit backend listening on port 4000`

**ترمینال B — بیلد + preview**

```powershell
npm run build:dashboard
npm run preview:dashboard
```

باید ببینید چیزی شبیه: `Local: http://localhost:4173/`

**ترمینال C — فقط اگر صف AI را هم می‌خواهید**

Redis را روشن کنید، بعد:

```powershell
npm run worker
```

بدون Redis و بدون `OPENAI_API_KEY` هم API بالا می‌آید؛ jobها یا صف در دسترس نیست یا پاسخ ساختگی برمی‌گردد.

---

## ۲. چک سریع پورت preview (قبل از UI)

در PowerShell:

```powershell
# API زنده است؟
Invoke-WebRequest http://127.0.0.1:4000/health -UseBasicParsing | Select-Object StatusCode, Content

# پروکسی preview پیشوند /api را برمی‌دارد؟
Invoke-WebRequest http://localhost:4173/api/health -UseBasicParsing | Select-Object StatusCode, Content

# مبدأ preview در CORS مجاز است؟ (فقط برای درخواست مستقیم به API)
$r = Invoke-WebRequest http://127.0.0.1:4000/health -Headers @{ Origin = 'http://localhost:4173' } -UseBasicParsing
$r.Headers['Access-Control-Allow-Origin']

# مبدأ بیхانه هدر نمی‌گیرد
$bad = Invoke-WebRequest http://127.0.0.1:4000/health -Headers @{ Origin = 'https://evil.example' } -UseBasicParsing
$bad.Headers['Access-Control-Allow-Origin']
```

نتیجهٔ درست:

1. هر دو `/health` و `/api/health` کد `200` و `"status":"ok"`
2. Origin مجاز: `http://localhost:4173`
3. Origin بیگانه: هدر خالی / وجود ندارد

اگر `/api/health` به ۴۰۰۰ نرسد، preview بالا نیست یا پورت ۴۱۷۳ اشغال است.

بعد از بالا آمدن هر دو سرویس، از ریشه همین چک را یکجا بزنید:

```powershell
npm run manual:check
npm run loopback
```

`loopback` همان مسیر localhost را برای PWA (manifest + `sw.js`) و فایل `content/bridge.js` اکستنشن هم چک می‌کند.

---

## ۳. تست دستی در مرورگر

### A. Swagger

1. باز کنید: http://127.0.0.1:4000/docs
2. لیست روت‌ها (`/health`, `/web3/nonce`, `/ai/valuate`, …) دیده شود.
3. `GET /health` را از Try it out بزنید؛ پاسخ `ok` است.

### B. داشبورد روی preview (اصل کار)

1. Chrome را با MetaMask باز کنید.
2. بروید به http://localhost:4173 — نه ۵۱۷۳.
3. در DevTools → Network فیلتر `health` یا `nonce` را بگذارید.
4. **Login with Ethereum**
   - MetaMask حساب را می‌پرسد.
   - پیام SIWE باید با `localhost:4173` شروع شود.
   - بعد از امضا، دکمه Logout دیده شود.
5. در Network این دو درخواست باید `200` باشند و URL آن‌ها از خود ۴۱۷۳ بیاید:
   - `GET http://localhost:4173/api/web3/nonce`
   - `POST http://localhost:4173/api/web3/siwe-verify`
6. **Enqueue Valuation** — اگر worker و Redis و Supabase درست باشند `202` و یک job در لیست؛ وگرنه پیام خطای سرور (نه CORS) دیده می‌شود.
7. Refresh لیست jobها هر ۵ ثانیه `GET /api/ai/list` می‌زند.

اگر SIWE با «verification failed» رد شد، تقریباً همیشه `APP_DOMAIN` با پورت صفحه یکی نیست. سرور را بعد از تغییر `.env` ری‌استارت کنید.

### C. کنترل CORS از خود preview

در کنسول صفحهٔ `http://localhost:4173`:

```javascript
fetch('http://127.0.0.1:4000/health', { headers: { Origin: location.origin } })
  .then((r) => { console.log('direct API', r.status, r.headers.get('access-control-allow-origin')); return r.json(); })
  .then(console.log);

fetch('/api/health')
  .then((r) => { console.log('via proxy', r.status); return r.json(); })
  .then(console.log);
```

`via proxy` باید همیشه `200` باشد. `direct API` فقط وقتی `Access-Control-Allow-Origin` دارد که `CORS_ORIGINS` شامل `http://localhost:4173` باشد.

### D. هدرهای امنیتی

در Network روی `GET /api/health` یا `GET http://127.0.0.1:4000/health` این‌ها باید باشند:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- `Content-Security-Policy`
- `RateLimit` / `RateLimit-Policy`

---

## ۴. اکستنشن Chrome

1. `npm run build:extension`
2. `chrome://extensions` → Developer mode → Load unpacked → پوشهٔ `extension/dist`
3. آیکون بنفش «A» در نوار ابزار دیده شود (اگر SVG بود Chrome آن را نشان نمی‌داد).
4. پاپ‌آپ را باز کنید:
   - اگر API روی ۴۰۰۰ باشد متن **API is up** سبز است.
   - **Open dashboard** باید http://localhost:5173 را باز کند (dev).
   - **Open preview** باید http://localhost:4173 را باز کند.
   - اگر همان تب داشبورد باز باشد، پاپ‌آپ باید بنویسد **Linked to … dashboard tab**.
   - **Ping worker** پاسخ `PONG` با `timestamp` می‌دهد.

### E. نصب PWA (Chrome / Edge)

1. روی http://localhost:4173 (یا ۵۱۷۳ بعد از ثبت service worker) بروید.
2. نوار بالای صفحه باید یکی از این‌ها را نشان بدهد: `PWA: ready to install` یا `PWA: installed`.
3. اگر Chrome نوار نصب را نشان داد، **Install app** را بزنید؛ بعد از نصب badge باید `PWA: installed` شود.
4. Application → Manifest: `name` = ArtKingBit Dashboard، آیکون ۱۹۲/۵۱۲.
5. Application → Service Workers: یک worker برای همین origin باید `activated` باشد.
6. درخواست‌های `/api/*` نباید از کش SW سرو شوند (Network: `from service worker` برای health نباید بیاید).

### F. پیوند اکستنشن و ثبت دستی

1. اکستنشن unpacked را لود کنید و تب داشبورد را باز بگذارید.
2. badge باید بشود `Extension: connected v0.1.0`. اگر نشد صفحه را یک‌بار رفرش کنید.
3. در **Manual records** یک رکورد با عنوان ذخیره کنید. باید بعد از رفرش صفحه باقی بماند (IndexedDB).
4. **Export JSON** و **Export SQLite** فایل بدهند؛ همان فایل را با Import برگردانید (ادغام بر اساس `id`).
5. **Sync records to extension** را بزنید. پاپ‌آپ اکستنشن باید تعداد رکورد و زمان sync را نشان بدهد.

### G. اجرای نهایی Sync records (بستن این شکاف)

این مرحله فقط در **Chrome یا Edge واقعی** جواب می‌دهد، نه در مرورگر داخلی Cursor. API و preview باید بالا باشند. همین حالا پیش‌نیاز HTTP با `npm run manual:check` باید `6/6 ready` باشد.

**۱. بیلد تازهٔ اکستنشن و لود unpacked**

```powershell
cd C:\Users\Mehdi\Downloads\artkingbit-main
npm run build:extension
```

بعد در Chrome:

1. بروید به `chrome://extensions`
2. Developer mode روشن باشد
3. اگر ArtKingBit از قبل لود است: **Reload**
4. اگر نیست: **Load unpacked** → پوشهٔ  
   `C:\Users\Mehdi\Downloads\artkingbit-main\extension\dist`
5. Details → Site access باید `localhost:4173` را شامل شود

**۲. تب PWA را در همان Chrome باز کنید**

```
http://localhost:4173
```

نه `127.0.0.1:4173` و نه تب مرورگر Cursor. یک‌بار رفرش سخت (`Ctrl+Shift+R`).

قبول این مرحله:

- badge: `Extension: connected v0.1.0`
- دکمهٔ **Sync records to extension** دیده شود
- پاپ‌آپ اکستنشن: `Linked to … dashboard tab (localhost:4173)`

اگر badge ماند `Extension: not detected`، اکستنشن روی این پروفایل Chrome لود نشده یا تب مال origin دیگری است.

**۳. یک ثبت دستی و Sync**

1. Manual records → عنوان مثلاً `sync-closeout` → **Save record**
2. **Sync records to extension**
3. متن صفحه باید شبیه این باشد: `Synced 1 record to the extension` (اگر چند رکورد دارید همان تعداد)

پاپ‌آپ را **ببندید و دوباره باز کنید** (وضعیت sync فقط هنگام باز شدن خوانده می‌شود):

- باید بنویسد: `N record(s) synced` به‌همراه ساعت محلی
- نه `No records synced from the PWA yet`

**۴. تأیید ذخیره‌سازی اکستنشن (اختیاری ولی قطعی)**

در `chrome://extensions` روی Service worker اکستنشن Inspect بزنید و در کنسول:

```javascript
chrome.storage.local.get(['manualRecords', 'syncedAt']).then(console.log)
```

باید `manualRecords` آرایه باشد، حداقل یک آیتم با `title`، و `syncedAt` یک عدد (epoch ms).

یا از کنسول خود تب `http://localhost:4173`:

```javascript
window.addEventListener('message', (e) => {
  if (e.data?.source === 'artkingbit-extension') console.log('EXT', e.data);
});
window.postMessage({ source: 'artkingbit-dashboard', type: 'AKB_PING' }, '*');
```

پاسخ باید `{ type: 'AKB_PONG', version: '0.1.0' }` باشد. بعد **Sync records** را از UI بزنید؛ باید `AKB_SYNC_RESULT` با `ok: true` و `count` بیاید.

**رد:**

| علامت | علت |
|---|---|
| دکمه Sync نیست | اکستنشن connected نیست؛ مرحله ۲ |
| `Extension did not respond` | worker اکستنشن خواب/کرش؛ Reload اکستنشن و رفرش تب |
| پاپ‌آپ هنوز «No records synced» | پاپ‌آپ را بعد از Sync نبستید؛ یا Sync روی تب دیگری بود |
| Inspect storage خالی است | Sync به این اکستنشن نرسید؛ unpacked از `extension/dist` فعلی است؟ |

---

## ۵. چک‌لیست قبول / رد

- [ ] `http://127.0.0.1:4000/health` → `200`
- [ ] `http://localhost:4173/api/health` → `200` (پروکسی preview)
- [ ] `http://127.0.0.1:4000/docs` صفحهٔ Swagger را نشان می‌دهد
- [ ] داشبورد روی `http://localhost:4173` رندر می‌شود
- [ ] SIWE از ۴۱۷۳ با `APP_DOMAIN=localhost:4173` توکن می‌دهد
- [ ] درخواست‌های داشبورد به `/api/...` می‌روند، نه مستقیم به ۴۰۰۰
- [ ] مبدأ `https://evil.example` هدر CORS نمی‌گیرد
- [ ] اکستنشن با آیکون PNG لود می‌شود و ping جواب می‌دهد
- [ ] داشبورد manifest و service worker دارد و دکمهٔ Install (وقتی Chrome پیشنهاد بدهد) کار می‌کند
- [ ] badge اکستنشن روی تب localhost:5173 / 4173 به `connected` عوض می‌شود
- [ ] ثبت دستی در IndexedDB می‌ماند و JSON/SQLite export-import ادغام می‌شود
- [ ] Sync records تعداد رکورد را در پاپ‌آپ اکستنشن نشان می‌دهد

---

## اگر چیزی بالا نیامد

| علامت | علت معمول |
|---|---|
| API هنگام boot کرش می‌کند | `JWT_SECRET` / کلیدهای Supabase خالی یا کوتاه‌اند |
| preview باز است ولی `/api/health` fail | ترمینال A روی ۴۰۰۰ نیست؛ یا پورت ۴۰۰۰ را پروسهٔ قدیمی گرفته |
| SIWE بعد از امضا `401` | `APP_DOMAIN` با پورت صفحه یکی نیست |
| `Too many requests` | limiter ورود روی همان IP پر شده؛ ۱۵ دقیقه صبر یا Redis را فلش کنید |
| اکستنشن «API is down» | بک‌اند روی `127.0.0.1:4000` نیست |
| آیکون اکستنشن خالی است | `extension/dist` را دوباره بیلد کنید؛ manifest باید `.png` باشد نه `.svg` |
| badge اکستنشن `not detected` می‌ماند | Chrome واقعی نیست؛ unpacked لود نشده؛ یا تب `127.0.0.1` است نه `localhost` |
| Sync در پاپ‌آپ دیده نمی‌شود | بعد از Sync پاپ‌آپ را ببندید و باز کنید؛ storage را از Inspect worker چک کنید |
