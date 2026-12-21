// 보험사별 PDF 좌표 JSON 로더 및 실제 폼 데이터 연결
(function () {
    let mapPromise;
    // Vercel 배포에서 forms 정적 파일이 누락되거나 fetch가 차단되는 문제를 피하기 위해
    // 좌표 데이터(Base64 gzip)를 로더에 내장합니다.
    const embeddedMapBase64 = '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';
    async function loadClaimFormMap() {
        if (!mapPromise) {
            mapPromise = (async () => {
                if (typeof DecompressionStream === 'undefined') throw new Error('압축 해제를 지원하지 않는 브라우저입니다.');
                const bytes = Uint8Array.from(atob(embeddedMapBase64), ch => ch.charCodeAt(0));
                const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
                const text = await new Response(stream).text();
                return JSON.parse(text);
            })().catch(error => {
                // 내장 데이터가 손상되어도 PDF 생성 자체는 멈추지 않도록 빈 맵으로 대체합니다.
                console.warn('[청구 PDF 좌표] 내장 데이터 해제 실패 → 추가 좌표 없이 진행합니다.', error);
                return {};
            });
        }
        return mapPromise;
    }
    const norm = value => String(value || '').toLowerCase().replace(/[\s*·:：()（）\/／]/g, '');
    const ALIASES = [
        [/^(성명|피보험자성명|본인성명|고객명|수익자성명|보험수익자|수익자|받으실분|청구자|계약자명|계약자)$/, 'insuredName'],
        [/^(연락처|휴대폰|휴대전화|휴대전화번호|전화번호|자택전화|직장전화|직장연락처)$/, 'phone'],
        [/^(주민번호|주민등록번호|실명번호|주민번호fc코드)$/, 'jumin'],
        [/^(피보험자생년월일|생년월일)$/, 'birthDate'],
        [/^(주소|주소우편수령지|실제거주지주소우편수령지|자택주소주1)$/, 'address'],
        [/^(하시는일|하시는일구체적|직업|직업직장명하시는일|직장직무|현재직업|직업직무)$/, 'job'],
        [/^(사고경위|사고내용|사고사유|사고발병경위|사고내원경위|질병사고내용)$/, 'content'],
        [/^(사고장소|사고장소질병제외|사고장소초진병원|장소)$/, 'accidentPlace'],
        [/^(진단명|병명|병명증상|진단명병명|진단명병명증상)$/, 'diseaseInfo'],
        [/^(병원명|병원명진료과|초진병원명|치료병원)$/, 'hospitalName'],
        [/^(본인차량번호|탑승차량번호|차량번호)$/, 'vehicleNumber'],
        [/^(은행명|은행|금융기관명|금융기관)$/, 'bankName'],
        [/^(계좌번호)$/, 'account'],
        [/^(예금주|예금주명)$/, 'accountHolder'],
        [/^(진료일자년도뒤에2자리|진료년도)$/, 'treatYear2'], [/^(진료월)$/, 'treatMonth'], [/^(진료일)$/, 'treatDay'],
        [/^(작성년도뒤에2자리)$/, 'writeYear2'], [/^(작성월)$/, 'writeMonth'], [/^(작성일)$/, 'writeDay'],
        [/^(동의날짜|동의날짜년)$/, 'writeYear'], [/^(동의날짜월)$/, 'writeMonth'], [/^(동의날짜일)$/, 'writeDay'],
        [/^(법정대리인성명)$/, 'legalRepName']
    ];
    // 폼에 직접 없는 값(생년월일·진료일 분리·작성일·법정대리인 성명)을 계산해서 추가합니다.
    function withDerived(fd) {
        const out = Object.assign({}, fd);
        const j = String(fd.jumin || '').replace(/[^0-9]/g, '');
        if (j.length >= 6) {
            const g = j.charAt(6);
            const century = ({ '1': '19', '2': '19', '5': '19', '6': '19', '9': '18', '0': '18' })[g] || (g ? '20' : '');
            out.birthDate = century ? `${century}${j.slice(0, 2)}.${j.slice(2, 4)}.${j.slice(4, 6)}` : `${j.slice(0, 2)}.${j.slice(2, 4)}.${j.slice(4, 6)}`;
        }
        const [ty, tm, td] = String(fd.treatDate || '').split('-');
        out.treatYear2 = ty ? ty.slice(2, 4) : ''; out.treatMonth = tm || ''; out.treatDay = td || '';
        const now = new Date();
        out.writeYear = String(now.getFullYear()); out.writeYear2 = out.writeYear.slice(2, 4);
        out.writeMonth = String(now.getMonth() + 1).padStart(2, '0'); out.writeDay = String(now.getDate()).padStart(2, '0');
        const usesBenType = fd.insuredUnder14 === '예' || (fd.sameAsInsured && fd.sameAsInsured !== '예');
        out.legalRepName = usesBenType ? (fd.contractorName || '') : '';
        return out;
    }
    // 전용 생성기(claim.js)가 이미 그리는 칸은 겹쳐 찍히지 않도록 칸 id로 건너뜁니다.
    // (현대해상 5페이지 본인 성명·동의날짜는 HYUNDAI_COORDS.page5가 그림)
    const LEGACY_SKIP_IDS = {
        hyundai: ['p5_t03', 'p5_n24', 'p5_n25', 'p5_n26']
    };
    function getFieldKey(item) {
        if (item.k) return item.k;
        const label = norm(item.label || item.v || '');
        for (const [pattern, key] of ALIASES) if (pattern.test(label)) return key;
        return '';
    }
    function getFieldValue(item, fd) {
        const key = getFieldKey(item);
        return key && Object.prototype.hasOwnProperty.call(fd, key) ? (fd[key] || '') : '';
    }
    window.applyClaimFormJsonCoordinates = async function (pdfDoc, fileKey, fd, font, rgb) {
        const all = await loadClaimFormMap();
        const company = all[fileKey];
        if (!company) {
            console.warn('[청구 PDF 좌표] 좌표 JSON에 보험사 키가 없어 건너뜁니다:', fileKey);
            return { fields: 0, checkboxes: 0 };
        }
        // 원본 JSON(company.pages) 및 압축 축약 JSON(직접 페이지 키) 모두 지원
        const pageData = company.pages || company;
        const pages = pdfDoc.getPages();
        fd = withDerived(fd || {});
        const skipIds = new Set(LEGACY_SKIP_IDS[fileKey] || []);
        const color = rgb(50/255,50/255,50/255);
        const legacyKeys = new Set(['insuredName','name','jumin','jumin1','jumin2','phone','job','bankName','account','accountHolder','content','treatYear2','treatMonth','treatDay','writeYear','writeYear2','writeMonth','writeDay']);
        let fieldsDrawn=0, checksDrawn=0;
        for (const pageNo of Object.keys(pageData)) {
            if (!/^\d+$/.test(pageNo)) continue;
            const pageIndex=Number(pageNo)-1, page=pages[pageIndex];
            if (!page) continue;
            const data=pageData[pageNo], size=page.getSize();
            for (const item of (data.fields || data.f || [])) {
                if (item.needsReview === true) continue;
                const fieldKey=getFieldKey(item);
                // 1페이지의 기존 전용 생성기에서 이미 출력하는 값은 중복 인쇄하지 않습니다.
                if (pageIndex===0 && legacyKeys.has(fieldKey)) continue;
                if (item.id && skipIds.has(item.id)) continue;
                const value=getFieldValue(item,fd);
                if (value==null || String(value).trim()==='') continue;
                const x=Number(item.x),y=Number(item.y),w=Number(item.w),h=Number(item.h);
                if (![x,y,w,h].every(Number.isFinite)||w<=0||h<=0||x<0||y<0||x+w>size.width+1||y+h>size.height+1) continue;
                const str=String(value).trim();
                let fs=Math.max(6,Math.min(11,h*0.68));
                while(fs>5.5 && font.widthOfTextAtSize(str,fs)>w-2) fs-=0.5;
                page.drawText(str,{x:x+1,y:y+Math.max(0,(h-fs)/2),size:fs,font,color,maxWidth:Math.max(1,w-2)});
                fieldsDrawn++;
            }
            for (const item of (data.checkboxes || data.c || [])) {
                if (item.needsReview===true) continue;
                const label=norm(item.label || item.v || '');
                if (!label || label.includes('동의') || label.includes('개인신용정보') || label.includes('고유식별정보') || label.includes('민감정보')) continue;
                // 선택 항목 전체를 양식 체크박스 라벨과 대조 (동의류는 위에서 제외)
                const notifyMethods = fd.notifyMethods === undefined || fd.notifyMethods === null
                    ? ['sms']
                    : (Array.isArray(fd.notifyMethods) ? fd.notifyMethods : String(fd.notifyMethods).split(',').map(v => v.trim()).filter(Boolean));
                const methodLabels = { sms: ['문자', '알림톡', 'sms', '스마트안내', '모바일안내장'], call: ['전화', '유선'], mail: ['우편', '서면'], email: ['이메일', 'email', '전자우편'], fax: ['팩스', 'fax'] };
                const wanted = new Set();
                if (fd.accidentType) {
                    wanted.add(norm(fd.accidentType));
                    if (fd.accidentType.includes('상해') || fd.accidentType.includes('교통')) wanted.add('재해');
                    if (fd.accidentType.includes('교통')) { wanted.add('교통'); wanted.add('교통상해'); wanted.add('재해교통'); }
                    if (fd.accidentType.includes('상해')) wanted.add('일반상해');
                }
                if (fd.accountType) {
                    wanted.add(norm(fd.accountType));
                    if (fd.accountType === '자동이체') wanted.add('자동이체계좌');
                    if (fd.accountType === '일반') { wanted.add('송금'); wanted.add('은행수령'); }
                }
                if (fd.compensationRecipient === '보험설계사') { wanted.add('보험설계사'); wanted.add('설계사'); wanted.add('담당설계사'); }
                else if (fd.compensationRecipient) { wanted.add('보험청구인'); wanted.add('청구인'); wanted.add('본인'); wanted.add('피보험자'); }
                notifyMethods.forEach(m => (methodLabels[m] || []).forEach(l => wanted.add(norm(l))));
                if (!notifyMethods.length) ['미신청', '거부', '신청하지않음', '안내거부'].forEach(l => wanted.add(norm(l)));
                if (fd.sameAsInsured === '예') { wanted.add('피보험자와동일'); wanted.add('동일'); }
                const selected = wanted.has(label);
                if (!selected) continue;
                const x=Number(item.x),y=Number(item.y),w=Number(item.w),h=Number(item.h);
                if (![x,y,w,h].every(Number.isFinite)||x<0||y<0||x+w>size.width+1||y+h>size.height+1) continue;
                const fs=Math.max(7,Math.min(11,h*1.15));
                page.drawText('V',{x:x+Math.max(0,(w-fs)/2),y:y+Math.max(0,(h-fs)/2),size:fs,font,color});
                checksDrawn++;
            }
        }
        console.info('[청구 PDF 좌표 적용]',fileKey,{fields:fieldsDrawn,checkboxes:checksDrawn,totalPages:pages.length});
        return {fields:fieldsDrawn,checkboxes:checksDrawn};
    };
})();
