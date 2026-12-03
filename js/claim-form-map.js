// 보험사별 PDF 좌표 JSON 로더 및 실제 폼 데이터 연결
(function () {
    let mapPromise;
    // 문서 URL이 하위 경로/라우트에서 열려도 스크립트 위치 기준으로 forms 경로를 계산합니다.
    const scriptBaseUrl = document.currentScript ? document.currentScript.src : new URL('./js/claim-form-map.js', document.baseURI).href;
    const coordinateMapUrl = new URL('../forms/claim-form-map.json.gz.b64?v=20261203-4', scriptBaseUrl).href;
    async function loadClaimFormMap() {
        if (!mapPromise) {
            mapPromise = fetch(coordinateMapUrl, { cache: 'no-store' })
                .then(r => { if (!r.ok) throw new Error(`보험사별 PDF 좌표 파일 로드 실패: HTTP ${r.status} ${r.url}`); return r.text(); })
                .then(encoded => {
                    const bytes = Uint8Array.from(atob(encoded.trim()), ch => ch.charCodeAt(0));
                    if (typeof DecompressionStream === 'undefined') throw new Error('압축 해제를 지원하지 않는 브라우저입니다.');
                    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
                })
                .catch(error => { console.error('[청구 PDF 좌표] 로드 실패', { url: coordinateMapUrl, page: location.href, script: scriptBaseUrl, error }); mapPromise = null; throw error; });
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
