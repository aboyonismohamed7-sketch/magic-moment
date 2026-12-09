# فحص التطبيق من أوله لآخره

بيجرب كل المسارات المهمة (الصفحة الرئيسية، التمرير بلا نهاية، البحث والفلترة، البحث بالصورة،
صفحة المنتج والخيارات، الدفع، الإشعارات) بالعبري والعربي والإنجليزي، مع سيرفر وهمي.

```bash
VITE_API_URL=http://localhost:9999 VITE_CHECKOUT=on npx vite build --outDir /tmp/lt/dist --base=/
node tests/mock-server.mjs 8088 & node tests/mock-server.mjs 9999 2>/tmp/lt/api.log &
for L in he ar en; do L=$L CHROMIUM_PATH=... node tests/e2e.mjs; done
```
