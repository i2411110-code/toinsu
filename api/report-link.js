// 고객 리포트 링크 (v489)
// - 로그인한 설계사가 선택한 분석 카드·멘트만 Firestore에 잠시 보관하고,
//   고객은 링크(필요하면 열람 비밀번호)로 본다. 주민번호·계좌번호는 받지 않는다.
// - 만료된 링크는 열람·상태 확인 시 삭제한다. 물리 자동 삭제를 보장하려면
//   Firebase 콘솔에서 customerReportLinks.expiresAt TTL 정책을 켜야 한다.
import admin from 'firebase-admin';
import crypto from 'crypto';

const COLLECTION = 'customerReportLinks';
const MAX_DATA_BYTES = 850000;

function getAdminApp() {
  if (admin.apps.length) return admin.app();
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT_KEY 환경변수가 설정되지 않았습니다.');
  return admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)) });
}
function db() { return getAdminApp().firestore(); }
function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}
function passwordFields(password) {
  if (!password) return { passwordHash: null, passwordSalt: null };
  const salt = crypto.randomBytes(16).toString('hex');
  return { passwordHash: hashPassword(password, salt), passwordSalt: salt };
}
function checkPassword(doc, password) {
  if (!doc.passwordHash) return true;
  if (!password || !doc.passwordSalt) return false;
  const got = Buffer.from(hashPassword(password, doc.passwordSalt), 'hex');
  const want = Buffer.from(doc.passwordHash, 'hex');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}
function expiryFromDays(days) {
  const n = Number(days);
  const allowed = [3, 7, 30]; // 무제한 없음: 그 외 값은 7일
  const use = allowed.includes(n) ? n : 7;
  return admin.firestore.Timestamp.fromMillis(Date.now() + use * 24 * 60 * 60 * 1000);
}
function isExpired(doc) {
  return !!(doc.expiresAt && doc.expiresAt.toMillis && doc.expiresAt.toMillis() <= Date.now());
}
function validateData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return '리포트 내용이 없어요.';
  const text = JSON.stringify(data);
  if (Buffer.byteLength(text, 'utf8') > MAX_DATA_BYTES) {
    return '내용이 너무 커요. 명함·로고·사진을 줄이거나 항목을 제외해 주세요.';
  }
  // 주민등록번호 형태는 어떤 필드에도 보관하지 않는다.
  if (/\d{6}\s*-\s*[1-4]\d{6}/.test(text)) return '주민등록번호로 보이는 값이 있어 저장할 수 없어요.';
  return '';
}
async function requireUser(req) {
  const header = String(req.headers.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return null;
  try { return await getAdminApp().auth().verifyIdToken(token); } catch (e) { return null; }
}
function publicMeta(id, doc) {
  const d = doc.data || {};
  return {
    id,
    needsPassword: !!doc.passwordHash,
    affiliationShort: d.affiliationShort || '',
    customerName: d.customerName || '',
    greeting: d.greeting || '',
    expiresAt: doc.expiresAt ? doc.expiresAt.toMillis() : null,
    views: doc.views || 0,
    lastViewedAt: doc.lastViewedAt ? doc.lastViewedAt.toMillis() : null,
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const col = db().collection(COLLECTION);

    // ── 정적 이미지(base64 텍스트로 저장된 파일 디코딩) ──
    if (req.method === 'GET' && req.query && req.query.img) {
      const name = String(req.query.img);
      if (!/^[a-z0-9-]+\.(?:jpg|png)$/.test(name)) return res.status(400).send('bad');
      const r = await fetch('https://gaoninsu.vercel.app/icons/' + name);
      if (!r.ok) return res.status(404).send('not found');
      const txt = (await r.text()).trim();
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Content-Type', name.endsWith('.png') ? 'image/png' : 'image/jpeg');
      return res.status(200).send(Buffer.from(txt, 'base64'));
    }

    // ── 공유 미리보기 이미지(로고) ──
    if (req.method === 'GET' && req.query && req.query.og) {
      const snap = await col.doc(String(req.query.og)).get();
      if (!snap.exists || isExpired(snap.data())) return res.status(404).send('not found');
      const logo = String((snap.data().data || {}).shareImage || (snap.data().data || {}).logo || '');
      const m = logo.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
      if (m) {
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('Content-Type', m[1]);
        return res.status(200).send(Buffer.from(m[2], 'base64'));
      }
      // 카카오는 SVG를 받지 않으므로 기본 로고 PNG로 보낸다
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.redirect(302, '/api/report-link?img=share-logo.png');
    }

    // ── 공유 랜딩(메시지 미리보기: 첨부 이미지 + 자세히 보기 버튼) ──
    if (req.method === 'GET' && req.query && req.query.share) {
      const id = String(req.query.share);
      const snap = await col.doc(id).get();
      const origin = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host || 'gaoninsu.vercel.app');
      if (!snap.exists || isExpired(snap.data())) {
        if (snap.exists) await snap.ref.delete().catch(() => {});
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.status(410).send('<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
          + '<body style="font-family:sans-serif;text-align:center;padding:60px 20px;color:#191f28"><h2>링크가 만료됐어요</h2><p style="color:#6b7684">담당자에게 다시 보내달라고 해주세요.</p></body></html>');
      }
      const meta = publicMeta(id, snap.data());
      const title = (meta.affiliationShort ? meta.affiliationShort + ' · ' : '') + '분석 결과';
      const desc = meta.greeting || '분석 결과가 준비됐어요. 눌러서 확인해 주세요.';
      const logo = String((snap.data().data || {}).logo || '');
      const logoHtml = logo
        ? '<img src="' + esc(logo) + '" alt="첨부 이미지" style="display:block;width:100%;max-height:340px;object-fit:contain;background:transparent">'
        : '<div style="font-size:28px;font-weight:900;padding:34px 20px">' + esc(meta.affiliationShort || '분석 결과') + '</div>';
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(200).send('<!doctype html><html lang="ko"><head><meta charset="utf-8">'
        + '<meta name="viewport" content="width=device-width,initial-scale=1">'
        + '<title>' + esc(title) + '</title>'
        + '<meta property="og:type" content="website">'
        + '<meta property="og:title" content="' + esc(title) + '">'
        + '<meta property="og:description" content="' + esc(desc) + '">'
        + '<meta property="og:image" content="' + esc(origin + '/api/report-link?og=' + encodeURIComponent(id) + '&v=' + ((snap.data().updatedAt && snap.data().updatedAt.toMillis) ? snap.data().updatedAt.toMillis() : '')) + '">'
        + '<meta property="og:image:alt" content="' + esc(title) + '">'
        + '<meta property="og:image:width" content="800">'
        + '<meta property="og:image:height" content="800">'
        + '<meta property="og:url" content="' + esc(origin + '/api/report-link?share=' + encodeURIComponent(id)) + '">'
        + '</head><body style="margin:0;font-family:-apple-system,BlinkMacSystemFont,\'Malgun Gothic\',sans-serif;background:#f7f8fa;color:#191f28">'
        + '<main style="max-width:440px;margin:0 auto;padding:28px 18px">'
        + '<section style="background:#fff;border:1px solid #eef0f3;border-radius:20px;overflow:hidden">'
        + '<div style="background:transparent;text-align:center">' + logoHtml + '</div>'
        + '<div style="padding:22px"><b style="font-size:18px">' + esc(meta.customerName ? meta.customerName + '님, 분석 결과가 준비됐어요' : '분석 결과가 준비됐어요') + '</b>'
        + '<p style="color:#6b7684;line-height:1.65;font-size:14px">' + esc(desc) + '</p>'
        + '<a href="/report.html?id=' + encodeURIComponent(id) + '" style="display:block;text-align:center;background:#3182f6;color:#fff;text-decoration:none;font-weight:800;padding:15px;border-radius:14px">자세히 보기</a>'
        + '</div></section></main></body></html>');
    }

    if (req.method === 'GET' && req.query && req.query.id) {
      const snap = await col.doc(String(req.query.id)).get();
      if (!snap.exists) return res.status(404).json({ error: '링크를 찾을 수 없어요.' });
      if (isExpired(snap.data())) { await snap.ref.delete().catch(() => {}); return res.status(410).json({ error: '링크가 만료됐어요.' }); }
      return res.status(200).json(publicMeta(snap.id, snap.data()));
    }

    const body = req.body || {};

    // ── 고객 열람 ──
    if (req.method === 'POST' && body.action === 'view') {
      const snap = await col.doc(String(body.id || '')).get();
      if (!snap.exists) return res.status(404).json({ error: '링크를 찾을 수 없어요.' });
      const doc = snap.data();
      if (isExpired(doc)) { await snap.ref.delete().catch(() => {}); return res.status(410).json({ error: '링크가 만료됐어요. 담당자에게 다시 보내달라고 해주세요.' }); }
      if (!checkPassword(doc, body.password)) {
        return res.status(401).json({ error: '비밀번호가 맞지 않아요.', needsPassword: true });
      }
      await snap.ref.update({
        views: admin.firestore.FieldValue.increment(1),
        lastViewedAt: admin.firestore.FieldValue.serverTimestamp(),
      }).catch(() => {});
      return res.status(200).json({
        data: doc.data,
        expiresAt: doc.expiresAt ? doc.expiresAt.toMillis() : null,
      });
    }

    // ── 이하 설계사 전용 ──
    const user = await requireUser(req);
    if (!user) return res.status(401).json({ error: '로그인이 필요해요.' });

    // 공유 카드 이미지만 갱신(만료·비밀번호·내용 유지): 카톡 전송 직전 자동 재생성용
    if (req.method === 'POST' && body.action === 'shareImage') {
      const snap = await col.doc(String(body.id || '')).get();
      if (!snap.exists) return res.status(404).json({ error: '링크를 찾을 수 없어요.' });
      if (snap.data().ownerUid !== user.uid) return res.status(403).json({ error: '내 링크가 아니에요.' });
      if (isExpired(snap.data())) { await snap.ref.delete().catch(() => {}); return res.status(410).json({ error: '링크가 만료됐어요.' }); }
      const shareImage = String(body.shareImage || '');
      if (!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(shareImage) || shareImage.length > 400000) {
        return res.status(400).json({ error: '카드 이미지가 올바르지 않아요.' });
      }
      await snap.ref.update({
        'data.shareImage': shareImage,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      return res.status(200).json({ ok: true });
    }

    if (req.method === 'POST' && body.action === 'create') {
      const err = validateData(body.data);
      if (err) return res.status(400).json({ error: err });
      // 내 만료 링크 정리
      const mine = await col.where('ownerUid', '==', user.uid).limit(50).get().catch(() => null);
      if (mine) {
        const batch = db().batch();
        let dirty = false;
        mine.forEach((s) => { if (isExpired(s.data())) { batch.delete(s.ref); dirty = true; } });
        if (dirty) await batch.commit().catch(() => {});
      }
      const id = crypto.randomBytes(18).toString('base64url');
      const now = admin.firestore.FieldValue.serverTimestamp();
      const doc = {
        ownerUid: user.uid,
        ownerEmail: user.email || '',
        data: body.data,
        expiresAt: expiryFromDays(body.days),
        views: 0,
        lastViewedAt: null,
        createdAt: now,
        updatedAt: now,
        ...passwordFields(body.password),
      };
      await col.doc(id).set(doc);
      return res.status(200).json({
        id,
        expiresAt: doc.expiresAt ? doc.expiresAt.toMillis() : null,
        views: 0,
      });
    }

    if (req.method === 'POST' && body.action === 'status') {
      const snap = await col.doc(String(body.id || '')).get();
      if (!snap.exists) return res.status(404).json({ error: '링크를 찾을 수 없어요.' });
      if (snap.data().ownerUid !== user.uid) return res.status(403).json({ error: '내 링크가 아니에요.' });
      if (isExpired(snap.data())) { await snap.ref.delete().catch(() => {}); return res.status(410).json({ error: '링크가 만료됐어요.' }); }
      return res.status(200).json(publicMeta(snap.id, snap.data()));
    }

    if (req.method === 'PUT') {
      const snap = await col.doc(String(body.id || '')).get();
      if (!snap.exists) return res.status(404).json({ error: '링크를 찾을 수 없어요.' });
      if (snap.data().ownerUid !== user.uid) return res.status(403).json({ error: '내 링크가 아니에요.' });
      const err = validateData(body.data);
      if (err) return res.status(400).json({ error: err });
      const patch = {
        data: body.data,
        expiresAt: expiryFromDays(body.days),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      if (body.passwordMode === 'none') Object.assign(patch, passwordFields(''));
      else if (body.passwordMode === 'set') Object.assign(patch, passwordFields(body.password));
      await snap.ref.update(patch);
      return res.status(200).json({
        id: snap.id,
        expiresAt: patch.expiresAt ? patch.expiresAt.toMillis() : null,
        views: snap.data().views || 0,
      });
    }

    if (req.method === 'DELETE') {
      const snap = await col.doc(String(body.id || (req.query && req.query.id) || '')).get();
      if (!snap.exists) return res.status(404).json({ error: '링크를 찾을 수 없어요.' });
      if (snap.data().ownerUid !== user.uid) return res.status(403).json({ error: '내 링크가 아니에요.' });
      await snap.ref.delete();
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: '지원하지 않는 요청이에요.' });
  } catch (e) {
    console.error('[report-link]', e);
    return res.status(500).json({ error: '링크 처리 중 오류가 생겼어요.' });
  }
}
