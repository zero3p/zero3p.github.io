# خطة نقل ZE ZERO من GitHub Pages إلى Cloudflare (وثيقة فقط — لا نقل ولا تغيير DNS)
> مصادر: [حدود Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/) · [دليل الانتقال من GitHub Pages](https://developers.cloudflare.com/workers/static-assets/migration-guides/github-pages-to-workers/). المعلومات قد تتغير؛ تُراجَع قبل التنفيذ.

## 1) لماذا؟
GitHub Pages: حدود ناعمة (100GB/شهر عرض نطاق، 10 بناء/ساعة، ولا يُناسب المواقع التجارية — الموقع فيه `ads.txt`)، ولا رؤوس كاش مخصصة ولا إعادة توجيه من الخادم. Cloudflare: CDN عالمي، رؤوس/تحويلات مخصصة، شهادة SSL تلقائية، وعرض نطاق غير محدود في الخطة المجانية لملفات Pages الثابتة.

## 2) التكلفة
| البند | التكلفة |
|---|---|
| Cloudflare Pages (Free) | 0$ — 500 بناء/شهر، 20,000 ملف، 25MiB/ملف، 100 نطاق مخصص |
| نطاق خاص (مطلوب لاستعمال CDN على نطاقك؛ `zero3p.github.io` لا يمكن وضعه خلف Cloudflare) | ~10–15$ سنوياً (تقريبي) |
| بديل بلا نطاق: العنوان `*.pages.dev` | 0$ لكنه عنوان جديد (يغيّر الروابط) |
| Cloudflare Workers/R2 (اختياري لـ public.json) | الطبقة المجانية تكفي غالباً |
لا شراء قبل موافقتك.

## 3) أهم الفروقات والمخاطر
1. **الروابط والـ SEO:** تغيير العنوان يعني روابط جديدة. GitHub Pages لا يعمل 301 من الخادم؛ الحل صفحة تحويل (meta refresh + canonical) على github.io + تحديث sitemap + Search Console (Change of Address يعمل بين نطاقات فقط). روابط القناة/البوت/الإعلانات تُحدَّث.
2. **`ads.txt`** يجب أن يكون في جذر النطاق الجديد (AdSense يتطلب نطاقاً جذرياً — `pages.dev` غير مناسب).
3. **Supabase:** دالتا `track-visit` و`download-counts` تقبلان `Origin == https://zero3p.github.io` فقط (CORS). النقل يتطلب إضافة الأصل الجديد (تعديل دوال إنتاج — يحتاج موافقتك). كذلك Auth: Site URL وRedirect URLs، وقوائم الأصول في أي Captcha/Turnstile.
4. **حد 500 بناء/شهر:** الموقع يُحدَّث بـ commit كل ساعة (Build Game Pages) + كل 10 دقائق (public-data) ⇒ آلاف البنى. الحل: لا ربط Git الآلي لكل commit؛ بل نشر مباشر `wrangler pages deploy` من GitHub Actions عند تغيّر المحتوى فقط، أو إخراج `data/public.json` والمصغّرات من النشر إلى R2/Worker يُحدَّثان بدون بناء.
5. **Service Worker/PWA:** النطاق الجديد = تثبيت جديد؛ يُرفع إصدار الكاش وتُحدَّث `manifest` (start_url/scope).
6. **تخزين الصور** باقٍ في Supabase Storage؛ لوضعه خلف CDN: نطاق فرعي (Worker) يمرّر `/storage/v1/object/public/covers/*` مع `Cache-Control` طويل (هذا يُغطي 76 ألف طلب صورة/24 ساعة الملاحظة).

## 4) خطوات التنفيذ (كل خطوة بعد موافقتك)
| # | الخطوة | يغيّر الإنتاج؟ |
|---|---|---|
| 0 | تجهيز `_headers` و`_redirects` في فرع (مثال: `/data/public.json` → `Cache-Control: public, max-age=60, s-maxage=300`؛ `/assets/thumbs/*` و`/assets/*` → `immutable` لسنة؛ `service-worker.js` → `no-cache`) | لا |
| 1 | حساب Cloudflare + مشروع Pages بنشر مباشر من الفرع إلى `*.pages.dev` (معاينة فقط) | لا |
| 2 | اختبار حمل k6 على `*.pages.dev` (مسموح، بخلاف github.io) + فحص الروابط/PWA/Service Worker | لا |
| 3 | شراء/اختيار النطاق وإضافته إلى Cloudflare (DNS) — موافقة منفصلة | لا (حتى الربط) |
| 4 | إضافة الأصل الجديد إلى CORS للدالتين + Auth redirect URLs (بعد عرض الفرق عليك) | **نعم** |
| 5 | ربط النطاق بـ Pages، إبقاء github.io يعمل كما هو بالتوازي | لا يؤثر على github.io |
| 6 | صفحة تحويل على github.io إلى النطاق الجديد بعد أسبوع مراقبة، وتحديث sitemap/Search Console/`ads.txt` | نعم (الموقع القديم) |

## 5) الرجوع إلى GitHub Pages (Rollback)
- طوال المرحلة 1–5 يظل github.io يعمل بلا أي تغيير، فالرجوع = إعادة توجيه الزوار/إزالة صفحة التحويل أو إيقاف سجل DNS الجديد (TTL منخفض 300 ث قبل التبديل).
- داخل Cloudflare: "Rollback" لأي نشر سابق من لوحة Pages خلال ثوانٍ.
- لا يُحذف شيء من المستودع؛ يبقى `main` المصدر الوحيد، ويبقى Pages workflow مفعّلاً حتى انتهاء مراقبة 14 يوماً.
- Supabase: الأصل الجديد يُضاف ولا يُستبدل القديم، فلا يتعطل أحدهما.

## 6) ما الذي سيتحسن وما لا يتحسن
- يتحسن: تحميل الملفات الثابتة والمصغّرات و`public.json` من CDN عالمي، رؤوس كاش دقيقة، لا حدود بناء/عرض نطاق GitHub.
- لا يتحسن: حدّ طبقة API في Supabase (الحدّ الفعلي المقاس في الاختبار) — يحتاج ترقية/تقليل كتابة الزيارات (انظر التقرير الرئيسي).
- غير مقاس: أداء Cloudflare الفعلي لموقعك (لم يُنقل شيء).
