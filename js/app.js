// ==========================================
// 1. Firebase 동적 Import (Pure HTML/JS 환경 호환 - window 전역 방식)
// claim-coords.js / claim.js / report.js / claim-dashboard.js 는
// index.html에서 <script src="..."> 태그로 직접 로드됩니다.
// ==========================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
// ✅ 끝부분에 sendPasswordResetEmail이 추가되었습니다.
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut, sendPasswordResetEmail, signInWithCustomToken, deleteUser, reauthenticateWithCredential, EmailAuthProvider } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, increment, deleteDoc, deleteField } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { checkAndPromptUserName } from './name-input-modal.js';
// ==========================================
// 2. 전역 변수 세팅 (Import가 모두 끝난 뒤에 와야 함!)
// ==========================================
window.globalClientRegistry = {};
window.currentUserSchedules = [];
let currentModalTargetName = "";

// 3. 파이어베이스 설정
const firebaseConfig = {
    apiKey: "AIzaSyA1GU9E5WuFUPIyT4Ma4_crArdANpCMQfs",
// ... (이 아래 코드는 그대로 두시면 됩니다!) ...
    authDomain: "gaon-f3399.firebaseapp.com",
    projectId: "gaon-f3399",
    storageBucket: "gaon-f3399.firebasestorage.app",
    messagingSenderId: "870111782359",
    appId: "1:870111782359:web:d6d3eeb441d1ac06169792",
    measurementId: "G-JCW1K0YNZ3"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

window.__firestoreDb = db;

let currentUserEmail = "";
const MASTER_INVITE_CODE = "gaon2026";

// ── 서비스 이용약관 (2026.12.23 개정: 고객 리포트 링크) ──
const TERMS_VERSION = "2026-12-23";
const TERMS_TEXT = `서비스 이용약관
버전 2026-12-23 · 시행일 2026년 12월 23일

제1조 (목적)
본 약관은 가온 원 서비스(이하 "서비스")의 이용과 관련하여 운영자와 회원 간의 권리, 의무 및 책임사항, 기타 필요한 사항을 규정함을 목적으로 합니다. 운영자 문의는 서비스 내 고객센터(카카오 오픈채팅 https://open.kakao.com/o/sZoxSRGh)를 통해 접수합니다.

제2조 (용어의 정의)
① "서비스"란 보험설계사 등 회원의 업무를 지원하는 온라인 도구로, 고객관리, 일정·메모, 보험금 청구 양식 작성과 PDF 생성, 보장분석, 보험 판례·약관 조회, 실비계산, 자료, 게임 등 운영자가 제공하는 기능을 포함합니다.
② "회원"이란 본 약관에 동의하고 서비스 이용계약을 체결한 자를 의미합니다.
③ "아이디"란 회원 식별을 위해 사용하는 이메일 주소를 의미합니다.

제3조 (약관의 효력 및 변경)
① 본 약관은 서비스 화면에 게시하거나 기타 방법으로 회원에게 공지함으로써 효력이 발생합니다.
② 운영자는 관련법령을 위배하지 않는 범위에서 본 약관을 개정할 수 있으며, 개정 시 적용일자 및 개정사유를 명시하여 적용일자 7일 전부터 공지합니다. 회원에게 불리하거나 중요한 변경은 30일 전부터 공지하고, 필요한 경우 별도 동의를 받습니다.
③ 회원이 개정약관에 동의하지 않는 경우 이용계약을 해지할 수 있습니다.

제4조 (회원가입 및 자격)
① 회원가입은 운영자가 정한 양식에 따라 정보를 기입하고 본 약관 및 개인정보 수집·이용 동의에 동의함으로써 신청합니다. 추천인 코드 등 운영자가 정한 가입 요건이 적용될 수 있습니다.
② 운영자는 회원의 보험설계사 자격 자체를 확인하지 않으며, 자격번호를 수집하지 않습니다. 회원은 본인의 자격과 소속 정보를 정확히 유지해야 합니다.
③ 운영자는 타인 정보 도용, 허위 정보 기재, 가입 요건 미충족 등 사유가 있는 경우 가입을 거절하거나 이용계약을 해지할 수 있습니다.
④ 회원가입 신청은 만 19세 이상인 자에 한합니다.

제5조 (서비스의 내용과 승인제)
① 서비스는 고객관리·일정·메모, 청구 양식 작성·PDF 생성, 보장분석, 판례·약관 조회, 실비계산, 자료 제공, 게임 등을 포함합니다.
② 운영자는 보험사에 고객 정보나 청구 문서를 직접 전송·발송하지 않습니다. 문서 제출과 보험사 전산 이용은 회원이 직접 수행하고 그 결과를 확인해야 합니다.
③ 일부 기능은 운영자 승인 후 이용할 수 있습니다. 운영자는 신청 내용과 서비스 운영 기준에 따라 승인을 거절하거나, 사유 발생 시 승인을 해제할 수 있습니다.
④ 운영자는 서비스 내용을 변경할 수 있으며, 중요한 변경은 회원에게 공지합니다.

제6조 (기기 전용 저장과 백업)
① 고객 정보, 메모, 개인 일정, 보험사 계정 정보 등 일부 정보는 회원의 기기(브라우저)에만 저장되며 운영자 서버로 전송되지 않습니다.
② 기기 분실·교체, 브라우저 데이터 삭제 등으로 기기 저장 정보가 사라지면 운영자가 복구할 수 없습니다. 백업과 암호화 파일 보관·이동은 회원의 책임입니다.
③ 회원이 입력하는 고객 정보에 대한 적법한 수집·이용 동의 확보와 관리 책임은 회원에게 있습니다. 민감정보와 주민등록번호 등 고유식별정보는 필요한 경우에만 최소한으로 입력하고, 법령과 소속 기관의 기준을 따라야 합니다.
④ 다만 회원이 고객 리포트 링크 기능을 이용하는 경우, 회원이 선택한 분석 결과·카드·멘트와 담당자 정보·로고·사진 등 링크에 넣기로 한 내용만 고객 안내 페이지 제공을 위해 운영자 서버(Firebase)에 임시 보관됩니다. 보관 기간은 회원이 정한 유효기간(3일·7일·30일)까지이며, 기간이 지나거나 회원이 링크를 끄면 고객이 더 이상 열 수 없고 해당 내용은 삭제됩니다. 링크 주소를 아는 사람은 열람할 수 있으므로, 필요한 경우 열람 비밀번호를 설정해야 합니다. 주민등록번호·계좌번호는 링크 내용에 넣지 않으며, 고객에게 링크를 보내는 것과 그에 필요한 동의 확보 책임은 회원에게 있습니다.

제7조 (서비스 이용)
① 서비스는 연중무휴 1일 24시간 이용을 원칙으로 합니다. 다만 운영상·기술상 사유로 일시 중단될 수 있습니다.
② 회원은 아이디와 비밀번호를 제3자에게 양도·대여할 수 없으며, 계정 관리 소홀로 인한 피해는 회원이 부담합니다.

제8조 (이용계약의 해지)
① 회원은 서비스 내 회원탈퇴 기능 또는 고객센터를 통해 이용계약을 해지할 수 있습니다.
② 운영자는 회원이 본 약관의 의무를 위반한 경우 이용계약을 해지할 수 있습니다.
③ 탈퇴 시 서버에 저장된 계정 정보는 개인정보 처리방침에 따라 처리되며, 기기에 저장된 정보는 회원이 직접 삭제해야 합니다.

제9조 (회원의 의무)
회원은 다음 행위를 하여서는 안 됩니다.
1. 타인의 개인정보를 도용·무단 이용하는 행위
2. 보험사기, 명의도용 등 관계법령을 위반하는 행위
3. 서비스 운영을 방해하거나 시스템에 무단 접근하는 행위
4. 고객 정보를 서비스 외 목적으로 사용하거나 유출하는 행위
5. 기타 공서양속에 반하거나 운영자의 정당한 운영을 방해하는 행위

제10조 (운영자의 의무와 개인정보 보호)
① 운영자는 안정적인 서비스 제공을 위해 노력합니다.
② 개인정보 처리에 관한 사항은 개인정보 수집·이용 동의와 별도로 정한 개인정보 처리방침에 따릅니다.
③ 운영자는 회원 의견이나 불만을 처리하기 위해 고객센터를 운영합니다.

제11조 (서비스 변경 및 중단)
운영자는 운영상·기술상 필요에 따라 서비스의 전부 또는 일부를 변경하거나 중단할 수 있으며, 중요한 경우 사전에 공지합니다.

제12조 (책임의 제한)
① 운영자는 천재지변, 정전, 통신장애 등 운영자의 귀책사유가 아닌 사유로 서비스를 제공할 수 없는 경우 책임이 제한될 수 있습니다.
② 운영자는 회원이 입력한 정보의 정확성을 보증하지 않으며, 입력 오류와 문서 제출 결과에 대한 확인 책임은 회원에게 있습니다.
③ 운영자는 회원과 보험사·소속 기관·제3자 간의 거래·분쟁에 개입하지 않습니다.

제13조 (분쟁해결 및 관할법원)
① 본 약관에 명시되지 않은 사항은 관계법령 및 상관례에 따릅니다.
② 분쟁 발생 시 우선 상호 협의하며, 협의가 이루어지지 않을 경우 민사소송법상 관할법원을 관할법원으로 합니다.

부칙
본 약관은 2026년 12월 23일부터 시행합니다.`;

// ── 개인정보 수집·이용 동의 (2026.12.23 개정: 고객 리포트 링크) ──
const PRIVACY_TERMS_VERSION = "2026-12-23";
const PRIVACY_TERMS_TEXT = `개인정보 수집·이용 동의
버전 2026-12-23 · 시행일 2026년 12월 23일

[필수] 개인정보 수집·이용 동의

운영자는 가온 원 서비스 제공을 위하여 아래와 같이 개인정보를 수집·이용합니다.

1. 수집 항목과 목적
- 필수 항목: 이메일, 비밀번호, 성명, 휴대전화번호, 소속
  목적: 회원 가입·본인 식별, 서비스 제공, 승인 심사, 문의 응대, 공지 전달, 부정이용 방지
  비밀번호는 인증 서비스에서 암호화되어 처리되며 운영자가 열람할 수 없습니다.
- 카카오 로그인 시: 카카오 계정 식별자 등 카카오가 회원의 동의 범위에서 제공하는 정보
  목적: 간편 로그인, 회원 식별
- 자동 수집 항목: 접속 기록(IP, 기기·브라우저 정보), 서비스 이용 기록, 동의 일시·버전
  목적: 서비스 운영, 보안, 부정이용 방지, 통계
- 서비스 이용 중 생성되는 정보: 승인 신청·승인 상태, 공지 일정, 게임 닉네임·기록, 게시글·문의 내용
  목적: 해당 기능 제공과 운영
- 고객 리포트 링크 이용 시: 회원이 링크에 넣기로 선택한 분석 결과·카드·멘트, 고객 이름, 담당자 이름·소속·전화번호, 로고·담당자 사진, 열람 횟수·마지막 열람 일시
  목적: 고객 안내 페이지(링크) 제공과 열람 확인
  보유 기간: 회원이 정한 유효기간(3일·7일·30일)까지. 기간이 지나거나 회원이 링크를 끄면 열람할 수 없게 되고 해당 내용은 삭제됩니다. 주민등록번호·계좌번호는 수집·보관하지 않습니다.

2. 기기에만 저장되는 정보
고객 정보, 메모, 개인 일정, 보험사 계정 정보는 회원의 기기(브라우저)에만 저장되며 운영자 서버로 전송되지 않습니다. 다만 고객 리포트 링크를 만들 때 회원이 선택한 내용은 위 1항의 범위에서 서버에 임시 보관됩니다. 기기 분실, 브라우저 데이터 삭제 시 복구할 수 없으며 백업은 회원의 책임입니다. 회원이 입력하는 고객 정보에 대한 적법한 동의 확보와 관리 책임은 회원에게 있으며, 민감정보·주민등록번호 입력 시 관련 법령과 소속 기관 기준을 따라야 합니다.

3. 보유 기간과 파기
회원 탈퇴 또는 동의 철회 시 계정 정보는 지체 없이 삭제합니다. 다만 관계법령상 보존 의무가 있거나 부정이용 방지를 위해 필요한 기록은 필요한 범위에서 보관한 뒤 파기합니다. 게시글·게임 기록 등 서비스 이용 중 생성된 정보는 탈퇴 시 삭제하거나 개인을 식별할 수 없도록 처리할 수 있으며, 기기에 저장된 정보는 회원이 직접 삭제해야 합니다.

4. 처리 위탁과 국외 이전
서비스 제공을 위해 Firebase(Google, 회원 인증·데이터 저장), Vercel(호스팅), 카카오(간편 로그인) 등 외부 서비스를 이용합니다. 이 과정에서 개인정보가 국외 서버에서 처리될 수 있습니다. 처리 국가와 세부 항목은 각 서비스 설정에 따라 달라질 수 있으며, 확정·변경 시 개인정보 처리방침을 통해 안내합니다.

5. 제3자 제공
운영자는 회원의 개인정보를 보험사에 직접 전송하지 않습니다. 청구서 등 문서의 제출은 회원이 직접 수행합니다. 자동 전송 기능이 도입되는 경우 별도 동의를 받습니다.

6. 권리와 행사 방법
회원은 개인정보 열람·정정·삭제·처리정지·동의 철회를 요청할 수 있습니다. 요청은 서비스 내 고객센터(카카오 오픈채팅 https://open.kakao.com/o/sZoxSRGh)를 통해 접수하며, 개인정보 보호 관련 문의도 같은 경로로 접수합니다. 필수 동의 철회 시 서비스 이용이 제한되며 회원 탈퇴로 이어질 수 있습니다.

7. 안전조치
운영자는 승인제를 통한 기능 접근 제한, 인증 서비스의 암호화 처리 등 개인정보 보호를 위한 조치를 적용합니다. 보험사 계정 정보는 회원의 기기에 암호화되어 저장됩니다.

8. 동의 거부 권리
동의를 거부할 수 있으나, 필수 항목 거부 시 회원가입과 서비스 이용이 제한됩니다.

부칙
본 동의서는 2026년 12월 23일부터 시행합니다.`;

const PRIVACY_POLICY_TEXT = `개인정보 처리방침
버전 2026-12-23 · 시행일 2026년 12월 23일

운영자는 가온 원 서비스 회원의 개인정보를 아래와 같이 처리합니다.

1. 처리 목적과 항목
- 회원 가입·본인 식별, 서비스 제공, 승인 심사, 문의 응대, 공지 전달, 부정이용 방지: 이메일, 비밀번호(인증 서비스에서 암호화 처리, 운영자 열람 불가), 성명, 휴대전화번호, 소속
- 카카오 로그인: 카카오 계정 식별자 등 카카오가 회원의 동의 범위에서 제공하는 정보
- 서비스 운영·보안·통계: 접속 기록(IP, 기기·브라우저 정보), 서비스 이용 기록, 동의 일시·버전
- 기능 제공: 승인 신청·승인 상태, 공지 일정, 게임 닉네임·기록, 게시글·문의 내용
- 고객 리포트 링크: 회원이 링크에 넣기로 선택한 분석 결과·카드·멘트, 고객 이름, 담당자 이름·소속·전화번호, 로고·담당자 사진, 열람 횟수·마지막 열람 일시 (유효기간 3일·7일·30일, 만료·링크 끄기 시 열람 불가·삭제, 주민등록번호·계좌번호는 보관하지 않음)

2. 기기에만 저장되는 정보
고객 정보, 메모, 개인 일정, 보험사 계정 정보는 회원의 기기(브라우저)에만 저장되며 운영자 서버로 전송되지 않습니다. 다만 고객 리포트 링크를 만들 때 회원이 선택한 내용은 위 1항의 범위에서 서버에 임시 보관됩니다. 브라우저 저장소(localStorage 등)에는 로그인 이메일 기억, 화면 설정, 기기 데이터가 저장될 수 있습니다.

3. 보유 기간과 파기
회원 탈퇴 또는 동의 철회 시 계정 정보는 지체 없이 삭제합니다. 관계법령상 보존 의무가 있거나 부정이용 방지를 위해 필요한 기록은 필요한 범위에서 보관한 뒤 파기합니다. 기기에 저장된 정보는 회원이 직접 삭제해야 합니다.

4. 제3자 제공
운영자는 회원의 개인정보를 보험사에 직접 전송하지 않습니다. 문서 제출은 회원이 직접 수행합니다.

5. 처리 위탁과 국외 이전
Firebase(Google, 회원 인증·데이터 저장), Vercel(호스팅), 카카오(간편 로그인) 등 외부 서비스를 이용하며, 이 과정에서 개인정보가 국외 서버에서 처리될 수 있습니다. 처리 국가와 세부 항목은 각 서비스 설정에 따라 달라질 수 있으며, 확정·변경 시 본 방침을 통해 안내합니다. 날씨·뉴스·환율 등 외부 정보 조회 시 회원의 개인정보를 해당 제공자에게 전송하지 않습니다.

6. 정보주체의 권리
회원은 개인정보 열람·정정·삭제·처리정지·동의 철회를 요청할 수 있습니다. 요청과 개인정보 보호 관련 문의는 서비스 내 고객센터(카카오 오픈채팅 https://open.kakao.com/o/sZoxSRGh)를 통해 접수합니다.

7. 안전조치
승인제를 통한 기능 접근 제한, 인증 서비스의 암호화 처리, 기기 내 보험사 계정 암호화 저장 등의 조치를 적용합니다.

8. 방침 변경
본 방침이 변경되는 경우 서비스 화면에 공지하며, 중요한 변경은 필요한 경우 별도 동의를 받습니다.

부칙
본 방침은 2026년 12월 23일부터 시행합니다.`;

/* ==========================================
   카카오 로그인 (Redirect 방식 — 2026-07-24 카카오 팝업 로그인 지원 종료에 따라 전환)
   - KAKAO_JS_KEY는 카카오 개발자 콘솔 > 내 애플리케이션 > 앱 키 > "JavaScript 키" 값입니다.
     (로그인은 가온 원 앱, 고객 리포트 카드 공유는 공유 전용 앱을 따로 씁니다. 두 앱 모두 JavaScript SDK 도메인에 배포 도메인이 등록돼 있어야 하고, 공유 앱은 제품 링크 관리에도 등록돼 있어야 합니다.)
   - 카카오 개발자 콘솔 > 카카오 로그인 > Redirect URI 메뉴에 아래 KAKAO_REDIRECT_URI 값을
     "정확히 그대로" 등록해야 합니다.
   - 카카오 개발자 콘솔 > 앱 설정 > 플랫폼에 이 사이트의 실제 배포 도메인을 등록해야 합니다.
========================================== */
const KAKAO_JS_KEY = 'fe63758ba86171a9aa4341f1a6ae2052'; // 가온 원 카카오 앱 JavaScript 키 (카카오 로그인 전용)
const KAKAO_SHARE_JS_KEY = '3265699a3702433bad5b76e2cf36fa69'; // 공유 전용 카카오 앱 JavaScript 키 (카드 하단 앱 이름 분리용)
const KAKAO_REDIRECT_URI = 'https://gaoninsu.vercel.app/'; // 진입 경로(/, /index.html, PWA)에 따라 달라지면 KOE006이 나므로 고정

// 카카오 SDK는 한 번에 하나의 앱으로만 초기화되므로, 로그인/공유 직전에 필요한 앱으로 전환한다.
// 공유 후에는 공유 앱 상태로 남아 있어도 다음 카카오 로그인 직전에 로그인 앱으로 되돌린다.
let gaonKakaoCurrentKey = '';
function gaonEnsureKakaoApp(key) {
    if (!window.Kakao) return false;
    try {
        if (window.Kakao.isInitialized() && gaonKakaoCurrentKey === key) return true;
        if (window.Kakao.isInitialized() && typeof window.Kakao.cleanup === 'function') {
            window.Kakao.cleanup();
        }
        if (window.Kakao.isInitialized() && gaonKakaoCurrentKey && gaonKakaoCurrentKey !== key) {
            // cleanup이 없거나 실패하면 그대로 다시 초기화해 본다
            try { window.Kakao.init(key); } catch (e2) { return false; }
            gaonKakaoCurrentKey = key;
            return window.Kakao.isInitialized();
        }
        window.Kakao.init(key);
        gaonKakaoCurrentKey = key;
        return window.Kakao.isInitialized();
    } catch (e) {
        return false;
    }
}
// 로그인 앱은 로그인 직전에만 초기화한다(공유 앱 전환 실패 방지)

// 고객 리포트 카드 공유는 공유 전용 앱으로 보낸다(로그인 앱 이름이 카드 하단에 뜨지 않게).
window.gaonKakaoShareSendDefault = function(feed) {
    if (!window.Kakao) throw new Error('카카오 SDK 없음');
    if (!gaonEnsureKakaoApp(KAKAO_SHARE_JS_KEY)) throw new Error('공유 앱 초기화 실패');
    if (window.Kakao.Share && window.Kakao.Share.sendDefault) {
        window.Kakao.Share.sendDefault(feed);
        return true;
    }
    if (window.Kakao.Link && window.Kakao.Link.sendDefault) {
        window.Kakao.Link.sendDefault(feed);
        return true;
    }
    return false;
};

window.gaonKakaoBindDefaultButton = function(container, feed) {
    if (!window.Kakao || !gaonEnsureKakaoApp(KAKAO_SHARE_JS_KEY)) return false;
    try {
        var opts = { container: container };
        Object.keys(feed).forEach(function(k){ opts[k] = feed[k]; });
        window.Kakao.Share.createDefaultButton(opts);
        return true;
    } catch (e) { return false; }
};

window.handleKakaoLogin = function() {
    const errorMsg = document.getElementById('kakao-login-error');
    if (errorMsg) { errorMsg.style.display = 'none'; errorMsg.innerText = ''; }

    if (!window.Kakao) {
        if (errorMsg) { errorMsg.innerText = '❌ 카카오 SDK를 불러오지 못했습니다. 새로고침 후 다시 시도해주세요.'; errorMsg.style.display = 'block'; }
        return;
    }

    // 공유 전용 앱으로 전환된 상태일 수 있어 로그인 앱으로 되돌린 뒤 진행합니다.
    if (!gaonEnsureKakaoApp(KAKAO_JS_KEY)) {
        if (errorMsg) { errorMsg.innerText = '❌ 카카오 SDK 초기화에 실패했습니다. 새로고침 후 다시 시도해주세요.'; errorMsg.style.display = 'block'; }
        return;
    }
    // 팝업 대신 페이지 전체가 카카오 로그인 화면으로 이동했다가 redirectUri로 돌아옵니다.
    window.Kakao.Auth.authorize({
    redirectUri: KAKAO_REDIRECT_URI,
    scope: 'profile_nickname,account_email'
});
};

// 카카오 로그인 화면에서 돌아왔을 때 (?code=... 붙어서 리다이렉트됨) 처리
(async function handleKakaoRedirectCallback() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const kakaoError = params.get('error');
    const errorMsg = document.getElementById('kakao-login-error');

    if (kakaoError) {
        history.replaceState(null, '', window.location.pathname);
        if (errorMsg) { errorMsg.innerText = '❌ 카카오 로그인이 취소되었거나 실패했습니다.'; errorMsg.style.display = 'block'; }
        return;
    }
    if (!code) return;

    // 새로고침 시 인가 코드가 재사용되어 에러나지 않도록 URL에서 즉시 제거
    history.replaceState(null, '', window.location.pathname);

    try {
        const res = await fetch('/api/kakao-auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, redirectUri: KAKAO_REDIRECT_URI })
        });
        const data = await res.json();
        if (!res.ok) {
            if (errorMsg) {
                errorMsg.innerText = '❌ 카카오 로그인 실패: ' + (data.error || '알 수 없는 오류');
                errorMsg.style.display = 'block';
            }
            return;
        }
                await signInWithCustomToken(auth, data.token);
        await checkAndPromptUserName(db, data.email, data.displayName);
        document.getElementById('auth-overlay').style.display = 'none';
    } catch (err) {
        if (errorMsg) {
            errorMsg.innerText = '❌ 카카오 로그인 처리 중 오류가 발생했습니다.';
            errorMsg.style.display = 'block';
        }
    }
})();

async function loadUserIntegratedData(email) {
    currentUserEmail = email;
    if (window.GaonCrm) window.GaonCrm.beginLoad(email);
    window.__currentUserEmail = email;
    window.currentUserAffiliation = '';
    window.currentUserPhone = '';
    if(document.getElementById('user-private-title')) {
        document.getElementById('user-private-title').innerText = email + " 전용 제어실";
    }
    const docRef = doc(db, "users_portal", email);
    try {
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            const data = docSnap.data();
            window.globalClientRegistry = {};
            if (window.GaonCrm) await window.GaonCrm.setServerData(email, data);
            // ✅ 이름 저장해두기
window.currentUserDisplayName = data.displayName || email.split('@')[0];
            window.currentUserAffiliation = data.affiliation || '';
            window.currentUserPhone = data.phone || '';
            window.__baseSchedulesJson = JSON.stringify(window.currentUserSchedules || []);
            window.__baseMemo = (window.GaonCrm && window.GaonCrm.state.memo) || "";
        } else {
            window.globalClientRegistry = {};
            if (window.GaonCrm) await window.GaonCrm.setServerData(email, {});
            window.__baseSchedulesJson = JSON.stringify(window.currentUserSchedules || []);
            window.__baseMemo = (window.GaonCrm && window.GaonCrm.state.memo) || "";
        }
    } catch (error) {
        console.error("데이터 로드 실패:", error);
        if (window.GaonCrm) await window.GaonCrm.setLoadFailed(email);
    }
    // v459: 소속 로드 후 고객관리 목록 재렌더 (실손 청구 열이 수정 버튼으로 보이던 문제)
    window.dispatchEvent(new CustomEvent('gaon-profile-updated', { detail: { affiliation: window.currentUserAffiliation || '', phone: window.currentUserPhone || '' } }));
}
window.__reloadUserIntegratedData = function () {
    return currentUserEmail ? loadUserIntegratedData(currentUserEmail) : Promise.resolve();
};

let _registrySyncQueue = Promise.resolve();
function syncRegistryToDatabase() {
    // 같은 기기의 동시 저장이 서로 충돌로 오인되지 않게 순서대로 실행
    const run = _registrySyncQueue.then(() => _syncRegistryToDatabaseOnce());
    _registrySyncQueue = run.catch(() => {});
    return run;
}
async function _syncRegistryToDatabaseOnce() {
    if(!currentUserEmail) return;
    // 고객 정보·할 일·메모는 이 기기 브라우저에만 저장한다 (Firebase 저장 없음).
    if (!window.GaonCrm) throw new Error('고객관리 모듈을 불러오지 못했어요. 새로고침 후 다시 시도해 주세요.');
    await window.GaonCrm.saveLocal();
    window.__baseSchedulesJson = JSON.stringify(window.currentUserSchedules || []);
    window.__baseMemo = window.GaonCrm.state.memo || "";
}

async function updateVisitCounter(email) {
    // 🚫 집계에서 제외할 이메일 목록
    const excludedEmails = ['dlsqh814@naver.com'];
    const isExcluded = excludedEmails.includes(email);

   const now = new Date();
    const today = now.getFullYear() + '-'
        + String(now.getMonth() + 1).padStart(2, '0') + '-'
        + String(now.getDate()).padStart(2, '0');
    const statsRef = doc(db, "site_stats", "visit_counter");
    try {
        const snap = await getDoc(statsRef);
        if (!snap.exists()) {
            // 최초 문서 생성 시
            if (!isExcluded) {
                await setDoc(statsRef, { total: 1, lastDate: today, todayCount: 1 });
            }
            document.getElementById('count-today').innerText = isExcluded ? 0 : 1;
            document.getElementById('count-total').innerText = isExcluded ? 0 : 1;
        } else {
            const data = snap.data();
            const isNewDay = data.lastDate !== today;
            
            if (!isExcluded) {
                // [1] 일반 사원/고객: DB 카운트 올리고 화면 갱신
                if (isNewDay) {
                    // 새로운 날인 경우: 오늘 카운트를 1로 초기화하고 날짜 갱신
                    await updateDoc(statsRef, {
                        total: increment(1),
                        todayCount: 1,
                        lastDate: today
                    });
                    document.getElementById('count-today').innerText = 1;
                    document.getElementById('count-total').innerText = (data.total || 0) + 1;
                } else {
                    // 같은 날인 경우: 기존 카운트 누적
                    await updateDoc(statsRef, {
                        total: increment(1),
                        todayCount: increment(1)
                    });
                    document.getElementById('count-today').innerText = (data.todayCount || 0) + 1;
                    document.getElementById('count-total').innerText = (data.total || 0) + 1;
                }
            } else {
                // [2] 팀장님 계정: DB 수치는 안 올리지만 날짜 변화에 따른 화면 초기화 대응
                console.log(`[통계 제외] ${email} 접속 - UI 바인딩 진행 (날짜 변경 여부: ${isNewDay})`);
                
                if (isNewDay) {
                    // 🌟 핵심수정: 서버 데이터가 아직 어제 날짜에 머물러 있더라도, 
                    // 실제 날짜가 바뀌었다면 오늘 카운터는 화면에 '0'으로 표기되어야 합니다.
                    document.getElementById('count-today').innerText = 0;
                    document.getElementById('count-total').innerText = (data.total || 0);
                } else {
                    // 같은 날이라면 기존에 쌓인 오늘 카운트 정상 표시
                    document.getElementById('count-today').innerText = (data.todayCount || 0);
                    document.getElementById('count-total').innerText = (data.total || 0);
                }
            }
        }
    } catch (e) {
        console.error("카운터 업데이트 실패:", e);
    }
}

// ==========================================
// [신규 추가] 당일 접속자 로그 기록
// ==========================================
async function logDailyAccess(email, name) {
    if (!email) return;
    const now = new Date();
    const today = now.getFullYear() + '-'
        + String(now.getMonth() + 1).padStart(2, '0') + '-'
        + String(now.getDate()).padStart(2, '0');
    try {
        const logRef = doc(db, "daily_access_logs", today, "users", email);
        await setDoc(logRef, {
            email,
            name: name || email.split('@')[0],
            lastAccessAt: now.toISOString()
        }, { merge: true });
    } catch (e) {
        console.error("접속 로그 기록 실패:", e);
    }
}

window.checkAndShowNotice = async function() {
    try {
        // 공지 목록이 아직 안 불러와졌으면 직접 조회
        if (!_noticeList.length) {
            const { collection, getDocs, orderBy, query } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
            const db = await getDB();
            const snap = await getDocs(query(collection(db, "notices"), orderBy("createdAt", "desc")));
            _noticeList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        }
        const popup = _noticeList.find(n => n.popup);
        if (!popup) return; // 선택된 팝업 공지가 없으면 표시 안 함

        // 하루 동안 보지 않기 (공지별)
        try {
            const hide = JSON.parse(localStorage.getItem('hideNoticeGaon') || 'null');
            if (hide && hide.id === popup.id && Date.now() < hide.until) return;
        } catch (e) { /* 옛 형식이면 무시하고 표시 */ }

        window.__popupNoticeId = popup.id;
        const titleEl = document.getElementById('notice-modal-title');
        const contentEl = document.getElementById('notice-modal-content');
        if (titleEl) titleEl.innerHTML = '<i class="bi bi-megaphone-fill" style="color:var(--main-blue);"></i> ' +
            popup.title.replace(/</g, '&lt;');
        if (contentEl) contentEl.textContent = popup.content || '';
        var _sl=document.getElementById('notice-modal-slider');
        if(_sl){ var _imgs=popup.images||[]; window.__noticeSlide=0;
          if(_imgs.length){ var _render=function(){ _sl.innerHTML='<div style="position:relative;margin-bottom:15px;"><img src="'+_imgs[window.__noticeSlide]+'" style="width:100%;max-height:62vh;object-fit:contain;border-radius:12px;background:#F8FAFC;">'+(_imgs.length>1?'<button type="button" onclick="window.__noticeSlide=(window.__noticeSlide-1+'+_imgs.length+')%'+_imgs.length+';window.__renderNoticeSlide()" style="position:absolute;left:10px;top:50%;transform:translateY(-50%);width:44px;height:44px;border:none;border-radius:50%;background:rgba(15,23,42,.65);color:white;font-size:22px;cursor:pointer;">‹</button><button type="button" onclick="window.__noticeSlide=(window.__noticeSlide+1)%'+_imgs.length+';window.__renderNoticeSlide()" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);width:44px;height:44px;border:none;border-radius:50%;background:rgba(15,23,42,.65);color:white;font-size:22px;cursor:pointer;">›</button><div style="text-align:center;font-size:13px;color:#64748B;margin-top:8px;">'+(window.__noticeSlide+1)+' / '+_imgs.length+'</div>':'')+'</div>'; };
            window.__renderNoticeSlide=_render; _render();
          } else _sl.innerHTML='';
        }
        const chk = document.getElementById('hide-notice-chk');
        if (chk) chk.checked = false;
        document.getElementById('notice-modal').style.display = 'flex';
    } catch (e) {
        console.error('로그인 팝업 공지 확인 실패:', e);
    }
};

window.toggleAuthTab = function(mode) {
    const loginBtn = document.getElementById('tab-login-btn');
    const regBtn = document.getElementById('tab-register-btn');
    const title = document.getElementById('auth-title');
    const submitBtn = document.getElementById('auth-submit-btn');

    const inviteGroup = document.getElementById('invite-code-group');
    const passConfirmGroup = document.getElementById('password-confirm-group');
    const nameGroup = document.getElementById('name-input-group');
    const affiliationGroup = document.getElementById('affiliation-input-group');
    const phoneGroup = document.getElementById('phone-input-group');
    const loginHelperGroup = document.getElementById('login-helper-group');
    const emailHelperText = document.getElementById('email-helper-text');
    const termsGroup = document.getElementById('terms-group');
    const privacyTermsGroup = document.getElementById('privacy-terms-group');

    document.getElementById('auth-error-msg').style.display = 'none';

    if(mode === 'login') {
        loginBtn.classList.add('active'); regBtn.classList.remove('active');
        title.innerText = "가온 원 로그인"; submitBtn.innerText = "포탈 접속하기";

        if(inviteGroup) inviteGroup.style.display = 'none';
        if(nameGroup) nameGroup.style.display = 'none';
        if(affiliationGroup) affiliationGroup.style.display = 'none';
        if(phoneGroup) phoneGroup.style.display = 'none';
        if(passConfirmGroup) passConfirmGroup.style.display = 'none';
        if(emailHelperText) emailHelperText.style.display = 'none';
        if(termsGroup) termsGroup.style.display = 'none';
        if(privacyTermsGroup) privacyTermsGroup.style.display = 'none';

        if(loginHelperGroup) loginHelperGroup.style.display = 'flex';
    } else {
        regBtn.classList.add('active'); loginBtn.classList.remove('active');
        title.innerText = "신규 멤버 회원가입"; submitBtn.innerText = "가입 및 로그인";

        if(inviteGroup) inviteGroup.style.display = 'block';
        if(nameGroup) nameGroup.style.display = 'block';
        if(affiliationGroup) affiliationGroup.style.display = 'block';
        if(phoneGroup) phoneGroup.style.display = 'block';
        if(passConfirmGroup) passConfirmGroup.style.display = 'block';
        if(termsGroup) termsGroup.style.display = 'block';
        if(privacyTermsGroup) privacyTermsGroup.style.display = 'block';

        if(emailHelperText) emailHelperText.style.display = 'block';
        if(loginHelperGroup) loginHelperGroup.style.display = 'none';
    }
}

function gaonAuthErrorText(error, kind) {
    const code = (error && error.code) || '';
    if (code === 'auth/invalid-credential' || code === 'auth/user-not-found' || code === 'auth/wrong-password')
        return "❌ 아이디 또는 비밀번호가 맞지 않아요. 다시 확인해 주세요.";
    if (code === 'auth/invalid-email') return "❌ 이메일 형식이 올바르지 않아요.";
    if (code === 'auth/user-disabled') return "❌ 사용이 중지된 계정이에요. 고객센터에 문의해 주세요.";
    if (code === 'auth/too-many-requests') return "❌ 로그인 시도가 너무 많아 잠시 막혔어요. 잠시 후 다시 시도해 주세요.";
    if (code === 'auth/network-request-failed') return "❌ 네트워크 연결을 확인하고 다시 시도해 주세요.";
    if (code === 'auth/email-already-in-use') return "❌ 이미 가입된 이메일이에요. 로그인해 주세요.";
    if (code === 'auth/weak-password') return "❌ 비밀번호는 6자리 이상으로 정해 주세요.";
    return "❌ " + kind + "에 실패했어요. 잠시 후 다시 시도해 주세요.";
}

window.handleAuthSubmit = function() {
    const email = document.getElementById('auth-email').value.trim();
    const password = document.getElementById('auth-password').value.trim();
    const errorMsg = document.getElementById('auth-error-msg');
    const saveEmailChk = document.getElementById('save-email-chk');
    const shouldSave = saveEmailChk ? saveEmailChk.checked : false;
    errorMsg.style.display = "none";

    if(!email || !password) {
        errorMsg.innerText = "❌ 이메일과 비밀번호를 모두 입력하세요.";
        errorMsg.style.display = "block"; return;
    }

    if(document.getElementById('tab-login-btn').classList.contains('active')) {
        signInWithEmailAndPassword(auth, email, password)
            .then(() => { 
                if (shouldSave) {
                    localStorage.setItem('gaonSavedEmail', email); 
                } else {
                    localStorage.removeItem('gaonSavedEmail'); 
                }
                document.getElementById('auth-overlay').style.display = 'none'; 
            })
            .catch((error) => {
                errorMsg.innerText = gaonAuthErrorText(error, "로그인");
                errorMsg.style.display = "block";
            });
    } else {
        const passwordConfirm = document.getElementById('auth-password-confirm').value.trim();
        const inviteCode = document.getElementById('auth-invite-code').value.trim();
        const termsChk = document.getElementById('terms-agree-chk');
        
        if(password !== passwordConfirm) {
            errorMsg.innerText = "❌ 비밀번호가 서로 일치하지 않습니다.";
            errorMsg.style.display = "block"; return;
        }
        if(inviteCode !== MASTER_INVITE_CODE) {
            errorMsg.innerText = "❌ 추천인 코드가 올바르지 않습니다.";
            errorMsg.style.display = "block"; return;
        }
        const signupPhoneDigits = (document.getElementById('auth-phone')?.value || '').replace(/\D/g, '');
        if(!/^01[016789]\d{7,8}$/.test(signupPhoneDigits)) {
            errorMsg.innerText = "❌ 휴대폰 번호를 정확히 입력해주세요.";
            errorMsg.style.display = "block"; return;
        }
        if(!termsChk || !termsChk.checked) {
            errorMsg.innerText = "❌ 서비스 이용약관에 동의하셔야 가입이 가능합니다.";
            errorMsg.style.display = "block"; return;
        }
        const privacyChk = document.getElementById('privacy-terms-agree-chk');
        if(!privacyChk || !privacyChk.checked) {
            errorMsg.innerText = "❌ 개인정보 수집·이용에 동의하셔야 가입이 가능합니다.";
            errorMsg.style.display = "block"; return;
        }
        createUserWithEmailAndPassword(auth, email, password)
            .then(async (userCred) => {
                const userName = document.getElementById('auth-name')?.value.trim() || '';
                const affiliation = document.getElementById('auth-affiliation')?.value.trim() || '';
                const userRef = doc(db, "users_portal", userCred.user.email);
                await setDoc(userRef, {
                    displayName: userName,
                    affiliation: affiliation,
                    phone: formatPhoneNumber(signupPhoneDigits),
                    termsAgreedAt: new Date().toISOString(),
                    termsVersion: TERMS_VERSION,
                    privacyTermsAgreedAt: new Date().toISOString(),
                    privacyTermsVersion: PRIVACY_TERMS_VERSION
                }, { merge: true });
                if (shouldSave) {
                    localStorage.setItem('gaonSavedEmail', email);
                }
                alert("가입이 완료되었습니다!");
                document.getElementById('auth-overlay').style.display = 'none';
            })
            .catch((error) => { 
                errorMsg.innerText = gaonAuthErrorText(error, "가입");
                errorMsg.style.display = "block"; 
            });
    }
}

// 👇 여기에 추가
document.addEventListener('keydown', function(e) {
    if (e.key !== 'Enter') return;
    const target = e.target;
    if (!target || !target.id) return;
    const authInputIds = ['auth-email', 'auth-password', 'auth-password-confirm', 'auth-name', 'auth-affiliation', 'auth-phone', 'auth-invite-code'];
    if (authInputIds.includes(target.id)) {
        e.preventDefault();
        if (typeof window.handleAuthSubmit === 'function') {
            window.handleAuthSubmit();
        }
    }
});

// ⚠️ 중복 분량을 완전히 제거하고 하나로 통합한 상태 제어 엔진
async function proceedAfterAuth(user) {
    const isChild = window.__gaonChild; // 창 안쪽 화면인지

    document.getElementById('auth-overlay').style.display = 'none';
    const _ude = document.getElementById('user-display-email');
    if (_ude) _ude.innerText = user.email;
    const _udem = document.getElementById('user-display-email-mobile');
    if (_udem) _udem.innerText = user.email;
    window.__currentUserUid = user.uid;
    await loadUserIntegratedData(user.email);

    if (!isChild) {
        updateVisitCounter(user.email);
        logDailyAccess(user.email, window.currentUserDisplayName);
    }

    // ✅ 관리자 계정이면 접속자 목록 버튼 노출
    if (user.email === "dlsqh814@naver.com") {
        const btn = document.getElementById('admin-access-log-btn');
        if (btn) btn.style.display = 'flex';
        // 오늘 접속자 수 표시
        (async () => {
            try {
                const { collection, getDocs } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
                const now = new Date();
                const today = now.getFullYear() + '-'
                    + String(now.getMonth() + 1).padStart(2, '0') + '-'
                    + String(now.getDate()).padStart(2, '0');
                const snap = await getDocs(collection(db, "daily_access_logs", today, "users"));
                const el = document.getElementById('admin-access-count');
                if (el) el.textContent = snap.size + '명';
            } catch (e) { /* 접속자 수 조회 실패 시 숫자만 생략 */ }
        })();
    }

    if (!isChild) window.checkAndShowNotice();
    window.loadComponent('main-dashboard').then(() => {
        const startPage = new URLSearchParams(window.location.search).get('page');
        if (startPage && PORTAL_TAB_TITLES[startPage] && startPage !== 'main-dashboard') {
            window.loadComponent(startPage);
        }
    });
    if (!isChild) window.startSessionTimer();

    // 소속 또는 휴대폰 번호가 비어 있으면 마이페이지를 자동으로 띄움
    if (!isChild && (!window.currentUserAffiliation || !window.currentUserPhone)) {
        setTimeout(() => window.openMypageModal(true), 600);
    }
}

onAuthStateChanged(auth, async (user) => {
    window.__authResolved = true;
    try { if (user) localStorage.setItem('gaonLoggedIn','1'); else localStorage.removeItem('gaonLoggedIn'); } catch(e) {}
    document.documentElement.classList.toggle('gaon-logged-in', !!user);
    const _al = document.getElementById('auth-loading');
    if (_al) _al.style.display = 'none';
    if (user) {
        try {
            const snap = await getDoc(doc(db, "users_portal", user.email));
            const data = snap.exists() ? snap.data() : {};
            const agreed = !!data.termsAgreedAt && !!data.privacyTermsAgreedAt && data.termsVersion === TERMS_VERSION && data.privacyTermsVersion === PRIVACY_TERMS_VERSION;
            if (agreed) {
                proceedAfterAuth(user);
            } else {
                document.getElementById('auth-overlay').style.display = 'none';
                const box = document.getElementById('required-terms-fulltext');
                if (box) box.textContent = TERMS_TEXT;
                const privacyBox = document.getElementById('required-privacy-terms-fulltext');
                if (privacyBox) privacyBox.textContent = PRIVACY_TERMS_TEXT;
                // 카카오 로그인(커스텀 토큰) 신규 회원은 추천인 코드·소속·휴대폰 번호도 함께 입력
                const isKakaoUser = !user.providerData.some(p => p.providerId === 'password');
                window.__termsNeedExtra = isKakaoUser && !data.inviteVerifiedAt;
                const extraBox = document.getElementById('kakao-extra-group');
                if (extraBox) extraBox.style.display = window.__termsNeedExtra ? 'block' : 'none';
                const exAff = document.getElementById('required-affiliation');
                const exPh  = document.getElementById('required-phone');
                if (exAff && data.affiliation) exAff.value = data.affiliation;
                if (exPh  && data.phone)       exPh.value  = data.phone;
                const exErr = document.getElementById('required-terms-error');
                if (exErr) exErr.style.display = 'none';
                document.getElementById('terms-required-modal').style.display = 'flex';
            }
        } catch (e) {
            console.error('약관 동의 확인 실패:', e);
            proceedAfterAuth(user);
        }
    } else {
        document.getElementById('auth-overlay').style.display = 'flex';
        const savedEmail = localStorage.getItem('gaonSavedEmail');
        const emailInput = document.getElementById('auth-email');
        if(savedEmail && emailInput && !emailInput.value.trim()) {
            emailInput.value = savedEmail;
            const chkBox = document.getElementById('save-email-chk');
            if(chkBox) chkBox.checked = true;
        }
        if(window.clearSessionTimer) window.clearSessionTimer();
    }
});

window.handleLogout = function() {
    if(confirm("로그아웃 하시겠습니까?")) { 
        signOut(auth).then(() => { 
            window.clearSessionTimer();
            location.reload(); 
        }); 
    }
}

// ✨ [신규 추가] 파이어베이스 비밀번호 재설정 메일 전송 로직
window.handleForgotPassword = function() {
    const email = document.getElementById('auth-email').value.trim();
    if (!email) {
        alert("💡 비밀번호를 찾으실 이메일 주소를 입력창에 먼저 적어주세요!");
        document.getElementById('auth-email').focus();
        return;
    }
    
    if (confirm(`${email} 주소로 비밀번호 재설정 링크를 전송하시겠습니까?`)) {
        sendPasswordResetEmail(auth, email)
            .then(() => {
                alert("✉️ 비밀번호 재설정 이메일이 발송되었습니다.\n메일함을 확인하여 비밀번호를 변경해 주세요.");
            })
            .catch((error) => {
                alert("❌ 메일 발송 실패: " + error.message);
            });
    }
};


// ==========================================
// [신규 추가] 약관 동의 / 마이페이지
// ==========================================
window.toggleSignupTerms = function() {
    const box = document.getElementById('signup-terms-fulltext');
    if (!box) return;
    box.textContent = TERMS_TEXT;
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
};

window.toggleSignupPrivacyTerms = function() {
    const box = document.getElementById('signup-privacy-terms-fulltext');
    if (!box) return;
    box.textContent = PRIVACY_TERMS_TEXT;
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
};

window.submitRequiredTerms = async function() {
    const chk = document.getElementById('required-terms-chk');
    const privacyChk = document.getElementById('required-privacy-terms-chk');
    const errEl = document.getElementById('required-terms-error');
    const fail = (t) => { if (errEl) { errEl.innerText = t; errEl.style.display = 'block'; } else { alert(t); } };
    if (errEl) errEl.style.display = 'none';

    if (!chk || !chk.checked || !privacyChk || !privacyChk.checked) {
        return fail('❌ 필수 약관에 모두 동의하셔야 서비스를 계속 이용하실 수 있습니다.');
    }
    const user = auth.currentUser;
    if (!user) return;

    const payload = {
        termsAgreedAt: new Date().toISOString(),
        termsVersion: TERMS_VERSION,
        privacyTermsAgreedAt: new Date().toISOString(),
        privacyTermsVersion: PRIVACY_TERMS_VERSION
    };

    // 카카오 신규 회원: 추천인 코드 + 소속 + 휴대폰 번호 필수
    if (window.__termsNeedExtra) {
        const code   = (document.getElementById('required-invite-code')?.value || '').trim();
        const aff    = (document.getElementById('required-affiliation')?.value || '').trim();
        const digits = (document.getElementById('required-phone')?.value || '').replace(/\D/g, '');
        if (code !== MASTER_INVITE_CODE) return fail('❌ 추천인 코드가 올바르지 않습니다.');
        if (!aff) return fail('❌ 소속을 입력해주세요.');
        if (!/^01[016789]\d{7,8}$/.test(digits)) return fail('❌ 휴대폰 번호를 정확히 입력해주세요.');
        payload.affiliation = aff;
        payload.phone = formatPhoneNumber(digits);
        payload.inviteVerifiedAt = new Date().toISOString();
    }

    try {
        await setDoc(doc(db, "users_portal", user.email), payload, { merge: true });
        window.__termsNeedExtra = false;
        document.getElementById('terms-required-modal').style.display = 'none';
        proceedAfterAuth(user);
    } catch (e) {
        fail('❌ 동의 처리 중 오류가 발생했습니다: ' + e.message);
    }
};

// 필수 정보 입력을 취소하고 로그아웃
window.cancelRequiredTerms = function() {
    signOut(auth).then(() => { location.reload(); });
};

// 휴대폰 입력 중 자동 하이픈
window.formatPhoneInput = function(v) {
    const d = v.replace(/\D/g, '').slice(0, 11);
    if (d.length < 4) return d;
    if (d.length < 8) return d.replace(/(\d{3})(\d+)/, '$1-$2');
    if (d.length < 11) return d.replace(/(\d{3})(\d{3,4})(\d+)/, '$1-$2-$3');
    return d.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3');
};

window.openMypageModal = async function(autoPrompt) {
    const user = auth.currentUser;
    if (!user) { alert('로그인 정보가 확인되지 않습니다.'); return; }
    window.__profilePromptMode = (autoPrompt === true);

    document.getElementById('mypage-email').innerText = user.email;
    document.getElementById('mypage-name').innerText = window.currentUserDisplayName || '-';

    const msg = document.getElementById('mypage-profile-msg');
    if (msg) {
        if (window.__profilePromptMode) {
            msg.innerText = '📢 소속과 휴대폰 번호를 입력하고 저장해 주세요.';
            msg.style.color = '#EA580C';
            msg.style.display = 'block';
        } else {
            msg.style.display = 'none';
        }
    }

    try {
        const snap = await getDoc(doc(db, "users_portal", user.email));
        const data = snap.exists() ? snap.data() : {};
        document.getElementById('mypage-affiliation-input').value = data.affiliation || '';
        document.getElementById('mypage-phone-input').value = data.phone || '';
        document.getElementById('mypage-agreed-date').innerText = data.termsAgreedAt
            ? new Date(data.termsAgreedAt).toLocaleDateString('ko-KR')
            : '동의 기록 없음';
        document.getElementById('mypage-privacy-agreed-date').innerText = data.privacyTermsAgreedAt
            ? new Date(data.privacyTermsAgreedAt).toLocaleDateString('ko-KR')
            : '동의 기록 없음';
        const tv = document.getElementById('mypage-terms-version');
        if (tv) tv.innerText = data.termsVersion || '-';
        const pv = document.getElementById('mypage-privacy-version');
        if (pv) pv.innerText = data.privacyTermsVersion || '-';
    } catch(e) {
        document.getElementById('mypage-agreed-date').innerText = '-';
        document.getElementById('mypage-privacy-agreed-date').innerText = '-';
    }

    const modal = document.getElementById('mypage-modal');
    
    modal.style.display = 'flex';
};

window.saveMypageProfile = async function() {
    const user = auth.currentUser;
    if (!user) return;
    const msg = document.getElementById('mypage-profile-msg');
    const show = (text, ok) => {
        msg.innerText = text;
        msg.style.color = ok ? '#16A34A' : '#EF4444';
        msg.style.display = 'block';
    };

    const affiliation = document.getElementById('mypage-affiliation-input').value.trim();
    const digits = document.getElementById('mypage-phone-input').value.replace(/\D/g, '');

    if (!affiliation) return show('❌ 소속을 입력해주세요.', false);
    if (!/^01[016789]\d{7,8}$/.test(digits)) return show('❌ 휴대폰 번호 형식이 올바르지 않습니다.', false);

    const phone = formatPhoneNumber(digits);
    try {
        await setDoc(doc(db, "users_portal", user.email), {
            affiliation,
            phone,
            profileUpdatedAt: new Date().toISOString()
        }, { merge: true });

        window.currentUserAffiliation = affiliation;
        window.currentUserPhone = phone;
        window.dispatchEvent(new CustomEvent('gaon-profile-updated', { detail: { affiliation, phone } }));
        show('✅ 저장되었습니다.', true);

        if (window.__profilePromptMode) {
            window.__profilePromptMode = false;
            setTimeout(() => window.closeMypageModal(), 900);
        }
    } catch (e) {
        show('❌ 저장 실패: ' + e.message, false);
    }
};

window.closeMypageModal = function() {
    document.getElementById('mypage-modal').style.display = 'none';
    window.__profilePromptMode = false;
};

// 푸터 약관 보기 (전역 모달 재사용)
window.openFooterTerms = function(kind) {
    const modal = document.getElementById('portal-global-modal');
    const title = document.getElementById('modal-title-area');
    const content = document.getElementById('portal-modal-content-area');
    const btns = document.getElementById('modal-action-btn-layout');
    if (!modal || !title || !content) return;
    title.textContent = kind === 'privacy' ? '개인정보처리방침' : '서비스 이용약관';
    content.textContent = kind === 'privacy' ? PRIVACY_POLICY_TEXT : TERMS_TEXT;
    content.style.whiteSpace = 'pre-wrap';
    content.style.maxHeight = '60vh';
    content.style.overflowY = 'auto';
    content.style.fontSize = '13px';
    content.style.lineHeight = '1.7';
    if (btns) btns.innerHTML = '<button class="btn-action" style="background:#64748B;" onclick="window.closePortalModal()">닫기</button>';
    modal.style.display = 'flex';
};

window.toggleMypageTerms = function() {
    const box = document.getElementById('mypage-terms-fulltext');
    if (!box) return;
    box.textContent = TERMS_TEXT;
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
};

window.toggleMypagePrivacyTerms = function() {
    const box = document.getElementById('mypage-privacy-terms-fulltext');
    if (!box) return;
    box.textContent = PRIVACY_TERMS_TEXT;
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
};

// ==========================================
// [신규 추가] 회원 탈퇴
// ==========================================
window.openWithdrawModal = function() {
    window.closeMypageModal();
    const user = auth.currentUser;
    if (!user) { alert('로그인 정보가 확인되지 않습니다.'); return; }

    const pwGroup = document.getElementById('withdraw-password-group');
    if (pwGroup) {
        const isPasswordUser = user.providerData.some(p => p.providerId === 'password');
        pwGroup.style.display = isPasswordUser ? 'block' : 'none';
    }
    const pwInput = document.getElementById('withdraw-password');
    if (pwInput) pwInput.value = '';
    const chk = document.getElementById('withdraw-confirm-chk');
    if (chk) chk.checked = false;
    const errorMsg = document.getElementById('withdraw-error-msg');
    if (errorMsg) errorMsg.style.display = 'none';
    const btn = document.getElementById('withdraw-submit-btn');
    if (btn) { btn.disabled = false; btn.innerText = '탈퇴하기'; }

    document.getElementById('withdraw-modal').style.display = 'flex';
};

window.closeWithdrawModal = function() {
    document.getElementById('withdraw-modal').style.display = 'none';
};

window.executeWithdraw = async function() {
    const user = auth.currentUser;
    if (!user) return;

    const confirmChk = document.getElementById('withdraw-confirm-chk');
    const errorMsg = document.getElementById('withdraw-error-msg');
    const btn = document.getElementById('withdraw-submit-btn');
    errorMsg.style.display = 'none';

    if (!confirmChk || !confirmChk.checked) {
        errorMsg.innerText = '❌ 안내 내용을 확인하고 동의 체크를 해주세요.';
        errorMsg.style.display = 'block';
        return;
    }

    const isPasswordUser = user.providerData.some(p => p.providerId === 'password');
    btn.disabled = true;
    btn.innerText = '처리 중...';

    try {
        if (isPasswordUser) {
            const pw = document.getElementById('withdraw-password').value;
            if (!pw) {
                errorMsg.innerText = '❌ 본인 확인을 위해 비밀번호를 입력해주세요.';
                errorMsg.style.display = 'block';
                btn.disabled = false; btn.innerText = '탈퇴하기';
                return;
            }
            const credential = EmailAuthProvider.credential(user.email, pw);
            await reauthenticateWithCredential(user, credential);
        }

        // Firestore 개인 데이터 삭제 → Auth 계정 삭제 순서로 처리
        await deleteDoc(doc(db, "users_portal", user.email));
        await deleteUser(user);

        alert('회원 탈퇴가 완료되었습니다. 그동안 이용해주셔서 감사합니다.');
        localStorage.removeItem('gaonSavedEmail');
        location.reload();
    } catch (e) {
        console.error('회원 탈퇴 실패:', e);
        if (e.code === 'auth/wrong-password') {
            errorMsg.innerText = '❌ 비밀번호가 일치하지 않습니다.';
        } else if (e.code === 'auth/requires-recent-login') {
            errorMsg.innerText = '❌ 보안을 위해 재로그인이 필요합니다. 로그아웃 후 다시 로그인하신 뒤 탈퇴를 시도해주세요.';
        } else {
            errorMsg.innerText = '❌ 탈퇴 처리 중 오류가 발생했습니다: ' + e.message;
        }
        errorMsg.style.display = 'block';
        btn.disabled = false;
        btn.innerText = '탈퇴하기';
    }
};


// ==========================================
// [자동 로그아웃] 30분 무활동 시 로그아웃 + 상단 남은 시간 표시 + 활동 시 리셋
const SESSION_LIMIT_MS = 30 * 60 * 1000;
const SESSION_WARN_MS = 5 * 60 * 1000;
let sessionDeadline = 0;
let sessionTickTimer = null;
let sessionWarned = false;
let sessionLastReset = 0;

function renderSessionChip() {
    const remain = Math.max(0, sessionDeadline - Date.now());
    const mm = String(Math.floor(remain / 60000)).padStart(2, '0');
    const ss = String(Math.floor((remain % 60000) / 1000)).padStart(2, '0');
    const danger = remain <= SESSION_WARN_MS;
    [['session-timer-chip', 'session-timer-text'], ['session-timer-chip-mobile', 'session-timer-text-mobile']].forEach(([chipId, textId]) => {
        const chip = document.getElementById(chipId);
        const text = document.getElementById(textId);
        if (!chip || !text) return;
        chip.style.display = 'inline-flex';
        text.textContent = mm + ':' + ss;
        chip.style.borderColor = danger ? '#FECACA' : '#BFDBFE';
        chip.style.background = danger ? '#FEF2F2' : '#EFF6FF';
        chip.style.color = danger ? '#DC2626' : '#2563EB';
        const btn = chip.querySelector('button');
        if (btn) btn.style.background = danger ? '#DC2626' : '#2563EB';
    });
    if (danger && !sessionWarned) {
        sessionWarned = true;
        const modal = document.getElementById('session-extend-modal');
        if (modal) modal.style.display = 'flex';
    }
    if (remain <= 0) {
        window.clearSessionTimer();
        alert("보안을 위해 자동 로그아웃 되었습니다.");
        signOut(auth).then(() => { location.reload(); });
    }
}

function resetSessionDeadline() {
    sessionDeadline = Date.now() + SESSION_LIMIT_MS;
    sessionWarned = false;
    sessionLastReset = Date.now();
    renderSessionChip();
}

window.startSessionTimer = function() {
    window.clearSessionTimer();
    resetSessionDeadline();
    sessionTickTimer = setInterval(renderSessionChip, 1000);
    // 사용 중(클릭·키 입력·스크롤·터치)이면 남은 시간 리셋
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => {
        document.addEventListener(ev, window._sessionActivity, { passive: true });
    });
};

window._sessionActivity = function() {
    if (!sessionTickTimer) return;
    if (Date.now() - sessionLastReset < 5000) return;   // 5초에 한 번만 리셋
    const modal = document.getElementById('session-extend-modal');
    if (modal && modal.style.display === 'flex') modal.style.display = 'none';
    resetSessionDeadline();
};

window.clearSessionTimer = function() {
    if (sessionTickTimer) clearInterval(sessionTickTimer);
    sessionTickTimer = null;
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => {
        document.removeEventListener(ev, window._sessionActivity);
    });
};

window.extendSession = function() {
    const modal = document.getElementById('session-extend-modal');
    if (modal) modal.style.display = 'none';
    if (sessionTickTimer) resetSessionDeadline();
    else window.startSessionTimer();
};

window.executeRegistrySync = syncRegistryToDatabase;

// ==========================================
// [SPA 부품 조립(라우팅) 엔진 추가]
// ==========================================

// ==========================================
// 브라우저식 탭 시스템
// ==========================================
const PORTAL_TAB_TITLES = {
    'main-dashboard': '메인',
    'page-insure': '보험사 전산',
    'page-private': '고객관리',
    'page-claim-main': '청구의 모든것',
    'page-claim-select': '보험사 선택',
    'page-claim-form': '청구서 작성',
    'page-calculator': '재무 계산기',
    'page-silbi': '실비 계산기',
    'page-silson-baekgwa': '실손 백과',
    'page-terms': '약관 조회',
    'page-hira-medical-analysis': '심평원 분석',
    'page-recruit': '이직 컨설팅',
    'page-customer-center': '고객센터',
    'page-calendar': '캘린더',
    'coverage-report': '보장분석 리포트',
    'page-가온 오피스': '가온 오피스',
    'page-gongsil': '공시실',
    'page-news': '오늘의 뉴스'
};
// 하위 화면은 부모 탭 안에서 진행 (새 탭/창이 뜨지 않음)
const PORTAL_TAB_GROUPS = {
    'page-claim-select': 'page-claim-main',
    'page-claim-form': 'page-claim-main'
};
function resolvePortalTabId(pageId) {
    return PORTAL_TAB_GROUPS[pageId] || pageId;
}
const _portalTabs = new Map(); // tabId -> { container, currentPage }
const _portalHtmlCache = new Map(); // pageId -> html
const _portalLoading = new Map(); // pageId -> { seq, actions, promise } 로딩 중 재호출 합류용
let _portalNavSeq = 0; // 이동 순서 토큰: 늦게 끝난 이전 로딩이 현재 화면을 덮지 않게
let _portalActiveTab = null;

function renderPortalTabs() {
    const bar = document.getElementById('portal-tabbar');
    if (!bar) return;
    bar.classList.toggle('show', _portalTabs.size >= 1);
    bar.innerHTML = '';
    _portalTabs.forEach((tab, tabId) => {
        const pageId = tabId;
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'portal-tab' + (pageId === _portalActiveTab ? ' active' : '');
        el.draggable = pageId !== 'main-dashboard';
        el.title = pageId === 'main-dashboard' ? '' : '밖으로 끌면 새 창으로 열려요';
        const label = document.createElement('span');
        label.textContent = PORTAL_TAB_TITLES[pageId] || pageId;
        el.appendChild(label);
        if (pageId !== 'main-dashboard') {
            const close = document.createElement('span');
            close.className = 'portal-tab-close';
            close.textContent = '✕';
            close.addEventListener('click', (e) => {
                e.stopPropagation();
                closePortalTab(pageId);
            });
            el.appendChild(close);
        }
        el.addEventListener('click', () => window.loadComponent(tab.currentPage || pageId));
        el.addEventListener('dragstart', (e) => {
            el.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
            try { e.dataTransfer.setData('text/plain', pageId); } catch (_) {}
        });
        el.addEventListener('dragend', (e) => {
            el.classList.remove('dragging');
            // 창 밖으로 끌어낸 경우 새 창으로 열기
            const outside = e.clientX <= 0 || e.clientY <= 0 ||
                e.clientX >= window.innerWidth || e.clientY >= window.innerHeight;
            if (outside && pageId !== 'main-dashboard') {
                window.open(window.location.pathname + '?page=' + encodeURIComponent(tab.currentPage || pageId), '_blank');
                closePortalTab(pageId);
            }
        });
        tab.tabEl = el;
        bar.appendChild(el);
    });
}

function activatePortalTab(tabId) {
    _portalActiveTab = tabId;
    _portalTabs.forEach((tab, id) => {
        tab.container.style.display = id === tabId ? '' : 'none';
    });
    // 관리 목록 밖 고아 컨테이너 정리 (중복 생성분이 모든 화면에 같이 뜨는 것 방지)
    const rootEl = document.getElementById('app-root');
    if (rootEl) {
        const known = new Set();
        _portalTabs.forEach(tab => known.add(tab.container));
        const activeTab = _portalTabs.get(tabId);
        rootEl.querySelectorAll(':scope > .portal-tab-page').forEach(el => {
            if (!known.has(el)) el.remove();
            else if (!activeTab || el !== activeTab.container) el.style.display = 'none';
        });
    }
    const tab = _portalTabs.get(tabId);
    window.__currentPage = tab ? (tab.currentPage || tabId) : tabId;
    document.body.classList.toggle('in-sub-page', tabId !== 'main-dashboard');
    renderPortalTabs();
}

function closePortalTab(pageId) {
    const tab = _portalTabs.get(pageId);
    if (!tab) return;
    // 닫는 탭의 진행 중 로딩은 무효화 (닫은 뒤 되살아나거나 재진입이 옛 로딩에 합류하지 않게)
    let invalidated = false;
    _portalLoading.forEach((entry, pid) => {
        if (resolvePortalTabId(pid) === pageId) {
            if (entry.seq === _portalNavSeq) invalidated = true;
            _portalLoading.delete(pid);
        }
    });
    if (invalidated || _portalActiveTab === pageId) _portalNavSeq++;
    tab.container.remove();
    _portalTabs.delete(pageId);
    if (_portalActiveTab === pageId) {
        const ids = Array.from(_portalTabs.keys());
        const next = ids.length ? ids[ids.length - 1] : 'main-dashboard';
        if (_portalTabs.has(next)) activatePortalTab(next);
        else window.loadComponent('main-dashboard');
    } else {
        renderPortalTabs();
    }
}
window.closePortalTab = closePortalTab;

// 일정 메뉴는 고객관리 달력으로 이어진다 (기존 일정 기능은 그 안에 탑재)
window.openCrmCalendarPage = function() {
    return window.loadComponent('page-private', function() {
        if (window.switchPrivateTab) window.switchPrivateTab('calendar');
        if (window.renderCrmCare) window.renderCrmCare();
        if (window.ensureCrmSchedule) window.ensureCrmSchedule();
    });
};
window._crmGlobalEvents = window._crmGlobalEvents || [];
window.ensureCrmSchedule = async function() {
    // 달력은 기존 고객관리 달력 그대로. 여기서는 일정 데이터만 준비한다.
    // 본인 일정은 이 기기 로컬에만 저장하고, 서버에 남은 본인 일정은
    // 로컬 이전·저장 성공 후에만 서버에서 삭제한다. 공지(isGlobal)만 서버 공유로 표시.
    if (window._crmScheduleReady) { if (window.renderCrmCare) window.renderCrmCare(); return; }
    window._crmScheduleReady = true;
    try {
        if (!window.__firestoreDb || !window.__currentUserUid) return;
        const { collection, query, where, getDocs, doc, deleteDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
        // v394: 전체를 받아 거르지 않는다. 공지 조회와 본인 조회로 나눈다.
        const col = collection(window.__firestoreDb, 'calendarEvents');
        const [gSnap, oSnap] = await Promise.all([
            getDocs(query(col, where('isGlobal', '==', true))),
            getDocs(query(col, where('uid', '==', window.__currentUserUid)))
        ]);
        window._crmGlobalEvents = gSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const own = oSnap.docs.map(d => ({ id: d.id, ...d.data() })).filter(e => !e.isGlobal);
        if (own.length && window.GaonCrm && window.GaonCrm.isLoaded()) {
            const local = (window.GaonCrm.getCalendarEvents() || []).slice();
            const ids = new Set(local.map(e => e.id));
            own.forEach(e => { if (!ids.has(e.id)) local.push({ ...e, isLocal: true }); });
            window.GaonCrm.setCalendarEvents(local);
            await window.GaonCrm.saveLocal();
            for (const e of own) {
                try { await deleteDoc(doc(window.__firestoreDb, 'calendarEvents', e.id)); }
                catch (err) { console.error('[일정] 서버 사본 삭제 실패(로컬 사본 있음):', err); }
            }
        } else if (own.length) {
            window._crmGlobalEvents = [...window._crmGlobalEvents, ...own.map(e => ({ ...e, _serverOwn: true }))];
            window._crmScheduleReady = false;
        }
    } catch (e) {
        console.error('[일정] 서버 일정 확인 실패:', e);
        window._crmScheduleReady = false;
    }
    if (window.renderCrmCare) window.renderCrmCare();
};

window.loadComponent = function(pageId, extraAction) {
    const seq = ++_portalNavSeq;
    const pending = _portalLoading.get(pageId);
    if (pending) {
        // 로딩 중 같은 페이지 재호출: 새 컨테이너를 만들지 않고 기존 로딩에 합류
        pending.seq = seq;
        if (typeof extraAction === 'function') pending.actions.push(extraAction);
        return pending.promise;
    }
    const entry = { seq, actions: typeof extraAction === 'function' ? [extraAction] : [], promise: null };
    entry.promise = (async () => {
        try {
            await loadComponentInner(pageId, () => {
                entry.actions.splice(0).forEach(fn => {
                    try { fn(); } catch (e) { console.error(e); }
                });
            }, entry);
        } finally {
            if (_portalLoading.get(pageId) === entry) _portalLoading.delete(pageId);
        }
    })();
    _portalLoading.set(pageId, entry);
    return entry.promise;
};

async function loadComponentInner(pageId, extraAction, navEntry) {
    const isLatestNav = () => navEntry.seq === _portalNavSeq;
    if (pageId === 'page-calendar') return window.openCrmCalendarPage();
    // 승인제: 묶음 A(자료폴더·보장분석·고객관리·심평원) / 묶음 B(가온오피스)
    const GROUPED_PAGES = ['page-private', 'coverage-report', 'page-hira-medical-analysis', 'page-가온 오피스'];
    if (GROUPED_PAGES.includes(pageId)) {
        // 승인 검사 파일 로딩 실패 시 검사를 건너뛰지 않고 차단
        if (!window.GaonAccess) {
            alert('승인 확인을 불러오지 못했어요. 새로고침 후 다시 시도해 주세요.');
            return;
        }
        const ok = await window.GaonAccess.guardPage(pageId);
        if (!ok) return;
    }

    const root = document.getElementById('app-root');
    const tabId = resolvePortalTabId(pageId);
    const existingTab = _portalTabs.get(tabId);

    // 같은 화면이 이미 열려 있으면 그대로 전환 (입력 상태 유지)
    if (existingTab && existingTab.currentPage === pageId) {
        if (!isLatestNav()) return; // 승인 검사 중 다른 화면으로 이동했으면 덮지 않음
        activatePortalTab(tabId);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        refreshPortalTab(pageId);
        if (typeof extraAction === 'function') extraAction();
        return;
    }

    let url = `components/${pageId}.html?v=483`;
    const container = existingTab ? existingTab.container : document.createElement('div');
    if (!existingTab) {
        container.className = 'portal-tab-page';
        container.dataset.pageId = tabId;
    }

    try {
        let html = _portalHtmlCache.get(pageId);
        if (!html) {
            const response = await fetch(url, { cache: 'no-cache' });
            if (!response.ok) throw new Error('파일을 찾을 수 없습니다.');
            html = await response.text();
            _portalHtmlCache.set(pageId, html);
        }
        const registeredTab = _portalTabs.get(tabId);
        if (!isLatestNav() && (existingTab || (registeredTab && registeredTab.container !== container))) {
            // 늦게 끝난 이전 로딩: 이미 자리 잡은 탭 내용을 덮지 않고 버림
            if (!existingTab) container.remove();
            return;
        }
        if (registeredTab && registeredTab.container !== container) registeredTab.container.remove();
        container.innerHTML = html;
        if (!existingTab || !registeredTab || registeredTab.container !== container) {
            if (!container.isConnected) root.appendChild(container);
            _portalTabs.set(tabId, { container, currentPage: pageId });
        } else {
            existingTab.currentPage = pageId;
        }
        if (isLatestNav()) {
            activatePortalTab(tabId);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
            container.style.display = 'none';
            renderPortalTabs();
        }

        // 심평원 진료내역 분석 초기화
if (pageId === 'page-hira-medical-analysis') {
    requestAnimationFrame(() => {
        if (typeof window.initMedicalAnalysisPage === 'function') {
            window.initMedicalAnalysisPage();
        } else {
            console.error('심평원 분석 스크립트가 로드되지 않았습니다.');
        }
    });
}

        // 💡 2. 가온 오피스 입장 시 오피스 안 보장분석 리포트는 B(가온오피스) 승인만으로 띄웁니다.
        // (단독 보장분석리포트 메뉴는 묶음 A 승인 유지 — guardPage가 따로 검사)
        if (pageId === 'page-가온 오피스') {
            window._openOfficeReport();
            // 고객관리 잠금 모달은 고객관리 진입 시에만 띄운다 (오피스에서는 띄우지 않음)
        }

        // 캘린더 (전체 회원 이용 가능)
        if (pageId === 'page-calendar') {
            requestAnimationFrame(() => {
                if (typeof window.initGaonCalendar === 'function') window.initGaonCalendar();
                if (typeof window._renderTodoList === 'function') window._renderTodoList();
            });
        }

        // 페이지별 데이터 다시 불러오기
        if (pageId === 'page-private') {
            const _upt = document.getElementById('user-private-title'); if (_upt) _upt.innerText = currentUserEmail + " 전용 제어실";
            window.renderCombinedCrmList();
            window.renderSchedule();
            if (window.GaonCrm) window.GaonCrm.gate();
        }

         // 실비 계산기 초기화
        if (pageId === 'page-silbi') {
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    window.initSilsonPage();
                });
            });
        }

        // 약관조회 탭 초기 상태 세팅
        window.switchTermsTab = function(type) {
            const nonlifeTab = document.getElementById('terms-tab-nonlife');
            const lifeTab    = document.getElementById('terms-tab-life');
            const gridNon    = document.getElementById('terms-grid-nonlife');
            const gridLife   = document.getElementById('terms-grid-life');
            if (!nonlifeTab || !lifeTab) return;
            if (type === 'nonlife') {
                nonlifeTab.style.background = 'white'; nonlifeTab.style.color = '#2563EB';
                lifeTab.style.background = 'transparent'; lifeTab.style.color = '#64748B';
                gridNon.style.display = 'grid'; gridLife.style.display = 'none';
            } else {
                lifeTab.style.background = 'white'; lifeTab.style.color = '#2563EB';
                nonlifeTab.style.background = 'transparent'; nonlifeTab.style.color = '#64748B';
                gridNon.style.display = 'none'; gridLife.style.display = 'grid';
            }
        };

        // 공시실 탭 초기 상태 세팅
        if (pageId === 'page-gongsil') {
            requestAnimationFrame(() => {
                const nonlifeTab = document.getElementById('gongsil-tab-nonlife');
                const lifeTab    = document.getElementById('gongsil-tab-life');
                const gridNon    = document.getElementById('gongsil-grid-nonlife');
                const gridLife   = document.getElementById('gongsil-grid-life');
                function switchGongsilTab(type) {
                    if (type === 'nonlife') {
                        nonlifeTab.style.background = 'white'; nonlifeTab.style.color = '#2563EB';
                        lifeTab.style.background = 'transparent'; lifeTab.style.color = '#64748B';
                        gridNon.style.display = 'grid'; gridLife.style.display = 'none';
                    } else {
                        lifeTab.style.background = 'white'; lifeTab.style.color = '#2563EB';
                        nonlifeTab.style.background = 'transparent'; nonlifeTab.style.color = '#64748B';
                        gridNon.style.display = 'none'; gridLife.style.display = 'grid';
                    }
                }
                if (nonlifeTab && lifeTab) {
                    nonlifeTab.addEventListener('click', () => switchGongsilTab('nonlife'));
                    lifeTab.addEventListener('click', () => switchGongsilTab('life'));
                }
            });
        }

        // 메인 대시보드 이름 표시
        if (pageId === 'main-dashboard') {
            requestAnimationFrame(() => {
                const el = document.getElementById('main-user-name');
                if(el) el.innerText = (window.currentUserDisplayName || '') + '님';
            });
            window.checkGaonOfficeAccess();
        }

        // 청구의 모든것 이름 표시
        if (pageId === 'page-claim-main') {
            requestAnimationFrame(async () => {
                const el = document.getElementById('claim-user-name');
                if(el) el.innerText = window.currentUserDisplayName || '안녕하세요';
                await window.loadClaimDashboard();
            });
        }

        // 청구서 작성 폼 초기화
        if (pageId === 'page-claim-form') {
            requestAnimationFrame(() => {
                if (typeof window.initClaimCanvas === 'function') window.initClaimCanvas();
            });
        }

        // 보험사 선택 화면 진입 시 첫 탭(손해보험) 활성화
        if (pageId === 'page-claim-select') {
            requestAnimationFrame(() => {
                const firstBtn = document.querySelector('.form-toggle-btn');
                if (firstBtn && typeof window.switchClaimTab === 'function') {
                    window.switchClaimTab(firstBtn, 'claim-grid-nonlife');
                }
            });
        }

        // 이직 컨설팅 - 게시글 목록 로드
        if (pageId === 'page-recruit' && window.loadRecruitPosts) window.loadRecruitPosts();
        if (pageId === 'page-customer-center' && window.renderCustomerCenter) window.renderCustomerCenter();
        if (pageId === 'main-dashboard' && typeof window.refreshNoticeTicker === 'function') window.refreshNoticeTicker();

        // 재무 계산기 - 인라인 스크립트 재실행
                if (pageId === 'page-calculator' || pageId === 'coverage-report' || pageId === 'page-silson-baekgwa') {
            requestAnimationFrame(() => {
                container.querySelectorAll('script').forEach(old => {
                    const s = document.createElement('script');
                    s.textContent = old.textContent;
                    document.body.appendChild(s);
                    document.body.removeChild(s);
                });
            });
        }

        // 탭 전환 등 예약된 액션이 있으면 실행 (이미 다른 화면으로 이동했으면 실행하지 않음)
        if (isLatestNav() && typeof extraAction === 'function') {
            extraAction();
        }
    } catch (error) {
        console.error("로딩 실패:", error);
        if (!existingTab) {
            container.remove();
            const cur = _portalTabs.get(tabId);
            if (cur && cur.container === container) _portalTabs.delete(tabId);
        }
        if (isLatestNav()) {
            container.innerHTML = '';
            const errBox = document.createElement('div');
            errBox.style.cssText = 'padding:50px; text-align:center;';
            errBox.textContent = '오류: 화면을 불러올 수 없습니다.';
            root.appendChild(errBox);
            setTimeout(() => errBox.remove(), 4000);
        }
        renderPortalTabs();
    }
}


// 탭으로 다시 돌아왔을 때 데이터 새로고침
function refreshPortalTab(pageId) {
    if (pageId === 'page-private') {
        const titleEl = document.getElementById('user-private-title');
        if (titleEl) titleEl.innerText = (window.__currentUserEmail || '') + " 전용 제어실";
        if (typeof window.renderCombinedCrmList === 'function') window.renderCombinedCrmList();
        if (typeof window.renderSchedule === 'function') window.renderSchedule();
        if (window.GaonCrm) window.GaonCrm.gate();
    }
    if (pageId === 'page-claim-main' && typeof window.loadClaimDashboard === 'function') {
        window.loadClaimDashboard();
    }
    if (pageId === 'main-dashboard') {
        const el = document.getElementById('main-user-name');
        if (el) el.innerText = (window.currentUserDisplayName || '') + '님';
        if (typeof window.refreshNoticeTicker === 'function') window.refreshNoticeTicker();
    }
    if (pageId === 'page-recruit' && window.loadRecruitPosts) window.loadRecruitPosts();
    if (pageId === 'page-가온 오피스') {
        window._openOfficeReport();
    }
}

// 탭 전환 기능을 예약 실행으로 바꾼 똑똑한 네비게이션
window.navigateTo = function(pageId, tabType) {
    if(tabType) {
        window.loadComponent(pageId, () => window.switchInsTab(tabType));
    } else {
        window.loadComponent(pageId);
    }
}


window.goBack = function() {
    window.loadComponent('main-dashboard');
}

// ==========================================
// [나머지 기존 기능들]
// ==========================================
window.saveMemo = async function() {
    if(window.executeRegistrySync) {
        await window.executeRegistrySync();
        alert("메모가 이 기기에 저장됐어요.");
    }
}

// switchOfficeSubTab → switchPrivateDataTab 위임 (page-private.html 수정 탭 버튼과 호환)
window.switchOfficeSubTab = function(target) {
    window.switchPrivateDataTab(target);
};

// 숫자 길이 기준으로 자동 포맷팅
function formatPhoneNumber(raw) {
    const d = raw.replace(/\D/g, '');
    if (d.length === 11) return d.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3');
    if (d.length === 10) {
        if (d.startsWith('02')) return d.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3');
        return d.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');
    }
    if (d.length === 9) return d.replace(/(\d{2})(\d{3})(\d{4})/, '$1-$2-$3');
    return raw;
}

// v463 신규 고객 등록 전화번호 하이픈 자동 입력 (010-0000-0000)
window.formatCrmPhoneInput = function(v) {
    const d = String(v || '').replace(/\D/g, '').slice(0, 11);
    if (d.length <= 3) return d;
    if (d.length <= 7) return d.slice(0, 3) + '-' + d.slice(3);
    return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
};
if (!window.__crmPhoneHyphenBound) {
    window.__crmPhoneHyphenBound = true;
    document.addEventListener('input', e => {
        if (e.target && e.target.id === 'c_phone') e.target.value = window.formatCrmPhoneInput(e.target.value);
    });
}

function formatIdNumber(raw) {
    const d = raw.replace(/\D/g, '');
    if (d.length === 13) return d.replace(/(\d{6})(\d{7})/, '$1-$2');
    return raw;
}

// v473 붙여넣기 등록 전 미리보기: 찾은 사람·칸을 먼저 보여주고 고친 뒤 선택 등록
window._kakaoPreviewText = '';
window.runAiTextParser = function() {
    const ta = document.getElementById('ai-raw-textarea');
    const rawText = ta ? ta.value : '';
    if (!rawText.trim()) { alert("붙여넣은 내용이 비어 있어요."); return; }
    const people = window.parseKakaoCustomers(rawText);
    window._kakaoPreviewText = rawText;
    const esc = window.crmCarEsc || (v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
    document.getElementById('crm-paste-preview-modal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'crm-paste-preview-modal'; modal.className = 'crm-v473-modal';
    if (!people.length) {
        modal.innerHTML = '<div class="crm-v473-box" role="dialog" aria-modal="true"><div class="crm-v473-head"><b>찾은 사람이 없어요</b>'
          + '<button type="button" class="crm-v473-close" data-close aria-label="닫기">✕</button></div>'
          + '<p class="crm-v473-sub">“이름 :” 줄이 있는지 확인해 주세요. 등록된 건 없어요.</p>'
          + '<div class="crm-v473-actions"><button type="button" class="crm-v473-btn primary" data-close>확인</button></div></div>';
        document.body.appendChild(modal);
        modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-close]')) modal.remove(); });
        return;
    }
    const reg = window.globalClientRegistry || {};
    const byPhone = {};
    Object.entries(reg).forEach(([n, d]) => { if (d && d.phone) byPhone[String(d.phone).replace(/\D/g, '')] = n; });
    const field = (i, key, label, val, ph) => '<div class="crm-v473-field"><label>' + label + '</label>'
        + '<input data-i="' + i + '" data-f="' + key + '" value="' + esc(val || '') + '" placeholder="' + (ph || '') + '"></div>';
    modal.innerHTML = '<div class="crm-v473-box" role="dialog" aria-modal="true" aria-label="붙여넣기 미리보기">'
      + '<div class="crm-v473-head"><b>' + people.length + '명을 찾았어요</b>'
      + '<button type="button" class="crm-v473-close" data-close aria-label="닫기">✕</button></div>'
      + '<p class="crm-v473-sub">아직 등록되지 않았어요. 틀린 칸은 고치고, 등록하지 않을 사람은 체크를 풀어 주세요.</p>'
      + '<div class="crm-v473-people">' + people.map((p, i) => {
          const dup = p.phone ? byPhone[String(p.phone).replace(/\D/g, '')] : '';
          const sameName = reg[p.name] ? p.name : '';
          return '<div class="crm-v473-person" id="crm-paste-person-' + i + '">'
            + '<header><b>' + esc(p.name) + '</b><label style="display:inline-flex;gap:7px;align-items:center;font-size:13.5px;cursor:pointer;">'
            + '<input type="checkbox" data-inc="' + i + '" checked style="width:19px;height:19px;accent-color:#2563EB;cursor:pointer;"> 등록하기</label></header>'
            + field(i, 'name', '이름', p.name)
            + field(i, 'phone', '연락처', p.phone, '못 찾았어요 — 직접 입력')
            + field(i, 'idnum', '주민번호', p.idnum, '못 찾았어요 — 직접 입력')
            + field(i, 'address', '주소', p.address, '못 찾았어요 — 직접 입력')
            + field(i, 'job', '직업', p.job, '못 찾았어요 — 직접 입력')
            + field(i, 'drive', '운전 여부', p.drive, '운전 / 비운전')
            + (dup ? '<div class="crm-v473-warn">⚠ 같은 전화번호의 <b>' + esc(dup) + '</b> 고객이 이미 있어요. 같은 사람이면 체크를 풀어 주세요. 자동으로 합치지 않아요.</div>' : '')
            + (!dup && sameName ? '<div class="crm-v473-warn">⚠ 같은 이름의 고객이 이미 있어요. 등록하면 기존 정보에 새 내용이 채워져요.</div>' : '')
            + (!p.address ? '<div class="crm-v473-warn crm-v473-info">주소를 못 찾았어요. 비워 둔 채 등록하거나 지금 입력할 수 있어요.</div>' : '')
            + '</div>';
        }).join('') + '</div>'
      + '<div class="crm-v473-actions"><button type="button" class="crm-v473-btn" data-close>취소 (등록 안 함)</button>'
      + '<button type="button" class="crm-v473-btn primary" id="crm-paste-register"></button></div></div>';
    document.body.appendChild(modal);
    const registerBtn = modal.querySelector('#crm-paste-register');
    const included = () => [...modal.querySelectorAll('[data-inc]:checked')].map(ch => +ch.dataset.inc);
    const syncBtn = () => {
        const n = included().length;
        registerBtn.disabled = !n;
        registerBtn.textContent = !n ? '등록할 사람이 없어요'
            : (people.length === 1 ? '입력칸에 채우기' : n + '명 등록하기');
    };
    modal.addEventListener('input', e => {
        const t = e.target;
        if (t.dataset && t.dataset.f) people[+t.dataset.i][t.dataset.f] = t.value;
    });
    modal.addEventListener('change', e => {
        if (e.target.dataset && e.target.dataset.inc !== undefined) {
            document.getElementById('crm-paste-person-' + e.target.dataset.inc)
                ?.classList.toggle('off', !e.target.checked);
            syncBtn();
        }
    });
    modal.addEventListener('click', async e => {
        if (e.target === modal || e.target.closest('[data-close]')) { modal.remove(); return; }
        if (e.target !== registerBtn) return;
        const chosen = included().map(i => people[i]).filter(p => (p.name || '').trim());
        if (!chosen.length) { alert('이름이 비어 있어요. 확인해 주세요.'); return; }
        if (people.length === 1) {
            const p = chosen[0];
            const set = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
            set('c_name', p.name); set('c_idnum', p.idnum); window.fillCrmIdnumSplit(p.idnum);
            set('c_phone', window.formatCrmPhoneInput ? window.formatCrmPhoneInput(p.phone) : p.phone);
            set('c_address', p.address); set('c_job', p.job); set('c_drive', p.drive);
            set('c_medical', p.medical);
            if (window.syncCrmChips) window.syncCrmChips();
            modal.remove();
            alert("✨ 입력칸에 채웠어요. 확인 후 저장해주세요.");
            return;
        }
        registerBtn.disabled = true;
        const backup = JSON.parse(JSON.stringify(window.globalClientRegistry || {}));
        chosen.forEach(p => {
            const prev = window.globalClientRegistry[p.name] || {};
            window.globalClientRegistry[p.name] = {
                ...prev,
                savedAt: Date.now(),
                contract: prev.contract || '진행중',
                document: prev.document || '출력만',
                phone: p.phone || prev.phone || '',
                idnum: p.idnum || prev.idnum || '',
                address: p.address || prev.address || '',
                job: p.job || prev.job || '',
                drive: p.drive || prev.drive || '',
                medical: p.medical || prev.medical || ''
            };
        });
        try {
            await syncRegistryToDatabase();
            modal.remove();
            if (ta) ta.value = '';
            window._kakaoPreviewText = '';
            window.switchOfficeSubTab('list');
            alert(chosen.length + "명 등록 완료!");
        } catch (err) {
            console.error(err);
            window.globalClientRegistry = backup;
            registerBtn.disabled = false;
            alert("저장에 실패했습니다. 다시 시도해주세요.");
        }
    });
    syncBtn();
}

// 카톡 자유 양식에서 고객 정보 추출 (여러 명 가능)
window.parseKakaoCustomers = function(rawText) {
    const RRN = /(\d{6})\s*-?\s*([1-8]\d{6})/g;
    const PHONE = /(01[016789])\s*-?\s*(\d{3,4})\s*-?\s*(\d{4})/g;
    const lines = rawText.split(/\n+/).map(s => s.trim()).filter(Boolean);
    const people = [];
    let cur = null;

    const labeled = (text, labels) => {
        const m = text.match(new RegExp('(?:' + labels + ')\\s*[:：]?\\s*([^\\n]+)'));
        return m ? m[1].trim() : '';
    };

    lines.forEach(line => {
        const rrn = [...line.matchAll(RRN)][0];
        const phone = [...line.matchAll(PHONE)][0];
        const nameLabel = labeled(line, '성명|성함|이름');
        const namePlain = line.match(/^([가-힣]{2,5})(?=[\s,]|$)/);
        const LABEL_WORDS = ['연락처', '연락처번호', '주민번호', '주민등록번호', '주소', '직업', '직업군', '운전', '운전여부', '성명', '성함', '이름', '전화번호', '전화', '휴대폰', '휴대폰번호', '핸드폰', '핸드폰번호', '계약일', '보험사', '생년월일', '고객구분', '계약여부', '증권구분', '병력', '병력사항', '치료내용', '가족', '가족설정', '미팅일정', '계좌', '계좌번호', '은행'];
        // v471: '휴대폰번호 :', '운전여부 :' 같은 항목명 줄을 새 사람 이름으로 오인하지 않음
        const labelHead = ((line.match(/^([가-힣][가-힣\s]{0,9}?)\s*[:：]/) || [])[1] || '').replace(/\s/g, '');
        let name = nameLabel ? ((nameLabel.match(/[가-힣]{2,5}/) || [])[0] || '')
                 : labelHead ? '' : ((namePlain || [])[0] || '');
        if (LABEL_WORDS.includes(name) || LABEL_WORDS.includes(labelHead) && !nameLabel) name = nameLabel ? name : '';

        // 새 사람 시작 조건: 이름이 있고 (현재 사람이 없거나, 이미 주민번호/연락처를 가진 사람 뒤에 새 이름 등장)
        if (name && (!cur || (cur.name !== name && (cur.idnum || cur.phone)))) {
            cur = { name };
            people.push(cur);
        }
        if (!cur && (rrn || phone)) { cur = { name: name || '' }; people.push(cur); }
        if (!cur) return;
        if (name && !cur.name) cur.name = name;
        if (rrn && !cur.idnum) cur.idnum = rrn[1] + '-' + rrn[2];
        if (phone && !cur.phone) cur.phone = phone[1] + '-' + phone[2] + '-' + phone[3];

        const addr = labeled(line, '주소');
        if (addr && !cur.address) cur.address = addr;
        else if (!cur.address && /(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)/.test(line)
                 && /(구|군|시|동|읍|면|로|길)/.test(line) && !rrn && !phone) {
            cur.address = line.replace(/^[가-힣]{2,5}[\s,]*/, '').trim();
        }
        const job = labeled(line, '직업(?:\\(회사명\\))?');
        if (job && !cur.job) cur.job = job;
        const drive = labeled(line, '운전\\s*여부');
        if (drive && !cur.drive) cur.drive = /^(o|ㅇ|예|유|운전|가능)/i.test(drive.trim()) ? '운전'
            : /^(x|아니오|무|비운전|불가)/i.test(drive.trim()) ? '비운전' : drive;
    });

    // 한 줄 양식: "홍길동 주민번호 010-... 주소" 처럼 한 줄에 다 있는 경우 주소 보정
    people.forEach(p => {
        if (!p.address) {
            const line = lines.find(l => l.includes(p.name) && /(구|군|동|로|길)/.test(l));
            if (line) {
                p.address = line.replace(p.name, '')
                    .replace(/\d{6}\s*-?\s*[1-8]\d{6}/, '')
                    .replace(/01[016789]\s*-?\s*\d{3,4}\s*-?\s*\d{4}/, '')
                    .replace(/^[\s,·-]+|[\s,·-]+$/g, '').trim();
            }
        }
    });

    const medical = rawText.match(/(?:5년간의\s*병원치료내용|병력사항|치료내용|병력고지)\s*([\s\S]*?)(?=\n\s*\d+\.|\n\s*운전\s*여부|$)/i);
    if (medical && people.length === 1) people[0].medical = medical[1].replace(/^[:：\s-]+/, '').trim();

    return people.filter(p => p.name);
}

window.syncCrmIdnum = function() {
    const front = (document.getElementById('c_idnum_front')?.value || '').replace(/\D/g, '');
    const back = (document.getElementById('c_idnum_back')?.value || '').replace(/\D/g, '');
    const hidden = document.getElementById('c_idnum');
    if (hidden) hidden.value = front && back ? front + '-' + back : front + back;
    window.renderCrmAgeInfo();
};

window.fillCrmIdnumSplit = function(idnum) {
    const d = String(idnum || '').replace(/\D/g, '');
    const front = document.getElementById('c_idnum_front');
    const back = document.getElementById('c_idnum_back');
    if (front) front.value = d.slice(0, 6);
    if (back) back.value = d.slice(6, 13);
    window.renderCrmAgeInfo();
};

window.renderCrmAgeInfo = function() {
    const el = document.getElementById('crm-age-info');
    if (!el) return;
    const birth = crmBirthFromIdnum(document.getElementById('c_idnum')?.value);
    if (!birth) { el.textContent = ''; return; }
    const today = crmDateOnly(new Date());
    let age = today.getFullYear() - birth.getFullYear();
    const hadBirthday = today >= new Date(today.getFullYear(), birth.getMonth(), birth.getDate());
    if (!hadBirthday) age--;
    // 보험나이: 생일+6개월 기준으로 오름
    let sang = crmAddMonths(new Date(today.getFullYear(), birth.getMonth(), birth.getDate()), 6);
    if (sang <= today) sang = crmAddMonths(sang, 12);
    const insAge = age + (today >= crmAddMonths(new Date(today.getFullYear() - (hadBirthday ? 0 : 1), birth.getMonth(), birth.getDate()), 6) ? 1 : 0);
    const dday = Math.round((sang - today) / 86400000);
    el.textContent = '💡 만 ' + age + '세 · 보험나이 ' + insAge + '세 | 차기 상령일: '
        + sang.getFullYear() + '-' + String(sang.getMonth() + 1).padStart(2, '0') + '-' + String(sang.getDate()).padStart(2, '0')
        + ' (D-' + dday + ')';
};

window.addCrmContractRow = function(c) {
    c = c || {};
    const wrap = document.getElementById('crm-contract-rows');
    if (!wrap) return;
    const row = document.createElement('div');
    row.className = 'crm-contract-row';
    const sel = (cls, opts, val) => '<select class="' + cls + '">' + opts.map(o =>
        '<option value="' + o + '"' + (o === val ? ' selected' : '') + '>' + o + '</option>').join('') + '</select>';
    row.innerHTML =
        '<input class="cc-insurer" placeholder="예: 삼성생명" value="' + (c.insurer || '') + '">' +
        '<input class="cc-product" placeholder="예: 유니버셜종신" value="' + (c.product || '') + '">' +
        '<input class="cc-date" type="date" value="' + (c.joinDate || '') + '">' +
        '<input class="cc-premium" placeholder="원" inputmode="numeric" value="' + (c.premium || '') + '">' +
        sel('cc-myeonchaek', ['90일', '없음', '180일', '1년'], c.myeonchaek || '90일') +
        sel('cc-gamaek', ['1년', '없음', '2년', '3년'], c.gamaek || '1년') +
        sel('cc-renewal', ['비갱신', '갱신'], c.renewal || '비갱신') +
        '<button type="button" title="삭제" onclick="this.parentElement.remove(); window.syncCrmContractEmpty();">✕</button>';
    wrap.appendChild(row);
    window.syncCrmContractEmpty();
};

window.syncCrmContractEmpty = function() {
    const wrap = document.getElementById('crm-contract-rows');
    const empty = document.getElementById('crm-contract-empty');
    if (wrap && empty) empty.style.display = wrap.children.length ? 'none' : '';
};

window.collectCrmContracts = function() {
    return [...document.querySelectorAll('#crm-contract-rows .crm-contract-row')].map(row => ({
        insurer: row.querySelector('.cc-insurer').value.trim(),
        product: row.querySelector('.cc-product').value.trim(),
        joinDate: row.querySelector('.cc-date').value,
        premium: row.querySelector('.cc-premium').value.trim(),
        myeonchaek: row.querySelector('.cc-myeonchaek').value,
        gamaek: row.querySelector('.cc-gamaek').value,
        renewal: row.querySelector('.cc-renewal').value
    })).filter(c => c.insurer || c.product || c.joinDate);
};

window.fillCrmContracts = function(contracts) {
    const wrap = document.getElementById('crm-contract-rows');
    if (!wrap) return;
    wrap.innerHTML = '';
    (contracts || []).forEach(c => window.addCrmContractRow(c));
    window.syncCrmContractEmpty();
};


// ── 자동차보험 ──
window.CRM_CAR_INSURERS = ['삼성화재','현대해상','DB손해보험','KB손해보험','메리츠화재','한화손해보험','롯데손해보험','NH농협손해','하나손해보험','흥국화재','캐롯손해보험','기타'];
window.CRM_CAR_COVERS = ['대인배상 I','대인배상 II','대물배상','자기신체사고','자동차상해','무보험차상해','자기차량손해','긴급출동','렌터카비용'];
window.crmCarEsc = function(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); };
window.toggleCrmCarSection = function(on) {
    const body = document.getElementById('crm-car-body');
    if (body) body.style.display = on ? '' : 'none';
    const rows = document.getElementById('crm-car-rows');
    if (on && rows && !rows.children.length) window.addCrmCarRow();
};
window.addCrmCarRow = function(car) {
    car = car || {};
    const wrap = document.getElementById('crm-car-rows');
    if (!wrap) return;
    const esc = window.crmCarEsc;
    const row = document.createElement('div');
    row.className = 'crm-car-row';
    row.style.cssText = 'border:1px solid #E2E8F0;border-radius:12px;padding:14px;margin-bottom:10px;';
    row._carFile = car.file || null;
    const insOpts = window.CRM_CAR_INSURERS.map(o => '<option value="' + o + '"' + (o === car.insurer ? ' selected' : '') + '>' + o + '</option>').join('');
    const drvOpts = ['본인만','부부','가족','누구나','지정 1인'].map(o => '<option value="' + o + '"' + (o === (car.driver || '본인만') ? ' selected' : '') + '>' + o + '</option>').join('');
    const covers = (car.covers && car.covers.length) ? car.covers : ['대인배상 I','대인배상 II','대물배상','자동차상해','무보험차상해','긴급출동'];
    const coverBtns = window.CRM_CAR_COVERS.map(c =>
        '<button type="button" class="crm-chip car-cover' + (covers.includes(c) ? ' on' : '') + '" data-value="' + c + '" onclick="this.classList.toggle(\'on\')">' + c + '</button>').join('');
    row.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><b style="font-size:13.5px;">자동차</b>' +
        '<button type="button" onclick="this.closest(\'.crm-car-row\').remove()" style="border:1px solid #CBD5E1;background:transparent;border-radius:8px;padding:5px 11px;font-size:12px;font-weight:700;cursor:pointer;">이 차량 삭제</button></div>' +
        '<div class="crm-form-grid4">' +
        '<div class="form-group"><label>차량번호 *</label><input class="car-plate form-control" placeholder="12가 3456" value="' + esc(car.plate) + '"></div>' +
        '<div class="form-group"><label>차종 / 모델</label><input class="car-model form-control" placeholder="아반떼 CN7" value="' + esc(car.model) + '"></div>' +
        '<div class="form-group"><label>보험사 *</label><select class="car-insurer form-control">' + insOpts + '</select></div>' +
        '<div class="form-group"><label>증권번호</label><input class="car-policy-no form-control" placeholder="선택 입력" value="' + esc(car.policyNo) + '"></div>' +
        '<div class="form-group"><label>보험 시작일 *</label><input class="car-from form-control" type="date" value="' + esc(car.from) + '" onchange="window.calcCrmCarEnd(this)"></div>' +
        '<div class="form-group"><label>보험 종료일(만기) *</label><input class="car-to form-control" type="date" value="' + esc(car.to) + '"></div>' +
        '<div class="form-group"><label>운전자 범위</label><select class="car-driver form-control">' + drvOpts + '</select></div>' +
        '<div class="form-group"><label>연 보험료</label><input class="car-premium form-control" placeholder="예: 684,000원" value="' + esc(car.premium) + '"></div>' +
        '<div class="form-group" style="grid-column:span 2;"><label>가입 담보 (눌러서 선택)</label><div class="crm-chips" style="display:flex;gap:6px;flex-wrap:wrap;">' + coverBtns + '</div></div>' +
        '<div class="form-group" style="grid-column:span 2;"><label>증권 첨부 (이미지 / PDF)</label>' +
        '<input class="car-file form-control" type="file" accept="image/*,.pdf" onchange="window.onCrmCarFile(this)">' +
        '<div class="car-file-info" style="font-size:12px;color:#8B95A1;margin-top:4px;">' + (car.file ? '현재 첨부: ' + esc(car.file.name) : '이미지는 자동 압축, PDF는 400KB 이하예요.') + '</div></div>' +
        '<div class="form-group" style="grid-column:span 2;"><label>메모</label><textarea class="car-memo form-control" rows="2" placeholder="할인 특약, 마일리지, 블랙박스 등">' + esc(car.memo) + '</textarea></div>' +
        '</div>';
    wrap.appendChild(row);
};
window.calcCrmCarEnd = function(inp) {
    if (!inp.value) return;
    const d = new Date(inp.value + 'T00:00:00');
    d.setFullYear(d.getFullYear() + 1); d.setDate(d.getDate() - 1);
    const to = inp.closest('.crm-car-row')?.querySelector('.car-to');
    if (to) to.value = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};
window.onCrmCarFile = function(inp) {
    const info = inp.closest('.crm-car-row')?.querySelector('.car-file-info');
    const f = inp.files && inp.files[0];
    if (!info || !f) return;
    info.textContent = (f.type === 'application/pdf' && f.size > 400 * 1024)
        ? 'PDF는 400KB 이하만 첨부할 수 있어요. (' + Math.round(f.size / 1024) + 'KB)'
        : '선택됨: ' + f.name + ' (' + Math.round(f.size / 1024) + 'KB)' + (f.type.startsWith('image/') ? ' · 저장할 때 자동 압축돼요' : '');
};
// 체크 해제 시 빈 배열(저장 안 함). 일부만 입력한 차량은 오류.
window.collectCrmCars = async function() {
    const check = document.getElementById('crm-car-check');
    if (!check || !check.checked) return [];
    const cars = [];
    for (const row of document.querySelectorAll('#crm-car-rows .crm-car-row')) {
        const plate = row.querySelector('.car-plate').value.trim();
        const from = row.querySelector('.car-from').value;
        const to = row.querySelector('.car-to').value;
        if (!plate && !from && !to) continue;
        if (!plate || !from || !to) throw new Error('자동차보험은 차량번호와 보험기간을 모두 입력하거나, 차량 칸을 삭제해 주세요.');
        let file = row._carFile || null;
        const f = row.querySelector('.car-file').files?.[0];
        if (f) file = await window.readCrmAttachment(f);
        cars.push({
            plate, model: row.querySelector('.car-model').value.trim(),
            insurer: row.querySelector('.car-insurer').value,
            policyNo: row.querySelector('.car-policy-no').value.trim(),
            from, to, driver: row.querySelector('.car-driver').value,
            premium: row.querySelector('.car-premium').value.trim(),
            covers: [...row.querySelectorAll('.car-cover.on')].map(b => b.dataset.value),
            memo: row.querySelector('.car-memo').value.trim(),
            file
        });
    }
    return cars;
};
window.fillCrmCars = function(cars) {
    const wrap = document.getElementById('crm-car-rows');
    const check = document.getElementById('crm-car-check');
    if (!wrap || !check) return;
    wrap.innerHTML = '';
    (cars || []).forEach(c => window.addCrmCarRow(c));
    check.checked = !!(cars && cars.length);
    window.toggleCrmCarSection(check.checked);
};
window.crmCarDday = function(to) {
    if (!to) return null;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const end = new Date(to + 'T00:00:00');
    if (isNaN(end)) return null;
    return Math.round((end - today) / 86400000);
};
window.viewCrmCarFile = function(name, idx) {
    const d = window.globalClientRegistry[name];
    const f = d && (d.carInsurances || [])[idx] && d.carInsurances[idx].file;
    if (!f) return;
    const w = window.open('', '_blank');
    if (!w) { alert('팝업이 차단됐어요. 팝업 허용 후 다시 눌러주세요.'); return; }
    if (f.dataUrl.startsWith('data:application/pdf')) {
        w.document.write('<title>' + window.crmCarEsc(f.name) + '</title><iframe src="' + f.dataUrl + '" style="border:0;width:100%;height:100vh;"></iframe>');
    } else {
        w.document.write('<title>' + window.crmCarEsc(f.name) + '</title><body style="margin:0;background:#111;display:flex;align-items:center;justify-content:center;min-height:100vh;"><img src="' + f.dataUrl + '" style="max-width:100%;"></body>');
    }
    w.document.close();
};
window.deleteCrmCar = async function(name, idx) {
    const d = window.globalClientRegistry[name];
    if (!d || !(d.carInsurances || [])[idx]) return;
    if (!confirm(d.carInsurances[idx].plate + ' 자동차보험을 삭제하시겠습니까?')) return;
    const backup = d.carInsurances;
    d.carInsurances = backup.filter((_, i) => i !== idx);
    try {
        await syncRegistryToDatabase();
        window.triggerPopupDetailView(name, 'car');
        window.renderCombinedCrmList();
    } catch (e) {
        d.carInsurances = backup;
        alert('삭제 저장에 실패했습니다. 다시 시도해주세요.');
    }
};
window.switchCrmDetailTab = function(which) {
    const gen = document.getElementById('crm-detail-pane-gen');
    const car = document.getElementById('crm-detail-pane-car');
    if (gen) gen.style.display = which === 'gen' ? '' : 'none';
    if (car) car.style.display = which === 'car' ? '' : 'none';
    document.querySelectorAll('.crm-detail-tab').forEach(b => {
        const on = b.dataset.tab === which;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
};

window.submitCrmData = async function() {
    const name = document.getElementById('c_name').value.trim();
    if(!name) { alert("식별 데이터인 '성함'은 필수 필드입니다."); return; }

    const prev = window.globalClientRegistry[name] || {};
    let bojangFile = prev.bojangFile || null;
    let hiraFile = prev.hiraFile || null;
    try {
        const bf = document.getElementById('c_bojang_file')?.files?.[0];
        const hf = document.getElementById('c_hira_file')?.files?.[0];
        if (bf) bojangFile = await window.readCrmAttachment(bf);
        if (hf) hiraFile = await window.readCrmAttachment(hf);
        var carInsurances = await window.collectCrmCars();
    } catch (e) { alert(e.message); return; }

    window.globalClientRegistry[name] = {
        ...prev,
        savedAt: Date.now(),
        silbi: {
            insurer: document.getElementById('c_silbi_insurer')?.value || '',
            joinDate: document.getElementById('c_silbi_date')?.value || '',
            generation: document.getElementById('c_silbi_gen')?.value || '',
            premium: document.getElementById('c_silbi_premium')?.value || '',
            bank: document.getElementById('c_silbi_bank')?.value || '',
            account: document.getElementById('c_silbi_account')?.value || '',
            holder: document.getElementById('c_silbi_holder')?.value || ''
        },
        customerType: document.getElementById('c_customer_type')?.value || '',
        meeting: document.getElementById('c_meeting')?.value || '',
        contracts: window.collectCrmContracts(),
        carInsurances,
        contractDate: (window.collectCrmContracts()[0] || {}).joinDate || document.getElementById('c_contract_date')?.value || '',
        insurer: (window.collectCrmContracts()[0] || {}).insurer || document.getElementById('c_insurer')?.value || '',
        family: document.getElementById('c_family')?.value || '',
        folder: document.getElementById('c_folder')?.value || '',
        csItem: document.getElementById('c_cs_item')?.value || '',
        bojangFile, hiraFile,
        relation: document.getElementById('c_relation').value,
        contract: document.getElementById('c_contract').value,
        document: document.getElementById('c_document').value,
        phone: window.formatCrmPhoneInput(document.getElementById('c_phone').value),
        idnum: document.getElementById('c_idnum').value,
        address: document.getElementById('c_address').value,
        job: document.getElementById('c_job').value,
        drive: document.getElementById('c_drive').value,
        body: document.getElementById('c_body').value,
        account: document.getElementById('c_account').value,
        medical: document.getElementById('c_medical').value,
        progress: document.getElementById('c_progress').value
    };

    try {
        await syncRegistryToDatabase(); 
        alert("저장 성공: 클라우드 데이터셋과 동기화되었습니다.");
        window.resetCrmInputForm();
        window.switchOfficeSubTab('list');
    } catch (error) {
        console.error("저장 중 오류 발생:", error);
        alert("저장에 실패했습니다. 다시 시도해주세요.");
    }
}

window.resetCrmInputForm = function() {
    const ids = ['c_name','c_relation','c_phone','c_idnum','c_idnum_front','c_idnum_back','c_address','c_job','c_drive','c_body','c_account','c_medical','c_progress','ai-raw-textarea','c_contract_date','c_insurer','c_family','c_folder','c_cs_item','c_bojang_file','c_hira_file'];
    const ageEl = document.getElementById('crm-age-info'); if (ageEl) ageEl.textContent = '';
    window.fillCrmContracts([]);
    window.fillCrmCars([]);
    const cc = document.getElementById('c_contract'); if (cc) cc.value = '완료';
    const cd = document.getElementById('c_document'); if (cd) cd.value = '출력만';
    window.syncCrmChips();
    ['c_bojang_current','c_hira_current'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = ''; });
    ids.forEach(id => document.getElementById(id).value = "");
    document.getElementById('c_contract').value = "완료";
    document.getElementById('c_document').value = "출력만";
}


// v397 고객관리 편의: 오른쪽 요약 패널 + 검색 확장
window.crmSummaryEnsure = function() {
    const tbody = document.getElementById('combined-crm-tbody');
    if (!tbody) return null;
    const wrap = tbody.closest('.portal-table-wrap');
    if (!wrap) return null;
    let grid = document.getElementById('crm-list-grid');
    if (!grid) {
        grid = document.createElement('div'); grid.id = 'crm-list-grid';
        wrap.parentNode.insertBefore(grid, wrap); grid.appendChild(wrap);
        const aside = document.createElement('aside'); aside.id = 'crm-summary-panel';
        aside.innerHTML = '<div class="crm-sum-empty">고객을 누르면<br>여기에 요약이 떠요</div>';
        grid.appendChild(aside);
    }
    const q = document.getElementById('f_search');
    if (q) {
        q.placeholder = '이름 · 전화 뒷자리 · 보험사 · 상품명 · 차량번호';
        if (!document.getElementById('crm-search-wrap')) {
            const wrap = document.createElement('div'); wrap.id = 'crm-search-wrap';
            q.parentNode.insertBefore(wrap, q);
            const ico = document.createElement('span'); ico.className = 'crm-search-ico';
            ico.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>';
            wrap.appendChild(ico); wrap.appendChild(q);
            q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); window.renderCombinedCrmList(); } });
        }
    }
    // 정렬 버튼 선택 상태 표시
    document.querySelectorAll('#office-sub-list-view button[onclick*="sortCombinedCrm"]').forEach(b => {
        const mode = b.getAttribute('onclick').includes("'name'") ? 'name' : 'date';
        b.classList.toggle('crm-sort-on', (window.currentCrmSort || 'date') === mode);
    });
    ['f_contract','f_doc'].forEach(id => { const el = document.getElementById(id); if (el) el.classList.toggle('crm-filter-on', el.value !== 'all'); });
    return document.getElementById('crm-summary-panel');
};
window.crmSelectCustomer = function(name) {
    window._crmSelectedCustomer = name;
    document.querySelectorAll('#combined-crm-tbody tr').forEach(tr => tr.classList.toggle('crm-row-sel', tr.dataset.name === name));
    const panel = window.crmSummaryEnsure(); if (!panel) return;
    const d = (window.globalClientRegistry || {})[name]; if (!d) return;
    const esc = window.crmCarEsc || (v => String(v ?? ''));
    const contracts = (d.contracts && d.contracts.length) ? d.contracts
        : (d.insurer || d.contractDate) ? [{ insurer: d.insurer || '', product: '', premium: '' }] : [];
    const total = contracts.reduce((sum, c) => sum + (parseInt(String(c.premium || '').replace(/[^\d]/g, ''), 10) || 0), 0)
        + (parseInt(String((d.silbi || {}).premium || '').replace(/[^\d]/g, ''), 10) || 0);
    const insurers = [...new Set(contracts.map(c => c.insurer).filter(Boolean).concat((d.silbi || {}).insurer || []))];
    const cars = d.carInsurances || [];
    const carTxt = cars.length ? cars.map(car => {
        const dd = window.crmCarDday ? window.crmCarDday(car.to) : null;
        return esc(car.plate) + (dd === null ? '' : dd < 0 ? ' · 만기 지남' : dd === 0 ? ' · 오늘 만기' : ' · 만기 D-' + dd);
    }).join('<br>') : '없음';
    const urgentCar = cars.map(car => window.crmCarDday ? window.crmCarDday(car.to) : null).filter(v => v !== null && v <= 30).sort((a,b)=>a-b)[0];
    const next = urgentCar !== undefined ? '자동차보험 만기 ' + (urgentCar < 0 ? '지남' : 'D-' + urgentCar) + ' 확인'
        : d.document === '출력만' ? '증권 전달 약속 잡기'
        : d.document === '출력 X' ? '증권 출력하기'
        : d.contract === '진행중' ? (d.progress || '계약 진행 확인')
        : (d.progress || '다음 상담 일정 확인');
    const badge = (v, map) => '<span class="crm-status-badge" data-state="' + map + '">' + esc(v || '-') + '</span>';
    panel.innerHTML = '<h3>' + esc(name) + '</h3><div class="crm-sum-sub">' + esc(d.customerType || '고객') + ' · ' + esc(d.phone || '-') + '</div>'
        + '<div class="crm-sum-badges">' + badge(d.contract, d.contract === '완료' ? 'done' : 'doing') + badge(d.document, d.document === '출력만' ? 'print' : d.document === '출력 X' ? 'noprint' : 'delivered') + '</div>'
        + '<div class="crm-sum-kv"><span>보유 계약</span><b>' + contracts.length + '건</b></div>'
        + '<div class="crm-sum-kv"><span>월 보험료 합계</span><b>' + total.toLocaleString() + '원</b></div>'
        + '<div class="crm-sum-kv"><span>계약 보험사</span><b>' + (insurers.map(esc).join('<br>') || '없음') + '</b></div>'
        + '<div class="crm-sum-kv"><span>자동차보험</span><b>' + carTxt + '</b></div>'
        + '<div class="crm-sum-kv"><span>진행 상황</span><b>' + esc(d.progress || '-') + '</b></div>'
        + '<div class="crm-sum-next"><b>다음 할 일</b><br>' + esc(next) + '</div>'
        + '<div class="crm-sum-btns"><button type="button" id="crm-sum-detail">상세 보기</button><button type="button" id="crm-sum-edit">수정</button></div>';
    panel.querySelector('#crm-sum-detail').onclick = () => window.triggerPopupDetailView(name);
    panel.querySelector('#crm-sum-edit').onclick = () => window.triggerDirectEdit(name);
};

window.crmCanClaimText = function() {
    return !!((window.GaonAccess && window.GaonAccess.isAdmin && window.GaonAccess.isAdmin())
        || String(window.currentUserAffiliation || '').includes('가온사업단'));
};

window.addEventListener('gaon-profile-updated', function() { if (document.getElementById('combined-crm-tbody')) window.renderCombinedCrmList(); });

window.renderCombinedCrmList = function() {
    const _tc = document.getElementById('crm-trash-count');
    if (_tc) { const n = window.GaonCrm && window.GaonCrm.getTrash ? window.GaonCrm.getTrash().length : 0; _tc.textContent = n ? String(n) : ''; }
    const _claimTh = document.getElementById('crm-claim-th');
    if (_claimTh) _claimTh.style.display = window.crmCanClaimText() ? '' : 'none';
    if (typeof window.renderCrmCare === 'function') window.renderCrmCare();
    const tbody = document.getElementById('combined-crm-tbody');
    if (!tbody) return;
    window.crmSummaryEnsure();
    tbody.innerHTML = '';

    const filterContract = document.getElementById('f_contract')?.value || 'all';
    const filterDoc      = document.getElementById('f_doc')?.value      || 'all';
    const searchKeyword  = (document.getElementById('f_search')?.value || '').trim();

    // ✅ 현재 선택된 정렬 기준 적용 (기본: 최신순)
    const sortMode = window.currentCrmSort || 'date';
    const entries = Object.entries(window.globalClientRegistry || {});
    if (sortMode === 'name') {
        entries.sort((a, b) => a[0].localeCompare(b[0], 'ko'));
    } else {
        entries.sort((a, b) => (b[1].savedAt || 0) - (a[1].savedAt || 0));
    }

    entries.forEach(([name, d]) => {
        if (filterContract !== 'all' && d.contract !== filterContract) return;
        if (filterDoc      !== 'all' && d.document !== filterDoc)      return;
        if (searchKeyword) {
            const kw = searchKeyword.replace(/[\s-]/g, '').toLowerCase();
            const hay = [name, d.phone, d.customerType, d.progress, d.insurer, (d.silbi || {}).insurer,
                ...(d.contracts || []).flatMap(c => [c.insurer, c.product]),
                ...(d.carInsurances || []).flatMap(car => [car.plate, car.model, car.insurer])]
                .join('').replace(/[\s-]/g, '').toLowerCase();
            if (!hay.includes(kw)) return;
        }

        const selStyle = (bg, fg) =>
            `padding:3px 6px;border-radius:6px;border:1px solid ${fg}55;background:${bg};color:${fg};font-size:12px;font-weight:700;cursor:pointer;`;
        const contractStyle = d.contract === '완료'
            ? selStyle('#DCFCE7', '#16A34A') : selStyle('#FFEDD5', '#EA580C');
        const docStyle = d.document === '출력만' ? selStyle('#DBEAFE', '#2563EB')
                       : d.document === '출력 X' ? selStyle('#F1F5F9', '#64748B')
                       : selStyle('#FEF9C3', '#CA8A04');

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="font-weight:700; color:#0F172A;">${name}${d.bojangFile ? ' <span title="보장분석표 첨부" style="font-size:11px;"><i class="bi bi-bar-chart"></i></span>' : ''}${d.hiraFile ? ' <span title="심평원 첨부" style="font-size:11px;"><i class="bi bi-clipboard2-pulse"></i></span>' : ''}${(d.carInsurances || []).length ? ' <span class="crm-car-badge" title="자동차보험 ' + d.carInsurances.length + '대">자동차 ' + d.carInsurances.length + '</span>' : ''}</td>
            <td onclick="event.stopPropagation()">
                <select class="crm-status-sel" data-state="${d.contract === '완료' ? 'done' : 'doing'}" style="${contractStyle}" onchange="window.quickUpdateCrm('${name}','contract',this.value)">
                    <option value="완료" ${d.contract === '완료' ? 'selected' : ''}>완료</option>
                    <option value="진행중" ${d.contract === '진행중' ? 'selected' : ''}>진행중</option>
                </select>
            </td>
            <td onclick="event.stopPropagation()">
                <select class="crm-status-sel" data-state="${d.document === '출력만' ? 'print' : d.document === '출력 X' ? 'noprint' : 'delivered'}" style="${docStyle}" onchange="window.quickUpdateCrm('${name}','document',this.value)">
                    <option value="출력만" ${d.document === '출력만' ? 'selected' : ''}>출력만</option>
                    <option value="전달 완료" ${d.document === '전달 완료' ? 'selected' : ''}>전달 완료</option>
                    <option value="출력 X" ${d.document === '출력 X' ? 'selected' : ''}>출력 X</option>
                </select>
            </td>
            <td>${d.phone || '-'}</td>
            <td style="text-align:left; max-width:200px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${d.progress || '-'}</td>
            <td><button onclick="window.triggerGodeungView(event,'${name}')"
                        class="crm-row-btn" style="padding:4px 10px;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;">고객 등록</button></td>
            <td class="crm-claim-td" ${window.crmCanClaimText() ? '' : 'style="display:none;"'}>${window.crmCanClaimText() ? `<button onclick="event.stopPropagation(); window.openCrmClaimText('${name}')"
                        class="crm-claim-btn" style="padding:5px 11px;border:0;border-radius:999px;background:linear-gradient(135deg,#2563EB,#0EA5E9);color:#fff;font-size:12px;font-weight:800;cursor:pointer;">문구 만들기</button>` : ''}</td>
            <td style="white-space:nowrap;"><button onclick="event.stopPropagation(); window.triggerDirectEdit('${name}')" title="수정" aria-label="${name} 수정"
                        class="crm-row-btn crm-edit-icon" style="width:34px;height:34px;padding:0;border-radius:10px;font-size:16px;font-weight:700;cursor:pointer;">✎</button>
                <button onclick="event.stopPropagation(); window.deleteCustomerFromList('${name}')" title="고객 삭제" aria-label="${name} 삭제"
                        class="crm-row-btn crm-del-icon" style="width:34px;height:34px;padding:0;margin-left:6px;border-radius:10px;font-size:15px;font-weight:700;cursor:pointer;">🗑</button></td>
        `;
        tr.dataset.name = name;
        if (!window.crmCanClaimText()) tr.classList.add('crm-no-claim');
        { const _cs=(d.contracts&&d.contracts.length)?d.contracts:(d.insurer?[{insurer:d.insurer}]:[]);
          const _ins=[...new Set(_cs.map(c=>c.insurer).filter(Boolean))].join(' · ');
          tr.dataset.meta=(_ins?_ins+' · ':'')+'계약 '+_cs.length+'건'; }
        if (window._crmSelectedCustomer === name) tr.classList.add('crm-row-sel');
        tr.onclick = () => { window.crmSelectCustomer(name); };
        tbody.appendChild(tr);
    });
    if (window._crmSelectedCustomer && (window.globalClientRegistry || {})[window._crmSelectedCustomer]) window.crmSelectCustomer(window._crmSelectedCustomer);
}


// v458 실손 청구 문구 만들기 (주민번호·계좌는 저장된 고객 정보에서만 사용)
// v598: 보험사별 별도 문구가 아니라 한 문구 안에서 줄이 이어 붙음. 실비 보험사·은행·계좌 자동 매핑, 예금주 포함.
window.openCrmClaimText = function(name) {
    if (!window.crmCanClaimText()) return;
    const d = (window.globalClientRegistry || {})[name]; if (!d) return;
    const esc = window.crmCarEsc || (v => String(v ?? '').replace(/[&<>\"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c])));
    document.getElementById('crm-claim-text-modal')?.remove();
    const sb = d.silbi || {};
    const insurers = ['메리츠화재','현대해상','삼성화재','DB손해보험','KB손해보험','한화손해보험','롯데손해보험','흥국화재','MG손해보험','라이나생명','라이나손해보험','삼성생명','한화생명','교보생명','신한라이프','동양생명','미래에셋생명','ABL생명','NH농협생명','KB라이프생명','흥국생명','푸본현대생명','iM라이프','처브라이프','AIA생명','메트라이프생명','KDB생명','하나생명','DB생명'];
    if (sb.insurer && !insurers.includes(sb.insurer)) insurers.unshift(sb.insurer);
    const contents = {};
    const order = []; // 추가 보험사는 누른 순서대로 이어 붙음
    let silsonOn = true; // v464: 실손 체크는 계좌 바로 아래 하나만
    const account = [sb.bank, sb.account].filter(Boolean).join(' ');
    const modal = document.createElement('div');
    modal.id = 'crm-claim-text-modal'; modal.className = 'crm-claim-modal';
    modal.innerHTML = '<div class="crm-claim-box" role="dialog" aria-modal="true" aria-label="실손 청구 문구">'
      + '<div class="crm-claim-head"><b>실손 청구 문구</b><button type="button" id="crm-claim-close" aria-label="닫기">✕</button></div>'
      + '<label>고객</label><input id="crm-claim-name" readonly value="' + esc(name) + '">'
      + '<label>은행 / 계좌 <span class="crm-claim-auto">고객관리에서 자동 매핑</span></label>'
      + '<input id="crm-claim-account" readonly value="' + esc(account) + '" placeholder="고객관리 실비 정보에 계좌가 없어요">'
      + '<label class="crm-claim-silson crm-claim-silson-main"><input type="checkbox" id="crm-claim-silson" checked> 실손</label>'
      + '<label>추가 청구 보험사 (여러 곳 가능)</label><div class="crm-claim-insurers">'
      + insurers.map(v => '<label class="crm-claim-check-item"><input type="checkbox" class="crm-claim-ins" value="' + esc(v) + '"> ' + esc(v) + '</label>').join('')
      + '</div><div id="crm-claim-details"></div>'
      + '<p class="crm-claim-rule">라이나생명·라이나손해보험은 고객 번호, 그 외 보험사는 로그인한 사용자 번호가 들어가요.</p>'
      + '<label>완성 문구</label><div id="crm-claim-results"></div></div>';
    document.body.appendChild(modal);
    const $ = id => document.getElementById(id);
    const render = () => {
        const list = order.slice();
        $('crm-claim-details').innerHTML = list.map(ins => {
            return '<div class="crm-claim-detail"><b>' + esc(ins) + ' 내용</b>'
            + '<input data-content="' + esc(ins) + '" value="' + esc(contents[ins] || '') + '" placeholder="예: 수술비, 진단비"></div>';
        }).join('');
        const lines = [], warns = [];
        const silsonLine = silsonOn && sb.insurer;
        if (silsonLine) lines.push('(' + sb.insurer + ') 실손');
        if (silsonOn && !sb.insurer) warns.push('실비 정보가 없어 실손 줄을 뺐어요. 고객관리 실비 정보를 먼저 입력해 주세요.');
        const whats = [];
        list.forEach(ins => {
            const content = (contents[ins] || '').trim().replace(/^실손\s*/, '');
            lines.push('(' + ins + ')' + (content ? ' ' + content : ''));
            if (content) whats.push(content);
            if (!content) warns.push(ins + ' 내용을 입력해 주세요.');
        });
        const hasLina = list.some(v => v.startsWith('라이나'));
        const onlyLina = list.length > 0 && list.every(v => v.startsWith('라이나')) && !silsonLine;
        const phone = onlyLina ? (d.phone || '') : (window.currentUserPhone || '');
        if (hasLina && !onlyLina) warns.push('라이나와 다른 보험사가 섞여 있어 로그인 번호를 넣었어요. 라이나 쪽 번호를 확인해 주세요.');
        if (!d.idnum) warns.push('주민번호가 비어 있어요. 고객 정보를 확인해 주세요.');
        if (!account) warns.push('계좌가 비어 있어요. 고객관리 실비 정보를 확인해 주세요.');
        if (!phone) warns.push('휴대폰 번호가 비어 있어요. ' + (onlyLina ? '고객 정보' : '마이페이지 번호') + '를 확인해 주세요.');
        const holder = sb.holder || name;
        const acctLine = sb.account ? ((sb.bank ? '(' + sb.bank + ') ' : '') + sb.account + ' (' + holder + ')') : '';
        const head = '성함: ' + name + '\n주민번호: ' + (d.idnum || '') + '\n휴대폰: ' + phone + '\n계좌번호 : ' + acctLine;
        const text = lines.length ? head + '\n\n' + lines.join('\n') + '\n\n청구 부탁드립니다 !' : head + '\n\n(청구 내용이 없어요)';
        const insLabel = lines.map(v => v.replace(/^\(([^)]+)\).*$/, '$1')).join(', ');
        $('crm-claim-results').innerHTML = '<div class="crm-claim-result" data-ins="' + esc(insLabel) + '" data-what="' + esc(whats.join(', ')) + '">'
            + '<textarea id="crm-claim-res-0" rows="11" readonly>' + esc(text) + '</textarea>'
            + (warns.length ? '<p class="crm-claim-warn">' + warns.map(esc).join('<br>') + '</p>' : '')
            + '<div class="crm-claim-actions"><button type="button" class="crm-claim-copy" data-idx="0"' + (lines.length ? '' : ' disabled') + '>문구 복사</button><span id="crm-claim-state-0"></span></div></div>';
    };
    modal.addEventListener('input', e => {
        if (e.target.dataset && e.target.dataset.content) { contents[e.target.dataset.content] = e.target.value; const v=e.target.value, k=e.target.dataset.content; render(); const n=modal.querySelector('[data-content="'+k+'"]'); if(n){n.focus(); n.setSelectionRange(v.length,v.length);} }
        else if (e.target.id === 'crm-claim-silson') { silsonOn = e.target.checked; render(); }
        else if (e.target.classList.contains('crm-claim-ins')) {
            const v = e.target.value, i = order.indexOf(v);
            if (e.target.checked && i < 0) order.push(v);
            if (!e.target.checked && i >= 0) order.splice(i, 1);
            render();
        }
    });
    modal.addEventListener('click', async e => {
        if (e.target.classList && e.target.classList.contains('crm-claim-copy') && !e.target.disabled) {
            const ta = $('crm-claim-res-0');
            try { await navigator.clipboard.writeText(ta.value); }
            catch (err) { ta.select(); document.execCommand('copy'); }
            $('crm-claim-state-0').textContent = '복사됐어요.';
        }
    });
    $('crm-claim-close').onclick = () => modal.remove();
    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
    render();
};

window.quickUpdateCrm = async function(name, field, value) {
    const d = window.globalClientRegistry[name];
    if (!d) return;
    const prev = d[field];
    d[field] = value;
    try {
        await syncRegistryToDatabase();
    } catch (e) {
        console.error('빠른 수정 저장 실패:', e);
        d[field] = prev;
        alert('변경 저장에 실패했습니다. 다시 시도해주세요.');
    }
    window.renderCombinedCrmList();
};

window.sortCombinedCrm = function(criteria) {
    window.currentCrmSort = (criteria === 'name') ? 'name' : 'date';
    window.renderCombinedCrmList();
}

window.triggerPopupDetailView = function(name, tab) {
    const d = window.globalClientRegistry[name];
    currentModalTargetName = name;
    document.getElementById('modal-title-area').innerText = `${name} 고객 상세 명부`;
    const contractLines = (d.contracts || []).map((c, i) =>
        `  ${i + 1}. ${c.insurer || ''} ${c.product || ''} / 가입 ${c.joinDate || '-'} / 월 ${c.premium || '-'}원 / 면책 ${c.myeonchaek || '-'} / 감액 ${c.gamaek || '-'} / ${c.renewal || ''}`
    ).join('\n');
    const sb = d.silbi || {};
    const esc = window.crmCarEsc;
    const cars = d.carInsurances || [];
    const carCards = cars.map((car, i) => {
        const dd = window.crmCarDday(car.to);
        const ddTxt = dd === null ? '' : dd < 0 ? '만기 지남' : dd === 0 ? '오늘 만기' : '만기 D-' + dd;
        const ddStyle = dd !== null && dd <= 30
            ? 'background:#FEE2E2;color:#B91C1C;' : 'background:#DCFCE7;color:#15803D;';
        return '<div style="border:1px solid #E2E8F0;border-radius:12px;padding:14px;margin-bottom:10px;text-align:left;">'
            + '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;"><b style="font-size:16px;">' + esc(car.plate) + '</b>'
            + (ddTxt ? '<span style="' + ddStyle + 'border-radius:999px;padding:4px 11px;font-size:12px;font-weight:800;">' + ddTxt + '</span>' : '') + '</div>'
            + '<div style="font-size:12.5px;line-height:1.9;margin-top:6px;">' + esc(car.model) + ' · ' + esc(car.insurer) + ' · 운전자 ' + esc(car.driver)
            + (car.premium ? ' · 연 ' + esc(car.premium) : '') + (car.policyNo ? '<br>증권번호 ' + esc(car.policyNo) : '')
            + '<br>보험기간 ' + esc(car.from) + ' ~ <b>' + esc(car.to) + '</b>'
            + (car.memo ? '<br>메모: ' + esc(car.memo) : '') + '</div>'
            + ((car.covers || []).length ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">' + car.covers.map(c => '<span style="border:1px solid #CBD5E1;border-radius:999px;padding:3px 10px;font-size:11.5px;font-weight:700;">' + esc(c) + '</span>').join('') + '</div>' : '')
            + '<div style="display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap;font-size:12.5px;">'
            + (car.file ? '<span style="border:1px solid #E2E8F0;border-radius:8px;padding:6px 10px;">증권 · ' + esc(car.file.name) + '</span>'
                + '<button type="button" class="crm-detail-btn crm-detail-btn--ghost" onclick="window.viewCrmCarFile(\'' + name + '\',' + i + ')">증권 보기</button>'
                : '<span style="color:#94A3B8;">증권 미첨부</span>')
            + '<button type="button" class="crm-detail-btn crm-detail-btn--danger-ghost" onclick="window.deleteCrmCar(\'' + name + '\',' + i + ')">🗑 삭제</button>'
            + '</div></div>';
    }).join('');
    const tabBtn = (key, label) => '<button type="button" class="crm-detail-tab" data-tab="' + key + '" onclick="window.switchCrmDetailTab(\'' + key + '\')">' + label + '</button>';
    document.getElementById('portal-modal-content-area').innerHTML =
        '<div style="display:flex;gap:8px;margin-bottom:12px;">' + tabBtn('gen', '일반 계약') + tabBtn('car', '자동차보험 ' + cars.length) + '</div>'
        + ((d.contract||d.document)?'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;"><span class="crm-status-badge" data-state="'+(d.contract==='완료'?'done':'doing')+'">계약 '+(d.contract||'-')+'</span><span class="crm-status-badge" data-state="'+(d.document==='출력만'?'print':d.document==='출력 X'?'noprint':'delivered')+'">증권 '+(d.document||'-')+'</span></div>':'')
        + '<div id="crm-detail-pane-gen" style="white-space:pre-wrap;text-align:left;">' + esc(`성함: ${name}
고객 구분: ${d.customerType || ''}
계약여부: ${d.contract || ''}
증권구분: ${d.document || ''}
전화번호: ${d.phone || ''}
주민번호: ${d.idnum || ''}
주소: ${d.address || ''}
직업군: ${d.job || ''}
운전 여부: ${d.drive || ''}
가족 설정: ${d.family || ''}
미팅일정: ${d.meeting || ''}
가입 상품:
${contractLines || '  없음'}
실비 정보: ${sb.insurer || ''} ${sb.generation || ''} / 가입 ${sb.joinDate || '-'} / 월 ${sb.premium || '-'}원\n보험금 입금 계좌: ${sb.bank || ''} ${sb.account || ''} ${sb.holder || ''}
병력고지 요약내역:
${d.medical || ''}
---------------------------------
진행 상황 기록:
${d.progress || ''}`) + '</div>'
        + '<div id="crm-detail-pane-car" style="display:none;">' + (carCards || '<div style="color:#94A3B8;font-size:13px;text-align:left;">등록된 자동차보험이 없어요. 수정실 전환에서 자동차 보험을 체크해 추가할 수 있어요.</div>') + '</div>';
    window.switchCrmDetailTab(tab === 'car' ? 'car' : 'gen');
    const btnContainer = document.getElementById('modal-action-btn-layout');
    btnContainer.innerHTML = `
        ${d.bojangFile ? `<button class="btn-action crm-detail-action crm-detail-action--mint" onclick="window.viewCrmAttachment('${name}','bojangFile')">보장분석표</button>` : ''}
        ${d.hiraFile ? `<button class="btn-action crm-detail-action crm-detail-action--teal" onclick="window.viewCrmAttachment('${name}','hiraFile')">심평원</button>` : ''}
        <button class="btn-action crm-detail-action crm-detail-action--primary" onclick="window.triggerDirectEdit('${name}')">✎ 수정실 전환</button>
        <button class="btn-action crm-detail-action crm-detail-action--danger" onclick="window.removeCustomerRecord()">🗑 고객 삭제</button>
    `;
    document.getElementById('portal-global-modal').style.display = 'flex';
}

window.triggerGodeungView = function(event, name) {
    event.stopPropagation();
    const d = window.globalClientRegistry[name];
    document.getElementById('modal-title-area').innerText = `고등 가설계 연동단 (${name})`;
    document.getElementById('portal-modal-content-area').innerText =
`성함: ${name}
전화번호: ${d.phone || ''}
주민번호: ${d.idnum || ''}
주소: ${d.address || ''}
직업명: ${d.job || ''}
운전여부: ${d.drive || ''}
병력사항:
${d.medical || ''}`;
    const btnContainer = document.getElementById('modal-action-btn-layout');
    btnContainer.innerHTML = `<button class="btn-action" style="background:#64748B;" onclick="window.closePortalModal()">닫기</button>`;
    document.getElementById('portal-global-modal').style.display = 'flex';
}

window.triggerDirectEdit = function(name) {
    window.closePortalModal();
    const d = window.globalClientRegistry[name];
    window.switchOfficeSubTab('input');
    document.getElementById('c_name').value     = name;
    document.getElementById('c_relation').value = d.relation || '';
    document.getElementById('c_contract').value = d.contract || '완료';
    document.getElementById('c_document').value = d.document || '출력만';
    document.getElementById('c_phone').value    = d.phone || '';
    document.getElementById('c_idnum').value    = d.idnum || '';
    window.fillCrmIdnumSplit(d.idnum);
    document.getElementById('c_address').value  = d.address || '';
    document.getElementById('c_job').value      = d.job || '';
    document.getElementById('c_drive').value    = d.drive || '';
    document.getElementById('c_body').value     = d.body || '';
    document.getElementById('c_account').value  = d.account || '';
    document.getElementById('c_medical').value  = d.medical || '';
    document.getElementById('c_progress').value = d.progress || '';
    const setIf = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
    setIf('c_contract_date', d.contractDate); setIf('c_insurer', d.insurer);
    window.syncCrmChips();
    const ct = document.getElementById('c_customer_type'); if (ct) ct.value = d.customerType || '';
    const sb = d.silbi || {};
    const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
    setV('c_silbi_insurer', sb.insurer); setV('c_silbi_date', sb.joinDate);
    setV('c_silbi_gen', sb.generation); setV('c_silbi_premium', sb.premium);
    setV('c_silbi_bank', sb.bank); setV('c_silbi_account', sb.account); setV('c_silbi_holder', sb.holder);
    window.syncCrmChips();
    const cm = document.getElementById('c_meeting'); if (cm) cm.value = d.meeting || '';
    window.renderCrmTypeChips();
    window.fillCrmContracts(d.contracts && d.contracts.length ? d.contracts
        : (d.contractDate || d.insurer) ? [{ insurer: d.insurer || '', joinDate: d.contractDate || '' }] : []);
    window.fillCrmCars(d.carInsurances || []);
    setIf('c_family', d.family); setIf('c_folder', d.folder); setIf('c_cs_item', d.csItem);
    const bc = document.getElementById('c_bojang_current');
    if (bc) bc.textContent = d.bojangFile ? '현재 첨부: ' + d.bojangFile.name : '';
    const hc = document.getElementById('c_hira_current');
    if (hc) hc.textContent = d.hiraFile ? '현재 첨부: ' + d.hiraFile.name : '';
}

// v473 삭제 되돌리기 + 휴지통 (30일, 기기 전용)
window._crmTrashToastTimer = null;
window.crmShowUndoToast = function(name, trashId) {
    document.getElementById('crm-undo-toast')?.remove();
    clearTimeout(window._crmTrashToastTimer);
    const toast = document.createElement('div');
    toast.id = 'crm-undo-toast'; toast.className = 'crm-v473-toast'; toast.setAttribute('role', 'status');
    const esc = window.crmCarEsc || (v => String(v ?? ''));
    toast.innerHTML = '<b>' + esc(name) + ' 고객을 삭제했어요</b>'
        + '<button type="button" id="crm-undo-btn">되돌리기</button><div class="bar"></div>';
    document.body.appendChild(toast);
    const bar = toast.querySelector('.bar');
    requestAnimationFrame(() => { bar.style.transition = 'transform 10s linear'; bar.style.transform = 'scaleX(0)'; });
    window._crmTrashToastTimer = setTimeout(() => toast.remove(), 10000);
    toast.querySelector('#crm-undo-btn').onclick = async () => {
        clearTimeout(window._crmTrashToastTimer);
        toast.remove();
        await window.restoreCrmTrash(trashId);
    };
};
window.crmMoveToTrash = async function(name) {
    const data = (window.globalClientRegistry || {})[name];
    if (!data || !window.GaonCrm || !window.GaonCrm.getTrash) return null;
    const entry = { id: 't' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
        name, data: JSON.parse(JSON.stringify(data)), deletedAt: Date.now() };
    const prevTrash = window.GaonCrm.getTrash().slice();
    delete window.globalClientRegistry[name];
    if (window._crmSelectedCustomer === name) window._crmSelectedCustomer = null;
    window.GaonCrm.setTrash([entry, ...prevTrash]);
    try {
        await syncRegistryToDatabase();
    } catch (e) {
        window.globalClientRegistry[name] = data;
        window.GaonCrm.setTrash(prevTrash);
        throw e;
    }
    window.renderCombinedCrmList();
    return entry;
};
window.restoreCrmTrash = async function(id) {
    if (!window.GaonCrm || !window.GaonCrm.getTrash) return;
    const list = window.GaonCrm.getTrash();
    const entry = list.find(t => t.id === id);
    if (!entry) return;
    if ((window.globalClientRegistry || {})[entry.name]
        && !confirm(entry.name + ' 고객이 이미 있어요. 휴지통 내용으로 바꿀까요?')) return;
    const prevData = window.globalClientRegistry[entry.name];
    window.globalClientRegistry[entry.name] = entry.data;
    window.GaonCrm.setTrash(list.filter(t => t.id !== id));
    try {
        await syncRegistryToDatabase();
    } catch (e) {
        console.error('복원 저장 실패:', e);
        if (prevData) window.globalClientRegistry[entry.name] = prevData;
        else delete window.globalClientRegistry[entry.name];
        window.GaonCrm.setTrash(list);
        alert('복원에 실패했습니다. 다시 시도해주세요.');
        return;
    }
    window.renderCombinedCrmList();
    if (document.getElementById('crm-trash-modal')) window.openCrmTrash();
};
window.purgeCrmTrash = async function(id) {
    if (!window.GaonCrm || !window.GaonCrm.getTrash) return;
    const list = window.GaonCrm.getTrash();
    const entry = list.find(t => t.id === id);
    if (!entry) return;
    if (!confirm(entry.name + ' 고객을 영구 삭제할까요?\n이건 되돌릴 수 없어요. 계약·첨부까지 이 기기에서 완전히 사라져요.')) return;
    window.GaonCrm.setTrash(list.filter(t => t.id !== id));
    try {
        await syncRegistryToDatabase();
    } catch (e) {
        console.error('영구 삭제 저장 실패:', e);
        window.GaonCrm.setTrash(list);
        alert('영구 삭제에 실패했습니다. 다시 시도해주세요.');
        return;
    }
    window.renderCombinedCrmList();
    if (document.getElementById('crm-trash-modal')) window.openCrmTrash();
};
window.openCrmTrash = function() {
    document.getElementById('crm-trash-modal')?.remove();
    const esc = window.crmCarEsc || (v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
    const list = (window.GaonCrm && window.GaonCrm.getTrash) ? window.GaonCrm.getTrash() : [];
    const days = (window.GaonCrm && window.GaonCrm.trashDays) || 30;
    const modal = document.createElement('div');
    modal.id = 'crm-trash-modal'; modal.className = 'crm-v473-modal';
    modal.innerHTML = '<div class="crm-v473-box" role="dialog" aria-modal="true" aria-label="휴지통">'
      + '<div class="crm-v473-head"><b>🗑 휴지통</b>'
      + '<button type="button" class="crm-v473-close" data-close aria-label="닫기">✕</button></div>'
      + '<p class="crm-v473-sub">삭제한 고객은 ' + days + '일 동안 이 기기에만 보관돼요. 계약·첨부까지 함께 복원돼요.</p>'
      + (list.length ? list.map(t => {
            const left = Math.max(0, days - Math.floor((Date.now() - t.deletedAt) / 86400000));
            const when = new Date(t.deletedAt).toLocaleDateString('ko-KR');
            return '<div class="crm-v473-trashitem"><div class="who"><b>' + esc(t.name) + '</b>'
              + (t.data && t.data.phone ? ' · ' + esc(t.data.phone) : '')
              + '<span>삭제 ' + when + ' · 영구 삭제까지 ' + left + '일</span></div>'
              + '<button type="button" class="crm-v473-btn" data-restore="' + esc(t.id) + '">복원</button>'
              + '<button type="button" class="crm-v473-btn danger" data-purge="' + esc(t.id) + '">영구 삭제</button></div>';
        }).join('')
        : '<div class="crm-v473-empty">휴지통이 비어 있어요.<br>삭제한 고객은 ' + days + '일 동안 여기에 보관돼요.</div>')
      + '<div class="crm-v473-actions"><button type="button" class="crm-v473-btn primary" data-close>닫기</button></div></div>';
    document.body.appendChild(modal);
    modal.addEventListener('click', e => {
        if (e.target === modal || e.target.closest('[data-close]')) { modal.remove(); return; }
        const r = e.target.closest('[data-restore]'), p = e.target.closest('[data-purge]');
        if (r) window.restoreCrmTrash(r.dataset.restore);
        if (p) window.purgeCrmTrash(p.dataset.purge);
    });
};

// 목록에서 바로 삭제 → 휴지통 + 되돌리기
window.deleteCustomerFromList = async function(name) {
    if (!window.globalClientRegistry[name]) return;
    if (!confirm(name + ' 고객을 삭제하시겠습니까?\n휴지통으로 이동해요. 30일 안에는 언제든 복원할 수 있어요.')) return;
    try {
        const entry = await window.crmMoveToTrash(name);
        if (entry) window.crmShowUndoToast(name, entry.id);
    } catch (e) {
        console.error('삭제 저장 실패:', e);
        window.renderCombinedCrmList();
        alert('삭제 저장에 실패했습니다. 다시 시도해주세요.');
    }
};

window.removeCustomerRecord = async function() {
    const targetName = currentModalTargetName;
    if (!targetName || !window.globalClientRegistry[targetName]) return;
    if (!confirm(targetName + ' 고객을 삭제하시겠습니까?\n휴지통으로 이동해요. 30일 안에는 언제든 복원할 수 있어요.')) return;
    try {
        const entry = await window.crmMoveToTrash(targetName);
        window.closePortalModal();
        if (entry) window.crmShowUndoToast(targetName, entry.id);
    } catch (e) {
        console.error("삭제 저장 실패:", e);
        alert("삭제 저장에 실패했습니다. 다시 시도해주세요.");
    }
}

window.closePortalModal = function() { document.getElementById('portal-global-modal').style.display = 'none'; }

window.exportClientDB = function() {
    const blob = new Blob([JSON.stringify(window.globalClientRegistry)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `가온포탈_CRM_백업_${new Date().toISOString().slice(0,10)}.json`;
    a.click();
}

window.importClientDB = function(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
        try {
            window.globalClientRegistry = JSON.parse(e.target.result);
            if(window.executeRegistrySync) {
                window.executeRegistrySync().then(() => {
                    alert("백업을 이 기기에 가져왔어요.");
                    window.renderCombinedCrmList();
                });
            }
        } catch(err) { alert("파일 규격을 확인하세요."); }
    };
    reader.readAsText(file);
}

window.addSchedule = function() {
    const val = document.getElementById('todo-input').value.trim();
    if(!val) return;
    window.currentUserSchedules.push(val);
    document.getElementById('todo-input').value = '';
    if(window.executeRegistrySync) window.executeRegistrySync().then(() => { window.renderSchedule(); });
}

// ==========================================
// ✅ [신규] 할 일(Todo) — 데이터베이스 연동 및 취소선 기능 추가
// ==========================================

window.addTodo = function() {
    const input = document.getElementById('todoInput');
    if (!input) return;
    const val = input.value.trim();
    if (!val) return;

    // 객체 형태로 DB 배열의 맨 앞에 추가 (done 상태 포함)
    window.currentUserSchedules.unshift({ text: val, done: false });
    input.value = '';
    input.focus();
    
    // DB와 동기화 후 다시 그리기
    if (window.executeRegistrySync) {
        window.executeRegistrySync().then(() => { window._renderTodoList(); });
    } else {
        window._renderTodoList();
    }
};

window._renderTodoList = function() {
    const ul = document.getElementById('todoList');
    const emptyMsg = document.getElementById('todo-empty');
    if (!ul) return;

    const schedules = window.currentUserSchedules || [];

    if (schedules.length === 0) {
        ul.innerHTML = '';
        if (emptyMsg) emptyMsg.style.display = 'block';
        return;
    }
    if (emptyMsg) emptyMsg.style.display = 'none';

    ul.innerHTML = schedules.map((item, idx) => {
        // 기존 텍스트 전용 과거 데이터와의 호환성 처리
        let isObj = typeof item === 'object';
        let text = isObj ? item.text : item;
        let done = isObj ? item.done : false;
        
        return `
        <li style="display:flex; align-items:flex-start; gap:8px; padding:10px; background:#F8FAFC; border-radius:10px; border:1px solid #E2E8F0; transition: all 0.2s;">
            <label style="display:flex; align-items:flex-start; gap:8px; cursor:pointer; flex:1; margin:0;">
                <input type="checkbox" ${done ? 'checked' : ''} onchange="window._toggleTodo(${idx})" style="width:16px; height:16px; margin-top:2px; accent-color:var(--main-blue); cursor:pointer;">
                <span style="flex:1; font-size:13px; line-height:1.4; word-break:keep-all; transition: all 0.2s; ${done ? 'text-decoration:line-through; color:#94A3B8;' : 'color:#334155;'}">
                    ${text}
                </span>
            </label>
            <button onclick="window._deleteTodo(${idx})" style="background:none; border:none; color:#CBD5E1; cursor:pointer; font-size:18px; line-height:1; padding:0; flex-shrink:0; transition:color 0.2s;" onmouseover="this.style.color='#EF4444'" onmouseout="this.style.color='#CBD5E1'">&times;</button>
        </li>
        `;
    }).join('');
};

window._toggleTodo = function(idx) {
    let item = window.currentUserSchedules[idx];
    // 과거 텍스트 데이터였다면 객체로 변환
    if (typeof item === 'string') {
        window.currentUserSchedules[idx] = { text: item, done: true };
    } else {
        item.done = !item.done;
    }
    // 상태 변경 후 DB 동기화
    if (window.executeRegistrySync) {
        window.executeRegistrySync().then(() => window._renderTodoList());
    } else {
        window._renderTodoList();
    }
};

window._deleteTodo = function(idx) {
    window.currentUserSchedules.splice(idx, 1);
    // 삭제 후 DB 동기화
    if (window.executeRegistrySync) {
        window.executeRegistrySync().then(() => window._renderTodoList());
    } else {
        window._renderTodoList();
    }
};

// 기존 캘린더 로드 시 데이터를 불러오기 위한 렌더링 연결
window.renderSchedule = window._renderTodoList;
window.deleteSchedule = window._deleteTodo;

window.generateAiMessage = function() {
    const purposeEl = document.getElementById('msg-purpose');
    const purpose  = purposeEl ? purposeEl.value : '';
    let textarea = document.getElementById('memo-txt');
    if (!textarea && window.openGaonMemo) { window.openGaonMemo(); textarea = document.getElementById('memo-txt'); }
    if (!textarea) return;
    const head     = `[토스인슈어런스 가온사업단 심현진 팀장]\n안녕하세요 고객님, 전담 매니저 심현진입니다.\n\n`;
    if(purpose === 'silbi') {
        textarea.value = head + `▶ 핵심 요약: 5세대 의료실비 개정안 적용 안내\n\n기존 실손 보장이 대대적으로 개정됨에 따라, 가장 유리한 조건으로 혜택을 선점하실 수 있도록 맞춤형 비교 리포트를 준비했습니다. 편하신 일정을 남겨주시면 조율해 드리겠습니다.`;
    } else if(purpose === 'maternity') {
        textarea.value = head + `▶ 핵심 요약: 산모 및 태아 집중 맞춤형 특약 제안\n\n한화/MG 등 주요 사별로 출산 및 임신 질환 집중 담보의 한도가 확대되었습니다. 필수 담보 위주로 거품을 뺀 비교 설계안을 발송해 드립니다.`;
    } else if(purpose === 'care') {
        textarea.value = head + `▶ 핵심 요약: 보장 내역 실시간 모니터링 및 유지율 관리 안부\n\n불필요하게 누수되고 있는 보험료 점검 주간입니다. 청구 누락된 진료비 서류가 있는지 점검을 원하시면 가온 창구로 접수해 주세요.`;
    } else {
        textarea.value = '';
    }
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

window.switchInsTab = function(type) {
    const nonlifeTab = document.getElementById('tab-nonlife');
    const lifeTab    = document.getElementById('tab-life');
    const gridNon    = document.getElementById('grid-nonlife');
    const gridLife   = document.getElementById('grid-life');
    if (type === 'nonlife') {
        nonlifeTab.style.background = 'white'; nonlifeTab.style.color = '#2563EB';
        lifeTab.style.background = 'transparent'; lifeTab.style.color = '#64748B';
        gridNon.style.display = 'grid'; gridLife.style.display = 'none';
    } else {
        lifeTab.style.background = 'white'; lifeTab.style.color = '#2563EB';
        nonlifeTab.style.background = 'transparent'; nonlifeTab.style.color = '#64748B';
        gridNon.style.display = 'none'; gridLife.style.display = 'grid';
    }
}

window.copyHelpTemplate = function() {
    const text = document.getElementById('help-template-text').value;
    navigator.clipboard.writeText(text).then(() => {
        alert('입력 양식이 클립보드에 복사되었습니다. 카톡이나 메모장에 붙여넣으세요!');
        document.getElementById('help-modal').style.display = 'none';
    }).catch(err => {
        alert('복사에 실패했습니다. 수동으로 복사해주세요.');
    });
}

window.closeNotice = function() {
    if (document.getElementById('hide-notice-chk').checked) {
        localStorage.setItem('hideNoticeGaon', JSON.stringify({
            id: window.__popupNoticeId || '',
            until: Date.now() + (24 * 60 * 60 * 1000)
        }));
    }
    document.getElementById('notice-modal').style.display = 'none';
}


// ==========================================
// [가온 오피스 전용 로직 - 파이어베이스 권한 검증]
// ==========================================

// 가온 오피스 카드는 이제 모든 사용자에게 항상 보입니다.
// 실제 입장 권한(admin_settings/office_access 의 allowedUsers)은
// loadComponent('page-가온 오피스') 에서 클릭 시점에 서버로 검증합니다.
window.checkGaonOfficeAccess = function() {};


window.unlockPrivate = async function() {
    const currentUserEmail = window.__currentUserEmail;
    const currentUserUid = window.__currentUserUid;
    if (!currentUserEmail && !currentUserUid) {
        alert("로그인 정보가 확인되지 않습니다. 다시 로그인해 주세요.");
        return;
    }

    // 검증 중 사용자에게 보여줄 메시지 (선택 사항)
    const authBtn = document.querySelector('#privateAuthScreen .btn-action');
    const originalText = authBtn.innerText;
    authBtn.innerText = "서버에서 권한 확인 중...";
    authBtn.disabled = true;

    try {
        const { doc, getDoc } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const db = window.__firestoreDb; // 이미 초기화된 db 객체 사용

        // 🌟 파이어베이스에서 접근 권한 명단 조회
        const accessRef = doc(db, "admin_settings", "office_access");
        const accessSnap = await getDoc(accessRef);

        if (accessSnap.exists()) {
            const allowedUsers = accessSnap.data().allowedUsers || [];

            // 서버 명단과 현재 로그인된 이메일 대조
            const currentUserUid = window.__currentUserUid;
if (allowedUsers.includes(currentUserEmail) || allowedUsers.includes(currentUserUid)) {
                // 권한 승인: 오피스 입장
                document.getElementById('privateAuthScreen').style.display = 'none';
                document.getElementById('privateMainContent').style.display = 'block';
                
                // [수정 완료] 캘린더 자동 실행
                window.switchPrivateTab('rpt');
                
            } else {
                // 명단에 없음: 입장 거부
                alert("가온 오피스 접근 권한이 없습니다.\n팀장님(관리자)에게 승인을 요청해 주세요.");
            }
        } else {
            alert("서버에 권한 설정 데이터가 존재하지 않습니다.");
        }
    } catch (error) {
        console.error("권한 확인 중 오류 발생:", error);
        alert("권한을 확인하는 중 서버 오류가 발생했습니다.");
    } finally {
        // 버튼 상태 원상복구
        authBtn.innerText = originalText;
        authBtn.disabled = false;
    }
};

// 2. 내부 탭 전환 — 페이지별 라우터
// ─────────────────────────────────────────────────────────────────────────────
// ▶ page-가온_오피스 → switchGaonOfficeTab(tab)  (btn-ptab-* / dashboard-app 등)
// ▶ page-private     → switchPrivateDataTab(tab)  (btn-tab-input|list)
// ▶ window.switchPrivateTab 은 두 함수를 모두 위임하는 공용 라우터로 유지
//   (HTML 인라인 onclick 호출이 섞여있어 하나의 이름으로 통일)
// ─────────────────────────────────────────────────────────────────────────────

// 오피스 안 리포트 열기: B 승인으로 진입한 화면이라 A 검사를 다시 하지 않는다.
// 예전 버전에서 A 안내로 report-app 내용이 지워진 탭이면 컴포넌트 HTML을 복원한다.
window._openOfficeReport = function() {
    if (document.getElementById('office-req-a')) {
        const app = document.getElementById('report-app');
        const box = app ? app.closest('.portal-tab-page') : null;
        const html = _portalHtmlCache.get('page-가온 오피스');
        if (box && html) box.innerHTML = html;
    }
    if (window.switchGaonOfficeMenu) window.switchGaonOfficeMenu('db');
    else window.switchPrivateTab('rpt');
};
window._showOfficeReportGate = function() {
    const app = document.getElementById('report-app');
    if (!app) return;
    app.classList.add('is-active');
    app.style.display = 'block';
    if (app.dataset.inited) return;
    app.innerHTML =
        '<div style="border:1px solid rgba(127,150,190,.45);border-radius:16px;padding:28px 24px;max-width:560px;margin:24px auto;text-align:center;">' +
        '<div style="font-size:18px;font-weight:800;margin-bottom:10px;">가온오피스 입장은 승인됐어요</div>' +
        '<p style="font-size:14px;line-height:1.7;opacity:.85;margin:0 0 18px;">이 화면의 보장분석 리포트는 묶음 A(자료폴더 · 보장분석리포트 · 고객관리 · 심평원분석) 승인이 따로 필요해요.<br>아래 버튼으로 A 승인을 신청해 주세요.</p>' +
        '<button type="button" id="office-req-a" style="border:0;border-radius:12px;padding:13px 22px;background:linear-gradient(180deg,#3b82f6,#2563eb);color:#fff;font-size:15px;font-weight:800;cursor:pointer;">묶음 A 승인 신청하기</button>' +
        '</div>';
    const btn = document.getElementById('office-req-a');
    if (btn) btn.onclick = function() {
        if (window.GaonAccess) window.GaonAccess.requestAccess('A');
    };
};

// ── 가온 오피스 전용: 4탭 전환 (db / chk / rpt / cal) ──
window.switchGaonOfficeTab = function(tab) {
    // 오피스 안 보장분석 리포트(rpt)는 B(가온오피스) 승인만으로 열림 (A 승인자도 허용)
    if (tab === 'rpt' && window.GaonAccess && !window.GaonAccess.isAdmin()) {
        Promise.all([window.GaonAccess.check('A'), window.GaonAccess.check('B')]).then(([a, b]) => {
            if (a || b) window._switchGaonOfficeTabNow('rpt');
            else window._showOfficeReportGate();
        });
        return;
    }
    window._switchGaonOfficeTabNow(tab);
};
window._switchGaonOfficeTabNow = function(tab) {
    const PTAB_PANELS = {
        'db':  'dashboard-app',
        'chk': 'checklist-app',
        'rpt': 'report-app',
        'cal': 'calendar-app',
        'cca': 'cca-app',
    };
    // 모든 패널 숨김
    Object.values(PTAB_PANELS).forEach(id => {
        const el = document.getElementById(id);
        if (el) { el.style.display = 'none'; el.classList.remove('is-active'); }
    });
    // 모든 탭 버튼 비활성화
    Object.keys(PTAB_PANELS).forEach(k => {
        const btn = document.getElementById('btn-ptab-' + k);
        if (btn) btn.classList.remove('active');
    });
    // 선택 패널만 표시
    const panelId = PTAB_PANELS[tab];
    if (panelId) {
        const panel = document.getElementById(panelId);
        if (panel) {
            // cal이나 db 탭일 때는 레이아웃이 깨지지 않게 grid 형태로 열어줍니다.
            panel.style.display = (tab === 'db' || tab === 'cal') ? 'grid' : 'block';
            panel.classList.add('is-active');
        }
    }
    const activeBtn = document.getElementById('btn-ptab-' + tab);
    if (activeBtn) activeBtn.classList.add('active');

    // 리포트 탭: 초기화 함수 호출
    if (tab === 'rpt' && window.initRptModule) window.initRptModule();
    // 캘린더 탭: 렌더
    if (tab === 'cal' && window.calendarRender) setTimeout(() => window.calendarRender(), 50);
};

// ── 개인공간 전산실 전용: 2탭 전환 (input / list) ──
window.switchPrivateDataTab = function(tab) {
    const TAB_MAP = {
        'input': 'office-sub-input-view',
        'list':  'office-sub-list-view',
        'calendar': 'office-sub-calendar-view',
    };
    Object.values(TAB_MAP).forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    });
    Object.keys(TAB_MAP).forEach(k => {
        const btn = document.getElementById('btn-tab-' + k);
        if (btn) btn.classList.remove('active');
    });
    const viewId = TAB_MAP[tab];
    if (viewId) {
        const view = document.getElementById(viewId);
        if (view) view.style.display = '';
    }
    const activeBtn = document.getElementById('btn-tab-' + tab);
    if (activeBtn) activeBtn.classList.add('active');
    if (tab === 'list' || tab === 'calendar') window.renderCombinedCrmList && window.renderCombinedCrmList();
    if (tab === 'calendar' && window.ensureCrmSchedule) window.ensureCrmSchedule();
};

// ── 공용 라우터: HTML onclick="window.switchPrivateTab(...)" 을 모두 처리 ──
window.switchPrivateTab = function(target) {
    // 가온 오피스 탭 키 (db/chk/rpt/cal/cca)
    if (['db', 'chk', 'rpt', 'cal', 'cca'].includes(target)) {
        window.switchGaonOfficeTab(target);
    // 개인공간 탭 키 (input/list)
    } else if (['input', 'list', 'calendar'].includes(target)) {
        window.switchPrivateDataTab(target);
    }
};

// 3. 사이드바 메뉴 클릭 시 화면 전환
window.switchSidebarTab = function(tabId, btnElem) {
    document.querySelectorAll('.sidebar .tab-btn').forEach(b => b.classList.remove('active'));
    btnElem.classList.add('active');
    document.querySelectorAll('.main .tab-content').forEach(tc => tc.style.display = 'none');
    document.getElementById(tabId).style.display = 'block';
};

// 4. 거절 극복 등 아코디언 버튼 열기/닫기
window.toggleAccordion = function(contentId, btnElem) {
    const content = document.getElementById(contentId);
    if(content.classList.contains('show')) {
        content.classList.remove('show');
        btnElem.classList.remove('active');
    } else {
        // 같은 그룹 내 다른 창 닫기
        const parent = btnElem.closest('.card');
        parent.querySelectorAll('.content.show, .tab2-content.show').forEach(c => c.classList.remove('show'));
        parent.querySelectorAll('.toggle-btn.active, .tab2-btn.active').forEach(b => b.classList.remove('active'));
        
        // 클릭한 창 열기
        content.classList.add('show');
        btnElem.classList.add('active');
    }
};

// 5. 체크리스트 탭 작동
window.switchChkTab = function(targetId, btnElem) {
    document.querySelectorAll('.chk-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.chk-section').forEach(s => s.classList.remove('active'));
    btnElem.classList.add('active');
    document.getElementById(targetId).classList.add('active');
};
window.switchChkSubtab = function(targetId, btnElem) {
    const parent = btnElem.closest('.chk-section');
    parent.querySelectorAll('.chk-subtab').forEach(t => t.classList.remove('active'));
    parent.querySelectorAll('.chk-subsection').forEach(s => s.classList.remove('active'));
    btnElem.classList.add('active');
    document.getElementById(targetId).classList.add('active');
};

// 6. 카톡 모달 및 문구 생성
window.toggleKakaoModal = function() {
    document.getElementById('kakao-modal').classList.toggle('active');
};
window.generateKakaoMsg = function(type) {
    const checks = document.querySelectorAll('.analysis-panel input[type="checkbox"]:checked');
    let issues = Array.from(checks).map(c => c.value);
    let msg = "";

    if (type === "default") {
        msg += `안녕하세요, OOO님.\n토스 보험서비스 담당자 심현진 팀장입니다.\n\n고객님의 가입 현황을 확인한 결과,\n`;
        if (issues.length > 0) msg += issues.map((i, idx) => `${idx+1}. ${i}`).join("\n") + "\n\n";
        else msg += "특별히 큰 문제는 확인되지 않았습니다.\n\n";
        msg += `따라서, 불필요한 보험료 지출은 줄이고 꼭 필요한 보장은 강화할 수 있도록 상담을 도와드리고자 합니다.\n\n편하신 시간에 추가 안내 원하시면 말씀 부탁드립니다 🙂`;
    } else if (type === "absent") {
        msg += `안녕하세요, OOO님.\n토스 보험서비스 담당자 심현진 팀장입니다.\n\n토스 앱을 통해 상담 요청 주셔서 연락드렸으나,\n통화 연결이 어려우신 것 같아 카카오톡으로 연락드립니다.\n\n안심하시고 상담 받으실 수 있도록 당사 명함 첨부드립니다.\n\n익일 다시 연락드릴 예정이며, 원하시는 시간이 있으시다면 그 시간에 맞춰 전화드리겠습니다 🙂\n\n`;
    } else if (type === "reject") {
        msg += `안녕하세요, OOO님.\n조금 전 전화드린 토스 보험서비스 담당자 심현진 입니다.\n\n상담 여부와 관계없이 분석은 완료되어, 핵심 내용만 간단히 전달드립니다.\n\n`;
        if (issues.length > 0) msg += issues.map((i, idx) => `${idx+1}. ${i}`).join("\n") + "\n\n";
        msg += `필요하실 때 언제든 편하게 말씀 주시면, 짧게라도 추가 설명 도와드리겠습니다 🙂`;
    }
    
    document.getElementById("outputMsg").value = msg;
    const copyBtn = document.getElementById("copyBtn");
    copyBtn.innerText = "문구 복사하기";
    copyBtn.classList.remove("copied");
};
window.copyKakaoMsg = function() {
    const textarea = document.getElementById("outputMsg");
    if(!textarea.value) return alert("먼저 문구를 생성해주세요.");
    textarea.select();
    navigator.clipboard.writeText(textarea.value).then(() => {
        const copyBtn = document.getElementById("copyBtn");
        copyBtn.innerText = "복사 완료";
        copyBtn.classList.add("copied");
        setTimeout(() => { copyBtn.innerText = "문구 복사하기"; copyBtn.classList.remove("copied"); }, 2000);
    });
};


 
// =====================================================
// 실손 계산기 (5세대 로직 포함)
// =====================================================
(function() {
  const GENERATIONS = [
    { id:"1gen",  label:"1세대",    period:"~2009.09",       note:"자기부담금 0%",            coverGubun:100, coverNonGubun:100, inpatientLimit:5e7, has3Types:false,
      limitOptions:[{label:"10만원",outpatientLimit:1e5,prescriptionLimit:0},{label:"30만원",outpatientLimit:3e5,prescriptionLimit:0},{label:"50만원",outpatientLimit:5e5,prescriptionLimit:0}],
      deductible:{clinic:5000,hospital:10000,general:10000,prescription:0} },
    { id:"2gen",  label:"2세대",    period:"2009.10~2012.12", note:"급여 90%",                coverGubun:90,  coverNonGubun:90,  inpatientLimit:5e7, has3Types:false,
      limitOptions:[{label:"외래 20만 / 약제 10만",outpatientLimit:2e5,prescriptionLimit:1e5},{label:"외래 25만 / 약제 5만",outpatientLimit:25e4,prescriptionLimit:5e4}],
      deductible:{clinic:10000,hospital:15000,general:20000,prescription:8000} },
    { id:"2gen2", label:"2세대",    period:"2013.01~2015.08", note:"급여 80%",                coverGubun:80,  coverNonGubun:80,  inpatientLimit:5e7, has3Types:false,
      limitOptions:[{label:"외래 20만 / 약제 10만",outpatientLimit:2e5,prescriptionLimit:1e5},{label:"외래 25만 / 약제 5만",outpatientLimit:25e4,prescriptionLimit:5e4}],
      deductible:{clinic:10000,hospital:15000,general:20000,prescription:8000} },
    { id:"2gen3", label:"2세대",    period:"2015.09~2017.03", note:"급여 90% · 비급여 80%",   coverGubun:90,  coverNonGubun:80,  inpatientLimit:5e7, has3Types:false,
      limitOptions:[{label:"외래 20만 / 약제 10만",outpatientLimit:2e5,prescriptionLimit:1e5},{label:"외래 25만 / 약제 5만",outpatientLimit:25e4,prescriptionLimit:5e4}],
      deductible:{clinic:10000,hospital:15000,general:20000,prescription:8000} },
    { id:"3gen",  label:"3세대",    period:"2017.04~2021.06", note:"급여 90% · 비급여 80%",   coverGubun:90,  coverNonGubun:80,  inpatientLimit:5e7, has3Types:true,  type3SelfRate:30,
      limitOptions:[{label:"외래 20만 / 약제 10만",outpatientLimit:2e5,prescriptionLimit:1e5},{label:"외래 25만 / 약제 5만",outpatientLimit:25e4,prescriptionLimit:5e4}],
      deductible:{clinic:10000,hospital:15000,general:20000,prescription:8000},
      type3Deductible:{injection:20000,manual:20000,mri:20000} },
    { id:"4gen",  label:"4세대",    period:"2021.07~2026.04", note:"급여 80% · 비급여 70%",   coverGubun:80,  coverNonGubun:70,  inpatientLimit:5e7, has3Types:true,  type3SelfRate:30, is4gen:true,
      limitOptions:[{label:"20만원 (외래+약제)",outpatientLimit:2e5,prescriptionLimit:0}],
      deductible:{clinic:10000,hospital:15000,general:20000},
      type3Deductible:{injection:30000,manual:30000,mri:30000} },
    { id:"5gen",  label:"5세대",    period:"2026.05~",        note:"중증·비중증 비급여 분리",  is5gen:true, inpatientLimit:5e7 },
    { id:"sick",  label:"유병자실손",period:"",               note:"약제비·비급여3종 제외",    coverGubun:70,  coverNonGubun:70,  inpatientLimit:5e7, has3Types:false,
      limitOptions:[{label:"20만원",outpatientLimit:2e5,prescriptionLimit:0}],
      deductible:{clinic:20000,hospital:20000,general:20000,prescription:0} }
  ];

  window.silsonState = { genId:'4gen', type:'outpatient', grade:'clinic', limitIdx:0, g5Type3OutMode:'severe', g5Type3InpMode:'severe' };
  const n = v => Number(v) || 0;
  const fmt = v => Math.round(Math.max(0, v)).toLocaleString();
  const gv = id => n(document.getElementById(id)?.value);

  // ── 세대 버튼 렌더 ──
  window._sg_renderGenGrid = function() {
    const grid = document.getElementById('silson-gen-grid');
    if (!grid) return;
    grid.innerHTML = GENERATIONS.map(g => `
      <button class="silson-gen-btn ${window.silsonState.genId===g.id?'active':''}" onclick="window.selectSilsonGen('${g.id}')">
        <span class="gen-label">${g.label}</span>
        ${g.period ? `<span class="gen-period">${g.period}</span>` : ''}
        ${g.note   ? `<span class="gen-note">${g.note}</span>` : ''}
      </button>`).join('');
  };

  // ── UI 표시/숨김 제어 ──
  window._sg_updateUI = function() {
    const g = GENERATIONS.find(x => x.id === window.silsonState.genId);
    if (!g) return;
    const is5 = !!g.is5gen;

    // 한도 셀렉트
    const limitSel = document.getElementById('silson-limit-select');
    const limitGroup = document.getElementById('silson-limit-group');
    if (limitGroup) limitGroup.style.display = (!is5 && g.limitOptions) ? '' : 'none';
    if (limitSel && g.limitOptions) {
      limitSel.innerHTML = g.limitOptions.map((o,i) => `<option value="${i}">${o.label}</option>`).join('');
      limitSel.value = window.silsonState.limitIdx;
    }

    // 통원 카드 전환
    const legacyOut = document.getElementById('silson-outpatient-legacy-card');
    const g5Out     = document.getElementById('silson-gen5-outpatient-area');
    if (legacyOut) legacyOut.style.display = is5 ? 'none' : '';
    if (g5Out)     g5Out.style.display     = is5 ? '' : 'none';

    // 입원 카드 전환
    const legacyInp = document.getElementById('silson-inpatient-legacy-card');
    const g5Inp     = document.getElementById('silson-gen5-inpatient-area');
    if (legacyInp) legacyInp.style.display = is5 ? 'none' : '';
    if (g5Inp)     g5Inp.style.display     = is5 ? '' : 'none';

    // 약제비 (2세대, 3세대만)
    const showPresc = !is5 && !g.is4gen && g.id!=='sick' && (g.limitOptions?.[0]?.prescriptionLimit > 0);
    const pc = document.getElementById('silson-prescription-card');
    if (pc) pc.style.display = showPresc ? '' : 'none';

    // 비급여 3종 (3세대, 4세대)
    const show3 = !is5 && !!g.has3Types;
    const t3out = document.getElementById('silson-type3-card');
    const t3inp = document.getElementById('silson-inp-type3-card');
    if (t3out) t3out.style.display = show3 ? '' : 'none';
    if (t3inp) t3inp.style.display = show3 ? '' : 'none';

    // 5세대 비급여 3종
    const g5t3out = document.getElementById('silson-g5-type3-out-card');
    const g5t3inp = document.getElementById('silson-g5-type3-inp-card');
    if (g5t3out) g5t3out.style.display = is5 ? '' : 'none';
    if (g5t3inp) g5t3inp.style.display = is5 ? '' : 'none';
  };

  // ── 세대 선택 ──
  window.selectSilsonGen = function(id) {
    window.silsonState.genId = id;
    window.silsonState.limitIdx = 0;
    window._sg_renderGenGrid();
    window._sg_updateUI();
    window.renderSilsonResult();
  };

  // ── 병원 등급 선택 ──
  window.selectSilsonGrade = function(grade) {
    window.silsonState.grade = grade;
    document.querySelectorAll('.silson-grade-btn').forEach(b => b.classList.toggle('active', b.dataset.grade===grade));
    window.renderSilsonResult();
  };

  // ── 통원/입원 전환 ──
  window.switchSilsonType = function(type) {
    window.silsonState.type = type;
    document.getElementById('btn-outpatient').classList.toggle('active', type==='outpatient');
    document.getElementById('btn-inpatient').classList.toggle('active', type==='inpatient');
    document.getElementById('silson-outpatient-area').style.display = type==='outpatient' ? '' : 'none';
    document.getElementById('silson-inpatient-area').style.display  = type==='inpatient'  ? '' : 'none';
    document.getElementById('silson-total-label').textContent = type==='outpatient' ? '통원 예상 보험금' : '입원 예상 보험금';
    window.renderSilsonResult();
  };

  // ── 5세대 비급여 3종 중증/비중증 전환 ──
  window.switchG5Type3 = function(area, mode) {
    const key = area==='out' ? 'g5Type3OutMode' : 'g5Type3InpMode';
    window.silsonState[key] = mode;
    const sevBtn  = document.getElementById(`g5-type3-${area}-severe-btn`);
    const mildBtn = document.getElementById(`g5-type3-${area}-mild-btn`);
    const sevArea = document.getElementById(`g5-type3-${area}-severe-area`);
    const mildArea= document.getElementById(`g5-type3-${area}-mild-area`);
    if(sevBtn)  sevBtn.classList.toggle('active', mode==='severe');
    if(mildBtn) mildBtn.classList.toggle('active', mode==='mild');
    if(sevArea) sevArea.style.display  = mode==='severe' ? '' : 'none';
    if(mildArea)mildArea.style.display = mode==='mild'   ? '' : 'none';
    window.renderSilsonResult();
  };

  // ====================================================
  // ── 계산 함수들 ──
  // ====================================================

  // 1~4세대, 유병자 통원 계산
  function calcOutpatient(g, grade, limitIdx) {
    const lo = g.limitOptions ? (g.limitOptions[limitIdx] || g.limitOptions[0]) : null;
    const outLimit = lo ? lo.outpatientLimit : 0;
    const covered    = gv('silson-gubun');
    const nonCovered = gv('silson-nongubun');
    const total = covered + nonCovered;

    if (g.is4gen) {
      const deductClinic = (grade==='clinic') ? 10000 : 20000;
      const cd = covered    > 0 ? Math.max(deductClinic, Math.round(covered    * 0.2)) : 0;
      const nd = nonCovered > 0 ? Math.max(30000,        Math.round(nonCovered * 0.3)) : 0;
      const pay = Math.max(0, Math.min(covered - cd, outLimit)) + Math.max(0, Math.min(nonCovered - nd, outLimit));
      return { total, deduct: cd + nd, result: pay };
    }
    if (g.id === 'sick') {
      const deductAmt = 20000;
      const selfRate  = 0.3;
      const deduct = Math.max(deductAmt, Math.round(total * selfRate));
      const pay    = Math.max(0, Math.min(total - deduct, outLimit));
      return { total, deduct, result: pay };
    }
    const deductAmt = g.deductible[grade] || 0;
    const selfPay   = Math.round(covered * (1 - g.coverGubun/100) + nonCovered * (1 - g.coverNonGubun/100));
    const fd = Math.max(deductAmt, selfPay);
    return { total, deduct: fd, result: Math.max(0, Math.min(total - fd, outLimit)) };
  }

  // 2~3세대 약제비
  function calcPrescription(g, limitIdx) {
    if (g.is4gen || g.is5gen || g.id==='sick') return null;
    const lo = g.limitOptions ? (g.limitOptions[limitIdx] || g.limitOptions[0]) : null;
    const prescLimit = lo ? lo.prescriptionLimit : 0;
    if (!prescLimit) return null;
    const covered    = gv('silson-presc-gubun');
    const nonCovered = gv('silson-presc-nongubun');
    const total      = covered + nonCovered;
    const deductAmt  = g.deductible.prescription || 0;
    const selfPay    = Math.round(covered*(1-g.coverGubun/100) + nonCovered*(1-g.coverNonGubun/100));
    const fd = Math.max(deductAmt, selfPay);
    return { total, deduct: fd, result: Math.max(0, Math.min(total - fd, prescLimit)) };
  }

  // 3~4세대 비급여 3종
  function calcType3(g, isInpatient) {
    if (!g.has3Types || g.is5gen) return null;
    const sr = g.type3SelfRate / 100;
    const d  = g.type3Deductible;
    const pfx = isInpatient ? 'silson-inp-' : 'silson-';
    const inj = gv(`${pfx}injection`), man = gv(`${pfx}manual`), mri = gv(`${pfx}mri`);
    const injD = Math.max(d.injection, Math.round(inj*sr));
    const manD = Math.max(d.manual,    Math.round(man*sr));
    const mriD = Math.max(d.mri,       Math.round(mri*sr));
    const injR = Math.max(0,inj-injD), manR = Math.max(0,man-manD), mriR = Math.max(0,mri-mriD);
    return { injDeduct:injD, manDeduct:manD, mriDeduct:mriD, injResult:injR, manResult:manR, mriResult:mriR, total:injR+manR+mriR };
  }

  // 1~4세대, 유병자 입원 계산
  function calcInpatient(g) {
    const covered    = gv('silson-inp-gubun');
    const nonCovered = gv('silson-inp-nongubun');
    const days    = Math.max(1, gv('silson-days') || 1);
    const room    = document.getElementById('silson-room')?.value;
    const roomDiff= (room==='premium') ? gv('silson-room-diff') : 0;

    if (g.id === 'sick') {
      const deduct = Math.max(100000, Math.round((covered+nonCovered)*0.3));
      const pay    = Math.max(0, Math.min(covered+nonCovered - deduct, 5e7));
      const rp     = Math.min(roomDiff*0.5, 100000) * days;
      return { total:covered+nonCovered, gubunPay:0, nonGubunPay:pay, roomPay:rp, result:Math.min(pay+rp,5e7) };
    }
    const gp = Math.round(covered    * (g.coverGubun/100));
    const np = Math.round(nonCovered * (g.coverNonGubun/100));
    const rpd = roomDiff * 0.5;
    const rp  = Math.min(g.id==='1gen' ? rpd : Math.min(rpd, 100000), 100000) * days;
    return { total:covered+nonCovered, gubunPay:gp, nonGubunPay:np, roomPay:rp, result:Math.min(gp+np+rp, g.inpatientLimit) };
  }

  // ── 5세대 통원 계산 ──
  function calc5GenOutpatient(grade) {
    const gubun   = gv('silson-g5-out-gubun');
    const severe  = gv('silson-g5-out-severe');
    const mild    = gv('silson-g5-out-mild');
    const deductG = (grade==='clinic') ? 10000 : 20000;
    const gPay    = Math.max(0, gubun   - Math.max(deductG, Math.round(gubun*0.2)));
    const sPay    = Math.max(0, severe  - Math.max(30000,   Math.round(severe*0.3)));
    const mPay    = Math.max(0, mild    - Math.max(50000,   Math.round(mild*0.5)));
    const nonPay  = Math.min(sPay + mPay, 200000); // 비급여 회당 20만 한도
    return {
      total: gubun+severe+mild,
      gubunPay: gPay,
      severePay: sPay,
      mildPay: mPay,
      nonPay,
      result: gPay + nonPay,
      gubunDeduct: Math.max(deductG, Math.round(gubun*0.2)),
      severeDeduct: Math.max(30000, Math.round(severe*0.3)),
      mildDeduct:  Math.max(50000, Math.round(mild*0.5))
    };
  }

  // ── 5세대 입원 계산 ──
  function calc5GenInpatient(grade) {
    const gubun  = gv('silson-g5-inp-gubun');
    const severe = gv('silson-g5-inp-severe');
    const mild   = gv('silson-g5-inp-mild');
    const gDeduct  = Math.min(Math.round(gubun*0.2 + severe*0.3), (grade==='general'||grade==='hospital') ? 5000000 : 2000000);
    const gPay     = Math.max(0, gubun+severe - gDeduct);
    const mDeduct  = Math.round(mild*0.5);
    const mPay     = Math.min(Math.max(0, mild - mDeduct), 3000000);
    return {
      total: gubun+severe+mild,
      gubunPay: gPay,
      mildPay: mPay,
      gDeduct, mDeduct,
      result: Math.min(gPay + mPay, 5e7)
    };
  }

  // ── 5세대 비급여 3종 ──
  function calc5GenType3(area) {
    const mode = area==='out' ? window.silsonState.g5Type3OutMode : window.silsonState.g5Type3InpMode;
    const pfx  = `silson-g5-${area}-`;
    if (mode==='severe') {
      const man = gv(`${pfx}manual`), inj = gv(`${pfx}injection`), mri = gv(`${pfx}mri`);
      const manD = Math.max(30000, Math.round(man*0.3));
      const injD = Math.max(30000, Math.round(inj*0.3));
      const mriD = Math.max(30000, Math.round(mri*0.3));
      const manR = Math.min(Math.max(0,man-manD), 3500000);
      const injR = Math.min(Math.max(0,inj-injD), 2500000);
      const mriR = Math.min(Math.max(0,mri-mriD), 3000000);
      return { mode:'severe', manDeduct:manD, injDeduct:injD, mriDeduct:mriD, manResult:manR, injResult:injR, mriResult:mriR, total:manR+injR+mriR };
    } else {
      const mriM = gv(`${pfx}mri-mild`);
      const mriD = Math.max(50000, Math.round(mriM*0.5));
      const mriR = Math.min(Math.max(0, mriM-mriD), 2000000);
      return { mode:'mild', mriMildDeduct:mriD, mriMildResult:mriR, total:mriR };
    }
  }

  // ── 화면 렌더 ──
  window.renderSilsonResult = function() {
    const g = GENERATIONS.find(x => x.id===window.silsonState.genId);
    if (!g) return;
    const { limitIdx, grade, type } = window.silsonState;
    const sv = (id, v) => { const el=document.getElementById(id); if(el) el.value=`${fmt(v)}원`; };

    if (type==='outpatient') {
      if (g.is5gen) {
        const out = calc5GenOutpatient(grade);
        const t3  = calc5GenType3('out');
        const e1 = document.getElementById('silson-g5-out-gubun-result');
        if(e1) e1.innerHTML=`<table><tr><td>급여 금액</td><td>${fmt(out.total-gv('silson-g5-out-severe')-gv('silson-g5-out-mild'))}원</td></tr><tr><td>공제액</td><td>${fmt(out.gubunDeduct)}원</td></tr><tr><td>급여 예상보험금</td><td>${fmt(out.gubunPay)}원</td></tr></table>`;
        const e2 = document.getElementById('silson-g5-out-nongubun-result');
        if(e2) e2.innerHTML=`<table><tr><td>중증 비급여 공제</td><td>${fmt(out.severeDeduct)}원</td></tr><tr><td>비중증 비급여 공제</td><td>${fmt(out.mildDeduct)}원</td></tr><tr><td>비급여 예상보험금</td><td>${fmt(out.nonPay)}원</td></tr></table>`;
        // 3종 렌더
        if (t3.mode==='severe') {
          sv('silson-g5-out-manual-deduct',    t3.manDeduct);
          sv('silson-g5-out-injection-deduct', t3.injDeduct);
          sv('silson-g5-out-mri-deduct',       t3.mriDeduct);
        } else {
          sv('silson-g5-out-mri-mild-deduct',  t3.mriMildDeduct);
        }
        const e3 = document.getElementById('silson-g5-type3-out-result');
        if(e3) {
          if(t3.mode==='severe') e3.innerHTML=`<table><tr><td>도수치료</td><td>${fmt(t3.manResult)}원</td></tr><tr><td>비급여주사제</td><td>${fmt(t3.injResult)}원</td></tr><tr><td>MRI/MRA</td><td>${fmt(t3.mriResult)}원</td></tr><tr><td>3종 합계</td><td>${fmt(t3.total)}원</td></tr></table>`;
          else e3.innerHTML=`<table><tr><td>MRI/MRA (비중증)</td><td>${fmt(t3.mriMildResult)}원</td></tr><tr><td>3종 합계</td><td>${fmt(t3.total)}원</td></tr></table>`;
        }
        const te = document.getElementById('silson-total-amount');
        if(te) te.textContent = `${fmt(out.result + t3.total)}원`;
      } else {
        const out   = calcOutpatient(g, grade, limitIdx);
        const presc = calcPrescription(g, limitIdx);
        const t3    = calcType3(g, false);
        const oe = document.getElementById('silson-outpatient-result');
        if(oe) oe.innerHTML=`<table><tr><td>병원비 합계</td><td>${fmt(out.total)}원</td></tr><tr><td>공제액</td><td>${fmt(out.deduct)}원</td></tr><tr><td>예상보험금</td><td>${fmt(out.result)}원</td></tr></table>`;
        const pe = document.getElementById('silson-prescription-result');
        if(pe&&presc) pe.innerHTML=`<table><tr><td>약제비</td><td>${fmt(presc.total)}원</td></tr><tr><td>공제액</td><td>${fmt(presc.deduct)}원</td></tr><tr><td>예상보험금</td><td>${fmt(presc.result)}원</td></tr></table>`;
        if(t3) {
          sv('silson-injection-deduct', t3.injDeduct);
          sv('silson-manual-deduct',    t3.manDeduct);
          sv('silson-mri-deduct',       t3.mriDeduct);
          const t3e = document.getElementById('silson-type3-result');
          if(t3e) t3e.innerHTML=`<table><tr><td>비급여주사제</td><td>${fmt(t3.injResult)}원</td></tr><tr><td>도수/체외충격파</td><td>${fmt(t3.manResult)}원</td></tr><tr><td>MRI/MRA</td><td>${fmt(t3.mriResult)}원</td></tr><tr><td>3종 합계</td><td>${fmt(t3.total)}원</td></tr></table>`;
        }
        const te = document.getElementById('silson-total-amount');
        if(te) te.textContent=`${fmt(out.result+(presc?.result||0)+(t3?.total||0))}원`;
      }
    } else {
      // 입원
      if (g.is5gen) {
        const inp = calc5GenInpatient(grade);
        const t3  = calc5GenType3('inp');
        const e1 = document.getElementById('silson-g5-inp-gubun-result');
        if(e1) e1.innerHTML=`<table><tr><td>급여+중증비급여</td><td>${fmt(gv('silson-g5-inp-gubun')+gv('silson-g5-inp-severe'))}원</td></tr><tr><td>공제액</td><td>${fmt(inp.gDeduct)}원</td></tr><tr><td>예상보험금</td><td>${fmt(inp.gubunPay)}원</td></tr></table>`;
        const e2 = document.getElementById('silson-g5-inp-nongubun-result');
        if(e2) e2.innerHTML=`<table><tr><td>비중증 비급여</td><td>${fmt(gv('silson-g5-inp-mild'))}원</td></tr><tr><td>공제액 (50%)</td><td>${fmt(inp.mDeduct)}원</td></tr><tr><td>예상보험금</td><td>${fmt(inp.mildPay)}원</td></tr></table>`;
        if (t3.mode==='severe') {
          sv('silson-g5-inp-manual-deduct',    t3.manDeduct);
          sv('silson-g5-inp-injection-deduct', t3.injDeduct);
          sv('silson-g5-inp-mri-deduct',       t3.mriDeduct);
        } else {
          sv('silson-g5-inp-mri-mild-deduct',  t3.mriMildDeduct);
        }
        const e3 = document.getElementById('silson-g5-type3-inp-result');
        if(e3) {
          if(t3.mode==='severe') e3.innerHTML=`<table><tr><td>도수치료</td><td>${fmt(t3.manResult)}원</td></tr><tr><td>비급여주사제</td><td>${fmt(t3.injResult)}원</td></tr><tr><td>MRI/MRA</td><td>${fmt(t3.mriResult)}원</td></tr><tr><td>3종 합계</td><td>${fmt(t3.total)}원</td></tr></table>`;
          else e3.innerHTML=`<table><tr><td>MRI/MRA (비중증)</td><td>${fmt(t3.mriMildResult)}원</td></tr><tr><td>3종 합계</td><td>${fmt(t3.total)}원</td></tr></table>`;
        }
        const te = document.getElementById('silson-total-amount');
        if(te) te.textContent=`${fmt(inp.result + t3.total)}원`;
      } else {
        const inp = calcInpatient(g);
        const t3  = calcType3(g, true);
        const ie = document.getElementById('silson-inpatient-result');
        if(ie) {
          const roomRow = (document.getElementById('silson-room')?.value==='premium') ? `<tr><td>상급병실료 지급</td><td>${fmt(inp.roomPay)}원</td></tr>` : '';
          ie.innerHTML=`<table><tr><td>급여 지급 (${g.coverGubun||0}%)</td><td>${fmt(inp.gubunPay)}원</td></tr><tr><td>비급여 지급 (${g.coverNonGubun||0}%)</td><td>${fmt(inp.nonGubunPay)}원</td></tr>${roomRow}<tr><td>예상보험금</td><td>${fmt(inp.result)}원</td></tr></table>`;
        }
        if(t3) {
          sv('silson-inp-injection-deduct', t3.injDeduct);
          sv('silson-inp-manual-deduct',    t3.manDeduct);
          sv('silson-inp-mri-deduct',       t3.mriDeduct);
          const t3e = document.getElementById('silson-inp-type3-result');
          if(t3e) t3e.innerHTML=`<table><tr><td>비급여주사제</td><td>${fmt(t3.injResult)}원</td></tr><tr><td>도수/체외충격파</td><td>${fmt(t3.manResult)}원</td></tr><tr><td>MRI/MRA</td><td>${fmt(t3.mriResult)}원</td></tr><tr><td>3종 합계</td><td>${fmt(t3.total)}원</td></tr></table>`;
        }
        const te = document.getElementById('silson-total-amount');
        if(te) te.textContent=`${fmt(inp.result+(t3?.total||0))}원`;
      }
    }
  };

  // ── 초기화 ──
  window.initSilsonPage = function() {
    window.silsonState = { genId:'4gen', type:'outpatient', grade:'clinic', limitIdx:0, g5Type3OutMode:'severe', g5Type3InpMode:'severe' };
    window._sg_renderGenGrid();
    window._sg_updateUI();
    window.renderSilsonResult();
    const rs = document.getElementById('silson-room');
    if(rs) rs.addEventListener('change', function(){
      document.getElementById('silson-room-extra').style.display = this.value==='premium' ? '' : 'none';
      window.renderSilsonResult();
    });
  };

})();


// =====================================================
// 실손 사전
// =====================================================
(function() {
  const DICT_DATA = {
    '1세대': {
      info: [
        ['구분','표준화 이전 (구실손)'],['보험기간','80세, 100세'],['갱신주기','5년, 3년'],
        ['본인부담한도','없음'],['상급병실','병실료 차액 50%'],
        ['가입금액','입원 최대 1억 / 통원 10만~50만 (상품별 상이)']
      ],
      selfpay: [
        ['입원','자기부담금 0%'],['통원','상품별 5천원 또는 1만원 공제'],
        ['약제비','통원 한도 내 포함 또는 상품별 상이'],['비급여3종','해당 없음']
      ],
      waiting: [
        ['상해입원','365일 보장'],['질병입원','365일 보장 후 180일 면책 가능'],
        ['통원','30회 보장 후 180일 면책 가능']
      ],
      exclude: [
        ['미용·성형','제외','치료 목적 제외'],['건강검진','일부 가능','이상소견 추가검사 가능'],
        ['예방접종','제외','예방 목적 제외'],['임신·출산','제외','관련 질환 제외'],
        ['한방','제한','급여 일부 가능'],['치과','제한','급여 치료 일부 가능'],
        ['정신질환','제한','대부분 제한'],['안과','제한','비급여 시력교정 제외'],
        ['해외치료','일부 가능','구실손 일부 상품 가능']
      ]
    },
    '2세대 1차': {
      info: [
        ['구분','표준화 Ⅰ'],['보험기간','100세'],['갱신주기','3년'],
        ['본인부담한도','입원 자기부담금 연 200만원'],['상급병실','병실료 차액 50% (1일 10만원 한도)'],
        ['가입금액','입원 최대 5천만원 / 통원 최대 30만원']
      ],
      selfpay: [
        ['입원','급여·비급여 90% 보장 (자기부담 10%)'],
        ['통원','의원 1만 / 병원 1.5만 / 종합병원 2만원 공제'],
        ['약제비','8천원 공제'],['비급여3종','해당 없음']
      ],
      waiting: [
        ['입원','최초 입원일부터 365일 보장 후 90일 면책'],
        ['통원','1년 내 180회 보장']
      ],
      exclude: [
        ['미용·성형','제외','치료 목적 제외'],['건강검진','일부 가능','이상소견 추가검사 가능'],
        ['예방접종','제외','예방 목적 제외'],['임신·출산','제외','관련 질환 제외'],
        ['한방','제한','급여 일부 가능'],['치과','제한','급여 치료 일부 가능'],
        ['정신질환','제한','대부분 제한'],['안과','제한','비급여 시력교정 제외'],
        ['해외치료','제외','국내 치료 중심']
      ]
    },
    '2세대 2차': {
      info: [
        ['구분','표준화 Ⅱ'],['보험기간','15년 재가입'],['갱신주기','1년'],
        ['본인부담한도','입원 자기부담금 연 200만원'],['상급병실','병실료 차액 50% (1일 10만원 한도)'],
        ['가입금액','입원 최대 5천만원 / 통원 최대 30만원']
      ],
      selfpay: [
        ['입원','표준형 20% / 선택형 10% 자기부담'],
        ['통원','의원 1만, 병원 1.5만, 종합병원 2만원 또는 20% 중 큰 금액'],
        ['약제비','8천원 또는 20% 중 큰 금액'],['비급여3종','해당 없음']
      ],
      waiting: [
        ['입원','최초 입원일부터 365일 보장 후 90일 면책'],
        ['통원','1년 내 180회 보장'],
        ['동일 질병·상해','퇴원 후 180일 이내 재입원 시 같은 사고로 볼 수 있음']
      ],
      exclude: [
        ['미용·성형','제외','치료 목적 제외'],['예방접종','제외','예방 목적 제외'],
        ['임신·출산','제외','관련 질환 제외'],['한방','제한','급여 일부 가능'],
        ['치과','제한','급여 치료 일부 가능'],['정신질환','제한','대부분 제한'],
        ['안과','제한','비급여 시력교정 제외'],['해외치료','제외','국내 치료 중심']
      ]
    },
    '2세대 3차': {
      info: [
        ['구분','표준화 Ⅲ'],['보험기간','15년 재가입'],['갱신주기','1년'],
        ['본인부담한도','입원 자기부담금 연 200만원'],['상급병실','병실료 차액 50% (1일 10만원 한도)'],
        ['가입금액','입원 최대 5천만원 / 통원 최대 30만원']
      ],
      selfpay: [
        ['입원','급여 10% / 비급여 20% 자기부담'],
        ['통원','1만·1.5만·2만원 또는 급여 10%+비급여 20% 중 큰 금액'],
        ['약제비','8천원 또는 급여 10%+비급여 20% 중 큰 금액'],['비급여3종','해당 없음']
      ],
      waiting: [
        ['입원','275일 초과 시 90일 면책 / 이하 시 잔여일 면책'],
        ['통원','1년 내 180회 보장']
      ],
      exclude: [
        ['미용·성형','제외','치료 목적 제외'],['임신·출산','제외','관련 질환 제외'],
        ['한방','제한','급여 일부 가능'],['치과','일부 가능','K09~K14 급여 일부 가능'],
        ['정신질환','일부 가능','2016년 이후 급여 일부 가능'],
        ['안과','제한','비급여 시력교정 제외'],['해외치료','제외','국내 치료 중심']
      ]
    },
    '3세대': {
      info: [
        ['구분','착한실손'],['보험기간','15년 재가입'],['갱신주기','1년'],
        ['본인부담한도','입원 자기부담금 연 200만원'],['상급병실','병실료 차액 50% (1일 10만원 한도)'],
        ['가입금액','입원 5천만 / 통원 최대 30만 / 도수 350만 / 주사 250만 / MRI 300만']
      ],
      selfpay: [
        ['입원','급여 10% / 비급여 20% 자기부담'],
        ['통원','1만·1.5만·2만원 또는 급여 10%+비급여 20% 중 큰 금액'],
        ['약제비','8천원 또는 급여 10%+비급여 20% 중 큰 금액'],
        ['비급여3종','2만원 또는 30% 중 큰 금액']
      ],
      waiting: [
        ['입원','한도 소진 시 다음 계약해당일부터 보장'],
        ['통원','1년 내 180회 보장'],
        ['비급여3종','도수 50회 / 비급여주사 50회 / MRI 연 300만원']
      ],
      exclude: [
        ['미용·성형','제외','치료 목적 제외'],['비만','제외','치료 목적 제외'],
        ['임신·출산','제외','관련 질환 제외'],['한방','제한','급여 일부 가능'],
        ['치과','일부 가능','급여 치료 일부 가능'],['정신질환','일부 가능','급여 일부 보장'],
        ['안과','제한','비급여 시력교정 제외'],['도수치료','제한','치료 효과 입증 필요'],
        ['영양주사','제한','치료 목적 확인 필요'],['해외치료','제외','국내 치료 중심']
      ]
    },
    '4세대': {
      info: [
        ['구분','보험료 차등제'],['보험기간','5년 재가입'],['갱신주기','1년'],
        ['본인부담한도','급여 입원 자기부담금 연 200만원'],['상급병실','병실료 차액 50% (1일 10만원 한도)'],
        ['가입금액','급여 5천만 / 비급여 5천만 / 통원 회당 20만 / 도수 350만 / 주사 250만 / MRI 300만']
      ],
      selfpay: [
        ['입원 급여','20% 자기부담'],['입원 비급여','30% 자기부담'],
        ['통원 급여','병·의원 1만 / 상급·종합 2만 또는 20% 중 큰 금액'],
        ['통원 비급여','3만원 또는 30% 중 큰 금액'],
        ['약제비','통원 급여에 포함'],['비급여3종','3만원 또는 30% 중 큰 금액']
      ],
      waiting: [
        ['입원','한도 소진 시 다음 계약해당일부터 보장'],
        ['통원','회당 20만원 / 비급여 통원 연 100회'],
        ['비급여3종','한도 또는 횟수 소진 시 다음 계약해당일까지']
      ],
      exclude: [
        ['미용·성형','제외','치료 목적 제외'],['비만','제외','치료 목적 제외'],
        ['임신·출산','제외','관련 질환 제외'],['한방','제한','급여 일부 가능'],
        ['치과','일부 가능','급여 치료 일부 가능'],['정신질환','일부 가능','급여 일부 보장'],
        ['안과','제한','비급여 시력교정 제외'],['비급여 백내장','제한','심사 강화'],
        ['영양주사','제한','치료 목적 확인 필요'],['해외치료','제외','국내 치료 중심']
      ]
    },
    '5세대': {
      info: [
        ['구분','중증·비중증 비급여 분리'],['적용기간','2026.05~'],
        ['보험기간','5년 재가입'],['갱신주기','1년'],
        ['본인부담한도','급여 200만 / 중증 비급여 상급·종합 연 500만'],
        ['상급병실','병실료 차액 50% (1일 10만원 한도)'],
        ['가입금액','급여 5천만 / 중증비급여 5천만 / 비중증비급여 1천만 / 중증 3종: 도수 350만·주사 250만·MRI 300만 / 비중증 MRI 200만']
      ],
      selfpay: [
        ['입원 급여','20% 자기부담'],['입원 중증 비급여','30% 자기부담'],
        ['입원 비중증 비급여','50% 자기부담'],
        ['통원 급여','병·의원 1만 / 상급·종합 2만 또는 20% 중 큰 금액'],
        ['통원 중증 비급여','3만원 또는 30% 중 큰 금액'],
        ['통원 비중증 비급여','5만원 또는 50% 중 큰 금액'],
        ['3종 중증 (도수·주사·MRI)','3만원 또는 30% 중 큰 금액'],
        ['3종 비중증 (MRI만)','5만원 또는 50% 중 큰 금액']
      ],
      waiting: [
        ['입원','한도 소진 시 다음 계약해당일부터 보장'],
        ['통원','통원 일당 20만원'],
        ['비급여3종','각 항목 한도 소진 시 다음 계약해당일까지']
      ],
      exclude: [
        ['미용·성형','제외','치료 목적 제외'],['비만','제외','치료 목적 제외'],
        ['한방','제한','급여 일부 가능'],['치과','일부 가능','급여 치료 일부 가능'],
        ['정신질환','일부 가능','급여 일부 보장'],
        ['안과','제한','비급여 시력교정 제외'],['해외치료','제외','국내 치료 중심'],
        ['근골격계 비중증','제한','비중증 비급여 50% 본인부담'],
        ['비급여 도수·주사','제한','중증·비중증 구분 적용'],
        ['비급여 백내장','제한','심사 강화']
      ]
    },
    '유병자': {
      info: [
        ['구분','간편심사 실손'],['보험기간','3년 재가입'],['갱신주기','1년'],
        ['상급병실','병실료 차액 50% (1일 10만원 한도)'],
        ['가입금액','입원 5천만원 / 통원 회당 20만원']
      ],
      selfpay: [
        ['입원','10만원 또는 30% 중 큰 금액'],
        ['통원','2만원 또는 30% 중 큰 금액'],
        ['약제비','보장 제외'],['비급여3종','보장 제외']
      ],
      waiting: [
        ['입원','365일 보장 후 90일 면책'],
        ['통원','연 180회 보장']
      ],
      exclude: [
        ['처방조제','제외','약제비 보장 제외'],['도수치료','제외','비급여 3종 제외'],
        ['비급여주사','제외','비급여 3종 제외'],['MRI/MRA','제외','비급여 3종 제외'],
        ['한방','제한','급여 일부 가능'],['치과','제한','급여 치료 일부 가능'],
        ['정신질환','제한','대부분 제한'],['안과','제한','비급여 시력교정 제외'],
        ['미용·성형','제외','치료 목적 제외'],['비만','제외','치료 목적 제외']
      ]
    }
  };

  let _dictGen = '1세대', _dictTab = 'info';

  window.openSilsonDict = function() {
    document.getElementById('silson-dict-modal').style.display = 'flex';
    window.switchDictGen('1세대');
  };
  window.closeSilsonDict = function() {
    document.getElementById('silson-dict-modal').style.display = 'none';
  };

  window.switchDictGen = function(gen) {
    _dictGen = gen;
    document.querySelectorAll('.dict-gen-btn').forEach(b => b.classList.toggle('active', b.textContent.trim()===gen));
    const lbl = document.getElementById('silson-dict-gen-label');
    const periods = { '1세대':'~2009.09', '2세대 1차':'2009.10~2012.12', '2세대 2차':'2013.01~2015.08', '2세대 3차':'2015.09~2017.03', '3세대':'2017.04~2021.06', '4세대':'2021.07~2026.04', '5세대':'2026.05~', '유병자':'유병자 실손' };
    if(lbl) lbl.textContent = periods[gen] || '';
    window.switchDictTab(_dictTab);
  };

  window.switchDictTab = function(tab) {
    _dictTab = tab;
    ['info','selfpay','waiting','exclude'].forEach(t => {
      document.getElementById(`dict-tab-${t}`)?.classList.toggle('active', t===tab);
    });
    const body = document.getElementById('silson-dict-body');
    if (!body) return;
    const data = DICT_DATA[_dictGen];
    if (!data) { body.innerHTML='<p style="color:#8B95A1; text-align:center; padding:30px;">데이터 준비중입니다.</p>'; return; }

    if (tab==='info' || tab==='selfpay' || tab==='waiting') {
      const key = tab==='info' ? 'info' : tab==='selfpay' ? 'selfpay' : 'waiting';
      body.innerHTML = (data[key]||[]).map(([k,v]) => `
        <div class="dict-item">
          <div class="dict-item-key">${k}</div>
          <div class="dict-item-val">${v}</div>
        </div>`).join('');
    } else {
      body.innerHTML = `
        <div style="overflow:hidden; border-radius:14px; border:1px solid #F2F4F6;">
          <table style="width:100%; border-collapse:collapse; font-size:13px;">
            <thead><tr style="background:#F9FAFB;">
              <th style="padding:12px 14px; text-align:left; font-weight:800; color:#4E5968;">항목</th>
              <th style="padding:12px 8px; text-align:center; font-weight:800; color:#4E5968;">구분</th>
              <th style="padding:12px 14px; text-align:left; font-weight:800; color:#4E5968;">비고</th>
            </tr></thead>
            <tbody>${(data.exclude||[]).map(([item,status,note]) => {
              const cls = status.includes('제외') ? 'badge-exclude' : status.includes('가능') ? 'badge-possible' : 'badge-limit';
              return `<tr style="border-top:1px solid #F2F4F6;">
                <td style="padding:11px 14px; color:#191F28; font-weight:700;">${item}</td>
                <td style="padding:11px 8px; text-align:center;"><span class="dict-exclude-badge ${cls}">${status}</span></td>
                <td style="padding:11px 14px; color:#8B95A1;">${note||''}</td>
              </tr>`;
            }).join('')}</tbody>
          </table>
        </div>`;
    }
  };

  // 모달 외부 클릭 시 닫기
  document.addEventListener('click', function(e) {
    const modal = document.getElementById('silson-dict-modal');
    if (modal && e.target === modal) window.closeSilsonDict();
  });
})();

// =========================================
// 공지 시스템 (Firebase Firestore 연동)
// =========================================
const NOTICE_ADMIN_EMAIL = "dlsqh814@naver.com"; // ← 관리자 이메일 변경 가능
let _noticeList = [];       // 전체 공지 목록 캐시
let _currentNoticeId = "";  // 현재 열람중인 공지 ID
let _publishState = true;   // 작성 모달 게시 여부 상태
let _tickerTimer = null;    // 슬라이더 타이머
let _tickerIdx = 0;         // 현재 슬라이더 인덱스

// Firebase 모듈 동적 import 헬퍼
async function getDB() {
    const { getFirestore } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
    const { getApp } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js");
    return getFirestore(getApp());
}

// 날짜 포맷 헬퍼
function fmtDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    return `${d.getFullYear()}. ${String(d.getMonth()+1).padStart(2,'0')}. ${String(d.getDate()).padStart(2,'0')}.`;
}

// ---- 공지 바 슬라이더 시작 (한 번에 공지 하나, 슬라이드 전환) ----
function startTicker(publishedList) {
    if (_tickerTimer) { clearTimeout(_tickerTimer); _tickerTimer = null; }
    const el = document.getElementById('notice-bar-text');
    if (!el) return;
    if (!publishedList || publishedList.length === 0) { el.className = ''; el.textContent = '등록된 공지가 없습니다.'; return; }
    let idx = 0;
    let phase = 'hold';
    const line = el.closest ? el.closest('.gd-notice-line') : null;
    if (line && !line.dataset.gdSlideHover) {
        line.dataset.gdSlideHover = '1';
        line.addEventListener('mouseenter', () => { window.__gdNoticePaused = true; });
        line.addEventListener('mouseleave', () => { window.__gdNoticePaused = false; });
    }
    function schedule(ms) { clearTimeout(_tickerTimer); _tickerTimer = setTimeout(step, ms); }
    function show() {
        const cur = document.getElementById('notice-bar-text');
        if (!cur) return;
        cur.textContent = publishedList[idx].title || '';
        cur.classList.remove('gd-slide-out', 'gd-marquee-run');
        void cur.offsetWidth;
        cur.classList.add('gd-slide-in');
        phase = 'hold';
        schedule(4200);
    }
    function out() {
        const cur = document.getElementById('notice-bar-text');
        if (!cur) return;
        if (publishedList.length < 2) { schedule(4200); return; }
        cur.classList.remove('gd-slide-in');
        void cur.offsetWidth;
        cur.classList.add('gd-slide-out');
        phase = 'out';
        schedule(500);
    }
    function step() {
        if (window.__gdNoticePaused) { schedule(400); return; }
        if (phase === 'hold') out();
        else { idx = (idx + 1) % publishedList.length; show(); }
    }
    show();
}

// ---- 초기 공지 로드 (실패 시 재시도) ----
let _noticeLoading = false;
async function loadNotices(retry) {
    if (_noticeLoading) return;
    _noticeLoading = true;
    try {
        const { collection, getDocs, orderBy, query } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const db = await getDB();
        const q = query(collection(db, "notices"), orderBy("createdAt", "desc"));
        const snap = await getDocs(q);
        _noticeList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        const published = _noticeList.filter(n => n.published);
        startTicker(published);
        // 관리자 버튼 노출
        if (window.__currentUserEmail === NOTICE_ADMIN_EMAIL) {
            const adminBtn = document.getElementById('notice-admin-write-btn');
            if (adminBtn) adminBtn.style.display = 'block';
        }
    } catch(e) {
        _noticeLoading = false;
        if ((retry || 0) < 4) { setTimeout(() => loadNotices((retry || 0) + 1), 1500); return; }
        const el = document.getElementById('notice-bar-text');
        if (el && el.textContent.trim() === '로딩중...') el.textContent = '공지를 불러오지 못했어요.';
        return;
    }
    _noticeLoading = false;
}
loadNotices(0);

// 메인 공지 바가 나중에 로드될 때 티커 다시 시작 (목록이 비어 있으면 재조회)
window.refreshNoticeTicker = function() {
    if (_noticeList.length) startTicker(_noticeList.filter(n => n.published));
    else loadNotices(0);
};

// ---- 공지 목록 모달 열기 ----
window.openNoticeListModal = async function() {
    const modal = document.getElementById('notice-list-modal');
    const body  = document.getElementById('notice-list-body');
    const adminBtn = document.getElementById('notice-admin-write-btn');
    modal.style.display = 'flex';

    const isAdmin = window.__currentUserEmail === NOTICE_ADMIN_EMAIL;
    if (adminBtn) adminBtn.style.display = isAdmin ? 'block' : 'none';

    body.innerHTML = '<div style="text-align:center;padding:40px;color:#B0B8C1;font-size:14px;">불러오는 중...</div>';

    try {
        const { collection, getDocs, orderBy, query } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const db = await getDB();
        const q = query(collection(db, "notices"), orderBy("createdAt", "desc"));
        const snap = await getDocs(q);
        _noticeList = snap.docs.map(d => ({ id: d.id, ...d.data() }));

        if (_noticeList.length === 0) {
            body.innerHTML = '<div style="text-align:center;padding:40px;color:#B0B8C1;font-size:14px;">등록된 공지가 없습니다.</div>';
            return;
        }
        body.innerHTML = _noticeList.map(n => `
            <div class="notice-list-item" onclick="window.openNoticeDetail('${n.id}')">
                <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px;">
                    <span style="background:#EAF2FE; color:#2563EB; font-size:10px; font-weight:800; padding:3px 8px; border-radius:6px;">공지</span>
                    ${n.published ? '<span style="background:#F0FDF4; color:#16A34A; font-size:10px; font-weight:800; padding:3px 8px; border-radius:6px;"><i class="bi bi-megaphone-fill"></i> 슬라이드</span>' : ''}
                    ${n.popup ? '<span style="background:#FFF4E5; color:#D97706; font-size:10px; font-weight:800; padding:3px 8px; border-radius:6px;">로그인 팝업 중</span>' : ''}
                    <span style="font-size:11px; color:#B0B8C1; margin-left:auto;">${fmtDate(n.createdAt)}</span>
                </div>
                <div style="font-size:15px; font-weight:700; color:#191F28;">${n.title}</div>
                ${isAdmin ? `<div style="margin-top:9px;"><button type="button" onclick="event.stopPropagation(); window.toggleNoticePopup('${n.id}')" style="font-size:12px; font-weight:700; font-family:inherit; cursor:pointer; padding:6px 11px; border-radius:8px; ${n.popup ? 'color:#F04452; border:1px solid #FBD5D8; background:#FFF5F5;' : 'color:#2563EB; border:1px solid #BFDBFE; background:#EAF2FE;'}">${n.popup ? '팝업 해제' : '로그인 팝업으로 설정'}</button></div>` : ''}
            </div>
        `).join('');
    } catch(e) {
        body.innerHTML = '<div style="text-align:center;padding:40px;color:#EF4444;font-size:14px;">불러오기 실패</div>';
    }
};

// ---- 공지 상세 열기 ----
window.openNoticeDetail = function(id) {
    const n = _noticeList.find(x => x.id === id);
    if (!n) return;
    _currentNoticeId = id;

    document.getElementById('notice-detail-title').textContent = n.title;
    document.getElementById('notice-detail-content').textContent = n.content; var _im=document.getElementById('notice-detail-images'); if(_im){ var _imgs=n.images||[]; window.__noticeDetailSlide=0; if(_imgs.length){ var _render=function(){ _im.innerHTML='<div style="position:relative;margin:14px 0;"><img src="'+_imgs[window.__noticeDetailSlide]+'" style="width:100%;max-height:62vh;object-fit:contain;border-radius:12px;background:#F8FAFC;">'+(_imgs.length>1?'<button type="button" onclick="window.__noticeDetailSlide=(window.__noticeDetailSlide-1+'+_imgs.length+')%'+_imgs.length+';window.__renderNoticeDetailSlide()" style="position:absolute;left:10px;top:50%;transform:translateY(-50%);width:44px;height:44px;border:none;border-radius:50%;background:rgba(15,23,42,.65);color:white;font-size:22px;cursor:pointer;">‹</button><button type="button" onclick="window.__noticeDetailSlide=(window.__noticeDetailSlide+1)%'+_imgs.length+';window.__renderNoticeDetailSlide()" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);width:44px;height:44px;border:none;border-radius:50%;background:rgba(15,23,42,.65);color:white;font-size:22px;cursor:pointer;">›</button><div style="text-align:center;font-size:13px;color:#64748B;margin-top:8px;">'+(window.__noticeDetailSlide+1)+' / '+_imgs.length+'</div>':'')+'</div>'; }; window.__renderNoticeDetailSlide=_render; _render(); } else _im.innerHTML=''; }
    document.getElementById('notice-detail-date').textContent = fmtDate(n.createdAt);

    const adminBtns = document.getElementById('notice-detail-admin-btns');
    const isAdmin = window.__currentUserEmail === NOTICE_ADMIN_EMAIL;
    if (adminBtns) adminBtns.style.display = isAdmin ? 'flex' : 'none';

    document.getElementById('notice-detail-modal').style.display = 'flex';
};

// ---- 공지 작성 모달 열기 ----
window.openNoticeWriter = function() {
    _currentNoticeId = '';
    document.getElementById('notice-edit-id').value = '';
    document.getElementById('notice-edit-title').value = '';
    document.getElementById('notice-edit-content').value = '';
    document.getElementById('notice-save-msg').style.display = 'none';
    document.getElementById('editor-modal-title').textContent = '공지 작성';
    window.setPublish(true);
    document.getElementById('notice-editor-modal').style.display = 'flex';
};

// ---- 공지 편집 모달 열기 ----
window.openNoticeEditor = function() {
    const n = _noticeList.find(x => x.id === _currentNoticeId);
    if (!n) return;
    document.getElementById('notice-detail-modal').style.display = 'none';
    document.getElementById('notice-edit-id').value = n.id;
    document.getElementById('notice-edit-title').value = n.title;
    document.getElementById('notice-edit-content').value = n.content;
    document.getElementById('notice-save-msg').style.display = 'none';
    document.getElementById('editor-modal-title').textContent = '공지 수정';
    window.setPublish(n.published !== false);
    document.getElementById('notice-editor-modal').style.display = 'flex';
};

// ---- 게시 여부 버튼 토글 ----
window.setPublish = function(val) {
    _publishState = val;
    const yes = document.getElementById('publish-btn-yes');
    const no  = document.getElementById('publish-btn-no');
    if (val) {
        yes.style.borderColor='#2563EB'; yes.style.background='#EAF2FE'; yes.style.color='#2563EB';
        no.style.borderColor='#E5E8EB';  no.style.background='white';    no.style.color='#8B95A1';
    } else {
        no.style.borderColor='#2563EB';  no.style.background='#EAF2FE';  no.style.color='#2563EB';
        yes.style.borderColor='#E5E8EB'; yes.style.background='white';   yes.style.color='#8B95A1';
    }
};

// ---- 공지 저장 (신규/수정) ----
window.saveNotice = async function() {
    const title   = document.getElementById('notice-edit-title').value.trim();
    const content = document.getElementById('notice-edit-content').value.trim();
    const editId  = document.getElementById('notice-edit-id').value;
    const msgEl   = document.getElementById('notice-save-msg');
    if (!title || !content) {
        msgEl.style.color = '#EF4444';
        msgEl.textContent = '제목과 내용을 모두 입력해주세요.';
        msgEl.style.display = 'block';
        return;
    }
    try {
        const { collection, doc, setDoc, addDoc } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const db = await getDB();
        let images = editId ? (_noticeList.find(x=>x.id===editId)?.images || []) : [];
        const fileEl = document.getElementById('notice-edit-images');
        if (fileEl && fileEl.files && fileEl.files.length) {
            images = [];
            for (const f of fileEl.files) {
                const url = await new Promise(res => { const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); const sc = Math.min(1, 1200 / img.width); c.width = img.width * sc; c.height = img.height * sc; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.82)); }; img.src = r.result; }; r.readAsDataURL(f); });
                images.push(url);
            }
        }
        const data = { title, content, images, published: _publishState, createdAt: editId ? (_noticeList.find(x=>x.id===editId)?.createdAt || new Date().toISOString()) : new Date().toISOString(), updatedAt: new Date().toISOString() };

        if (editId) {
            await setDoc(doc(db, "notices", editId), data);
        } else {
            await addDoc(collection(db, "notices"), data);
        }

        msgEl.style.color = '#16A34A';
        msgEl.textContent = '✅ 저장되었습니다!';
        msgEl.style.display = 'block';

        // 슬라이더 갱신
        const { getDocs, query, orderBy } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const q = query(collection(db, "notices"), orderBy("createdAt", "desc"));
        const snap = await getDocs(q);
        _noticeList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        startTicker(_noticeList.filter(n => n.published));

        setTimeout(() => {
            document.getElementById('notice-editor-modal').style.display = 'none';
            window.openNoticeListModal();
        }, 1200);
    } catch(e) {
        msgEl.style.color = '#EF4444';
        msgEl.textContent = '저장 실패: ' + e.message;
        msgEl.style.display = 'block';
    }
};

// ---- 로그인 팝업 공지 설정/해제 (관리자 전용) ----
window.toggleNoticePopup = async function(id) {
    if (window.__currentUserEmail !== NOTICE_ADMIN_EMAIL) {
        alert('관리자만 설정할 수 있습니다.');
        return;
    }
    const target = _noticeList.find(n => n.id === id);
    if (!target) return;
    try {
        const { doc, updateDoc } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const db = await getDB();
        if (target.popup) {
            await updateDoc(doc(db, "notices", id), { popup: false });
            target.popup = false;
        } else {
            // 기존 팝업 공지 해제 후 새로 설정 (하나만 유지)
            for (const n of _noticeList) {
                if (n.popup && n.id !== id) {
                    await updateDoc(doc(db, "notices", n.id), { popup: false });
                    n.popup = false;
                }
            }
            await updateDoc(doc(db, "notices", id), { popup: true });
            target.popup = true;
        }
        window.openNoticeListModal();
    } catch (e) {
        alert('팝업 설정 실패: ' + e.message);
    }
};

// ---- 공지 삭제 ----
window.deleteCurrentNotice = async function() {
    if (!_currentNoticeId) return;
    if (!confirm('이 공지를 삭제하시겠습니까?')) return;
    try {
        const { doc, deleteDoc } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const db = await getDB();
        await deleteDoc(doc(db, "notices", _currentNoticeId));
        document.getElementById('notice-detail-modal').style.display = 'none';
        _noticeList = _noticeList.filter(n => n.id !== _currentNoticeId);
        startTicker(_noticeList.filter(n => n.published));
        window.openNoticeListModal();
    } catch(e) {
        alert('삭제 실패: ' + e.message);
    }
};

// ==========================================
// [신규 추가] 관리자 — 오늘 접속자 목록 조회
// ==========================================
const ACCESS_LOG_ADMIN_EMAIL = "dlsqh814@naver.com"; // 관리자 이메일

window.openTodayAccessModal = async function() {
    const modal = document.getElementById('today-access-modal');
    const body  = document.getElementById('today-access-body');
    if (!modal || !body) return;
    modal.style.display = 'flex';
    body.innerHTML = '<div style="text-align:center;padding:30px;color:#94A3B8;font-size:13px;">불러오는 중...</div>';

    const now = new Date();
    const today = now.getFullYear() + '-'
        + String(now.getMonth() + 1).padStart(2, '0') + '-'
        + String(now.getDate()).padStart(2, '0');
    document.getElementById('today-access-date').textContent = today;

    try {
        const { collection, getDocs, orderBy, query } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const colRef = collection(db, "daily_access_logs", today, "users");
        const q = query(colRef, orderBy("lastAccessAt", "desc"));
        const snap = await getDocs(q);

        if (snap.empty) {
            body.innerHTML = '<div style="text-align:center;padding:30px;color:#94A3B8;font-size:13px;">오늘 접속한 사용자가 없습니다.</div>';
            return;
        }

        // ✅ users_portal에서 실시간으로 이름을 보강해서 가져오기
        const enriched = await Promise.all(snap.docs.map(async (d) => {
            const data = d.data();
            let displayName = data.name;
            if (!displayName) {
                try {
                    const userSnap = await getDoc(doc(db, "users_portal", data.email));
                    if (userSnap.exists()) {
                        displayName = userSnap.data().displayName || data.email.split('@')[0];
                    } else {
                        displayName = data.email.split('@')[0];
                    }
                } catch(e) {
                    displayName = data.email.split('@')[0];
                }
            }
            return { ...data, displayName };
        }));

        body.innerHTML = enriched.map(data => {
            const t = data.lastAccessAt ? new Date(data.lastAccessAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : '-';
            return `
                <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 14px; background:#F8FAFC; border:1px solid #F1F5F9; border-radius:10px; margin-bottom:8px;">
                    <div style="display:flex; flex-direction:column;">
                        <span style="font-size:13.5px; font-weight:700; color:#191F28;">${data.displayName}</span>
                        <span style="font-size:11px; color:#94A3B8;">${data.email}</span>
                    </div>
                    <span style="font-size:12px; color:#94A3B8;">${t}</span>
                </div>`;
        }).join('') + `<div style="text-align:center; margin-top:10px; font-size:12px; color:#94A3B8;">총 ${enriched.length}명 접속</div>`;
    } catch (e) {
        body.innerHTML = `<div style="text-align:center;padding:30px;color:#EF4444;font-size:13px;">조회 실패: ${e.message}</div>`;
    }
};

window.closeTodayAccessModal = function() {
    document.getElementById('today-access-modal').style.display = 'none';
};

// ==========================================
// 이직 컨설팅 — 회사 홍보 게시판 (관리자 승인제)
// ==========================================
let _recruitPosts = [];
let _recruitPhotoData = '';

function recruitEsc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function recruitIsAdmin() {
    return window.__currentUserEmail === NOTICE_ADMIN_EMAIL;
}

window.loadRecruitPosts = async function() {
    const listEl = document.getElementById('recruit-list');
    const adminBox = document.getElementById('recruit-admin-box');
    if (!listEl) return;
    try {
        const { collection, getDocs, orderBy, query } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const db = await getDB();
        const snap = await getDocs(query(collection(db, "recruit_posts"), orderBy("createdAt", "desc")));
        _recruitPosts = snap.docs.map(d => ({ id: d.id, ...d.data() }));

        const myEmail = window.__currentUserEmail || '';
        const visible = _recruitPosts.filter(p => p.status === 'approved' || p.authorEmail === myEmail);

        listEl.innerHTML = visible.length ? visible.map(p => `
            <div class="recruit-card" onclick="window.openRecruitDetail('${p.id}')">
                ${p.photo ? `<img class="recruit-card-img" src="${p.photo}" alt="">` : '<div class="recruit-card-noimg"><i class="bi bi-building"></i></div>'}
                <div class="recruit-card-body">
                    <div class="recruit-card-company">${recruitEsc(p.company)}</div>
                    <div class="recruit-card-desc">${recruitEsc(p.desc)}</div>
                    <div class="recruit-card-meta">
                        <span>${recruitEsc(p.authorName || '')} · ${fmtDate(p.createdAt)}</span>
                        ${p.status !== 'approved' ? '<span class="recruit-badge-pending">승인 대기</span>' : ''}
                    </div>
                </div>
            </div>`).join('')
            : '<div class="recruit-empty">아직 게시된 회사 소개가 없습니다.<br>첫 번째로 우리 회사를 홍보해보세요.</div>';

        // 관리자 승인 대기 목록
        if (adminBox) {
            const pending = _recruitPosts.filter(p => p.status === 'pending');
            if (recruitIsAdmin() && pending.length) {
                adminBox.style.display = 'block';
                adminBox.className = 'recruit-admin-box';
                adminBox.innerHTML = `<div class="recruit-admin-title">관리자 승인 대기 ${pending.length}건</div>` +
                    pending.map(p => `
                    <div class="recruit-admin-item">
                        ${p.photo ? `<img class="recruit-admin-thumb" src="${p.photo}" alt="">` : '<span class="recruit-admin-thumb"><i class="bi bi-building"></i></span>'}
                        <span style="flex:1; min-width:160px;">
                            <b style="color:#191F28; font-size:14px;">${recruitEsc(p.company)}</b><br>
                            <span style="font-size:12px; color:#8B95A1;">${recruitEsc(p.authorName || '')} (${recruitEsc(p.authorEmail || '')}) · ${fmtDate(p.createdAt)}<br>${recruitEsc((p.desc || '').slice(0, 60))}…<br>연락처: ${recruitEsc(p.contact || '')}</span>
                        </span>
                        <button class="recruit-btn-approve" onclick="window.approveRecruitPost('${p.id}')">승인</button>
                        <button class="recruit-btn-reject" onclick="window.rejectRecruitPost('${p.id}')">반려</button>
                    </div>`).join('');
            } else {
                adminBox.style.display = 'none';
                adminBox.innerHTML = '';
            }
        }
    } catch (e) {
        console.error('이직 컨설팅 목록 로드 실패:', e);
        listEl.innerHTML = '<div class="recruit-empty">불러오기에 실패했습니다.<br><span style="font-size:12px;">' + recruitEsc(e.message || e) + '</span></div>';
    }
};

window.openRecruitDetail = function(id) {
    const p = _recruitPosts.find(x => x.id === id);
    if (!p) return;
    const img = document.getElementById('recruit-detail-img');
    if (p.photo) { img.src = p.photo; img.style.display = 'block'; }
    else img.style.display = 'none';
    document.getElementById('recruit-detail-company').textContent = p.company || '';
    document.getElementById('recruit-detail-meta').textContent =
        (p.authorName || '') + ' · ' + fmtDate(p.createdAt) + (p.status !== 'approved' ? ' · 승인 대기 중' : '');
    document.getElementById('recruit-detail-desc').textContent = p.desc || '';
    const contactBtn = document.getElementById('recruit-detail-contact');
    const contact = (p.contact || '').trim();
    if (/^https?:\/\//i.test(contact)) {
        contactBtn.href = contact;
        contactBtn.textContent = '카카오톡으로 문의하기';
        contactBtn.style.background = '#FEE500';
        contactBtn.style.color = '#181600';
    } else {
        contactBtn.href = 'tel:' + contact.replace(/[^0-9+]/g, '');
        contactBtn.textContent = contact;
        contactBtn.style.background = '#2563EB';
        contactBtn.style.color = 'white';
    }
    document.getElementById('recruit-detail-modal').style.display = 'flex';
};

window.openRecruitWriter = function() {
    _recruitPhotoData = '';
    ['recruit-company', 'recruit-desc', 'recruit-contact'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    const preview = document.getElementById('recruit-photo-preview');
    const hint = document.getElementById('recruit-photo-hint');
    if (preview) preview.style.display = 'none';
    if (hint) hint.style.display = 'inline';
    const msg = document.getElementById('recruit-save-msg');
    if (msg) msg.style.display = 'none';
    document.getElementById('recruit-writer-modal').style.display = 'flex';
};

window.closeRecruitWriter = function() {
    document.getElementById('recruit-writer-modal').style.display = 'none';
};

// 사진 압축 (최대 900px, JPEG) 후 dataURL 저장
window.onRecruitPhoto = function(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
        const img = new Image();
        img.onload = () => {
            const max = 900;
            const scale = Math.min(1, max / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            _recruitPhotoData = canvas.toDataURL('image/jpeg', 0.82);
            const preview = document.getElementById('recruit-photo-preview');
            const hint = document.getElementById('recruit-photo-hint');
            preview.src = _recruitPhotoData;
            preview.style.display = 'block';
            if (hint) hint.style.display = 'none';
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
    input.value = '';
};

window.submitRecruitPost = async function() {
    const company = document.getElementById('recruit-company').value.trim();
    const desc = document.getElementById('recruit-desc').value.trim();
    const contact = document.getElementById('recruit-contact').value.trim();
    const msg = document.getElementById('recruit-save-msg');
    const btn = document.getElementById('recruit-submit-btn');
    const fail = text => {
        msg.textContent = text;
        msg.style.color = '#EF4444';
        msg.style.display = 'block';
    };
    if (!company) return fail('회사명을 입력해주세요.');
    if (!desc) return fail('회사 설명을 입력해주세요.');
    if (!contact) return fail('연락처를 입력해주세요.');

    btn.disabled = true;
    btn.textContent = '등록 중...';
    try {
        const { collection, addDoc, serverTimestamp } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const db = await getDB();
        await addDoc(collection(db, "recruit_posts"), {
            company, desc, contact,
            photo: _recruitPhotoData || '',
            authorEmail: window.__currentUserEmail || '',
            authorName: window.currentUserDisplayName || '',
            status: recruitIsAdmin() ? 'approved' : 'pending',
            createdAt: serverTimestamp()
        });
        window.closeRecruitWriter();
        alert(recruitIsAdmin() ? '게시되었습니다.' : '등록 신청이 완료되었습니다. 관리자 승인 후 게시됩니다.');
        window.loadRecruitPosts();
    } catch (e) {
        fail('등록 실패: ' + e.message);
    } finally {
        btn.disabled = false;
        btn.textContent = '등록 신청하기';
    }
};

window.approveRecruitPost = async function(id) {
    if (!recruitIsAdmin()) return;
    try {
        const { doc, updateDoc } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const db = await getDB();
        await updateDoc(doc(db, "recruit_posts", id), { status: 'approved' });
        window.loadRecruitPosts();
    } catch (e) {
        alert('승인 실패: ' + e.message);
    }
};

window.rejectRecruitPost = async function(id) {
    if (!recruitIsAdmin()) return;
    if (!confirm('이 글을 반려(삭제)하시겠습니까?')) return;
    try {
        const { doc, deleteDoc } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const db = await getDB();
        await deleteDoc(doc(db, "recruit_posts", id));
        window.loadRecruitPosts();
    } catch (e) {
        alert('반려 실패: ' + e.message);
    }
};

// ==========================================
// 고객센터 — 보험사 번호 안내
// ==========================================
const CUSTOMER_CENTERS = [
    ['DB손해보험', '손해보험', 'db.png', '1588-0100', '1566-0757', '02-2262-1241', '0505-181-4862', '(54966) 전북 전주시 완산구 서원로 99, 전주우체국 사서함 15호 DB손해보험 사고접수팀'],
    ['삼성화재', '손해보험', 'samsung.png', '1588-5114', '1566-0553', '1899-5005', '0505-162-0872', '(07275) 서울시 영등포구 영등포로5길 19 동아프라임밸리 504호 삼성화재 장기보험접수팀'],
    ['한화손해보험', '손해보험', 'hanwha.png', '1566-8000', '1670-1882', '02-316-0111', '0502-779-1004', '(07299) 서울시 영등포구 경인로 775 에이스하이테크시티 1동 610호 한화손보 보험금 우편접수센터'],
    ['현대해상', '손해보험', 'hyundai.png', '1588-5656', '1577-3223', '02-2628-4567', '0507-774-6060', '(07298) 서울특별시 영등포구 문래로 28길 25 세미콜론문래 S타워 8층, 현대해상 장기보험 사고접수 담당'],
    ['메리츠화재', '손해보험', 'meritz.png', '1566-7711', '1577-7711', '02-3786-2777', '0505-021-3400', '(14623) 경기도 부천시 원미구 송내대로 80 메리츠화재빌딩 6층 사고접수팀'],
    ['롯데손해보험', '손해보험', 'lotte.png', '1588-3344', '1600-5182', '1599-8260', '0507-333-9999', '(04315) 서울시 용산구 원효로90길 11 용산더프라임빌딩 업무동 20층 롯데손해보험 장기사고접수파트'],
    ['KB손해보험', '손해보험', 'kb.png', '1544-0114', '1544-0019', '1544-8119', '0505-136-6500', '(04027) 서울시 마포구 양화로 19 (합정동) KB손해보험 합정빌딩 19층 인보험사고접수센터'],
    ['MG손해보험', '손해보험', 'mg.png', '1588-5959', '1577-3777', '02-3788-2261', '0505-088-1646', '(07294) 서울특별시 영등포구 문래북로 56 하스오토메이션코리아빌딩 6층 예별손해보험㈜ 장기보험금접수센터'],
    ['NH농협손해보험', '손해보험', 'nh.png', '1644-9000', '1644-9600', '1644-0090', '0505-060-7000', '(03736) 서울특별시 서대문구 경기대로58 경기빌딩 503호 농협손해보험 사고접수팀'],
    ['하나손해보험', '손해보험', 'hana.png', '1566-3000', '02-6299-6821', '02-6670-8110', '0504-3764-0765', '(03137) 서울 종로구 창경궁로 117(하나손해보험빌딩, 인의동) 6층 장기일반 보상접수센터'],
    ['흥국화재', '손해보험', 'heungkuk.png', '1688-1688', '1688-6997', '031-786-8088', '0504-800-0700', '(07254) 서울특별시 영등포구 버드나루로2길 7(영등포동2가) 흥국생명빌딩 9층 접수담당자'],
    ['AIG손해보험', '손해보험', 'aig.png', '1544-2792', '1544-2792', '02-2260-6855', '02-2011-4607', '(07326) 서울시 영등포구 국제금융로 10 국제금융센터 Two IFC 26층 AIG손해보험 보상본부'],
    ['라이나손해보험', '손해보험', 'lina.png', '1566-5800', '1566-5800', '02-6922-5100', '02-6742-3992', '(03187) 서울시 종로구 종로 6 광화문우체국 사서함 386(서린동) 라이나손해보험 보험금 청구 서류접수센터'],
    ['THE K 손해보험', '손해보험', '', '1577-3993', '1660-4590', '1660-4290', '0505-152-0698', '(03137) 서울 종로구 창경궁로 117(하나손해보험빌딩, 인의동) 6층 장기일반 보상상담접수센터'],
    ['캐롯손해보험', '손해보험', '', '1566-0300', '1566-0300', '', '0303-3136-0300', '(07299) 서울시 영등포구 경인로 775 에이스하이테크시티 1동 610호 한화손보 우편 접수 센터'],
    ['AXA손해보험', '손해보험', '', '1588-5114', '', '', '', '(41914) 대구 중구 국채보상로 645(동인동2가, 드림상호저축은행) 5층 AXA손해보험(주) A&H사고접수실'],
    ['카카오페이손해보험', '손해보험', '', '1544-0022', '1544-0022', '', '', '카카오톡 채널로 청구'],
    ['신한EZ손해보험', '손해보험', '', '1544-2580', '1544-2580', '', '02-6712-3121', '(04522) 서울시 중구 남대문로 113 DB다동빌딩 4층 신한EZ손해보험 손해사정팀'],
    ['교보생명', '생명보험', 'kyobo.png', '1588-1001', '1588-1636', '02-721-3130', '', '(07291) 서울시 영등포구 영등포로 96 교보생명빌딩 6층 교보생명 사고보험금 우편청구 담당자 앞'],
    ['신한라이프', '생명보험', 'shinhanlife.png', '1588-5580', '1522-2285', '02-3455-4119', '', '(04535) 서울특별시 중구 소공로 70 서울중앙우체국 사서함 160호 신한라이프 보험금접수 담당자 앞'],
    ['메트라이프', '생명보험', 'metlife.png', '1588-9600', '1588-9609', '1899-0751', '', '(03164) 서울특별시 종로구 종로11길 18 G1 Seoul A동 12층 클레임서비스팀'],
    ['삼성생명', '생명보험', 'samsunglife.png', '1588-3114', '1588-3115', '02-311-4500', '', '(48931) 부산광역시 중구 부산우체국 사서함 189호 삼성생명 사고 보험금 접수 담당'],
    ['KDB생명', '생명보험', 'kdblife.png', '1588-4040', '1588-4040', '02-2669-6500', '02-6303-2771', '(07261) 서울특별시 영등포구 양산로 91, 리드원지식산업센터 210호 파란손해사정 KDB생명 우편청구 담당자 앞'],
    ['KB라이프', '생명보험', 'kblife.png', '1588-3374', '1566-2730', '1899-3899', '02-390-4629', '(04535) 서울시 중구 소공로 70 포스트타워 2층 KB라이프생명 보험금접수 담당자 앞'],
    ['흥국생명', '생명보험', 'heungkuklife.png', '1588-2288', '1877-7006', '031-786-8088', '', '(07254) 서울특별시 영등포구 버드나루로 2길 7 (영등포동2가) 2층 흥국생명 사고접수센터'],
    ['DB생명', '생명보험', 'dblife.png', '1588-3131', '02-6470-7663', '02-2119-5151', '0505-129-3134', '(04799) 서울시 성동구 아차산로 17길 48 SK V1 401호, DB생명 보험금 접수 담당자'],
    ['동양생명', '생명보험', 'tongyang.png', '1577-1004', '080-899-1004', '02-728-9900', '', '(28510) 충청북도 청주시 상당구 상당로 126 수협은행 덕일빌딩 2층 동양생명 접수처'],
    ['ABL생명', '생명보험', 'abl.png', '1588-6500', '1566-1002', '02-3787-8583', '02-3299-5544', '(03116) 서울특별시 종로구 종로 400, 8층(숭인동, ABL타워) ABL생명 사고보험금 담당자'],
    ['IBK연금보험', '생명보험', '', '1577-4117', '02-2270-1661', '02-2270-1692', '02-2270-1577', '(04511) 서울특별시 중구 칠패로 37 IBK연금보험 18층 고객센터'],
    ['라이나생명', '생명보험', 'linalife.png', '1588-0058', '1588-2442', '02-3781-2006', '02-6944-1200', '(03156) 서울특별시 종로구 삼봉로 48 라이나타워 18층 ㈜라이나생명 보험금심사담당자 앞'],
    ['한화생명', '생명보험', 'hanwhalife.png', '1588-6363', '1800-6633', '1522-6379', '', '(04513) 서울시 중구 세종대로 39, 서울상공회의소 6층 한화생명 사고보험금 우편청구 심사담당자 앞'],
    ['하나생명', '생명보험', 'hanalife.png', '1577-1112', '1577-1112', '02-3709-8602', '', '(07261) 서울특별시 영등포구 양산로 91 리드원센터 201호, 하나생명 보험금 접수 담당'],
    ['미래에셋생명', '생명보험', 'miraeasset.png', '1588-0220', '1588-0220', '02-3271-5108', '', '(07207) 서울시 영등포구 양평로 149(양평동5가, 선유도 우림라이온스밸리 A동) 1107호 프라임손해사정 미래에셋생명팀'],
    ['NH농협생명', '생명보험', 'nhlife.png', '1544-4000', '1544-4422', '02-3786-8800', '02-6971-6040', '(04156) 서울특별시 마포구 마포대로 89 서울마포우체국 사서함 13호 NH농협생명 지급심사 정보입력팀(미래)'],
    ['AIA생명', '생명보험', 'aia.png', '1588-9898', '1588-2513', '1588-2937', '02-2021-4540', '(04511) 서울특별시 중구 통일로2길 16(순화동 216) AIA타워 25층 AIA생명 보험금팀'],
    ['처브라이프', '생명보험', 'chubb.png', '1599-4600', '1599-4600', '1599-4646', '02-3480-7801', '(06162) 서울특별시 강남구 테헤란로 401, 11층 (삼성동, 남경센타) 처브라이프생명 보험금지급팀'],
    ['BNP파리바 카디프생명', '생명보험', 'cardif.png', '1688-1118', '1688-1118', '1577-3435', '', '(07258) 서울특별시 영등포구 국회대로 612 7층, 11층 BNP파리바 카디프생명 보험금 담당자 앞'],
    ['푸본현대생명', '생명보험', 'fubon.png', '1577-3311', '', '080-860-1212', '0505-106-0311', '(07327) 서울특별시 영등포구 여의나루로 57 푸본현대생명 보험금팀'],
    ['iM라이프', '생명보험', 'imlife.png', '1588-4770', '1588-4770', '02-2087-9594', '0505-083-5420', '(07261) 서울특별시 영등포구 양산로 91 리드원지식산업센터 3층 310호 iM라이프생명보험 보험금 접수센터'],
    ['우체국보험', '공제·기타', '', '1599-0100', '', '', '', '거주 지역 관할 지급센터로 발송'],
    ['MG새마을금고', '공제·기타', '', '1599-9010', '', '', '02-3016-7674', '해당 계약 관리금고로 발송'],
    ['신협', '공제·기타', '', '1544-3030', '', '', '', '(35209) 대전광역시 서구 한밭대로 745 신협중앙회 17층 고객지원센터 보상지원 담당자'],
    ['수협', '공제·기타', '', '1588-4119', '', '', '', '고객센터에 문의']
];
let _ccCat = '전체';

window.setCustomerCenterCat = function(btn) {
    _ccCat = btn.dataset.ccCat;
    document.querySelectorAll('#cc-tabs .cc-tab').forEach(b =>
        b.classList.toggle('active', b.dataset.ccCat === _ccCat));
    window.renderCustomerCenter();
};

window.renderCustomerCenter = function() {
    const grid = document.getElementById('cc-grid');
    if (!grid) return;
    const q = (document.getElementById('cc-search-input')?.value || '').trim().replace(/\s/g, '');
    const badgeCls = { '손해보험': 'cc-badge-nonlife', '생명보험': 'cc-badge-life', '공제·기타': 'cc-badge-etc' };
    const infoRow = (icon, label, num) => num
        ? `<div class="cc-info">
               <div class="cc-info-label">${icon} ${label}</div>
               <div class="cc-info-num"><a href="tel:${num.replace(/[^0-9]/g, '')}">${num}</a><button class="cc-copy-icon" title="복사" onclick="window.copyCustomerPhone(this, '${num}')">⧉</button></div>
           </div>`
        : '';
    const rows = CUSTOMER_CENTERS.filter(([name, cat, logo, center]) =>
        (_ccCat === '전체' || cat === _ccCat) &&
        (!q || name.replace(/\s/g, '').includes(q) || center.replace(/-/g, '').includes(q)));
    grid.innerHTML = rows.length ? rows.map(([name, cat, logo, center, incall, help, fax, addr]) => `
        <div class="cc-card">
            <div class="cc-card-head">
                ${logo
                    ? `<img class="cc-logo" src="보험사 로고/${logo}" alt="${name}" onerror="this.outerHTML='<span class=\'cc-logo-fallback\'>${name.slice(0, 2)}</span>'">`
                    : `<span class="cc-logo-fallback">${name.slice(0, 2)}</span>`}
                <span class="cc-card-name">${name}</span>
                <span class="cc-badge ${badgeCls[cat]}">${cat}</span>
            </div>
            <div class="cc-center-box">
                <div>
                    <div class="cc-center-label">고객센터</div>
                    <div class="cc-center-num">${center}</div>
                </div>
                <span style="display:flex;gap:6px;"><a class="cc-call-btn" href="tel:${center.replace(/[^0-9]/g, '')}"><i class="bi bi-telephone"></i> 전화걸기</a><button type="button" class="cc-call-btn" style="background:#F2F4F6;color:#4E5968;border:0;cursor:pointer;font-family:inherit;" onclick="window.copyCustomerPhone(this, '${center}')">번호 복사</button></span>
            </div>
            <div class="cc-infos">
                ${infoRow('<i class="bi bi-display"></i>', '인콜 모니터링', incall)}
                ${infoRow('<i class="bi bi-headset"></i>', '전산 헬프데스크', help)}
                ${fax
                    ? `<div class="cc-info">
                           <div class="cc-info-label"><i class="bi bi-printer"></i> 청구 팩스</div>
                           <div class="cc-info-num"><span>${fax}</span><button class="cc-copy-icon" title="복사" onclick="window.copyCustomerPhone(this, '${fax}')">⧉</button></div>
                       </div>`
                    : `<div class="cc-info">
                           <div class="cc-info-label"><i class="bi bi-printer"></i> 청구 팩스</div>
                           <div class="cc-info-num cc-info-none">고객센터에 문의</div>
                       </div>`}
                <div class="cc-info">
                    <div class="cc-info-label"><i class="bi bi-geo-alt"></i> 청구 서류 주소</div>
                    <div class="cc-addr">${addr || '고객센터에 문의'}</div>
                </div>
            </div>
        </div>`).join('')
        : '<div class="cc-empty">검색 결과가 없습니다.</div>';
};

window.copyCustomerPhone = function(btn, phone) {
    const done = () => {
        const old = btn.textContent;
        btn.textContent = '복사됨 ✓';
        setTimeout(() => { btn.textContent = old; }, 1200);
    };
    if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(phone).then(done).catch(() => prompt('번호를 복사하세요', phone));
    } else {
        prompt('번호를 복사하세요', phone);
    }
};

// ==========================================
// [CRM 확장] 챙길 고객 · 달력 · 첨부 · 엑셀
// ==========================================

function crmBirthFromIdnum(idnum) {
    const d = String(idnum || '').replace(/\D/g, '');
    if (d.length < 7) return null;
    const yy = +d.slice(0, 2), mm = +d.slice(2, 4), dd = +d.slice(4, 6), g = +d[6];
    const century = (g === 3 || g === 4 || g === 7 || g === 8) ? 2000 : 1900;
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
    return new Date(century + yy, mm - 1, dd);
}

function crmDateOnly(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function crmAddMonths(d, n) { const x = new Date(d); x.setMonth(x.getMonth() + n); return x; }
function crmAddDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

// 고객별 챙길 일정 목록 [{type, date}]
window.crmCareEvents = function(name, d) {
    const events = [];
    const birth = crmBirthFromIdnum(d.idnum);
    const today = crmDateOnly(new Date());
    if (birth) {
        // 생일: 올해/내년 중 다가오는 날
        let b = new Date(today.getFullYear(), birth.getMonth(), birth.getDate());
        if (b < today) b = new Date(today.getFullYear() + 1, birth.getMonth(), birth.getDate());
        events.push({ type: 'birthday', name, date: b });
        // 상령일: 생일 + 6개월 (보험나이 오르는 날), 다가오는 날
        let s = crmAddMonths(new Date(today.getFullYear(), birth.getMonth(), birth.getDate()), 6);
        if (s < today) s = crmAddMonths(s, 12);
        events.push({ type: 'sangryeong', name, date: s });
    }
    const contracts = (d.contracts && d.contracts.length) ? d.contracts
        : d.contractDate ? [{ joinDate: d.contractDate, myeonchaek: '90일', gamaek: '1년' }] : [];
    contracts.forEach(ct => {
        if (!ct.joinDate) return;
        const c = crmDateOnly(new Date(ct.joinDate + 'T00:00:00'));
        if (isNaN(c)) return;
        const label = ct.insurer ? name + ' (' + ct.insurer + ')' : name;
        const my = ct.myeonchaek || '90일';
        if (my !== '없음') {
            const days = my === '180일' ? 180 : my === '1년' ? 365 : 90;
            events.push({ type: 'myeonchaek', name: label, date: crmAddDays(c, days) });
        }
        const ga = ct.gamaek || '1년';
        if (ga !== '없음') {
            const months = ga === '2년' ? 24 : ga === '3년' ? 36 : 12;
            events.push({ type: 'gamaek', name: label, date: crmAddMonths(c, months) });
        }
        events.push({ type: 'contract1', name: label, date: crmAddMonths(c, 12) });
        events.push({ type: 'contract2', name: label, date: crmAddMonths(c, 24) });
    });
    (d.carInsurances || []).forEach(car => {
        if (!car.to) return;
        const end = crmDateOnly(new Date(car.to + 'T00:00:00'));
        if (isNaN(end)) return;
        const days = Math.round((end - today) / 86400000);
        if (days > 30 || days < -30) return;
        events.push({ type: 'carExpiry', name, customer: name, date: end,
            label: name + ' ' + (car.plate || ''), sub: (days < 0 ? '만기 지남' : days === 0 ? '오늘 만기' : 'D-' + days) + (car.insurer ? ' · ' + car.insurer : '') });
    });
    return events;
};

const CRM_CARE_TYPES = [
    { key: 'birthday', label: '생일', color: '#EC4899' },
    { key: 'sangryeong', label: '상령일', color: '#EAB308' },
    { key: 'gamaek', label: '감액 종료', color: '#DC2626' },
    { key: 'myeonchaek', label: '면책 종료', color: '#DC2626' },
    { key: 'contract1', label: '계약 1년', color: '#DC2626' },
    { key: 'contract2', label: '계약 2년', color: '#DC2626' },
    { key: 'carExpiry', label: '자동차 만기', color: '#DC2626' }
];
// v405 종류 뱃지 7종: 만기 뱃지가 감액·면책·계약1/2년·자동차 만기를 함께 켜고 끈다
const CRM_CAL_BADGES = [
    { key: 'sched:상담', label: '상담', color: '#2563EB' },
    { key: 'sched:계약', label: '계약', color: '#16A34A' },
    { key: 'sched:청구', label: '청구', color: '#F97316' },
    { key: 'sched:개인', label: '개인', color: '#7C3AED' },
    { key: 'birthday', label: '생일', color: '#EC4899' },
    { key: 'sangryeong', label: '상령일', color: '#EAB308' },
    { key: 'expiry', label: '만기', color: '#DC2626' }
];
const CRM_EXPIRY_KEYS = ['gamaek', 'myeonchaek', 'contract1', 'contract2', 'carExpiry'];
function crmCalOffKey(type) { return CRM_EXPIRY_KEYS.includes(type) ? 'expiry' : type; }
window._crmCareFoldOpen = false;
window.toggleCrmCareFold = function() {
    window._crmCareFoldOpen = !window._crmCareFoldOpen;
    window.renderCrmCare();
};

window._crmCalOff = window._crmCalOff || new Set();
window.toggleCrmCalCat = function(k){ window._crmCalOff.has(k)?window._crmCalOff.delete(k):window._crmCalOff.add(k); window.renderCrmCare(); };
window._crmCalCursor = null;   // {y, m}
window._crmCalSelected = null; // 'YYYY-MM-DD'

window.moveCrmCalendar = function(dir) {
    const now = new Date();
    if (window._crmCalView === 'week') {
        const base = dir === 0 ? now : new Date((window._crmCalSelected || crmYmd(now)) + 'T00:00:00');
        const d = crmAddDays(base, dir * 7);
        window._crmCalSelected = crmYmd(d);
        window._crmCalCursor = { y: d.getFullYear(), m: d.getMonth() };
    } else if (dir === 0 || !window._crmCalCursor) {
        window._crmCalCursor = { y: now.getFullYear(), m: now.getMonth() };
    } else {
        const d = new Date(window._crmCalCursor.y, window._crmCalCursor.m + dir, 1);
        window._crmCalCursor = { y: d.getFullYear(), m: d.getMonth() };
    }
    window.renderCrmCare();
};

window._crmCalMode = 'day';
window.toggleCrmCalMode = function() {
    window._crmCalMode = window._crmCalMode === 'day' ? 'month' : window._crmCalMode === 'month' ? 'year' : 'day';
    window.renderCrmCare();
};
window.pickCrmCalMonth = function(m) {
    if (!window._crmCalCursor) window._crmCalCursor = { y: new Date().getFullYear(), m: m };
    else window._crmCalCursor.m = m;
    window._crmCalMode = 'day';
    window.renderCrmCare();
};
window.pickCrmCalYear = function(y) {
    if (!window._crmCalCursor) window._crmCalCursor = { y: y, m: new Date().getMonth() };
    else window._crmCalCursor.y = y;
    window._crmCalMode = 'month';
    window.renderCrmCare();
};

window.selectCrmCalDay = function(ymd) {
    window._crmCalSelected = ymd;
    window.renderCrmCare();
};

function crmYmd(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}


// ── 일정 등록/수정/삭제 (본인 일정은 이 기기 로컬에만 저장, 공지는 서버 공유 표시만) ──
window._crmCalView = window._crmCalView || 'month'; // 'month' | 'week'
window.setCrmCalView = function(view) {
    window._crmCalView = view === 'week' ? 'week' : 'month';
    window._crmCalMode = 'day';
    if (window.ensureCrmSchedule) window.ensureCrmSchedule();
    window.renderCrmCare();
};
function crmEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const CRM_SCHED_COLORS = { '상담': '#2563EB', '계약': '#16A34A', '청구': '#F97316', '개인': '#7C3AED', '공지': '#D97706' };
function crmSchedAll() {
    const local = (window.GaonCrm && window.GaonCrm.getCalendarEvents) ? window.GaonCrm.getCalendarEvents() : [];
    const ids = new Set(local.map(e => e.id));
    const globals = (window._crmGlobalEvents || []).filter(e => !ids.has(e.id));
    return [...local.map(e => ({ ...e, isLocal: true })), ...globals]
        .filter(e => e && e.start)
        .sort((a, b) => String(a.start).localeCompare(String(b.start)));
}
function crmSchedOn(ymd) { const off=window._crmCalOff||new Set(); return crmSchedAll().filter(e => String(e.start).slice(0, 10) === ymd && !off.has('sched:'+(e.category||'상담'))); }
function crmSchedTime(e) { const t = String(e.start).slice(11, 16); return /^\d{2}:\d{2}$/.test(t) ? t : ''; }
async function crmSchedSaveList(list) {
    if (!window.GaonCrm || !window.GaonCrm.isLoaded()) throw new Error('고객 정보를 아직 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
    window.GaonCrm.setCalendarEvents(list);
    await window.GaonCrm.saveLocal();
}
window.crmWeekSlotClick = function(ev, ymd) {
    const col = ev.currentTarget;
    const rect = col.getBoundingClientRect();
    const hour = Math.max(0, Math.min(23, Math.floor((ev.clientY - rect.top) / 46)));
    window._crmCalSelected = ymd;
    window.openCrmScheduleForm(null, ymd, String(hour).padStart(2, '0') + ':00');
};
window.openCrmScheduleForm = function(id, ymd, presetTime) {
    const ev = id ? crmSchedAll().find(e => e.id === id) : null;
    if (ev && !ev.isLocal) { alert('공지 일정은 여기서 수정할 수 없어요.'); return; }
    const date = ev ? String(ev.start).slice(0, 10) : (ymd || window._crmCalSelected || crmYmd(new Date()));
    const startT = ev ? (crmSchedTime(ev) || '09:00') : (presetTime || '09:00');
    const endT = ev && String(ev.end || '').slice(11, 16) ? String(ev.end).slice(11, 16)
        : String(Math.min(23, parseInt(startT.slice(0, 2), 10) + 1)).padStart(2, '0') + startT.slice(2);
    const cat = ev ? (ev.category || '상담') : '상담';
    let modal = document.getElementById('crm-sched-modal');
    if (modal) modal.remove();
    modal = document.createElement('div');
    modal.id = 'crm-sched-modal'; modal.className = 'crm-sched-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(8,20,40,.55);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;';
    const inp = 'width:100%;padding:9px 11px;border:1px solid #CBD5E1;border-radius:9px;font-size:14px;box-sizing:border-box;background:#fff;color:#191F28;';
    const lab = 'display:block;font-size:12px;font-weight:800;color:#475569;margin:12px 0 5px;';
    modal.innerHTML = `<div style="background:#fff;color:#191F28;border-radius:16px;padding:20px;width:min(420px,100%);max-height:90vh;overflow:auto;box-shadow:0 24px 60px rgba(0,0,0,.35);">
        <div style="display:flex;justify-content:space-between;align-items:center;">
            <b style="font-size:16px;">${ev ? '일정 수정' : '일정 등록'}</b>
            <button type="button" onclick="document.getElementById('crm-sched-modal').remove()" style="border:0;background:none;font-size:20px;cursor:pointer;color:#64748B;">✕</button>
        </div>
        <label style="${lab}">제목 *</label>
        <input id="crm-sched-title" style="${inp}" value="${crmEsc(ev ? ev.title : '')}" placeholder="예: 김고객 상담">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div><label style="${lab}">날짜</label><input id="crm-sched-date" type="date" style="${inp}" value="${date}"></div>
            <div><label style="${lab}">종류</label><select id="crm-sched-cat" style="${inp}">${['상담', '계약', '청구', '개인'].map(c => `<option ${c === cat ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
            <div><label style="${lab}">시작</label><input id="crm-sched-start" type="time" style="${inp}" value="${startT}"></div>
            <div><label style="${lab}">종료</label><input id="crm-sched-end" type="time" style="${inp}" value="${endT}"></div>
        </div>
        <label style="${lab}">장소</label>
        <input id="crm-sched-place" style="${inp}" value="${crmEsc(ev ? ev.place : '')}">
        <label style="${lab}">메모</label>
        <textarea id="crm-sched-memo" rows="3" style="${inp}resize:vertical;">${crmEsc(ev ? ev.memo : '')}</textarea>
        <div style="display:flex;gap:8px;margin-top:18px;">
            ${ev ? `<button type="button" onclick="window.deleteCrmSchedule('${ev.id}')" style="padding:10px 14px;border-radius:9px;border:1px solid #FECDD3;background:#FFF1F2;color:#BE123C;font-weight:800;cursor:pointer;">삭제</button>` : ''}
            <button type="button" onclick="document.getElementById('crm-sched-modal').remove()" style="flex:1;padding:10px;border-radius:9px;border:1px solid #CBD5E1;background:#fff;font-weight:700;cursor:pointer;">취소</button>
            <button type="button" onclick="window.saveCrmSchedule('${ev ? ev.id : ''}')" style="flex:1;padding:10px;border-radius:9px;border:0;background:#2563EB;color:#fff;font-weight:800;cursor:pointer;">저장</button>
        </div>
        <div style="font-size:11.5px;color:#94A3B8;margin-top:10px;">본인 일정은 이 기기에만 저장돼요.</div>
    </div>`;
    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
    document.body.appendChild(modal);
    const t = document.getElementById('crm-sched-title'); if (t) t.focus();
};
window.saveCrmSchedule = async function(id) {
    const title = (document.getElementById('crm-sched-title') || {}).value || '';
    if (!title.trim()) { alert('제목을 입력해 주세요.'); return; }
    const date = document.getElementById('crm-sched-date').value;
    if (!date) { alert('날짜를 선택해 주세요.'); return; }
    const data = {
        title: title.trim(),
        start: date + 'T' + (document.getElementById('crm-sched-start').value || '09:00') + ':00',
        end: date + 'T' + (document.getElementById('crm-sched-end').value || '10:00') + ':00',
        allDay: false, isGlobal: false, isLocal: true,
        category: document.getElementById('crm-sched-cat').value,
        place: document.getElementById('crm-sched-place').value.trim(),
        memo: document.getElementById('crm-sched-memo').value.trim()
    };
    try {
        const list = ((window.GaonCrm && window.GaonCrm.getCalendarEvents()) || []).slice();
        const idx = id ? list.findIndex(e => e.id === id) : -1;
        if (idx >= 0) list[idx] = { ...list[idx], ...data };
        else list.push({ ...data, id: 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
            uid: window.__currentUserUid || '', email: window.__currentUserEmail || '' });
        await crmSchedSaveList(list);
        window._crmCalSelected = date;
        const d = new Date(date + 'T00:00:00');
        window._crmCalCursor = { y: d.getFullYear(), m: d.getMonth() };
        document.getElementById('crm-sched-modal').remove();
        window.renderCrmCare();
    } catch (e) { alert('일정 저장에 실패했습니다: ' + e.message); }
};
window.deleteCrmSchedule = async function(id) {
    if (!confirm('이 일정을 삭제하시겠습니까?')) return;
    try {
        const list = ((window.GaonCrm && window.GaonCrm.getCalendarEvents()) || []).filter(e => e.id !== id);
        await crmSchedSaveList(list);
        const modal = document.getElementById('crm-sched-modal'); if (modal) modal.remove();
        window.renderCrmCare();
    } catch (e) { alert('삭제에 실패했습니다: ' + e.message); }
};


window.renderCrmCare = function() {
    const cardsEl = document.getElementById('crm-care-cards');
    if (!cardsEl && !document.getElementById('crm-calendar')) return;
    const today = crmDateOnly(new Date());
    const from = new Date(today.getFullYear(), today.getMonth(), 1);
    const to = new Date(today.getFullYear(), today.getMonth() + 1, 0);

    const all = [];
    if (document.getElementById('crm-type-chips') && !document.getElementById('crm-type-chips').children.length) window.renderCrmTypeChips();
    const countList = document.getElementById('crm-count-list');
    if (countList) countList.textContent = Object.keys(window.globalClientRegistry || {}).length;
    Object.entries(window.globalClientRegistry || {}).forEach(([name, d]) => {
        window.crmCareEvents(name, d).forEach(ev => all.push(ev));
    });

    // v405 단순화: 요약 3칸·기간 칩 제거, 종류 뱃지 한 줄(누르면 그 종류만 꺼짐), 챙길 고객 한 줄 접기
    const off = window._crmCalOff || new Set();
    const legEl = document.getElementById('crm-cal-legend');
    if (legEl) {
        legEl.innerHTML = CRM_CAL_BADGES.map(c =>
            `<button type="button" class="crm-cal-lg${off.has(c.key) ? ' off' : ''}" style="--c:${c.color}" aria-pressed="${!off.has(c.key)}" title="${c.label} ${off.has(c.key) ? '켜기' : '끄기'}" onclick="window.toggleCrmCalCat('${c.key}')"><span class="crm-cal-lg-dot"></span>${c.label}</button>`).join('');
    }
    const allVis = all.filter(ev => !off.has(crmCalOffKey(ev.type)));
    if (cardsEl) {
        const wkEnd = crmAddDays(today, 6);
        const nToday = allVis.filter(ev => crmYmd(ev.date) === crmYmd(today)).length;
        const nWeek = allVis.filter(ev => (ev.type === 'carExpiry' || ev.type === 'sangryeong') && ev.date >= today && ev.date <= wkEnd).length;
        const foldLabel = document.getElementById('crm-care-fold-label');
        if (foldLabel) foldLabel.textContent = '오늘 ' + nToday + '명 · 이번 주 만기·상령일 ' + nWeek + '건';
        const foldArr = document.getElementById('crm-care-fold-arr');
        if (foldArr) foldArr.textContent = window._crmCareFoldOpen ? '접기 ▴' : '펼치기 ▾';
        const list = allVis.filter(ev => ev.date >= today && ev.date <= wkEnd).sort((a, b) => a.date - b.date);
        cardsEl.style.display = window._crmCareFoldOpen ? 'block' : 'none';
        cardsEl.innerHTML = list.length ? list.map(ev => {
            const t = CRM_CARE_TYPES.find(x => x.key === ev.type);
            const when = crmYmd(ev.date) === crmYmd(today) ? '오늘' : (ev.date.getMonth() + 1) + '/' + ev.date.getDate();
            return `<div class="crm-care-item" onclick="window.triggerPopupDetailView('${ev.customer || ev.name}'${ev.type === 'carExpiry' ? ",'car'" : ''})"><span style="color:${t.color};font-weight:800;">●</span> ${t.label} · ${ev.label || ev.name} <span class="crm-cal-dim">· ${when}</span>${ev.sub ? ' <span class="crm-cal-hot">' + ev.sub + '</span>' : ''}</div>`;
        }).join('') : '<div class="crm-cal-dim" style="padding:8px 0;">이번 주 챙길 고객이 없어요.</div>';
    }

    const countCal = document.getElementById('crm-count-calendar');
    if (countCal) countCal.textContent = allVis.filter(ev => ev.date >= from && ev.date <= to).length;

    // 달력
    const calEl = document.getElementById('crm-calendar');
    if (!calEl) return;
    if (!window._crmCalCursor) window._crmCalCursor = { y: today.getFullYear(), m: today.getMonth() };
    const { y, m } = window._crmCalCursor;
    const title = document.getElementById('crm-cal-title');
    const calMode = window._crmCalMode || 'day';
    const calView = window._crmCalView || 'month';
    [['crm-cal-view-month', calView === 'month'], ['crm-cal-view-week', calView === 'week']].forEach(([id, on]) => {
        const b = document.getElementById(id);
        if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    });
    const viewToggle = document.getElementById('crm-cal-view-toggle');
    if (viewToggle) viewToggle.dataset.view = calView;
    const prevB = document.getElementById('crm-cal-prev'), nowB = document.getElementById('crm-cal-now'), nextB = document.getElementById('crm-cal-next');
    if (prevB) prevB.textContent = calView === 'week' ? '‹ 이전 주' : '‹ 이전 달';
    if (nowB) nowB.textContent = calView === 'week' ? '이번 주' : '오늘로';
    if (nextB) nextB.textContent = calView === 'week' ? '다음 주 ›' : '다음 달 ›';
    if (title) title.textContent = calMode === 'year' ? (y - 4) + '년 ~ ' + (y + 5) + '년 ▾' : y + '년 ' + (m + 1) + '월 달력 ▾';
    if (calMode === 'month') {
        calEl.style.gridTemplateColumns = 'repeat(4,1fr)';
        calEl.innerHTML = Array.from({ length: 12 }, (_, i) => `<button type="button" class="crm-cal-pick${i === m ? ' on' : ''}" onclick="window.pickCrmCalMonth(${i})">${i + 1}월</button>`).join('');
        return;
    }
    if (calMode === 'year') {
        calEl.style.gridTemplateColumns = 'repeat(5,1fr)';
        calEl.innerHTML = Array.from({ length: 10 }, (_, i) => y - 4 + i).map(v => `<button type="button" class="crm-cal-pick${v === y ? ' on' : ''}" onclick="window.pickCrmCalYear(${v})">${v}년</button>`).join('');
        return;
    }
    if (calView === 'week') {
        calEl.style.gridTemplateColumns = '1fr';
        const selD = new Date((window._crmCalSelected || crmYmd(today)) + 'T00:00:00');
        const weekStart = crmAddDays(selD, -selD.getDay());
        if (title) title.textContent = (weekStart.getMonth() + 1) + '/' + weekStart.getDate() + ' ~ ' +
            (crmAddDays(weekStart, 6).getMonth() + 1) + '/' + crmAddDays(weekStart, 6).getDate() + ' 주간 일정표';
        const H = 56; // 1시간 높이(px)
        const mins = t => { const m2 = String(t || '').slice(11, 16).match(/^(\d{2}):(\d{2})$/); return m2 ? (+m2[1]) * 60 + (+m2[2]) : null; };
        const nowD = new Date();
        const nowMin = nowD.getHours() * 60 + nowD.getMinutes();
        const nowLabel = String(nowD.getHours()).padStart(2, '0') + ':' + String(nowD.getMinutes()).padStart(2, '0');
        let head = '<div class="crm-week-head"><div class="crm-week-corner"></div>';
        let allday = '<div class="crm-week-allday"><div class="crm-week-allday-label">종일</div>';
        let cols = '';
        for (let i = 0; i < 7; i++) {
            const date = crmAddDays(weekStart, i);
            const ymd = crmYmd(date);
            const isToday = ymd === crmYmd(today);
            const isSel = ymd === window._crmCalSelected;
            head += `<div class="crm-week-dayhead${isToday ? ' today' : ''}${isSel ? ' sel' : ''}" onclick="window.selectCrmCalDay('${ymd}')">
                <span class="crm-week-dow dow-${i}">${'일월화수목금토'[i]}</span>
                <span class="crm-week-date">${date.getMonth() + 1}/${date.getDate()}</span>${isToday ? '<span class="crm-week-today-badge">오늘</span>' : ''}</div>`;
            const care = allVis.filter(ev => crmYmd(ev.date) === ymd);
            allday += `<div class="crm-week-allday-cell">${care.map(ev => {
                const t = CRM_CARE_TYPES.find(x => x.key === ev.type);
                return `<div class="crm-cal-chip" style="--c:${t.color}" title="${crmEsc(t.label + ' ' + ev.name)}">${t.label.split(' ')[0]} ${crmEsc(ev.name)}</div>`;
            }).join('')}</div>`;
            // 시간 일정 배치 (겹치면 레인 분할)
            const evs = crmSchedOn(ymd).map(e => {
                let a = mins(e.start); if (a == null) a = 9 * 60;
                let b = mins(e.end); if (b == null || b <= a) b = a + 60;
                return { e, a, b: Math.min(b, 24 * 60) };
            }).sort((x, y2) => x.a - y2.a || x.b - y2.b);
            // 겹치는 묶음별로만 너비를 나눈다 (안 겹치는 일정은 전체 너비)
            let cluster = [], clusterEnd = -1;
            const flush = () => {
                const lanes = [];
                cluster.forEach(v => {
                    let li = lanes.findIndex(endAt => endAt <= v.a);
                    if (li < 0) { lanes.push(v.b); li = lanes.length - 1; } else lanes[li] = v.b;
                    v.lane = li;
                });
                cluster.forEach(v => { v.laneCount = Math.max(1, lanes.length); });
                cluster = []; clusterEnd = -1;
            };
            evs.forEach(v => {
                if (cluster.length && v.a >= clusterEnd) flush();
                cluster.push(v); clusterEnd = Math.max(clusterEnd, v.b);
            });
            if (cluster.length) flush();
            const blocks = evs.map(v => {
                const c = CRM_SCHED_COLORS[v.e.category] || '#2563EB';
                const top = v.a / 60 * H, hgt = Math.max(24, (v.b - v.a) / 60 * H - 2);
                const w = 100 / v.laneCount, left = v.lane * w;
                return `<div class="crm-week-ev" style="--c:${c};top:${top}px;height:${hgt}px;left:calc(${left}% + 2px);width:calc(${w}% - 4px);"
                    onclick="event.stopPropagation();window.openCrmScheduleForm('${v.e.id}')" title="${crmEsc(v.e.title)}">
                    <b>${crmSchedTime(v.e)}</b> ${crmEsc(v.e.title)}</div>`;
            }).join('');
            const nowLine = isToday
                ? `<div class="crm-week-now" style="top:${nowMin / 60 * H}px;"><span class="crm-week-now-dot"></span><span class="crm-week-now-label">지금 ${nowLabel}</span></div>` : '';
            cols += `<div class="crm-week-col${isToday ? ' today' : ''}" data-ymd="${ymd}" style="height:${24 * H}px;"
                onclick="window.crmWeekSlotClick(event,'${ymd}')">${blocks}${nowLine}</div>`;
        }
        head += '</div>'; allday += '</div>';
        let gutter = '<div class="crm-week-gutter" style="height:' + (24 * H) + 'px;">';
        for (let h = 0; h <= 24; h++) gutter += `<div class="crm-week-hour" style="top:${h * H}px;">${String(h).padStart(2, '0')}:00</div>`;
        gutter += '</div>';
        calEl.innerHTML = `<div class="crm-week-scroll"><div class="crm-week">${head}${allday}
            <div class="crm-week-body" id="crm-week-body">${gutter}${cols}</div></div></div>`;
        // 현재 시간 위치로 스크롤: 오늘이 보이는 주에서만, 화면에 뜬 뒤에 잡는다
        const weekKey = crmYmd(weekStart);
        const todayInWeek = crmYmd(today) >= weekKey && crmYmd(today) <= crmYmd(crmAddDays(weekStart, 6));
        const scroller = calEl.querySelector('.crm-week-scroll');
        if (scroller && window._crmWeekScrolledKey !== weekKey) {
            let tries = 0;
            const doScroll = () => {
                if (!scroller.isConnected || window._crmWeekScrolledKey === weekKey) return;
                if (scroller.clientHeight < 50 && tries++ < 40) { setTimeout(doScroll, 150); return; }
                const nowEl = scroller.querySelector('.crm-week-now');
                if (todayInWeek && nowEl) {
                    const bodyEl = document.getElementById('crm-week-body');
                    const y = (bodyEl ? bodyEl.offsetTop : 0) + nowEl.offsetTop;
                    scroller.scrollTop = Math.max(0, y - scroller.clientHeight / 2);
                } else {
                    scroller.scrollTop = 8 * H - 40; // 오늘 없는 주는 아침 8시부터
                }
                window._crmWeekScrolledKey = weekKey;
            };
            requestAnimationFrame(doScroll);
            setTimeout(doScroll, 120);
        }
        if (!window._crmWeekNowTimer) {
            window._crmWeekNowTimer = setInterval(() => {
                if (window._crmCalView !== 'week') return;
                const el = document.querySelector('.crm-week-now');
                if (!el) return;
                const d = new Date();
                if (crmYmd(d) !== el.closest('.crm-week-col')?.dataset.ymd) { window._crmWeekScrolledKey = null; window.renderCrmCare(); return; }
                el.style.top = ((d.getHours() * 60 + d.getMinutes()) / 60 * 56) + 'px';
                const lb = el.querySelector('.crm-week-now-label');
                if (lb) lb.textContent = '지금 ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
            }, 30000);
        }
    } else {
    calEl.style.gridTemplateColumns = 'repeat(7,1fr)';
    const first = new Date(y, m, 1);
    const lastDay = new Date(y, m + 1, 0).getDate();
    const byDay = {};
    allVis.forEach(ev => {
        if (ev.date.getFullYear() === y && ev.date.getMonth() === m) {
            (byDay[ev.date.getDate()] = byDay[ev.date.getDate()] || []).push(ev);
        }
    });
    let html = ['일', '월', '화', '수', '목', '금', '토'].map((w, i) =>
        `<div class="crm-cal-dow dow-${i}">${w}</div>`).join('');
    for (let i = 0; i < first.getDay(); i++) html += '<div></div>';
    for (let day = 1; day <= lastDay; day++) {
        const date = new Date(y, m, day);
        const ymd = crmYmd(date);
        const evs = byDay[day] || [];
        const scheds = crmSchedOn(ymd);
        const schedChips = scheds.slice(0, 2).map(e => { const c = CRM_SCHED_COLORS[e.category] || '#2563EB'; return `<div class="crm-cal-chip click" style="--c:${c}" onclick="event.stopPropagation();window.openCrmScheduleForm('${e.id}')" title="${crmEsc(e.title)}">${crmSchedTime(e)} ${crmEsc(e.title)}</div>`; }).join('') + (scheds.length > 2 ? `<div class="crm-cal-more">일정 +${scheds.length - 2}건</div>` : '');
        const dots = schedChips + evs.slice(0, 3).map(ev => { const t = CRM_CARE_TYPES.find(x => x.key === ev.type); return `<div class="crm-cal-chip" style="--c:${t.color}">${t.label.split(' ')[0]} ${ev.name}</div>`; }).join('') + (evs.length > 3 ? `<div class="crm-cal-more">+${evs.length - 3}건 더</div>` : '');
        const isToday = ymd === crmYmd(today);
        const isSel = ymd === window._crmCalSelected;
        html += `<div class="crm-cal-cell${isToday ? ' today' : ''}${isSel ? ' sel' : ''}" onclick="window.selectCrmCalDay('${ymd}')">
            <span class="crm-cal-daynum">${day}</span><button type="button" class="crm-cal-plus" title="이 날 일정 등록" onclick="event.stopPropagation();window.openCrmScheduleForm(null,'${ymd}')">+</button><div>${dots}</div></div>`;
    }
    calEl.innerHTML = html;
    }

    // 선택한 날 목록
    const sel = window._crmCalSelected || crmYmd(today);
    const selDate = new Date(sel + 'T00:00:00');
    const dayTitle = document.getElementById('crm-cal-day-title');
    const dayList = document.getElementById('crm-cal-day-list');
    const dayEvents = allVis.filter(ev => crmYmd(ev.date) === sel);
    const dayScheds = crmSchedOn(sel);
    if (dayTitle) dayTitle.textContent = (selDate.getMonth() + 1) + '월 ' + selDate.getDate() + '일 (' + '일월화수목금토'[selDate.getDay()] + ')' + (sel === crmYmd(today) ? ' · 오늘' : '');
    const dayCnt = document.getElementById('crm-cal-day-count');
    if (dayCnt) dayCnt.textContent = (dayEvents.length + dayScheds.length) ? (dayEvents.length + dayScheds.length) + '건' : '일정 없음';
    const dayAdd = document.getElementById('crm-cal-day-add');
    if (dayAdd) dayAdd.onclick = () => window.openCrmScheduleForm(null, sel);
    if (dayList) {
        const schedHtml = dayScheds.map(e => {
            const c = CRM_SCHED_COLORS[e.category] || '#2563EB';
            return `<div class="crm-cal-dayitem" style="border-left-color:${c}" onclick="window.openCrmScheduleForm('${e.id}')"><span style="color:${c};font-weight:800;">●</span> ${crmSchedTime(e)} <b>${crmEsc(e.title)}</b> <span class="crm-cal-dim">${crmEsc(e.category || '')}${e.place ? ' · ' + crmEsc(e.place) : ''}</span></div>`;
        }).join('');
        const careHtml = dayEvents.map(ev => {
            const t = CRM_CARE_TYPES.find(x => x.key === ev.type);
            return `<div class="crm-cal-dayitem" style="border-left-color:${t.color}" onclick="window.triggerPopupDetailView('${ev.customer || ev.name}'${ev.type === 'carExpiry' ? ",'car'" : ''})"><span style="color:${t.color};font-weight:800;">●</span> ${t.label} · <b>${ev.label || ev.name}</b>${ev.sub ? ' <span class="crm-cal-hot">' + ev.sub + '</span>' : ''}</div>`;
        }).join('');
        dayList.innerHTML = (schedHtml + careHtml || '이 날은 일정이 없어요.');
    }
};

// 첨부 파일 읽기 (이미지 압축, PDF 400KB 제한)
window.readCrmAttachment = function(file) {
    return new Promise((resolve, reject) => {
        if (file.type === 'application/pdf') {
            if (file.size > 400 * 1024) return reject(new Error('PDF는 400KB 이하만 첨부할 수 있어요. (' + file.name + ')'));
            const r = new FileReader();
            r.onload = () => resolve({ name: file.name, dataUrl: r.result });
            r.onerror = () => reject(new Error('파일을 읽지 못했어요.'));
            r.readAsDataURL(file);
            return;
        }
        if (file.type.startsWith('image/')) {
            const img = new Image();
            const url = URL.createObjectURL(file);
            img.onload = () => {
                const max = 1400;
                const scale = Math.min(1, max / Math.max(img.width, img.height));
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                URL.revokeObjectURL(url);
                resolve({ name: file.name, dataUrl: canvas.toDataURL('image/jpeg', 0.82) });
            };
            img.onerror = () => reject(new Error('이미지를 읽지 못했어요.'));
            img.src = url;
            return;
        }
        reject(new Error('이미지 또는 PDF 파일만 첨부할 수 있어요.'));
    });
};

window.viewCrmAttachment = function(name, field) {
    const d = window.globalClientRegistry[name];
    const f = d && d[field];
    if (!f) return;
    const w = window.open('', '_blank');
    if (!w) { alert('팝업이 차단됐어요. 팝업 허용 후 다시 눌러주세요.'); return; }
    if (f.dataUrl.startsWith('data:application/pdf')) {
        w.document.write('<title>' + f.name + '</title><iframe src="' + f.dataUrl + '" style="border:0;width:100%;height:100vh;"></iframe>');
    } else {
        w.document.write('<title>' + f.name + '</title><body style="margin:0;background:#111;display:flex;align-items:center;justify-content:center;min-height:100vh;"><img src="' + f.dataUrl + '" style="max-width:100%;"></body>');
    }
    w.document.close();
};

// 엑셀 (SheetJS 지연 로드)
window.loadSheetJs = function() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
        s.onload = () => resolve(window.XLSX);
        s.onerror = () => reject(new Error('엑셀 모듈을 불러오지 못했어요. 인터넷 연결을 확인해주세요.'));
        document.head.appendChild(s);
    });
};

const CRM_EXCEL_HEADERS = ['계약', '이름', '주민번호', '생년월일', '연락처', '주소', '직업(메모체크)', '계약일', '보험사', '가족지정', '폴더', 'CS물품'];
const CRM_CAR_EXCEL_HEADERS = ['고객', '차량번호', '차종', '보험사', '증권번호', '보험 시작일', '만기일', '운전자 범위', '연 보험료', '가입 담보', '증권 첨부', '메모'];

window.exportCrmExcel = async function() {
    try {
        const XLSX = await window.loadSheetJs();
        const rows = [CRM_EXCEL_HEADERS];
        Object.entries(window.globalClientRegistry || {}).forEach(([name, d]) => {
            const birth = crmBirthFromIdnum(d.idnum);
            rows.push([
                d.contract || '-', name, d.idnum || '',
                birth ? birth.getFullYear() + '년 ' + (birth.getMonth() + 1) + '월 ' + birth.getDate() + '일' : '',
                d.phone || '', d.address || '', d.job || '', d.contractDate || '',
                d.insurer || '', d.family || '', d.folder || '', d.csItem || ''
            ]);
        });
        const ws = XLSX.utils.aoa_to_sheet(rows);
        ws['!cols'] = CRM_EXCEL_HEADERS.map(() => ({ wch: 16 }));
        const carRows = [CRM_CAR_EXCEL_HEADERS];
        Object.entries(window.globalClientRegistry || {}).forEach(([name, d]) => {
            (d.carInsurances || []).forEach(car => {
                carRows.push([name, car.plate || '', car.model || '', car.insurer || '',
                    car.policyNo || '', car.from || '', car.to || '', car.driver || '',
                    car.premium || '', (car.covers || []).join(', '),
                    car.file ? '있음' : '없음', car.memo || '']);
            });
        });
        const carWs = XLSX.utils.aoa_to_sheet(carRows);
        carWs['!cols'] = CRM_CAR_EXCEL_HEADERS.map(() => ({ wch: 16 }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, '고객관리');
        XLSX.utils.book_append_sheet(wb, carWs, '자동차보험');
        const today = new Date();
        const stamp = today.getFullYear() + String(today.getMonth() + 1).padStart(2, '0') + String(today.getDate()).padStart(2, '0');
        XLSX.writeFile(wb, stamp + '.xlsx');
        try { localStorage.setItem('gaonCrmLastBackup:' + (window.__currentUserEmail || ''), String(Date.now())); } catch (e) {}
    } catch (e) { alert(e.message); }
};

window.importCrmExcel = async function(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
        const XLSX = await window.loadSheetJs();
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
        if (rows.length < 2) { alert('가져올 고객이 없어요.'); return; }
        const header = rows[0].map(h => String(h).trim());
        const col = label => header.indexOf(label);
        const idx = {
            contract: col('계약'), name: col('이름'), idnum: col('주민번호'),
            phone: col('연락처'), address: col('주소'), job: col('직업(메모체크)'),
            contractDate: col('계약일'), insurer: col('보험사'), family: col('가족지정'),
            folder: col('폴더'), csItem: col('CS물품')
        };
        if (idx.name < 0) { alert('양식이 달라요. 첫 줄에 이름 칸이 있어야 해요.'); return; }
        const get = (row, i) => i >= 0 ? String(row[i] ?? '').trim() : '';
        let count = 0;
        rows.slice(1).forEach(row => {
            const name = get(row, idx.name);
            if (!name) return;
            const prev = window.globalClientRegistry[name] || {};
            let contractDate = get(row, idx.contractDate);
            const dm = contractDate.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
            if (dm) contractDate = dm[1] + '-' + dm[2].padStart(2, '0') + '-' + dm[3].padStart(2, '0');
            window.globalClientRegistry[name] = {
                ...prev,
                savedAt: Date.now(),
                contract: ['완료', '진행중'].includes(get(row, idx.contract)) ? get(row, idx.contract) : (prev.contract || '진행중'),
                document: prev.document || '출력만',
                idnum: get(row, idx.idnum) || prev.idnum || '',
                phone: get(row, idx.phone) || prev.phone || '',
                address: get(row, idx.address) || prev.address || '',
                job: get(row, idx.job) || prev.job || '',
                contractDate: contractDate || prev.contractDate || '',
                insurer: get(row, idx.insurer) || prev.insurer || '',
                family: get(row, idx.family) || prev.family || '',
                folder: get(row, idx.folder) || prev.folder || '',
                csItem: get(row, idx.csItem) || prev.csItem || ''
            };
            count++;
        });
        // 자동차보험 시트(있으면) 고객별로 다시 붙이기. 증권 파일은 기존 것 유지.
        const carWs = wb.Sheets['자동차보험'];
        if (carWs) {
            const carRows = XLSX.utils.sheet_to_json(carWs, { header: 1, defval: '' });
            if (carRows.length > 1) {
                const ch = carRows[0].map(h => String(h).trim());
                const cc = label => ch.indexOf(label);
                const ci = { name: cc('고객'), plate: cc('차량번호'), model: cc('차종'),
                    insurer: cc('보험사'), policyNo: cc('증권번호'), from: cc('보험 시작일'),
                    to: cc('만기일'), driver: cc('운전자 범위'), premium: cc('연 보험료'),
                    covers: cc('가입 담보'), memo: cc('메모') };
                const normDate = v => {
                    const m = String(v ?? '').trim().match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
                    return m ? m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0') : String(v ?? '').trim();
                };
                const byName = {};
                carRows.slice(1).forEach(row => {
                    const nm = get(row, ci.name);
                    const plate = get(row, ci.plate);
                    if (!nm || !plate) return;
                    (byName[nm] = byName[nm] || []).push({
                        plate, model: get(row, ci.model), insurer: get(row, ci.insurer),
                        policyNo: get(row, ci.policyNo), from: normDate(row[ci.from]),
                        to: normDate(row[ci.to]), driver: get(row, ci.driver),
                        premium: get(row, ci.premium),
                        covers: get(row, ci.covers) ? get(row, ci.covers).split(/,/).map(x => x.trim()).filter(Boolean) : [],
                        memo: get(row, ci.memo)
                    });
                });
                Object.entries(byName).forEach(([nm, cars]) => {
                    const target = window.globalClientRegistry[nm];
                    if (!target) return;
                    const old = target.carInsurances || [];
                    target.carInsurances = cars.map(car => {
                        const prevCar = old.find(o => o.plate === car.plate && (o.policyNo || '') === (car.policyNo || ''));
                        return prevCar && prevCar.file ? { ...car, file: prevCar.file } : car;
                    });
                });
            }
        }
        if (!count) { alert('가져올 고객이 없어요.'); return; }
        await syncRegistryToDatabase();
        window.renderCombinedCrmList();
        alert(count + '명의 고객을 가져왔어요.');
    } catch (e) {
        console.error(e);
        alert('엑셀 가져오기에 실패했어요. 양식을 확인해주세요.');
    }
};

// 카톡 붙여넣기: 붙여넣으면 등록 전 미리보기 (같은 내용은 다시 띄우지 않음)
let _kakaoAutoTimer = null;
document.addEventListener('input', function(e) {
    if (!e.target || e.target.id !== 'ai-raw-textarea') return;
    clearTimeout(_kakaoAutoTimer);
    _kakaoAutoTimer = setTimeout(function() {
        const text = e.target.value;
        if (!text.trim() || text === window._kakaoPreviewText) return;
        if (document.getElementById('crm-paste-preview-modal')) return;
        if (window.parseKakaoCustomers(text).length) window.runAiTextParser();
    }, 600);
});

// 체크 칩 선택 (계약 여부/증권 상태/운전 여부)
window.pickCrmChip = function(btn) {
    const wrap = btn.closest('.crm-chips');
    if (!wrap) return;
    wrap.querySelectorAll('.crm-chip').forEach(c => {
        c.classList.remove('on');
        c.textContent = c.textContent.replace(/^✓\s*/, '');
    });
    btn.classList.add('on');
    btn.textContent = '✓ ' + btn.textContent;
    const target = document.getElementById(wrap.dataset.target);
    if (target) target.value = btn.dataset.value;
    window.syncCrmContractSection();
};

window.syncCrmContractSection = function() {
    const section = document.getElementById('crm-contract-section');
    if (!section) return;
    const val = document.getElementById('c_contract')?.value;
    section.style.display = val === '완료' ? '' : 'none';
};

window.syncCrmChips = function() {
    document.querySelectorAll('.crm-chips').forEach(wrap => {
        const target = document.getElementById(wrap.dataset.target);
        const val = target ? target.value : '';
        wrap.querySelectorAll('.crm-chip').forEach(c => {
            const on = c.dataset.value === val;
            c.classList.toggle('on', on);
            c.textContent = (on ? '✓ ' : '') + c.textContent.replace(/^✓\s*/, '');
        });
    });
    window.syncCrmContractSection();
};

// 고객 구분 칩 (여러 개 선택)
window._crmTypes = JSON.parse(localStorage.getItem('gaonCrmTypes') || '["디비","지인","소개"]');
window.renderCrmTypeChips = function(selected) {
    const wrap = document.getElementById('crm-type-chips');
    if (!wrap) return;
    const sel = selected || (document.getElementById('c_customer_type')?.value || '').split(',').filter(Boolean);
    wrap.innerHTML = window._crmTypes.map(t =>
        '<button type="button" class="crm-chip' + (sel.includes(t) ? ' on' : '') + '" data-value="' + t + '" onclick="window.toggleCrmTypeChip(this)">' + (sel.includes(t) ? '✓ ' : '') + t + '</button>'
    ).join('');
};
window.toggleCrmTypeChip = function(btn) {
    const hidden = document.getElementById('c_customer_type');
    let sel = (hidden.value || '').split(',').filter(Boolean);
    const v = btn.dataset.value;
    sel = sel.includes(v) ? sel.filter(x => x !== v) : [...sel, v];
    hidden.value = sel.join(',');
    window.renderCrmTypeChips(sel);
};
window.addCrmTypeChip = function() {
    const name = prompt('추가할 고객 구분을 입력하세요');
    if (!name || !name.trim()) return;
    if (!window._crmTypes.includes(name.trim())) {
        window._crmTypes.push(name.trim());
        localStorage.setItem('gaonCrmTypes', JSON.stringify(window._crmTypes));
    }
    window.renderCrmTypeChips();
};
window.openCrmAddressSearch = function() {
    const load = () => new daum.Postcode({
        oncomplete: function(data) {
            document.getElementById('c_address').value = data.roadAddress || data.jibunAddress || '';
        }
    }).open();
    if (window.daum && daum.Postcode) return load();
    const s = document.createElement('script');
    s.src = 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
    s.onload = load;
    s.onerror = () => alert('주소 검색을 불러오지 못했어요. 직접 적어 주세요.');
    document.head.appendChild(s);
};


// 실손 백과 팝업 (실비계산기 실손 사전 버튼)
window.openSilsonBaekgwaPopup = async function() {
    let o = document.getElementById('silson-baekgwa-popup');
    if (!o) {
        o = document.createElement('div');
        o.id = 'silson-baekgwa-popup';
        o.style.cssText = 'position:fixed;inset:0;z-index:10090;background:rgba(8,20,38,.62);display:flex;align-items:center;justify-content:center;padding:14px;';
        o.innerHTML = '<div style="position:relative;width:100%;max-width:1240px;max-height:94dvh;overflow:auto;border-radius:22px;background:var(--gd-bg,#F4F7FB);box-shadow:0 24px 70px rgba(0,0,0,.4);">' +
            '<button id="sbk-popup-close" aria-label="닫기" style="position:sticky;top:12px;float:right;margin:12px 12px 0 0;width:40px;height:40px;border-radius:50%;border:1.5px solid #C9D9F2;background:#fff;color:#33475F;font-size:19px;cursor:pointer;z-index:5;">✕</button>' +
            '<div id="sbk-popup-body"></div></div>';
        document.body.appendChild(o);
        o.addEventListener('click', function(e) { if (e.target === o) o.style.display = 'none'; });
        o.querySelector('#sbk-popup-close').onclick = function() { o.style.display = 'none'; };
    }
    o.style.display = 'flex';
    const body = o.querySelector('#sbk-popup-body');
    if (!body.dataset.loaded) {
        body.innerHTML = '<p style="padding:40px;text-align:center;color:#5B6B82;">실손 백과를 불러오는 중이에요…</p>';
        try {
            const res = await fetch('components/page-silson-baekgwa.html', { cache: 'no-cache' });
            if (!res.ok) throw new Error('load failed');
            body.innerHTML = await res.text();
            body.querySelectorAll('script').forEach(old => {
                const sc = document.createElement('script');
                sc.textContent = old.textContent;
                document.body.appendChild(sc);
                document.body.removeChild(sc);
            });
            body.dataset.loaded = '1';
        } catch (e) {
            console.error(e);
            body.innerHTML = '<p style="padding:40px;text-align:center;color:#5B6B82;">실손 백과를 불러오지 못했어요. 잠시 후 다시 눌러 주세요.</p>';
        }
    }
};



// v370: DB 자동화 STEP 1이 실제로 그려졌는지 확인하고, 아니면 강제로 다시 초기화한다.
// (report.js가 캐시로 옛 버전이거나 초기화가 중간에 끊겨 빈 화면이 되는 경우 복구)
// v372: report-excel.js가 늦게/안 불러와졌어도 정적 STEP 1 버튼이 동작하게 하는 폴백.
// 실제 함수가 로드되면 그쪽이 덮어쓴다.
(function() {
    function loadAndCall(name) {
        var load = function(src) { return new Promise(function(res) {
            var sc = document.createElement('script'); sc.src = src; sc.onload = res; sc.onerror = res;
            document.head.appendChild(sc); }); };
        load('./js/report.js?v=379').then(function() { return load('./js/report-excel.js?v=379'); })
        .then(function() {
            if (window.initRptModule) { try { window.initRptModule(); } catch (e) {} }
            var fn = window[name];
            if (fn && !fn._gofStub) fn();
        });
    }
    if (!window.rptExHandleCrmPaste) { var f1 = function() { loadAndCall('rptExHandleCrmPaste'); }; f1._gofStub = 1; window.rptExHandleCrmPaste = f1; }
    if (!window.rptExReset) { var f2 = function() { loadAndCall('rptExReset'); }; f2._gofStub = 1; window.rptExReset = f2; }
})();

window._gofStaticStep1 = function() {
    return '<div style="display:flex;align-items:center;gap:10px;margin-bottom:18px;"><div style="font-size:18px;font-weight:700;color:var(--gof-text,#EAF1FC);"><i class="bi bi-file-earmark-bar-graph-fill" style="color:#3182F6;margin-right:6px;"></i>보장분석 리포트 생성기</div></div>'
      + '<div id="rpt-mode-excel-panel"><div class="rpt-card" id="rptex-crm-card">'
      + '<div class="rpt-step-label">STEP 1</div><h3 class="rpt-step-title">토스 CRM 화면 붙여넣기</h3>'
      + '<p class="rpt-step-desc">① <b>고객 기본정보</b> 화면과 ② <b>보장분석</b> 화면을 각각 전체 선택(Ctrl+A) → 복사(Ctrl+C) → 아래에 붙여넣기(Ctrl+V)하세요. 순서는 상관없어요.<br>'
      + '<span style="color:#3182F6;font-size:12px;font-weight:600;">✨ 고객 기본정보 화면을 붙여넣으면 상담 카테고리 · 신청 일시 · 보험나이가 자동으로 입력돼요.</span><br>'
      + '<span style="color:#64748B;font-size:12px;">📌 숨긴 행은 복사되지 않아요. CRM에서 숨김을 모두 푼 뒤 복사하세요. 분석이 끝나면 붙여넣은 내용은 자동으로 지워져요. 다른 고객은 [초기화] 후 다시 붙여넣으세요.</span></p>'
      + '<textarea id="rptex-crm-text" class="rptex-flow-ta" style="min-height:110px;" placeholder="여기에 붙여넣기 (Ctrl+V) — 고객 기본정보 화면 / 보장분석 화면" onpaste="setTimeout(function(){window.rptExHandleCrmPaste&&window.rptExHandleCrmPaste()},60)"></textarea>'
      + '<div class="rptex-flow-actions">'
      + '<button type="button" class="btn-action" style="width:auto;padding:8px 18px;background:#3182F6;" onclick="window.rptExHandleCrmPaste&&window.rptExHandleCrmPaste()"><i class="bi bi-clipboard-data"></i> 붙여넣기 분석</button>'
      + '<button type="button" class="btn-action" style="width:auto;padding:8px 18px;background:#64748B;" onclick="window.rptExReset&&window.rptExReset()"><i class="bi bi-arrow-counterclockwise"></i> 초기화 (다른 고객 입력)</button>'
      + '</div></div>'
      + '<div id="rptex-crm-msgs" style="margin-bottom:12px;"><div id="rptex-crm-status" class="rptex-flow-note" style="display:block;margin:0 2px;"></div><div id="rptex-crm-warn" style="display:none;"></div></div></div>';
};

window._ensureOfficeReport = function() {
    var db = document.getElementById('gof-db');
    if (!db) return;
    db.hidden = false;
    db.style.display = 'block';
    var ra = db.querySelector('#report-app');
    if (!ra) {
        ra = document.createElement('div');
        ra.id = 'report-app';
        db.appendChild(ra);
    }
    ra.classList.add('is-active'); // css/style.css #report-app:not(.is-active){display:none!important} 해제
    ra.style.display = 'block';
    // 옛 탭/캐시 HTML이라 STEP 1 카드가 없으면 정적 카드를 즉시 다시 넣는다 (빈 화면 방지)
    if (!ra.querySelector('#rptex-crm-card')) {
        ra.innerHTML = window._gofStaticStep1();
    }
    var card = ra.querySelector('#rptex-crm-card');
    if (card) card.style.display = '';
    if (ra.querySelector('#rptex-result')) return;
    var force = function() {
        var d2 = document.getElementById('gof-db');
        var r = d2 ? d2.querySelector('#report-app') : null;
        if (!r || r.querySelector('#rptex-result')) return;
        var panel = r.querySelector('#rpt-mode-excel-panel');
        if (panel) delete panel.dataset.inited;
        delete r.dataset.inited;
        if (window.initRptModule) {
            try { window.initRptModule(); } catch (e) { console.error('[오피스 리포트] 초기화 실패', e); }
        }
        // 초기화 과정에서 카드가 사라졌으면 정적 카드 복원
        if (!r.querySelector('#rptex-crm-card')) r.innerHTML = window._gofStaticStep1();
        var c2 = r.querySelector('#rptex-crm-card');
        if (c2) c2.style.display = '';
    };
    force();
    if (ra.querySelector('#rptex-result')) return;
    if (ra.dataset.rptLoading) return;
    ra.dataset.rptLoading = '1';
    var load = function(src) {
        return new Promise(function(res) {
            var sc = document.createElement('script');
            sc.src = src; sc.onload = res; sc.onerror = res;
            document.head.appendChild(sc);
        });
    };
    load('./js/report.js?v=379').then(function() {
        return load('./js/report-excel.js?v=379');
    }).then(function() {
        var d3 = document.getElementById('gof-db');
        var r2 = d3 ? d3.querySelector('#report-app') : null;
        if (r2) delete r2.dataset.rptLoading;
        force();
    });
};

// ── 가온오피스 좌측 서브메뉴 (DB 자동화 / 콜 스크립트 / 피클 AI 비서 활용) ──
window.switchGaonOfficeMenu = function(menu) {
    var titles = { db: 'DB 자동화', call: '콜 스크립트', pickle: '피클 AI 비서 활용' };
    ['db', 'call', 'pickle'].forEach(function(k) {
        var sec = document.getElementById('gof-' + k);
        if (sec) { sec.hidden = k !== menu; sec.style.display = k === menu ? 'block' : 'none'; }
        var btn = document.getElementById('gof-btn-' + k);
        if (btn) btn.classList.toggle('on', k === menu);
    });
    var t = document.getElementById('gof-title');
    if (t) t.textContent = titles[menu] || '';
    if (menu === 'db') {
        window._ensureOfficeReport();
        setTimeout(function(){ window._ensureOfficeReport(); }, 300);
    }
    if (menu === 'call') window._gofRenderCall();
};

// ── 콜 스크립트: 상담 카테고리 5개에서 시작하는 분기 카드 ──
(function() {
    var CATS = [
        { id: 'peer', label: '월또래보험비교',
          open: [['인사', '{name} 님 맞으시죠? 토스에서 전화드렸습니다.'],
                 ['사유', '또래분들과 보험료 비교해 보고 싶다고 요청 주셔서요.'],
                 ['훅 질문', '혹시 지금 내시는 보험료가 또래 평균보다 많은 편인지, 적은 편인지 알고 계셨어요?']],
          check: '최근에 갱신되면서 보험료가 오른 상품은 없으셨어요? 그게 또래보다 많이 내게 되는 제일 큰 이유거든요.' },
        { id: 'silbi', label: '실비부족',
          open: [['인사', '{name} 님 맞으시죠? 토스에서 전화드렸습니다.'],
                 ['사유', '실비가 부족한 것 같다고 상담 요청 주셔서요.'],
                 ['훅 질문', '혹시 지금 실손이 몇 세대인지, 병원에 가면 본인부담이 얼마 나오는지 알고 계셨어요?']],
          check: '최근에 병원 다니시면서 실비로 돌려받지 못한 금액이 있으셨어요?' },
        { id: 'total', label: '종합분석',
          open: [['인사', '{name} 님 맞으시죠? 토스에서 전화드렸습니다.'],
                 ['사유', '보험 전체를 종합적으로 분석해 보고 싶다고 요청 주셔서요.'],
                 ['훅 질문', '마지막으로 전체 점검받아 보신 게 언제쯤이세요?']],
          check: '가입하신 상품 중에 같은 특약이 겹쳐 있거나, 반대로 비어 있는 보장은 없는지 확인해 보셨어요?' },
        { id: 'lack', label: '보장부족',
          open: [['인사', '{name} 님 맞으시죠? 토스에서 전화드렸습니다.'],
                 ['사유', '보장이 부족한 것 같다고 상담 요청 주셔서요.'],
                 ['훅 질문', '혹시 가족 중에 큰 병으로 고생하신 분이 계셨어요? 그 병에 대한 보장은 준비돼 있으세요?']],
          check: '암·뇌·심장 진단비 중에 지금 얼마씩 준비돼 있는지 알고 계셨어요?' },
        { id: 'over', label: '보장과잉',
          open: [['인사', '{name} 님 맞으시죠? 토스에서 전화드렸습니다.'],
                 ['사유', '보장이 과한 것 같다고 상담 요청 주셔서요.'],
                 ['훅 질문', '혹시 같은 특약이 여러 상품에 겹쳐서 보험료를 두 번 내고 계신 건 아닌지 확인해 보셨어요?']],
          check: '매달 보험료 총 얼마 나가시는지, 그중 줄이고 싶은 금액은 어느 정도세요?' }
    ];
    var MODS = [
        { id: 'many', label: '보험 많아요', em: '많이 준비하셨네요. 그만큼 점검할 가치도 커요.', q: '최근 갱신 때 보험료가 오른 상품은 없으셨어요?' },
        { id: 'later', label: '나중에요', em: '네, 지금 결정하실 필요는 전혀 없어요.', q: '그럼 갱신월 전에 한 번만 확인해 드릴까요, 아니면 다음 달이 편하세요?' },
        { id: 'agent', label: '설계사 있어요', em: '담당 설계사가 계시면 든든하시겠어요.', q: '그분께 최근에 특약 중복이나 갱신 인상까지 점검받아 보셨어요?' },
        { id: 'wrong', label: '잘못 눌렀어요', em: '그럴 수 있어요, 괜찮습니다.', q: '혹시 최근 보험료가 오르거나 실손에서 불편했던 건 없으셨어요?' },
        { id: 'noneed', label: '필요 없어요', em: '필요 없다고 느끼실 수 있어요.', q: '혹시 가족 중 큰 병으로 고생하신 분이 계셨어요? 그 기준으로만 짧게 볼까요?' }
    ];
    var cat = 'peer', hist = ['open'];
    function curCat() { return CATS.filter(function(c) { return c.id === cat; })[0]; }
    function esc(t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
    function fill(t) {
        var el = document.getElementById('gof-cname');
        var n = (el && el.value.trim()) || 'OOO';
        return esc(t.replace(/\{name\}/g, n));
    }
    function card(tag, lines) {
        var h = '<div class="gof-card"><span class="gof-tag">' + esc(tag) + '</span>';
        lines.forEach(function(l) {
            h += '<div class="gof-line"><span class="k">' + esc(l[0]) + '</span><p>' + fill(l[1]) + '</p></div>';
        });
        return h + '</div>';
    }
    function react() {
        return '<div class="gof-react">'
            + '<button type="button" class="r-yes" data-go="interest">관심 있어요</button>'
            + '<button type="button" class="r-busy" data-go="busy">바빠요</button>'
            + '<button type="button" class="r-no" data-go="reject">거절해요</button></div>';
    }
    function renderCats() {
        var bar = document.getElementById('gof-catbar');
        if (!bar) return;
        bar.innerHTML = CATS.map(function(c) {
            return '<button type="button" class="gof-catbtn' + (c.id === cat ? ' on' : '') + '" data-cat="' + c.id + '">' + esc(c.label) + '</button>';
        }).join('');
        bar.querySelectorAll('[data-cat]').forEach(function(b) {
            b.onclick = function() { cat = b.dataset.cat; hist = ['open']; render(); };
        });
    }
    function render() {
        if (window.__gaonDbCallSeed) {
            var seed = window.__gaonDbCallSeed; window.__gaonDbCallSeed = null;
            var map = {'또래월보험비교':'peer','월또래보험비교':'peer','실비부족':'silbi','종합분석':'total','보장부족':'lack','보장과잉':'over'};
            if (map[seed.category]) cat = map[seed.category];
            hist = ['open'];
            var nm = document.getElementById('gof-cname'); if (nm && seed.name) nm.value = seed.name;
            window.__gaonDbCallLack = seed.lack || '';
        }
        var stage = document.getElementById('gof-stage');
        if (!stage) return;
        renderCats();
        var c = curCat(), id = hist[hist.length - 1], h = '';
        if (id === 'open') { h = (window.__gaonDbCallLack ? '<div class="gof-card" style="margin-bottom:12px"><span class="gof-tag">DB 분석 결과</span><p style="margin:0;font-weight:800">가장 큰 부족 보장 · ' + esc(window.__gaonDbCallLack) + '</p></div>' : '') + card(c.label + ' · 오프닝', c.open) + react(); }
        else if (id === 'interest') {
            h = card(c.label + ' · 상황 확인', [['확인 질문', c.check],
                ['이유', '정확히 보려면 지금 가입 내역이 있어야 중복이랑 부족을 나눌 수 있어요.']]) + react();
        } else if (id === 'info') {
            h = card('정보 요청', [['요청', '토스인슈어런스 알림톡으로 간단히 입력해 주시면 바로 확인해 드릴게요.'],
                ['안심', '입력하신 내용으로만 비교해서, 핵심만 정리해 말씀드릴게요.']])
                + '<div class="gof-react"><button type="button" class="r-next" data-go="close">입력했어요 · 일정 잡기</button>'
                + '<button type="button" class="r-busy" data-go="busy">바빠요</button>'
                + '<button type="button" class="r-no" data-go="reject">거절해요</button></div>';
        } else if (id === 'busy') {
            h = card('바쁨', [['공감', '바쁘신데 죄송해요. 오래 붙잡지 않을게요.'],
                ['재질문', '딱 1분, 핵심 하나만 확인해도 될까요?'],
                ['예약', '어려우시면 오늘 저녁과 내일 오전 중 언제가 편하세요?']])
                + '<div class="gof-react"><button type="button" class="r-yes" data-go="interest">관심 있어요</button>'
                + '<button type="button" class="r-next" data-go="close">재통화 시간 정함</button>'
                + '<button type="button" class="r-no" data-go="reject">거절해요</button></div>';
        } else if (id === 'reject') {
            h = '<div class="gof-card"><span class="gof-tag">거절 사유</span>'
                + '<p style="font-size:28px;font-weight:700;margin:0">고객이 뭐라고 하셨어요?</p></div>'
                + '<div class="gof-reasons">' + MODS.map(function(m) {
                    return '<button type="button" data-go="mod-' + m.id + '">“' + esc(m.label) + '”</button>';
                }).join('') + '</div>';
        } else if (id.indexOf('mod-') === 0) {
            var m = MODS.filter(function(x) { return 'mod-' + x.id === id; })[0];
            h = card('“' + m.label + '”', [['공감', m.em], ['재질문', m.q]]) + react();
        } else if (id === 'close') {
            h = card('클로징 · 일정 확정', [
                ['제안', '자료를 보면서 설명드리면 놓치기 쉬운 부분까지 바로 확인돼요.'],
                ['선택지', '자택이 불편하시면 편한 장소가 어디세요? 평일과 주말, 오전과 오후 중 언제가 편하세요?'],
                ['확정', '그럼 OO일 OO요일 OO시 [장소]에서 뵙겠습니다. 하루 전에 확인 연락드릴게요.'],
                ['마무리', '오늘도 좋은 하루 되세요.']])
                + '<div class="gof-react"><button type="button" class="r-next" data-go="open">새 통화 시작</button>'
                + '<button type="button" class="r-busy" data-go="busy">바빠요</button>'
                + '<button type="button" class="r-no" data-go="reject">거절해요</button></div>';
        }
        stage.innerHTML = h;
        stage.querySelectorAll('[data-go]').forEach(function(b) {
            b.onclick = function() {
                var go = b.dataset.go;
                if (go === 'interest' && id === 'interest') go = 'info';
                if (go === 'open') hist = ['open'];
                else hist.push(go);
                render();
            };
        });
        var back = document.getElementById('gof-back');
        if (back) {
            back.disabled = hist.length < 2;
            back.onclick = function() { if (hist.length > 1) { hist.pop(); render(); } };
        }
        var restart = document.getElementById('gof-restart');
        if (restart) restart.onclick = function() { hist = ['open']; render(); };
        var name = document.getElementById('gof-cname');
        if (name) name.oninput = render;
    }
    window._gofRenderCall = render;
})();

