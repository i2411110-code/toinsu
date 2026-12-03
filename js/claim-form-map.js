// 보험사별 원본 PDF 좌표 JSON 로더 및 자동 기입 연결
// 좌표는 업로드된 claim_forms_firebase.json에서 needsReview=false인 항목만 선별했습니다.
(function () {
    let mapPromise;
    async function loadClaimFormMap() {
        if (!mapPromise) {
            mapPromise = fetch('./forms/claim-form-map.json.gz.b64')
                .then(r => {
                    if (!r.ok) throw new Error('보험사별 PDF 좌표 파일을 불러오지 못했습니다.');
                    return r.text();
                })
                .then(encoded => {
                    const binary = atob(encoded.trim());
                    const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
                    if (typeof DecompressionStream === 'undefined') {
                        throw new Error('이 브라우저는 PDF 좌표 압축 해제를 지원하지 않습니다.');
                    }
                    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
                    return new Response(stream).json();
                }).catch(error => {
                    console.error('[청구 PDF 좌표] JSON 좌표 로드 실패. 기존 좌표로 계속 진행합니다.', error);
                    return {};
                });
        }
        return mapPromise;
    }

    const norm = value => String(value || '').replace(/[\\s*·:：()（）]/g, '').toLowerCase();

    window.applyClaimFormJsonCoordinates = async function (pdfDoc, fileKey, fd, font, rgb) {
        const all = await loadClaimFormMap();
        const companyMap = all[fileKey];
        if (!companyMap) {
            console.info('[청구 PDF 좌표] 추가 JSON 좌표 없음:', fileKey);
            return { fields: 0, checkboxes: 0 };
        }

        const pages = pdfDoc.getPages();
        const values = {
            phone: fd.phone,
            job: fd.job,
            address: fd.address,
            bankName: fd.bankName,
            account: fd.account,
            accountHolder: fd.accountHolder,
            content: fd.content,
            accidentPlace: fd.accidentPlace,
            diseaseInfo: fd.diseaseInfo,
            hospitalName: fd.hospitalName,
            vehicleNumber: fd.vehicleNumber
        };
        // 첫 페이지의 기존 전용 생성 로직과 겹치는 필드는 보조 매핑에서 제외합니다.
        const legacyFirstPageKeys = new Set([
            'phone', 'job', 'bankName', 'account', 'accountHolder', 'content'
        ]);
        const textColor = rgb(50 / 255, 50 / 255, 50 / 255);
        const checkColor = rgb(50 / 255, 50 / 255, 50 / 255);
        let fieldCount = 0;
        let checkboxCount = 0;

        Object.keys(companyMap).forEach(pageNo => {
            const pageIndex = Number(pageNo) - 1;
            const page = pages[pageIndex];
            if (!page) return;
            const pageMap = companyMap[pageNo];
            const size = page.getSize();

            (pageMap.f || []).forEach(item => {
                const value = values[item.k];
                if (value == null || String(value).trim() === '') return;
                if (pageIndex === 0 && legacyFirstPageKeys.has(item.k)) return;

                const x = Number(item.x), y = Number(item.y);
                const w = Number(item.w), h = Number(item.h);
                if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return;
                if (x < 0 || y < 0 || x + w > size.width + 1 || y + h > size.height + 1) return;

                const text = String(value).trim();
                let fontSize = Math.max(6, Math.min(11, h * 0.68));
                while (fontSize > 5.5 && font.widthOfTextAtSize(text, fontSize) > w - 2) {
                    fontSize -= 0.5;
                }
                page.drawText(text, {
                    x: x + 1,
                    y: y + Math.max(0, (h - fontSize) / 2),
                    size: fontSize,
                    font,
                    color: textColor,
                    maxWidth: Math.max(1, w - 2)
                });
                fieldCount++;
            });

            (pageMap.c || []).forEach(item => {
                // 체크박스는 사용자가 선택한 사고유형/계좌유형과 정확히 일치할 때만 표시합니다.
                // 동의함/동의하지 않음 등 개인정보 동의 항목은 자동 체크하지 않습니다.
                const label = norm(item.v);
                const selected = [fd.accidentType, fd.accountType]
                    .filter(Boolean).some(v => norm(v) === label);
                if (!selected) return;

                const x = Number(item.x), y = Number(item.y);
                const w = Number(item.w), h = Number(item.h);
                if (![x, y, w, h].every(Number.isFinite) || x < 0 || y < 0 ||
                    x + w > size.width + 1 || y + h > size.height + 1) return;
                const markSize = Math.max(7, Math.min(11, h * 1.25));
                page.drawText('V', {
                    x: x + Math.max(0, (w - markSize) / 2),
                    y: y + Math.max(0, (h - markSize) / 2),
                    size: markSize,
                    font,
                    color: checkColor
                });
                checkboxCount++;
            });
        });

        console.info('[청구 PDF JSON 좌표 적용]', fileKey, { fields: fieldCount, checkboxes: checkboxCount });
        return { fields: fieldCount, checkboxes: checkboxCount };
    };
})();
