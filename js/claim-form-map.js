// 보험사별 PDF 좌표 JSON 로더 및 실제 폼 데이터 연결
(function () {
    let mapPromise;
    // Vercel 배포에서 forms 정적 파일이 누락되거나 fetch가 차단되는 문제를 피하기 위해
    // 좌표 데이터(Base64 gzip)를 로더에 내장합니다.
    const embeddedMapBase64 = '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';
    async function loadClaimFormMap() {
        if (!mapPromise) {
            mapPromise = Promise.resolve().then(() => {
                const bytes = Uint8Array.from(atob(embeddedMapBase64), ch => ch.charCodeAt(0));
                if (typeof DecompressionStream === 'undefined') throw new Error('압축 해제를 지원하지 않는 브라우저입니다.');
                return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
            }).catch(error => { console.error('[청구 PDF 좌표] 내장 데이터 해제 실패', error); mapPromise = null; throw error; });
        }
        return mapPromise;
    }
    const norm = value => String(value || '').toLowerCase().replace(/[\s*·:：()（）\/／]/g, '');
    const ALIASES = [
        [/^(성명|성명|피보험자성명|고객명|수익자성명|보험수익자|수익자|받으실분|청구자|계약자명|계약자)$/, 'insuredName'],
        [/^(연락처|휴대폰|휴대전화|휴대전화번호|전화번호|자택전화|직장전화|직장연락처)$/, 'phone'],
        [/^(주민번호|주민등록번호|실명번호|주민번호fc코드)$/, 'jumin'],
        [/^(주소|주소우편수령지|실제거주지주소우편수령지|자택주소주1)$/, 'address'],
        [/^(하시는일|하시는일구체적|직업|직업직장명하시는일|직장직무|현재직업|직업직무)$/, 'job'],
        [/^(사고경위|사고내용|사고사유|사고발병경위|사고내원경위)$/, 'content'],
        [/^(사고장소|사고장소질병제외|사고장소초진병원|장소)$/, 'accidentPlace'],
        [/^(진단명|병명|병명증상|진단명병명|진단명병명증상)$/, 'diseaseInfo'],
        [/^(병원명|병원명진료과|초진병원명|치료병원)$/, 'hospitalName'],
        [/^(본인차량번호|탑승차량번호|차량번호)$/, 'vehicleNumber'],
        [/^(은행명|은행|금융기관명|금융기관)$/, 'bankName'],
        [/^(계좌번호)$/, 'account'],
        [/^(예금주|예금주명)$/, 'accountHolder']
    ];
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
        if (!company) throw new Error('좌표 JSON에서 보험사 키를 찾지 못했습니다: ' + fileKey);
        // 원본 JSON(company.pages) 및 압축 축약 JSON(직접 페이지 키) 모두 지원
        const pageData = company.pages || company;
        const pages = pdfDoc.getPages();
        const color = rgb(50/255,50/255,50/255);
        const legacyKeys = new Set(['insuredName','name','jumin','jumin1','jumin2','phone','job','bankName','account','accountHolder','content']);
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
                const selected=[fd.accidentType,fd.accountType].filter(Boolean).some(v=>norm(v)===label);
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
