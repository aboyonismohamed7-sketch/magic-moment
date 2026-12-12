// بناء المكتب لحاله (بدون كود المتجر) — بينشر على عنوان منفصل: lumi-office.lumi-shop.workers.dev
// هيك المتجر والمكتب على "أصلين" مختلفين بالمتصفح: إذا صار إشي بالمتجر، ما بيوصل للمكتب ولا لرمزه
import base from './vite.config.js';

export default { ...base, build: { ...base.build, rollupOptions: { input: { office: 'office/index.html' } } } };
