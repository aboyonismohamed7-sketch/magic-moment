// "مخرج الفيديو": بيحوّل صورة المنتج الحقيقية لفيديو خيالي عبر fal.ai (نموذج Kling)
// بنستعمل الـ Queue REST API مباشرة بدون مكتبات إضافية
import fs from 'node:fs/promises';
import path from 'node:path';

const { FAL_KEY } = process.env;
export const hasFalKey = () => Boolean(FAL_KEY);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function falRequest(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { Authorization: `Key ${FAL_KEY}`, 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  if (!res.ok) throw new Error(`fal ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

// يبعت طلب فيديو وبيستنى لحد ما يخلص (أقصى شي ~15 دقيقة)
export async function generateVideo({ model, imageUrl, prompt, duration }) {
  const job = await falRequest(`https://queue.fal.run/${model}`, {
    method: 'POST',
    body: JSON.stringify({
      prompt,
      image_url: imageUrl,
      duration,
      negative_prompt: 'blur, distort, low quality, deformed product, wrong logo, text artifacts'
    })
  });

  for (let i = 0; i < 90; i++) {
    await sleep(10_000);
    const status = await falRequest(job.status_url);
    if (status.status === 'COMPLETED') break;
    if (status.status === 'FAILED' || status.status === 'ERROR') throw new Error('fal job failed');
    if (i === 89) throw new Error('fal job timeout');
  }
  const result = await falRequest(job.response_url);
  const url = result?.video?.url;
  if (!url) throw new Error('fal: no video url');
  return url;
}

// ينزّل الفيديو جوّا public/videos عشان يضل عندك للأبد (روابط fal مش دايمة)
export async function downloadTo(url, filePath) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download ${res.status}`);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, Buffer.from(await res.arrayBuffer()));
}
