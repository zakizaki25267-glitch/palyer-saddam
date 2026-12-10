# PLAYER SADDAM — Android / Android TV

هذا المشروع يتضمن تطبيق الويب نفسه وغلاف Capacitor أصلياً باسم الحزمة `com.palyersaddam.player`، ويدعم الهاتف وAndroid TV وTV Box (Android 6 / API 23 أو أحدث).

## بناء APK

1. ثبّت Node.js وAndroid Studio مع Android SDK 35 وJDK 17.
2. نفّذ `npm install` ثم `npm run build`.
3. نفّذ `npx cap sync android` لنسخ ملفات `dist` إلى تطبيق أندرويد وربط الإضافات.
4. افتح مجلد `android` في Android Studio، وانتظر Gradle Sync.
5. للتجربة: شغّل التطبيق على محاكي TV أو هاتف. للتثبيت: **Build > Generate Signed App Bundle / APK** ثم اختر APK ووقّعه بمفتاحك.

يمكن أيضاً استخدام `npx cap open android` بعد المزامنة. ملف APK الناتج يوجد عادة في `android/app/build/outputs/apk/`. لا يوجد APK موقّع مرفق؛ يجب توقيع حزمة الإنتاج بمفتاح المالك.

## ملاحظات فنية

- `LEANBACK_LAUNCHER` ولافتة TV مفعّلان، واللمس غير إجباري لتعمل الواجهة بالريموت.
- الاتصال الشبكي الأصلي يستخدم `CapacitorHttp`، ما يتجنب قيود CORS الخاصة بالمتصفح.
- HTTP والمحتوى المختلط مسموحان لأن بعض سيرفرات Xtream لا توفر HTTPS. استخدم HTTPS كلما أمكن.
- النسخ الاحتياطية وبيانات الحسابات محلية. النسخ الاحتياطي للتطبيق عبر Android Cloud معطّل لحماية بيانات الدخول.
- لا يتضمن التطبيق أي قنوات أو اشتراك أو سيرفر تفعيل. مكتبة العرض فقط تحتوي وسائط اختبار مفتوحة المصدر.
