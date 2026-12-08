// Sinh ảnh minh họa SVG cho sản phẩm demo (không dùng ảnh có bản quyền).
import fs from 'node:fs';
const data = JSON.parse(fs.readFileSync(new URL('./seed-data.json', import.meta.url)));
const pal = { 'ca-phe': ['#6B4226', '#F3E6D8'], 'dac-san': ['#3F6B3A', '#E7F0E1'], 'qua-tang': ['#9A3B2E', '#F7E3DC'] };
const shape = {
  'ca-phe': (c) => `<path d="M120 70 h80 l18 30 v150 a10 10 0 0 1 -10 10 h-114 a10 10 0 0 1 -10 -10 v-150 z" fill="${c}"/><rect x="110" y="120" width="100" height="60" rx="6" fill="#fff" opacity=".9"/><ellipse cx="160" cy="150" rx="16" ry="22" fill="${c}"/><path d="M160 130 q-8 20 0 40" stroke="#fff" stroke-width="3" fill="none"/>`,
  'dac-san': (c) => `<rect x="115" y="80" width="90" height="22" rx="6" fill="${c}"/><rect x="105" y="100" width="110" height="160" rx="18" fill="${c}" opacity=".85"/><circle cx="145" cy="170" r="14" fill="#fff" opacity=".9"/><circle cx="175" cy="195" r="14" fill="#fff" opacity=".9"/><circle cx="150" cy="215" r="12" fill="#fff" opacity=".9"/>`,
  'qua-tang': (c) => `<rect x="90" y="120" width="140" height="130" rx="8" fill="${c}"/><rect x="82" y="100" width="156" height="34" rx="6" fill="${c}" opacity=".85"/><rect x="152" y="100" width="16" height="150" fill="#fff" opacity=".9"/><path d="M160 100 q-30 -40 -45 -10 q10 15 45 10 q30 -40 45 -10 q-10 15 -45 10" fill="#fff" opacity=".9"/>`
};
fs.mkdirSync(new URL('../public/img/', import.meta.url), { recursive: true });
for (const p of data.products) {
  const [c, bg] = pal[p.categoryId];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" width="320" height="320">
<rect width="320" height="320" fill="${bg}"/>${shape[p.categoryId](c)}
<text x="160" y="296" text-anchor="middle" font-family="Arial, sans-serif" font-size="15" fill="${c}" font-weight="700">${p.unit}</text>
<text x="160" y="30" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="${c}" opacity=".7">ẢNH MINH HỌA · DEMO</text></svg>`;
  fs.writeFileSync(new URL(`../public${p.image}`, import.meta.url), svg);
}
const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#4A2E1F"/><ellipse cx="32" cy="32" rx="13" ry="18" fill="#E9B872" transform="rotate(25 32 32)"/><path d="M27 18 q10 14 0 28" stroke="#4A2E1F" stroke-width="3" fill="none" transform="rotate(25 32 32)"/></svg>`;
fs.writeFileSync(new URL('../public/img/logo.svg', import.meta.url), logo);
fs.writeFileSync(new URL('../public/favicon.svg', import.meta.url), logo);
console.log('Đã tạo', data.products.length, 'ảnh');
