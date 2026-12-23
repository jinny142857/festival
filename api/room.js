// 수업 방 서버 (Vercel 함수 + Neon). 데이터베이스 주소는 이 파일 밖의 환경 변수에만 있습니다.
import { neon } from '@neondatabase/serverless';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

let db; const conn = () => db ||= neon(process.env.DATABASE_URL);
const hash = s => createHash('sha256').update(String(s)).digest('hex');
const same = (a, b) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));
const token = () => randomBytes(24).toString('base64url');
class Stop extends Error { constructor(m, status = 400) { super(m); this.status = status; } }
const text = (v, max, what) => { v = typeof v === 'string' ? v.trim() : ''; if (!v || v.length > max) throw new Stop(`${what} 다시 적어 주세요.`); return v; };
const GONE = '그런 방이 없어요. 코드를 다시 확인해 주세요.';

let made = false;
async function tables(sql) {
  if (made) return;
  await sql`create table if not exists px_rooms (code text primary key, owner text not null, created timestamptz not null default now())`;
  await sql`create table if not exists px_members (code text not null references px_rooms on delete cascade, who text not null, name text not null, primary key (code, who))`;
  await sql`create table if not exists px_works (id int generated always as identity primary key, code text not null references px_rooms on delete cascade, who text not null, name text not null, title text not null, size int not null, palette text not null, pixels text not null, status text not null default 'pending', created timestamptz not null default now())`;
  await sql`create index if not exists px_works_code on px_works (code, id)`;
  made = true;
}
// 이어 열기용 열쇠: 교사 비밀번호와 방 코드로 계산한다. 방 데이터를 바꾸지 않아서 원래 창도 그대로 쓸 수 있다.
const spare = code => createHmac('sha256', process.env.TEACHER_KEY).update('room:' + code).digest('base64url');
const owns = async (sql, b) => { const code = String(b.code); if (process.env.TEACHER_KEY && same(b.token ?? '', spare(code))) return (await sql`select 1 from px_rooms where code = ${code}`).length > 0; return (await sql`select 1 from px_rooms where code = ${code} and owner = ${hash(b.token)}`).length > 0; };
const teacher = b => { const key = process.env.TEACHER_KEY; if (!key) throw new Stop('서버에 교사 비밀번호(TEACHER_KEY)가 아직 없어요.', 500); if (!same(b.key ?? '', key)) throw new Stop('교사 비밀번호가 맞지 않아요.', 403); };
const owner = async (sql, b) => { if (!await owns(sql, b)) throw new Stop('수업 방을 찾을 수 없어요. 방을 다시 만들어 주세요.', 403); };
const member = async (sql, b) => { const r = await sql`select name from px_members where code = ${String(b.code)} and who = ${hash(b.token)}`; if (!r.length) throw new Stop('수업이 끝났거나 입장이 풀렸어요. 다시 들어와 주세요.', 403); return r[0].name; };

const actions = {
  /* 교사 */
  async open(sql, b) {
    teacher(b);
    await tables(sql); await sql`delete from px_rooms where created < now() - interval '30 days'`;
    const t = token();
    for (let i = 0; i < 6; i++) { const code = String(randomInt(100000, 1000000)); const r = await sql`insert into px_rooms (code, owner) values (${code}, ${hash(t)}) on conflict do nothing returning code`; if (r.length) return { code, token: t }; }
    throw new Stop('방을 만들지 못했어요. 다시 눌러 주세요.', 500);
  },
  async reopen(sql, b) { teacher(b); const code = String(b.code); await tables(sql); if (!(await sql`select 1 from px_rooms where code = ${code}`).length) throw new Stop(GONE, 404); return { code, token: spare(code) }; },
  async resume(sql, b) { return { ok: await owns(sql, b) }; },
  async watch(sql, b) {
    await owner(sql, b); const code = String(b.code), after = Number.isInteger(b.after) ? b.after : 0;
    const [m, all, fresh] = await Promise.all([sql`select count(*)::int as n from px_members where code = ${code}`, sql`select id, status from px_works where code = ${code} order by id`, sql`select id, name, title, size, palette, pixels, status from px_works where code = ${code} and id > ${after} order by id limit 60`]);
    return { members: m[0].n, all: all.map(w => [w.id, w.status]), fresh };
  },
  async status(sql, b) { await owner(sql, b); if (!['approved', 'returned'].includes(b.status)) throw new Stop('알 수 없는 상태예요.'); await sql`update px_works set status = ${b.status} where code = ${String(b.code)} and id = ${Number(b.id) | 0}`; return {}; },
  async remove(sql, b) { await owner(sql, b); await sql`delete from px_works where code = ${String(b.code)} and id = ${Number(b.id) | 0}`; return {}; },
  async end(sql, b) { await owner(sql, b); await sql`delete from px_rooms where code = ${String(b.code)}`; return {}; },
  /* 학생 */
  async join(sql, b) {
    const code = String(b.code), name = text(b.name, 10, '별명을'); if (!/^\d{6}$/.test(code)) throw new Stop(GONE); await tables(sql);
    if (!(await sql`select 1 from px_rooms where code = ${code}`).length) throw new Stop(GONE, 404);
    const t = typeof b.token === 'string' && b.token.length >= 30 ? b.token : token(), who = hash(t);
    const n = await sql`select count(*)::int as n from px_members where code = ${code} and who <> ${who}`; if (n[0].n >= 200) throw new Stop('방이 가득 찼어요.');
    await sql`insert into px_members (code, who, name) values (${code}, ${who}, ${name}) on conflict (code, who) do update set name = excluded.name`; return { token: t };
  },
  async submit(sql, b) {
    const name = await member(sql, b), code = String(b.code), who = hash(b.token), title = text(b.title, 16, '제목을'), n = b.size;
    if (!Number.isInteger(n) || n < 12 || n > 128 || typeof b.pixels !== 'string' || b.pixels.length !== n * n || !/^[A-Za-z0-9_.-]+$/.test(b.pixels) || typeof b.palette !== 'string' || !/^[0-9a-f]{6}(,[0-9a-f]{6}){0,63}$/.test(b.palette)) throw new Stop('그림을 읽지 못했어요. 다시 보내 주세요.');
    const k = await sql`select count(*)::int as n from px_works where code = ${code} and who = ${who}`; if (k[0].n >= 30) throw new Stop('한 사람이 30작품까지 보낼 수 있어요.');
    await sql`insert into px_works (code, who, name, title, size, palette, pixels) values (${code}, ${who}, ${name}, ${title}, ${n}, ${b.palette}, ${b.pixels})`; return {};
  },
  async mine(sql, b) { await member(sql, b); return { works: await sql`select id, title, status from px_works where code = ${String(b.code)} and who = ${hash(b.token)} order by id` }; },
};
const out = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
export async function POST(req) {
  try {
    const raw = await req.text(); if (raw.length > 40000) throw new Stop('보낸 내용이 너무 커요.', 413);
    let b; try { b = JSON.parse(raw); } catch { throw new Stop('잘못된 요청이에요.'); }
    if (!b || !Object.hasOwn(actions, b.do)) throw new Stop('잘못된 요청이에요.');
    if (!process.env.DATABASE_URL) throw new Stop('서버에 Neon 주소(DATABASE_URL)가 아직 없어요.', 500);
    return out(await actions[b.do](conn(), b));
  } catch (e) { if (e instanceof Stop) return out({ error: e.message }, e.status); console.error(e); return out({ error: '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.' }, 500); }
}
