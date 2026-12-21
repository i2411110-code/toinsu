// ==========================================
// [claim-dashboard.js]
// '청구의 모든 것' 대시보드 Firebase 연동 모듈
//
// [app.js에 추가 필요한 작업 2가지]
// 1) import './claim-dashboard.js'; 를 import 목록에 추가
// 2) Firestore 인스턴스를 전역에 노출:
//      window.__firestoreDb = db;  ← const db = getFirestore(app); 직후에 추가
//
// [Firestore 컬렉션 구조]
//   claims/{userEmail}/records/{docId}
//   각 doc은 claim.js의 ClaimRecord 구조를 따름
//
// [loadComponent 훅 추가]
//   app.js의 loadComponent 함수에 아래 블록 추가:
//
//   if (pageId === 'page-claim-main') {
//       requestAnimationFrame(async () => {
//           const el = document.getElementById('claim-user-name');
//           if (el) el.innerText = window.currentUserDisplayName || '안녕하세요';
//           await window.loadClaimDashboard();  // ← 이 줄 추가
//       });
//   }
//
//   if (pageId === 'page-claim-form') {
//       // 임시저장 목록에서 진입 시 복원 처리
//       // (window.currentDraftId가 세팅된 상태로 navigateTo 호출)
//   }
// ==========================================

// ─── Firestore 헬퍼 (app.js와 동일한 인스턴스 재사용) ───
async function getClaimsCol(userEmail) {
    const { collection } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
    const db = window.__firestoreDb;
    if (!db) throw new Error('Firestore 미초기화. app.js에서 window.__firestoreDb = db; 를 추가하세요.');
    return collection(db, 'claims', userEmail, 'records');
}

// ─── 보관 기간 (90일) ───
// 마지막 저장(updatedAt) 후 90일이 지난 기록은 자동 삭제됩니다.
//  1) 저장 시 expireAt 필드를 기록 → Firestore TTL 정책(필드: expireAt)을 켜면 서버가 알아서 삭제
//  2) 대시보드를 열 때도 만료된 기록을 직접 삭제 (TTL 설정 전 기록/지연 대비)
const CLAIM_RETENTION_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
function _expireTime(r) {
    if (r.expireAt) {
        const t = typeof r.expireAt.toDate === 'function' ? r.expireAt.toDate() : new Date(r.expireAt);
        if (!isNaN(t)) return t.getTime();
    }
    const base = new Date(r.updatedAt || r.createdAt || '');
    return isNaN(base) ? null : base.getTime() + CLAIM_RETENTION_DAYS * DAY_MS;   // expireAt 없는 예전 기록
}
function _isExpired(r) { const t = _expireTime(r); return t !== null && t <= Date.now(); }
function _daysLeftText(r) {
    const t = _expireTime(r); if (t === null) return '';
    const n = Math.max(0, Math.ceil((t - Date.now()) / DAY_MS));
    return `${n}일 후 자동 삭제`;
}

// ─── 날짜 포매터 ───
function fmtClaimDate(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (isNaN(d)) return isoStr;
    return `${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,'0')}.${String(d.getDate()).padStart(2,'0')}`;
}

// ─── 상태 배지 HTML ───
function statusBadge(status) {
    if (status === 'sent') {
        return '<span class="claim-status-chip done" style="background:#F0FDF4; color:#16A34A; font-size:11px; font-weight:800; padding:3px 10px; border-radius:20px;">발송완료</span>';
    }
    return '<span class="claim-status-chip draft" style="background:#FFF7ED; color:#EA580C; font-size:11px; font-weight:800; padding:3px 10px; border-radius:20px;">임시저장</span>';
}

// ==========================================
// [대시보드 메인 로더]
// page-claim-main 화면 진입 시 호출
// ==========================================
window.loadClaimDashboard = async function() {
    const { getAuth } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js");
    const user = getAuth().currentUser;
    if (!user) return;

    try {
        const { getDocs, orderBy, query, doc, deleteDoc } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const col = await getClaimsCol(user.email);
        const snap = await getDocs(query(col, orderBy('updatedAt', 'desc')));
        let records = snap.docs.map(d => ({ id: d.id, ...d.data() }));

        // 90일 지난 기록 정리 (실패해도 목록 표시는 계속)
        const expired = records.filter(_isExpired);
        if (expired.length) {
            await Promise.allSettled(expired.map(r => deleteDoc(doc(window.__firestoreDb, 'claims', user.email, 'records', r.id))));
            records = records.filter(r => !_isExpired(r));
            console.info(`[청구 보관기간] ${CLAIM_RETENTION_DAYS}일 경과 기록 ${expired.length}건 삭제`);
        }

        _updateClaimCounters(records);
        _renderRecentClaims(records);

        // 전역에 캐시 (필터링용)
        window.__claimRecords = records;
    } catch (e) {
        console.error('대시보드 로드 실패:', e);
    }
};

// ─── 카운터 업데이트 ───
function _updateClaimCounters(records) {
    const total  = records.length;
    const drafts = records.filter(r => r.status === 'draft').length;
    const sent   = records.filter(r => r.status === 'sent').length;

    _setText('claim-count-total-all',  total);
    _setText('claim-count-total',      total);
    _setText('claim-count-draft',      drafts);
    _setText('claim-count-sent',       sent);
    // 2705 page-claim-main.htmlC758 C2e4C81c IDC640 B3d9Ae30D654
    _setText('claim-count-temp',       drafts);
    _setText('claim-count-done',       sent);
}

function _setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.innerText = val + '건';
}

// 삭제 버튼 (모든 상태 공통)
function _trashBtn(id) {
    return `<button onclick="event.stopPropagation(); window.deleteClaimRecord('${id}');" title="삭제"
               style="background:none; border:none; color:#EF4444; font-size:18px; cursor:pointer; padding:4px;">
               <i class="bi bi-trash3"></i>
           </button>`;
}

// ─── 최근 청구 리스트 렌더링 ───
function _renderRecentClaims(records) {
    const container = document.getElementById('claim-recent-list');
    if (!container) return;

    if (records.length === 0) {
        container.innerHTML = `
            <div style="text-align:center; padding:32px 0; color:#B0B8C1; font-size:14px; font-weight:500;">
                <i class="bi bi-inbox" style="font-size:28px; display:block; margin-bottom:8px;"></i>
                최근 청구 내역이 없습니다.
            </div>`;
        return;
    }

    // 최신순 최대 5개
    const recent = records.slice(0, 5);
    container.innerHTML = recent.map(r => `
        <div class="claim-recent-row" onclick="window.openClaimRecord('${r.id}', '${r.status}')"
             style="display:flex; align-items:center; justify-content:space-between;
                    padding:14px 0; border-bottom:1px solid #F2F4F6; cursor:pointer;
                    transition: background 0.15s;"
             onmouseover="this.style.background='#F8FAFC'"
             onmouseout="this.style.background='transparent'">
            <div style="display:flex; align-items:center; gap:12px;">
                <div style="width:40px; height:40px; border-radius:50%; background:#EAF2FE;
                            display:flex; align-items:center; justify-content:center;
                            font-size:18px; color:#2563EB; flex-shrink:0;">
                    <i class="bi bi-file-earmark-medical"></i>
                </div>
                <div>
                    <div style="font-size:15px; font-weight:700; color:#191F28; margin-bottom:3px;">
                        ${r.company || '보험사 미정'}
                        ${r.insuredName ? `<span style="font-weight:500; color:#8B95A1; font-size:13px;">· ${r.insuredName}</span>` : ''}
                    </div>
                    <div style="font-size:12px; color:#B0B8C1;">
                        ${r.treatDate ? '진료일 ' + fmtClaimDate(r.treatDate) + ' · ' : ''}
                        ${fmtClaimDate(r.updatedAt)}
                        ${_daysLeftText(r) ? ' · ' + _daysLeftText(r) : ''}
                    </div>
                </div>
            </div>
            <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                ${statusBadge(r.status)}
                ${_trashBtn(r.id)}
                <i class="bi bi-chevron-right" style="color:#CBD5E1;"></i>
            </div>
        </div>
    `).join('');
}

// ─── 청구 레코드 클릭 처리 ───
window.openClaimRecord = function(recordId, status) {
    if (status === 'draft') {
        // 임시저장 → 폼으로 이동하여 복원
        window.currentDraftId = recordId;
        // company는 레코드에서 복원하므로 선택 화면 없이 바로 폼으로
        window.navigateTo('page-claim-form');
    } else {
        // 발송완료 → 상세 모달 또는 별도 페이지 (추후 구현)
        window.openClaimDetailModal(recordId);
    }
};

// ==========================================
// [청구 목록 필터 뷰]
// 각 카운터 클릭 시 호출
// ==========================================
// 목록 팝업: 화면 가운데에 크게 표시 (HTML에 모달이 없으면 만들어서 사용, 있으면 스타일만 가운데/큰 크기로 조정)
function _ensureClaimListModal() {
    let modal = document.getElementById('claim-list-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'claim-list-modal';
        modal.innerHTML = `
            <div style="background:white;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
                    <h3 id="claim-list-modal-title" style="font-size:22px;font-weight:800;margin:0;">목록</h3>
                    <button onclick="window.closeClaimListModal()"
                            style="background:none;border:none;font-size:26px;cursor:pointer;color:#8B95A1;">✕</button>
                </div>
                <div id="claim-list-modal-body"></div>
            </div>`;
        document.body.appendChild(modal);
    }
    // 바깥(배경): 가운데 정렬
    Object.assign(modal.style, {
        position: 'fixed', inset: '0', background: 'rgba(0,0,0,0.5)', zIndex: '1000',
        alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box'
    });
    // 안쪽(패널): 카드 형태로 크게
    const panel = modal.firstElementChild;
    if (panel) Object.assign(panel.style, {
        background: 'white', borderRadius: '20px', width: '100%', maxWidth: '720px',
        maxHeight: '88vh', overflowY: 'auto', padding: '28px 26px 32px', boxSizing: 'border-box',
        boxShadow: '0 20px 60px rgba(0,0,0,0.25)'
    });
    const title = document.getElementById('claim-list-modal-title');
    if (title) title.style.fontSize = '22px';
    if (!modal.__bound) {   // 배경 클릭 / ESC 로 닫기
        modal.addEventListener('click', e => { if (e.target === modal) window.closeClaimListModal(); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') window.closeClaimListModal(); });
        modal.__bound = true;
    }
    return modal;
}

window.showClaimList = async function(filterStatus) {
    // filterStatus: 'all' | 'draft' | 'sent'
    const records = window.__claimRecords || [];
    const filtered = filterStatus === 'all'
        ? records
        : records.filter(r => r.status === filterStatus);

    window.__claimListFilter = filterStatus;
    const modal = _ensureClaimListModal();
    const body  = document.getElementById('claim-list-modal-body');
    const title = document.getElementById('claim-list-modal-title');

    const titleMap = { all: '전체 청구', draft: '임시저장 목록', sent: '발송 완료 목록' };
    if (title) title.innerText = titleMap[filterStatus] || '청구 목록';

    if (filtered.length === 0) {
        body.innerHTML = `
            <div style="text-align:center; padding:56px 0; color:#B0B8C1; font-size:16px;">
                <i class="bi bi-inbox" style="font-size:40px; display:block; margin-bottom:12px;"></i>
                내역이 없습니다.
            </div>`;
    } else {
        body.innerHTML = filtered.map(r => `
            <div class="claim-list-row" onclick="window.openClaimRecord('${r.id}', '${r.status}'); window.closeClaimListModal();"
                 style="display:flex; align-items:center; justify-content:space-between;
                        padding:20px 18px; margin-bottom:10px; background:#F8FAFC;
                        border-radius:14px; cursor:pointer; border:1px solid #F2F4F6;">
                <div>
                    <div style="font-size:18px; font-weight:700; color:#191F28; margin-bottom:6px;">
                        ${r.company || '보험사 미정'}
                        ${r.insuredName ? `<span style="font-weight:500; color:#8B95A1; font-size:15px;">· ${r.insuredName}</span>` : ''}
                    </div>
                    <div style="font-size:14px; color:#8B95A1;">
                        ${r.treatDate ? '진료일 ' + fmtClaimDate(r.treatDate) + ' · ' : ''}저장 ${fmtClaimDate(r.updatedAt)}${_daysLeftText(r) ? ' · ' + _daysLeftText(r) : ''}
                    </div>
                </div>
                <div style="display:flex; align-items:center; gap:8px;">
                    ${statusBadge(r.status)}
                    ${_trashBtn(r.id)}
                </div>
            </div>
        `).join('');
    }

    modal.style.display = 'flex';
};

window.closeClaimListModal = function() {
    const modal = document.getElementById('claim-list-modal');
    if (modal) modal.style.display = 'none';
};

// ─── 기록 삭제 (임시저장·발송완료 공통) ───
window.deleteClaimRecord = async function(recordId) {
    if (!confirm('이 청구 기록을 삭제하시겠습니까?\n삭제하면 복구할 수 없습니다.')) return;
    try {
        const { doc, deleteDoc } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const { getAuth } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js");
        const user = getAuth().currentUser;
        if (!user) return;
        await deleteDoc(doc(window.__firestoreDb, 'claims', user.email, 'records', recordId));

        // 캐시/화면 갱신
        window.__claimRecords = (window.__claimRecords || []).filter(r => r.id !== recordId);
        _updateClaimCounters(window.__claimRecords);
        _renderRecentClaims(window.__claimRecords);
        const modal = document.getElementById('claim-list-modal');
        if (modal && modal.style.display !== 'none') await window.showClaimList(window.__claimListFilter || 'all');
    } catch (e) {
        alert('삭제 실패: ' + e.message);
    }
};
window.deleteDraftRecord = window.deleteClaimRecord;   // 기존 호출부 호환

// ─── 발송완료 상세 모달 (기본 구현 - 추후 팩스 발송 시 확장) ───
window.openClaimDetailModal = function(recordId) {
    const r = (window.__claimRecords || []).find(x => x.id === recordId);
    if (!r) return;
    alert(`[발송완료] ${r.company} · ${r.insuredName}\n진료일: ${r.treatDate || '-'}\n발송일: ${fmtClaimDate(r.faxSentAt) || '-'}`);
};

// ─── 인라인 필터 렌더링 (모달 없는 경우 fallback) ───
function _renderFilteredList(filterStatus, filtered) {
    const container = document.getElementById('claim-recent-list');
    if (!container) return;
    if (filtered.length === 0) {
        container.innerHTML = `<div style="text-align:center;padding:32px 0;color:#B0B8C1;font-size:14px;">내역이 없습니다.</div>`;
        return;
    }
    _renderRecentClaims(filtered);
}

// ==========================================
// [HTML 스니펫 참고 - page-claim-main.html에 아래 요소들이 있어야 합니다]
//
// <!-- 카운터 클릭 가능 영역 -->
// <div onclick="window.showClaimList('all')">
//   전체보기: <span id="claim-count-total-all">0건</span>
// </div>
// <div>전체 청구: <span id="claim-count-total">0건</span></div>
// <div onclick="window.showClaimList('draft')">
//   임시 저장: <span id="claim-count-draft">0건</span>
// </div>
// <div onclick="window.showClaimList('sent')">
//   발송 완료: <span id="claim-count-sent">0건</span>
// </div>
//
// <!-- 최근 청구 리스트 -->
// <div id="claim-recent-list"></div>
//
// <!-- 목록 모달 (선택적, 없으면 인라인 렌더링으로 fallback) -->
// <div id="claim-list-modal" style="display:none; position:fixed; inset:0;
//      background:rgba(0,0,0,0.5); z-index:1000; align-items:flex-end; justify-content:center;">
//   <div style="background:white; border-radius:20px 20px 0 0; width:100%; max-width:480px;
//               max-height:80vh; overflow-y:auto; padding:24px 20px 40px;">
//     <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
//       <h3 id="claim-list-modal-title" style="font-size:18px;font-weight:800;margin:0;">목록</h3>
//       <button onclick="window.closeClaimListModal()"
//               style="background:none;border:none;font-size:22px;cursor:pointer;color:#8B95A1;">✕</button>
//     </div>
//     <div id="claim-list-modal-body"></div>
//   </div>
// </div>
//
// <!-- 임시저장 버튼 (page-claim-form.html에 추가) -->
// <button id="btn-save-draft" onclick="window.saveDraft()"
//         style="width:100%; margin-bottom:10px; padding:14px; background:white;
//                color:#2563EB; border:2px solid #2563EB; border-radius:12px;
//                font-size:15px; font-weight:800; cursor:pointer;">
//   <i class="bi bi-bookmark-fill"></i> 임시저장
// </button>
// ==========================================