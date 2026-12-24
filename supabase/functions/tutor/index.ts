import { createClient } from 'npm:@supabase/supabase-js@2';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const tasks: Record<string, string> = {
  lesson: 'Tự soạn tóm tắt lý thuyết ngắn, 1 ví dụ và 4 bài tập đánh số (không đáp án). Không chép SGK.',
  grade: 'Chấm câu trả lời của học sinh: đúng hay sai và giải thích.',
  hint: 'Chỉ gợi ý bước tiếp theo, tuyệt đối không đưa đáp án.',
  explain: 'Giải từng bước thật kỹ.', simple: 'Diễn đạt lại đơn giản hơn, có ví dụ.',
  theory: 'Trả lời hoặc tóm tắt lý thuyết của bài.', other: 'Làm theo yêu cầu, trong phạm vi việc học Toán.',
};
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: { user } } = await db.auth.getUser(req.headers.get('Authorization')?.replace('Bearer ', '') ?? '');
    if (!user) return json({ error: 'Chưa đăng nhập' }, 401);
    const { mode, lessonId, message = '', history = [] } = await req.json();
    if ((mode !== 'review' && !Object.hasOwn(tasks, mode)) || typeof message !== 'string' || message.length > 2000 || !Array.isArray(history)) return json({ error: 'Yêu cầu không hợp lệ hoặc quá dài (tối đa 2000 ký tự)' }, 400);
    await db.from('api_calls').insert({ user_id: user.id });
    const { count, error } = await db.from('api_calls').select('*', { count: 'exact', head: true }).eq('user_id', user.id).gt('at', new Date(Date.now() - 60000).toISOString());
    if (error) throw error;
    if ((count ?? 0) > 10) return json({ error: 'Bạn gửi quá nhanh, hãy đợi 1 phút' }, 429);
    const lessonTitle = 'ôn tập'; let review = '';
    if (mode === 'review') {
      const { data } = await db.from('attempts').select('lesson_id,question,correct').eq('user_id', user.id).order('id', { ascending: false }).limit(30);
      if ((data?.length ?? 0) < 3) return json({ reply: 'Chưa đủ dữ liệu: hãy nộp ít nhất 3 câu.' });
      review = 'Nhận xét ngắn điểm mạnh, điểm yếu dựa trên các câu đã làm: ' + JSON.stringify(data);
    }
    const { data: lesson } = await db.from('lessons').select('title').eq('id', lessonId).single();
    if (!lesson && !review) return json({ error: 'Không có bài này' }, 404);
    const grading = mode === 'grade';
    const past = history.slice(-8).map((m: { role: string; content: string }) => ({ role: m.role === 'model' ? 'model' : 'user', parts: [{ text: String(m.content).slice(0, 4000) }] }));
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite'}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY')! },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `Bạn là gia sư Toán 8 (KNTT), bài "${lesson?.title ?? lessonTitle}". Trả lời tiếng Việt, không dùng Markdown, công thức đặt trong $...$. ${tasks[mode] ?? review}${grading ? ' Trả JSON {"question": đề bài được chấm (chép ngắn gọn), "correct": boolean, "explanation": string}. Nếu không rõ đề thì question là chuỗi rỗng và hỏi lại.' : ''}` }] },
        contents: [...past, { role: 'user', parts: [{ text: message || 'Thực hiện yêu cầu trên.' }] }],
        ...(grading && { generationConfig: { responseMimeType: 'application/json' } }),
      }),
    });
    if (!res.ok) { console.error(await res.text()); return json({ error: `Gemini lỗi ${res.status}` }, 502); }
    let reply: string = (await res.json()).candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
    if (!reply) return json({ error: 'Gemini không trả lời' }, 502);
    if (grading) {
      const r = JSON.parse(reply);
      if (r.question) await db.from('attempts').upsert({ user_id: user.id, lesson_id: lessonId, question: r.question, correct: !!r.correct }, { onConflict: 'user_id,lesson_id,question', ignoreDuplicates: true });
      reply = r.question ? `${r.correct ? '✅ Đúng' : '❌ Sai'}\n${r.explanation}` : r.explanation;
    }
    return json({ reply });
  } catch (e) { console.error(e); return json({ error: 'Lỗi máy chủ' }, 500); }
});
