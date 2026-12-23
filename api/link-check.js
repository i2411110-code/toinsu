// v474 보험사 전산 링크 점검: 주소 응답만 확인, 로그인 정보 전송 없음
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const links = Array.isArray(req.body && req.body.links) ? req.body.links.slice(0, 40) : [];
  const results = await Promise.all(links.map(async (l) => {
    const name = String(l.name || '').slice(0, 40);
    let url;
    try { url = new URL(String(l.url || '')); } catch (e) { return { name, state: 'bad', desc: '주소 형식 오류' }; }
    if (url.protocol !== 'https:') return { name, state: 'bad', desc: 'https 주소가 아님' };
    const nonce = /NONCE=/i.test(url.search);
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 6000);
      const r = await fetch(url.toString(), { method: 'GET', redirect: 'manual', signal: ctrl.signal,
        headers: { 'User-Agent': 'GaonOne-LinkCheck/1.0' } });
      clearTimeout(timer);
      if (r.status >= 500) return { name, state: 'bad', desc: '서버 오류 응답 ' + r.status };
      if (nonce) return { name, state: 'warn', desc: '주소는 살아 있음 · 로그인 확인 필요 (NONCE)' };
      return { name, state: 'ok', desc: '정상 응답 ' + r.status };
    } catch (e) {
      return { name, state: 'bad', desc: '응답 없음 · 주소 확인 필요' };
    }
  }));
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ checkedAt: new Date().toISOString(), results });
};
