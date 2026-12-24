import { createClient } from '@supabase/supabase-js';
import renderMath from 'katex/contrib/auto-render';
import 'katex/dist/katex.min.css';
import './style.css';

const $ = <T extends HTMLElement = HTMLButtonElement>(id: string) => document.getElementById(id) as T;
const env = import.meta.env;
// URL và publishable key được phép công khai
const db = createClient(env.VITE_SUPABASE_URL || 'https://lvoprdyfrlsrbltnakqp.supabase.co', env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_7lrLUroRTAIt2-FX8x_XgQ__EHljitN');
type Lesson = { id: number; title: string };
const fallback: Lesson[] = `1:Đơn thức|2:Đa thức|4:Phép nhân đa thức|6:Hiệu hai bình phương. Bình phương của một tổng hay một hiệu|7:Lập phương của một tổng. Lập phương của một hiệu|8:Tổng và hiệu hai lập phương|10:Tứ giác|11:Hình thang cân|13:Hình chữ nhật|16:Đường trung bình của tam giác|19:Biểu diễn dữ liệu bằng bảng, biểu đồ|20:Phân tích số liệu thống kê dựa vào biểu đồ|21:Phân thức đại số|22:Tính chất cơ bản của phân thức đại số|23:Phép cộng và phép trừ phân thức đại số|24:Phép nhân và phép chia phân thức đại số|25:Phương trình bậc nhất một ẩn|26:Giải bài toán bằng cách lập phương trình|27:Khái niệm hàm số và đồ thị của hàm số|28:Hàm số bậc nhất và đồ thị của hàm số bậc nhất|29:Hệ số góc của đường thẳng|31:Cách tính xác suất của biến cố bằng tỉ số|33:Hai tam giác đồng dạng|35:Định lí Pythagore và ứng dụng`
  .split('|').map(s => { const [id, title] = s.split(':'); return { id: +id, title }; });

let lesson: Lesson | null = null, conversation: string | null = null, busy = false;
let history: { role: string; content: string }[] = [];
const actions: [string, string][] = [['grade', 'Nộp câu trả lời'], ['hint', 'Gợi ý'], ['explain', 'Giải thích kỹ'], ['simple', 'Nói dễ hiểu'], ['theory', 'Hỏi kiến thức'], ['other', 'Yêu cầu khác']];
const input = $<HTMLTextAreaElement>('input');

const show = (el: HTMLElement, text: string) => {
  el.textContent = text;
  renderMath(el, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }], throwOnError: false });
};
function add(role: string, text: string) {
  const el = document.createElement('div'); el.className = 'msg ' + (role === 'user' ? 'me' : '');
  show(el, text); $('chat').append(el); el.scrollIntoView(); return el;
}
const update = () => document.querySelectorAll<HTMLButtonElement>('#actions button').forEach(b => b.disabled = !lesson || busy);

async function session() {
  if (!db) throw new Error('Chưa cấu hình Supabase (xem README).');
  if (!(await db.auth.getSession()).data.session) { const { error } = await db.auth.signInAnonymously(); if (error) throw error; }
  return db;
}
async function call(body: object): Promise<string> {
  const { data, error } = await (await session()).functions.invoke('tutor', { body });
  if (error) { const detail = await error.context?.json?.().catch(() => null); throw new Error(detail?.error ?? error.message); }
  return data.reply;
}
async function loadList() {
  let list = fallback; $('note').textContent = 'Đang hỏi danh sách bài...';
  try {
    const { data, error } = await (await session()).from('lessons').select('id,title').order('id');
    if (error) throw error;
    list = data; $('note').textContent = list.length ? '' : 'Chưa có bài nào.';
  } catch { $('note').textContent = 'Không tải được, đang dùng danh sách dự phòng.'; }
  $('list').replaceChildren(...list.map(l => {
    const b = document.createElement('button'); b.textContent = `Bài ${l.id}. ${l.title}`;
    b.className = l.id === lesson?.id ? 'on' : ''; b.onclick = () => select(l, b); return b;
  }));
}
async function content(force = false) {
  const l = lesson; if (!l) return;
  const key = 'lesson' + l.id; let text = force ? null : localStorage.getItem(key);
  show($('mid'), text ?? 'Đang soạn nội dung...');
  try { if (!text) { text = await call({ mode: 'lesson', lessonId: l.id }); localStorage.setItem(key, text); } }
  catch (e) { text = (e as Error).message; }
  if (lesson === l) show($('mid'), `Bài ${l.id}. ${l.title}\n\n${text}`);
}
const reset = () => { history = []; conversation = null; $('chat').replaceChildren(); };
function select(l: Lesson, b: HTMLElement) {
  if (busy) return;
  lesson = l; reset(); document.querySelectorAll('#list button').forEach(x => x.classList.toggle('on', x === b));
  $('status').textContent = `Lesson selected: Bài ${l.id}`; $('app').dataset.v = 'mid'; update(); content();
}
async function send(mode: string, label: string) {
  const message = input.value.trim();
  if (!lesson || busy) return;
  if (!message && (mode === 'grade' || mode === 'other')) { input.focus(); return; }
  const shown = message ? `${label}: ${message}` : label;
  busy = true; update(); add('user', shown); const wait = add('model', 'Đang trả lời...');
  try {
    const reply = await call({ mode, lessonId: lesson.id, message, history: history.slice(-8) });
    show(wait, reply); input.value = ''; preview();
    history.push({ role: 'user', content: shown }, { role: 'model', content: reply });
    const client = await session();
    if (!conversation) conversation = (await client.from('conversations').insert({ lesson_id: lesson.id, title: shown.slice(0, 60) }).select('id').single()).data?.id ?? null;
    if (conversation) await client.from('messages').insert(history.slice(-2).map(m => ({ ...m, conversation_id: conversation })));
  } catch (e) { wait.textContent = 'Lỗi: ' + (e as Error).message; }
  busy = false; update(); if (mode === 'grade') counts();
}

const icons = ['✎', '💡', '🔍', 'Tт', '📖', '⋯'];
actions.forEach(([mode, label], i) => {
  const b = document.createElement('button'), icon = document.createElement('b');
  icon.textContent = icons[i]; b.append(icon, label); b.onclick = () => send(mode, label); $('actions').append(b);
});
for (const [label, code] of [['a/b', '\\frac{a}{b}'], ['x²', '^{2}'], ['x³', '^{3}'], ['√', '\\sqrt{}'], ['×', '\\cdot '], ['≠', '\\ne '], ['≤', '\\le '], ['≥', '\\ge '], ['∠', '\\widehat{}'], ['△', '\\triangle '], ['∽', '\\backsim ']]) {
  const b = document.createElement('button'); b.textContent = label;
  b.onclick = () => {
    const p = input.selectionStart, inside = (input.value.slice(0, p).split('$').length - 1) % 2;
    input.setRangeText(inside ? code : `$${code}$`, p, input.selectionEnd, 'end'); input.focus(); preview();
  };
  $('keys').append(b);
}
const preview = () => show($('preview'), $('keys').hidden ? '' : input.value);
input.oninput = preview;
for (const id of ['text', 'math']) $(id).onclick = () => {
  $('keys').hidden = id === 'text'; $('text').className = id === 'text' ? 'on' : ''; $('math').className = id === 'math' ? 'on' : ''; preview();
};
const side = (ids: string[], open: string, hide: boolean) => { ids.forEach(i => $(i).style.display = hide ? 'none' : ''); $(open).hidden = !hide; };
$('hideL').onclick = () => side(['left'], 'openL', true); $('openL').onclick = () => side(['left'], 'openL', false);
$('close').onclick = () => side(['right', 'drag'], 'openR', true); $('openR').onclick = () => side(['right', 'drag'], 'openR', false);
$('new').onclick = () => { if (!busy) reset(); };
$('more').onclick = () => $('menu').hidden = !$('menu').hidden;
$('menu').onclick = () => $('menu').hidden = true;
$('refresh').onclick = () => content(true);
$('reload').onclick = loadList;
$('app').dataset.v = 'left';
document.querySelectorAll<HTMLElement>('#tabs button').forEach(b => b.onclick = () => $('app').dataset.v = b.dataset.v);
$('drag').onpointerdown = e => $('drag').setPointerCapture(e.pointerId);
$('drag').onpointermove = e => {
  if ($('drag').hasPointerCapture(e.pointerId)) $('right').style.width = Math.min(75, Math.max(25, (1 - e.clientX / innerWidth) * 100)) + '%';
};


// Lịch sử hội thoại
type Chat = { id: string; title: string; lesson_id: number; created_at: string };
const el = (tag: string, text: string) => { const e = document.createElement(tag); e.textContent = text; return e; };
const check = <T extends { error: { message: string } | null }>(r: T) => { if (r.error) throw new Error(r.error.message); return r; };
async function loadHistory() {
  try {
    const client = await session();
    const { data } = check(await client.from('conversations').select('*').order('created_at', { ascending: false }));
    const q = $<HTMLInputElement>('find').value.toLowerCase();
    $('hist').replaceChildren(...(data as Chat[]).filter(c => (c.title ?? '').toLowerCase().includes(q)).map(c => {
      const row = el('div', ''), open = el('button', `${c.title} (Bài ${c.lesson_id}, ${new Date(c.created_at).toLocaleString('vi-VN')})`), rename = el('button', 'Đổi tên'), del = el('button', 'Xóa');
      open.onclick = async () => {
        if (busy) return;
        const r = check(await client.from('messages').select('role,content').eq('conversation_id', c.id).order('id'));
        lesson = fallback.find(l => l.id === c.lesson_id) ?? { id: c.lesson_id, title: '' };
        reset(); conversation = c.id; history = r.data ?? []; history.forEach(m => add(m.role, m.content));
        $('status').textContent = `Lesson selected: Bài ${lesson.id}`; update(); content(); loadList();
      };
      rename.onclick = () => {
        const i = document.createElement('input'); i.value = c.title;
        i.onchange = async () => { check(await client.from('conversations').update({ title: i.value || c.title }).eq('id', c.id)); loadHistory(); };
        open.replaceWith(i); i.focus();
      };
      del.onclick = async () => {
        if (busy) return;
        if (!confirm('Xóa cuộc trò chuyện này?')) return;
        check(await client.from('conversations').delete().eq('id', c.id)); if (conversation === c.id) reset(); loadHistory();
      };
      row.append(open, rename, del); return row;
    }));
    if (!data?.length) $('hist').textContent = 'Chưa có cuộc trò chuyện.';
  } catch (e) { $('hist').textContent = 'Lỗi: ' + (e as Error).message; }
}
$('openHist').onclick = () => { $('hist_w').hidden = false; loadHistory(); };
$('find').oninput = loadHistory;

// Sổ tay
const draft = $<HTMLTextAreaElement>('draft'), cv = $<HTMLCanvasElement>('cv'), g = cv.getContext('2d')!;
let erasing = false, stack: ImageData[] = [], timer = 0, loaded = false;
const save = () => {
  localStorage.setItem('notebook', JSON.stringify({ note: draft.value, drawing: cv.toDataURL() }));
  clearTimeout(timer);
  timer = window.setTimeout(async () => { try { check(await (await session()).from('notebooks').upsert({ note: draft.value, drawing: cv.toDataURL() })); } catch (e) { console.warn(e); } }, 800);
};
async function counts() {
  try {
    const { data } = check(await (await session()).from('attempts').select('correct'));
    $('ok').textContent = String(data!.filter(a => a.correct).length); $('bad').textContent = String(data!.filter(a => !a.correct).length);
  } catch (e) { console.warn(e); }
}
$('openNote').onclick = async () => {
  $('note_w').hidden = false; counts();
  if (loaded) return; loaded = true;
  let saved = JSON.parse(localStorage.getItem('notebook') ?? 'null');
  if (!saved) try { saved = (await (await session()).from('notebooks').select('note,drawing').maybeSingle()).data; } catch (e) { console.warn(e); }
  if (saved?.note && !draft.value) draft.value = saved.note;
  if (saved?.drawing) { const img = new Image(); img.onload = () => g.drawImage(img, 0, 0); img.src = saved.drawing; }
};
draft.oninput = save;
const pos = (e: PointerEvent): [number, number] => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
const snap = () => { stack.push(g.getImageData(0, 0, cv.width, cv.height)); if (stack.length > 30) stack.shift(); };
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); snap(); g.beginPath(); g.moveTo(...pos(e)); };
cv.onpointermove = e => {
  if (!cv.hasPointerCapture(e.pointerId)) return;
  g.globalCompositeOperation = erasing ? 'destination-out' : 'source-over'; g.strokeStyle = $<HTMLInputElement>('color').value;
  g.lineWidth = erasing ? 14 : 2; g.lineCap = 'round'; g.lineTo(...pos(e)); g.stroke();
};
cv.onpointerup = () => { g.globalCompositeOperation = 'source-over'; save(); };
$('pen').onclick = () => erasing = false; $('erase').onclick = () => erasing = true;
$('undo').onclick = () => { const last = stack.pop(); if (last) { g.putImageData(last, 0, 0); save(); } };
$('clear').onclick = () => { snap(); g.clearRect(0, 0, cv.width, cv.height); save(); };
$('zero').onclick = async () => {
  if (!confirm('Đặt lại số câu đúng/sai?')) return;
  try { check(await (await session()).from('attempts').delete().gte('id', 0)); counts(); $('strength').textContent = ''; } catch (e) { $('strength').textContent = (e as Error).message; }
};
$('review').onclick = async () => {
  $('strength').textContent = 'Đang nhận xét...';
  try { show($('strength'), await call({ mode: 'review' })); } catch (e) { $('strength').textContent = (e as Error).message; }
};
document.querySelectorAll<HTMLElement>('.win').forEach(w => {
  const bar = w.querySelector<HTMLElement>('.bar')!, min = w.querySelector<HTMLElement>('[data-min]');
  let dx = 0, dy = 0;
  w.querySelector<HTMLElement>('[data-x]')!.onclick = () => w.hidden = true;
  if (min) min.onclick = () => { const b = w.querySelector<HTMLElement>('.body')!; b.hidden = !b.hidden; };
  bar.onpointerdown = e => { if ((e.target as HTMLElement).closest('button')) return; bar.setPointerCapture(e.pointerId); dx = e.clientX - w.offsetLeft; dy = e.clientY - w.offsetTop; };
  bar.onpointermove = e => {
    if (!bar.hasPointerCapture(e.pointerId)) return;
    w.style.left = Math.max(0, Math.min(innerWidth - w.offsetWidth, e.clientX - dx)) + 'px';
    w.style.top = Math.max(0, Math.min(innerHeight - w.offsetHeight, e.clientY - dy)) + 'px';
  };
});
update(); loadList();
