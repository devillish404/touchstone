// Touchstone architecture diagram: one layout, rendered to SVG (and optionally to an Excalidraw scene).
// Usage: node scripts/architecture.cjs <out.svg> [out.excalidraw]
const fs = require('fs');
const [svgOut, exOut] = process.argv.slice(2);
const W = 1600, H = 1090;
const S = {
  fe:   { fill: '#E8F1FC', stroke: '#2F6FD6' },
  aws:  { fill: '#FFF4E5', stroke: '#D9790A' },
  ai:   { fill: '#F1ECFB', stroke: '#7C5CC4' },
  code: { fill: '#E9F6EE', stroke: '#2E8B57' },
  user: { fill: '#FFFFFF', stroke: '#444C56' },
  off:  { fill: '#F4F4F2', stroke: '#8C959F', dash: true },
  pipe: { fill: '#FFFBF5', stroke: '#D9790A' },
};
const boxes = [], lines = [], labels = [];
const box = (x, y, w, h, style, title, sub = [], tag) => boxes.push({ x, y, w, h, style, title, sub, tag });
const line = (pts, label, lpos, opts = {}) => lines.push({ pts, label, lpos, ...opts });
const text = (x, y, t, cls, anchor = 'start') => labels.push({ x, y, t, cls, anchor });

// ---------- layout ----------
text(40, 52, 'Touchstone · architecture', 'h1');
text(40, 80, 'The model reads and suggests; the locked rubric and our code decide.', 'sub');

box(40, 110, 230, 90, 'user', 'Instructor + students', ['browser']);
box(330, 110, 300, 90, 'fe', 'Next.js web app', ['TypeScript · Tailwind · shadcn + VengeanceUI', 'OpenUI chat · on AWS Amplify Hosting'], 'AWS');
box(1010, 110, 300, 90, 'aws', 'Amazon S3 (private)', ['question papers, scans, page images'], 'AWS');
box(1350, 110, 210, 90, 'ai', 'Rubric builder', ['question paper → draft', 'step rubric (via API)'], 'AI');

box(40, 260, 230, 90, 'aws', 'Amazon Cognito', ['instructor + student login'], 'AWS');
box(330, 260, 300, 90, 'aws', 'Amazon API Gateway', ['REST + Cognito authorizer'], 'AWS');
box(670, 260, 300, 90, 'code', 'API Lambdas (Node.js + TS)', ['courses · exams · rubrics · uploads', 'start marking · results · overrides'], 'CODE');
box(1010, 260, 300, 90, 'aws', 'Amazon DynamoDB', ['courses, exams, locked rubrics,', 'copies, marks, overrides'], 'AWS');
box(1350, 260, 210, 90, 'code', 'Analytics', ['heatmap · weak topics', 'lost-mark reasons'], 'CODE');

line([[270, 155], [330, 155]]);
line([[150, 200], [150, 260]], 'sign in', [185, 235]);
line([[480, 200], [480, 260]], 'REST', [505, 235]);
line([[630, 140], [1010, 140]], 'direct upload (presigned URL)', [820, 133]);
line([[630, 305], [670, 305]]);
line([[970, 305], [1010, 305]]);
line([[1310, 305], [1350, 305]]);

box(40, 420, 1520, 220, 'pipe', '', []);
text(62, 452, 'AWS Step Functions · marking pipeline', 't');
text(62, 474, 'Map state: every answer book in the section runs in parallel', 's');
line([[820, 350], [820, 420]], 'start marking', [880, 395]);
const steps = [
  ['code', 'Prepare pages', ['PDF → images, rotate,', 'clean up (pdf.js)']],
  ['ai', 'Read handwriting', ['Bedrock vision model', '+ Textract word positions']],
  ['ai', 'Split by question', ['finds answers across pages', 'unsure splits → instructor']],
  ['ai', 'Mark each question', ['Map: questions in parallel', 'step: mark · quote · confidence', 'mistake tag']],
  ['code', 'Verify (no AI)', ['quote really exists?', 'clamp to rubric · totals', 'flag low confidence']],
  ['code', 'Save', ['marks + evidence', '→ DynamoDB']],
];
const sw = 220, gap = 36, sx = 62, sy = 495, sh = 125;
steps.forEach(([st, t, l], i) => {
  const x = sx + i * (sw + gap);
  box(x, sy, sw, sh, st, t, l, st === 'ai' ? 'AI' : 'CODE');
  if (i < steps.length - 1) line([[x + sw, sy + sh / 2], [x + sw + gap, sy + sh / 2]]);
});
const saveX = sx + 5 * (sw + gap);
line([[saveX + sw / 2, sy], [saveX + sw / 2, 385], [1200, 385], [1200, 350]], 'results', [1290, 378]);

box(330, 700, 420, 100, 'code', 'Model gateway (TypeScript)', ['every AI call: Bedrock Converse API', 'JSON checked by Zod · swap models by config'], 'CODE');
box(810, 700, 330, 100, 'aws', 'Amazon Bedrock', ['Claude · Nova · Llama …', 'picked by our handwriting benchmark'], 'AWS');
box(1200, 700, 360, 100, 'aws', 'Amazon Textract', ['word positions on the scan', '→ evidence highlighted'], 'AWS');
const readX = sx + 1 * (sw + gap) + sw / 2, markX = sx + 3 * (sw + gap) + sw / 2;
line([[readX, 620], [470, 700]]);
line([[markX, 620], [640, 700]]);
line([[750, 750], [810, 750]]);
line([[readX + 40, 620], [readX + 40, 665], [1380, 665], [1380, 700]]);
line([[1560, 155], [1585, 155], [1585, 680], [545, 680], [545, 700]], null, null, { color: '#7C5CC4', dashed: true });

text(40, 858, 'Around the app', 't');
box(40, 875, 360, 95, 'off', 'Eval harness (TS scripts)', ['handwriting benchmark', 'agreement with instructor marks']);
box(420, 875, 360, 95, 'off', 'Fixture mode', ['recorded model outputs', 'runs with no AWS · demo backup']);
box(800, 875, 360, 95, 'aws', 'CloudWatch + AWS Budgets', ['logs · spending alerts'], 'AWS');
box(1180, 875, 380, 95, 'aws', 'Deploy', ['SAM CLI → backend', 'Amplify ← GitHub → frontend'], 'AWS');

const legend = [['fe', 'Frontend'], ['aws', 'AWS service'], ['ai', 'AI step (suggests)'], ['code', 'Plain code (decides)'], ['off', 'Offline / tooling']];
legend.forEach(([st, t], i) => { box(40 + i * 250, 1015, 22, 22, st, '', []); text(72 + i * 250, 1032, t, 's'); });

// ---------- SVG ----------
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let b = '';
for (const o of boxes) {
  const s = S[o.style], small = o.w < 40;
  b += `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${small ? 5 : o.style === 'pipe' ? 14 : 10}" fill="${s.fill}" stroke="${s.stroke}" stroke-width="${o.style === 'pipe' ? 2.5 : 2}"${s.dash ? ` stroke-dasharray="${small ? '4 3' : '6 5'}"` : ''}/>`;
  if (!o.title) continue;
  const cx = o.x + o.w / 2; let ty = o.y + o.h / 2 - (22 + o.sub.length * 19) / 2 + 16;
  b += `<text x="${cx}" y="${ty}" text-anchor="middle" class="t">${esc(o.title)}</text>`;
  for (const l of o.sub) { ty += 19; b += `<text x="${cx}" y="${ty}" text-anchor="middle" class="s">${esc(l)}</text>`; }
  if (o.tag) b += `<text x="${o.x + o.w - 10}" y="${o.y + 18}" text-anchor="end" class="tag" fill="${s.stroke}">${o.tag}</text>`;
}
for (const l of lines) {
  const c = l.color || '#57606A';
  b += `<polyline points="${l.pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${c}" stroke-width="${l.dashed ? 1.6 : 2}"${l.dashed ? ' stroke-dasharray="4 4"' : ''} marker-end="url(#a)"/>`;
  if (l.label) b += `<text x="${l.lpos[0]}" y="${l.lpos[1]}" text-anchor="middle" class="l">${esc(l.label)}</text>`;
}
for (const t of labels) b += `<text x="${t.x}" y="${t.y}" text-anchor="${t.anchor}" class="${t.cls}">${esc(t.t)}</text>`;
fs.writeFileSync(svgOut, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#57606A"/></marker>
<style>text{font-family:'Segoe UI',system-ui,sans-serif;fill:#1F2328}.h1{font-size:30px;font-weight:700}.sub{font-size:17px;fill:#57606A}.t{font-size:17px;font-weight:600}.s{font-size:14px;fill:#3D444D}.l{font-size:13px;fill:#57606A;font-style:italic}.tag{font-size:11px;font-weight:700;letter-spacing:.06em}</style></defs>
<rect width="100%" height="100%" fill="#FBFAF7"/>${b}</svg>`);

// ---------- Excalidraw ----------
let n = 0;
const id = p => `${p}-${++n}`;
const seed = () => Math.floor(Math.random() * 2 ** 31);
const base = (type, x, y, w, h, extra) => ({
  id: id(type), type, x, y, width: w, height: h, angle: 0,
  strokeColor: '#1e1e1e', backgroundColor: 'transparent', fillStyle: 'solid',
  strokeWidth: 2, strokeStyle: 'solid', roughness: 1, opacity: 100,
  groupIds: [], frameId: null, roundness: null, seed: seed(), version: 1, versionNonce: seed(),
  isDeleted: false, boundElements: [], updated: 1, link: null, locked: false, ...extra,
});
const FONT = 5; // Excalifont (hand-drawn)
const txt = (x, y, s, size, extra = {}) => {
  const lines = s.split('\n');
  const w = Math.max(...lines.map(l => l.length)) * size * 0.55, h = lines.length * size * 1.25;
  return base('text', x, y, w, h, { text: s, originalText: s, fontSize: size, fontFamily: FONT, textAlign: 'left', verticalAlign: 'top', containerId: null, lineHeight: 1.25, autoResize: true, ...extra });
};
const els = [];
for (const o of boxes) {
  const s = S[o.style];
  const r = base('rectangle', o.x, o.y, o.w, o.h, { strokeColor: s.stroke, backgroundColor: s.fill, strokeStyle: s.dash ? 'dashed' : 'solid', roundness: { type: 3 } });
  els.push(r);
  if (o.title) {
    const body = [o.title, ...o.sub].join('\n');
    const t = txt(o.x + 10, o.y + 10, body, 16, { containerId: r.id, textAlign: 'center', verticalAlign: 'middle' });
    t.width = o.w - 20; t.x = o.x + 10; t.y = o.y + o.h / 2 - t.height / 2;
    r.boundElements.push({ type: 'text', id: t.id });
    els.push(t);
  }
  if (o.tag) els.push(txt(o.x + o.w - 44, o.y + 6, o.tag, 12, { strokeColor: s.stroke }));
}
for (const l of lines) {
  const [x0, y0] = l.pts[0];
  const pts = l.pts.map(([x, y]) => [x - x0, y - y0]);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  els.push(base('arrow', x0, y0, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), {
    points: pts, strokeColor: l.color || '#495057', strokeStyle: l.dashed ? 'dashed' : 'solid',
    startBinding: null, endBinding: null, startArrowhead: null, endArrowhead: 'arrow', lastCommittedPoint: null, elbowed: false,
  }));
  if (l.label) els.push(txt(l.lpos[0] - l.label.length * 3.6, l.lpos[1] - 14, l.label, 13, { strokeColor: '#495057' }));
}
for (const t of labels) {
  const size = t.cls === 'h1' ? 32 : t.cls === 'sub' ? 18 : t.cls === 't' ? 18 : 14;
  els.push(txt(t.x, t.y - size, t.t, size, { strokeColor: t.cls === 'sub' ? '#495057' : '#1e1e1e' }));
}
if (exOut) fs.writeFileSync(exOut, JSON.stringify({ type: 'excalidraw', version: 2, source: 'https://excalidraw.com', elements: els, appState: { viewBackgroundColor: '#fbfaf7', gridSize: null }, files: {} }, null, 2));
console.log(exOut ? `svg + excalidraw written (${els.length} elements)` : "svg written");
