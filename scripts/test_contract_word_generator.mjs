import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';

import {
  CONTRACT_FEE_BASIS,
  CONTRACT_TAX_OPTIONS,
  SIG_ANCHOR_PARTY_A,
  SIG_ANCHOR_PARTY_B,
  buildBilingualContractMergeContext,
  buildCanonicalContractIntegrityString,
  computePayrollTaxAndPayout,
  convertUsdToVnd,
  convertVndToUsd,
  extractPlaceholdersFromXmlText,
  normalizeHourlyAndSessionRatesFromProfile,
  prefillContractFormFromTeacher,
  resolveWithholdingTaxRate,
  sanitizeXmlSafeText,
  validateContractForDirectorSubmission,
} from '../src/modules/contracts/models/contractTemplate.model.js';
import {
  computeSha256Hex,
  injectSignaturesIntoDocxZip,
  isValidPngBytes,
  readPngDimensions,
} from '../src/modules/contracts/models/contractDocxInjector.model.js';

// Real 4x2 transparent PNG binary in Base64 for testing PNG IHDR parsing & OpenXML embedding
const REAL_MINI_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAYAAAB/qH1jAAAADklEQVR42mNk+M9QzwAEAAmGAYCF+yOnAAAAAElFTkSuQmCC';

const TEMPLATE_PATH = path.resolve(
  '/Volumes/DATA/projects/ThiEducation/public/templates/Hop_Dong_Dich_Vu_Giang_Day_Song_Ngu_LAK_Education.template.docx'
);

test('1. Inspect official LAK bilingual .template.docx: 100% valid placeholders + ISO/IEC 29500-3 mc:Ignorable namespaces', () => {
  assert.ok(fs.existsSync(TEMPLATE_PATH), 'Official .template.docx must exist');
  const buf = fs.readFileSync(TEMPLATE_PATH);
  const zip = new PizZip(buf);
  const docXml = zip.file('word/document.xml').asText();

  const inspection = extractPlaceholdersFromXmlText(docXml);
  assert.equal(inspection.valid, true, `Syntax errors found: ${inspection.syntaxErrors.join(', ')}`);
  assert.equal(inspection.customTags.length, 0, `Unexpected custom tags: ${inspection.customTags.join(', ')}`);
  assert.ok(inspection.knownTags.includes('contract_no'));
  assert.ok(inspection.knownTags.includes('hourly_rate_vnd'));
  assert.ok(inspection.knownTags.includes('hourly_rate_usd'));
  assert.ok(inspection.knownTags.includes('bir_2303_no_vi'));
  assert.ok(inspection.knownTags.includes('bank_swift_code'));
  assert.ok(inspection.knownTags.includes('party_a_signature_slot'));
  assert.ok(inspection.knownTags.includes('party_b_signature_slot'));

  // Strict XML namespace verification via Python ElementTree (fails on any undeclared mc:Ignorable prefix — BUG-06)
  const pyCheck = execFileSync(
    'python3',
    [
      '-c',
      `import sys, zipfile, xml.etree.ElementTree as ET
with zipfile.ZipFile(sys.argv[1]) as z:
    raw = z.read('word/document.xml').decode('utf-8')
root = ET.fromstring(raw)
mc_attr = [v for k, v in root.attrib.items() if k.endswith('Ignorable')]
assert mc_attr, 'Missing mc:Ignorable attribute'
for pfx in mc_attr[0].split():
    assert f'xmlns:{pfx}=' in raw[:3500], f'Missing xmlns:{pfx} declaration on w:document!'
print('XML_NS_OK')`,
      TEMPLATE_PATH,
    ],
    { encoding: 'utf8' }
  ).trim();
  assert.equal(pyCheck, 'XML_NS_OK');
});

test('2. Auto-prefill from Teacher profile + legacy 2h session rate guard (BUG-03) + 2-way VND <-> USD & BIR 2303 tax', () => {
  // Teacher GV830 with legacy users.hourlyRate = 450,000 (which represents 2-hour session rate in LAK DB!)
  const gv830Legacy = {
    id: 'GV830',
    name: 'Aira Mae Santos',
    englishName: 'Teacher Aira',
    email: 'aira.santos@gmail.com',
    nationality: '🇵🇭 Philippines',
    idCardNumber: 'P9823412A',
    address: '142 Ayala Ave, Makati, Philippines',
    city: 'Philippines', // BUG-24: country-only city must not duplicate ', Philippines, Philippines'
    certificate: 'TESOL 120h',
    hourlyRate: 450000,
  };

  const prefilled = prefillContractFormFromTeacher(
    gv830Legacy,
    null,
    [{ contractNo: '004/2026/HĐDV-LAK' }],
    '2026-12-10'
  );
  assert.equal(prefilled.contractNo, '005/2026/HĐDV-LAK');
  assert.equal(prefilled.teacherFullName, 'Aira Mae Santos');
  assert.equal(prefilled.nationalityVi, 'Philippines');
  assert.equal(prefilled.nationalityEn, 'Philippines');
  assert.equal(prefilled.passportNo, 'P9823412A');
  assert.equal(prefilled.residentialAddress, '142 Ayala Ave, Makati, Philippines');
  assert.equal(prefilled.bankAccountHolder, 'AIRA MAE SANTOS');
  assert.equal(prefilled.hourlyRateVnd, 225000, 'Legacy 450k 2h rate must normalize to 225k/hr');
  assert.equal(prefilled.ratePerSession, 450000, '2h session rate must remain 450k (0% payroll doubling)');
  assert.equal(prefilled.hourlyRateUsd, 9);
  assert.equal(prefilled.withholdingTaxRate, 20);

  // Teacher GV952 (Maj) with legacy users.hourlyRate = 667,000 -> 333,500/hr & 667,000/session
  const gv952Rates = normalizeHourlyAndSessionRatesFromProfile({ hourlyRate: 667000 }, null, 2);
  assert.equal(gv952Rates.hourlyRateVnd, 333500);
  assert.equal(gv952Rates.ratePerSession, 667000);

  assert.equal(convertVndToUsd(250000, 25000), 10);
  assert.equal(convertUsdToVnd(9.5, 25000), 237500);
  assert.equal(resolveWithholdingTaxRate(true, 'BIR-2303-998877'), 5);
  assert.equal(resolveWithholdingTaxRate(false, ''), 20);

  // Validation rejects missing USD, FX discrepancy (BUG-13), and duplicate contractNo (BUG-14)
  const validDraft = {
    ...prefilled,
    passportIssueDate: '2023-05-18',
    bankName: 'BDO Unibank',
    bankSwiftCode: 'BNORPHMM',
    bankAccountNo: '004281928374',
  };
  assert.equal(validateContractForDirectorSubmission(validDraft, true, []).valid, true);

  const fxMismatch = validateContractForDirectorSubmission(
    { ...validDraft, hourlyRateUsd: 25 }, // 225,000 / 25,000 = 9 USD, so 25 USD is inconsistent!
    true,
    []
  );
  assert.equal(fxMismatch.valid, false);
  assert.ok(fxMismatch.errors.some((e) => e.toLowerCase().includes('mismatch') || e.includes('USD')));

  const dupNo = validateContractForDirectorSubmission(
    validDraft,
    true,
    [{ id: 'HD-OTHER', contractNo: '005/2026/HĐDV-LAK' }]
  );
  assert.equal(dupNo.valid, false);
  assert.ok(dupNo.errors.some((e) => e.includes('005/2026/HĐDV-LAK')));
});

test('3. Full end-to-end Word .docx merge + XML 1.0 control-char stripping (BUG-16) + dual PNG signature injection', async () => {
  const buf = fs.readFileSync(TEMPLATE_PATH);
  const zip = new PizZip(buf);

  const contractRecord = {
    id: 'HD-2026-009',
    contractNo: '009/2026/HĐDV-LAK',
    signDate: '2026-12-10',
    termMonths: 12,
    teacherId: 'GV830',
    teacherFullName: 'Aira Mae Santos\x0b\x0c', // BUG-16: Pasted vertical-tab / form-feed control chars
    nationalityVi: 'Philippines',
    nationalityEn: 'Philippines',
    passportNo: 'P9823412A',
    passportIssueDate: '2023-05-18',
    hasBir2303: true,
    birForm2303No: '2303-PH-8849201',
    residentialAddress: '142 Ayala Ave, Makati,\x07 Metro Manila, Philippines',
    teachingCertificate: 'TESOL 120h International',
    bankAccountHolder: 'AIRA MAE SANTOS',
    bankAccountNo: '004281928374',
    bankName: 'BDO Unibank, Inc.',
    bankSwiftCode: 'BNORPHMM',
    hourlyRateVnd: 225000,
    usdExchangeRate: 25000,
    hourlyRateUsd: 9,
    customMergeValues: { bonus_clause: 'Standard\x00' },
    directorSignatureDataUrl: REAL_MINI_PNG_DATA_URL,
    directorSignedAt: '2026-12-10T13:30:00.000Z',
    teacherSignatureDataUrl: REAL_MINI_PNG_DATA_URL,
    teacherSignedAt: '2026-12-10T14:15:00.000Z',
  };

  assert.equal(sanitizeXmlSafeText('A\x00B\x0bC\x1fD\nE'), 'A B\nC D\nE');

  const doc = new Docxtemplater(zip, {
    delimiters: { start: '{{', end: '}}' },
    paragraphLoop: true,
    linebreaks: true,
    parser: (tag) => ({
      get: (scope) => {
        const key = String(tag || '').trim();
        return scope && scope[key] !== undefined && scope[key] !== null ? scope[key] : '';
      },
    }),
    nullGetter: () => '',
  });
  const ctx = buildBilingualContractMergeContext(contractRecord);
  doc.render(ctx);

  const renderedZip = doc.getZip();
  injectSignaturesIntoDocxZip(renderedZip, {
    partyASignatureDataUrl: contractRecord.directorSignatureDataUrl,
    partyBSignatureDataUrl: contractRecord.teacherSignatureDataUrl,
  });

  const outBytes = renderedZip.generate({ type: 'uint8array' });
  assert.ok(outBytes.byteLength > 25000, 'Generated .docx binary must be non-trivial');

  // Re-open generated .docx binary & parse strictly via Python ElementTree to guarantee 100% valid XML 1.0!
  const tmpOut = path.join(os.tmpdir(), `lak_unit_test_${Date.now()}.docx`);
  fs.writeFileSync(tmpOut, outBytes);
  try {
    const pyVerify = execFileSync(
      'python3',
      [
        '-c',
        `import sys, zipfile, xml.etree.ElementTree as ET
with zipfile.ZipFile(sys.argv[1]) as z:
    for name in z.namelist():
        if name.endswith('.xml') or name.endswith('.rels'):
            ET.fromstring(z.read(name))
print('ALL_XML_PARTS_VALID')`,
        tmpOut,
      ],
      { encoding: 'utf8' }
    ).trim();
    assert.equal(pyVerify, 'ALL_XML_PARTS_VALID');
  } finally {
    fs.rmSync(tmpOut, { force: true });
  }

  const verifyZip = new PizZip(outBytes);
  const outXml = verifyZip.file('word/document.xml').asText();
  const relsXml = verifyZip.file('word/_rels/document.xml.rels').asText();

  assert.ok(!outXml.includes('{{'), 'Zero unmerged {{ tags allowed');
  assert.ok(!outXml.includes('}}'), 'Zero unmerged }} tags allowed');
  assert.ok(!outXml.includes('……'), 'Zero dotted blanks …… allowed');
  assert.ok(!outXml.includes('[Date]'), 'Zero [Date] placeholders allowed');

  assert.ok(outXml.includes('009/2026/HĐDV-LAK'));
  assert.ok(outXml.includes('December 10, 2026'));
  assert.ok(outXml.includes('225,000 VNĐ (tương đương 9 USD)'));
  assert.ok(outXml.includes('225,000 VND (equivalent to 9 USD)'));
  assert.ok(outXml.includes('2303-PH-8849201'));
  assert.ok(outXml.includes('BNORPHMM'));
  assert.ok(outXml.includes('AIRA MAE SANTOS'));

  const sigAFile = verifyZip.file('word/media/sig_party_a.png');
  const sigBFile = verifyZip.file('word/media/sig_party_b.png');
  assert.ok(sigAFile, 'sig_party_a.png must be embedded in word/media/');
  assert.ok(sigBFile, 'sig_party_b.png must be embedded in word/media/');
  assert.equal(isValidPngBytes(sigAFile.asUint8Array()), true);
  const dims = readPngDimensions(sigAFile.asUint8Array());
  assert.deepEqual(dims, { width: 4, height: 2 });
  assert.ok(relsXml.includes('rIdLakSigPartyA'));
  assert.ok(relsXml.includes('rIdLakSigPartyB'));
  assert.ok(outXml.includes('r:embed="rIdLakSigPartyA"'));
  assert.ok(outXml.includes('r:embed="rIdLakSigPartyB"'));

  const hash = await computeSha256Hex(outBytes);
  assert.equal(hash.length, 64);
});

test('4. Inline <w:t> anchor splitting + non-PNG rejection + canonical hash covers templateId & customMergeValues (BUG-06/08/15)', () => {
  const customZip = new PizZip();
  customZip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>'
  );
  // Anchor shares <w:t> run with surrounding text & self-closing .rels
  customZip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body><w:p><w:r><w:t>Party A Sign: ${SIG_ANCHOR_PARTY_A} (Stamp)</w:t></w:r></w:p><w:p><w:r><w:t>${SIG_ANCHOR_PARTY_B}</w:t></w:r></w:p></w:body></w:document>`
  );
  customZip.file(
    'word/_rels/document.xml.rels',
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>'
  );

  // Pass valid PNG for Party A and forged non-PNG bytes ("hello") for Party B
  injectSignaturesIntoDocxZip(customZip, {
    partyASignatureDataUrl: REAL_MINI_PNG_DATA_URL,
    partyBSignatureDataUrl: 'data:image/png;base64,aGVsbG8=',
  });

  const xml = customZip.file('word/document.xml').asText();
  assert.ok(xml.includes('Party A Sign: '), 'Prefix text in shared <w:t> must be preserved');
  assert.ok(xml.includes(' (Stamp)'), 'Suffix text in shared <w:t> must be preserved');
  assert.ok(xml.includes('r:embed="rIdLakSigPartyA"'), 'Inline Party A signature drawing must be injected');
  assert.ok(!xml.includes(SIG_ANCHOR_PARTY_A));
  assert.ok(!xml.includes(SIG_ANCHOR_PARTY_B), 'Invalid Party B anchor must be stripped cleanly');
  assert.equal(customZip.file('word/media/sig_party_b.png'), null, 'Non-PNG payload must not be embedded');

  // Canonical integrity string changes when templateId or customMergeValues change (BUG-08)
  const baseRec = { contractNo: '001', teacherId: 'GV830', templateId: 'TPL_A', customMergeValues: { x: '1' } };
  const s1 = buildCanonicalContractIntegrityString(baseRec);
  const s2 = buildCanonicalContractIntegrityString({ ...baseRec, templateId: 'TPL_B' });
  const s3 = buildCanonicalContractIntegrityString({ ...baseRec, customMergeValues: { x: '2' } });
  assert.notEqual(s1, s2);
  assert.notEqual(s1, s3);
});

const V22_TEMPLATE_PATH = path.resolve(
  '/Volumes/DATA/projects/ThiEducation/public/templates/Hop_Dong_Dich_Vu_Giang_Day_Online_Chuan_Luat_VN_2026_V2.2.template.docx'
);

test('5. V2.2 2026 Legal Standard + DPA Annex (.template.docx): 46 single-run tags, A/B/C & Gross/Net checkboxes, 4 unique PNG signature drawings (FT-20261216-01)', () => {
  assert.ok(fs.existsSync(V22_TEMPLATE_PATH), 'V2.2 .template.docx must exist');
  const tplBuf = fs.readFileSync(V22_TEMPLATE_PATH);
  const tplZip = new PizZip(tplBuf);
  const tplXml = tplZip.file('word/document.xml').asText();

  const inspection = extractPlaceholdersFromXmlText(tplXml);
  assert.equal(inspection.valid, true, `V2.2 syntax errors: ${inspection.syntaxErrors.join(', ')}`);
  assert.equal(inspection.customTags.length, 0, `Unexpected custom tags in V2.2: ${inspection.customTags.join(', ')}`);
  assert.equal(inspection.knownTags.length, 46, 'V2.2 must declare all 46 legal & DPA merge tags');

  // Test all 3 Tax Options (A: 0% DTA, B: 5% BIR 2303, C: 20% PIT) & Gross/Net checkboxes for Teacher Maj (GV952)
  const cases = [
    {
      taxOption: CONTRACT_TAX_OPTIONS.OPTION_A_DTA_0,
      feeBasis: CONTRACT_FEE_BASIS.GROSS,
      corReferenceNo: 'BIR-COR-2026-8812',
      birForm2303No: '',
      expectedTaxRate: '0',
    },
    {
      taxOption: CONTRACT_TAX_OPTIONS.OPTION_B_BIR_5,
      feeBasis: CONTRACT_FEE_BASIS.GROSS,
      corReferenceNo: '',
      birForm2303No: '2303-PH-7745120',
      expectedTaxRate: '5',
    },
    {
      taxOption: CONTRACT_TAX_OPTIONS.OPTION_C_PIT_20,
      feeBasis: CONTRACT_FEE_BASIS.NET,
      corReferenceNo: '',
      birForm2303No: '',
      expectedTaxRate: '20',
    },
  ];

  for (const tc of cases) {
    const zip = new PizZip(tplBuf);
    const doc = new Docxtemplater(zip, {
      delimiters: { start: '{{', end: '}}' },
      paragraphLoop: true,
      linebreaks: true,
      nullGetter: () => '',
    });

    const majRecord = {
      id: 'HD-2026-101',
      templateId: 'TPL_HDDV_LAK_2026_V22_DPA',
      contractNo: '101/2026/HĐDV-LAK',
      signDate: '2026-12-16',
      termMonths: 12,
      teacherId: 'GV952',
      teacherName: 'Teacher Maj',
      teacherEnglishName: 'Teacher Maj',
      teacherFullName: 'MARJORIE PAGUNTALAN',
      teacherEmail: 'paguntalan.marjorie05@gmail.com',
      teacherPhone: '+63 949 494 4754',
      nationalityVi: 'Philippines',
      nationalityEn: 'Philippines', // V2.2 auto-maps to 'Filipino'
      passportNo: 'P9284710C',
      passportIssueDate: '2024-03-12',
      passportExpiryDate: '2034-03-11',
      residentialAddress: '28 Emerald Ave, Ortigas Center, Pasig City 1605, Philippines',
      teachingCertificate: 'TESOL 120-Hour & CELTA Certified (ID: CELTA-PH-9021)',
      bankAccountHolder: 'MARJORIE PAGUNTALAN',
      bankAccountNo: '007491827365',
      bankName: 'BDO Unibank, Inc. — Ortigas Branch',
      bankSwiftCode: 'BNORPHMM',
      hourlyRateVnd: 333500,
      sessionHours: 2,
      ratePerSession: 667000,
      feeBasis: tc.feeBasis,
      taxOption: tc.taxOption,
      corReferenceNo: tc.corReferenceNo,
      hasBir2303: tc.taxOption === CONTRACT_TAX_OPTIONS.OPTION_B_BIR_5,
      birForm2303No: tc.birForm2303No,
      directorSignatureDataUrl: REAL_MINI_PNG_DATA_URL,
      directorSignedAt: '2026-12-16T08:00:00.000Z',
      teacherSignatureDataUrl: REAL_MINI_PNG_DATA_URL,
      teacherSignedAt: '2026-12-16T09:00:00.000Z',
    };

    const ctx = buildBilingualContractMergeContext(majRecord);
    assert.equal(ctx.nationality_en, 'Filipino');
    assert.equal(ctx.hourly_rate_vnd, '333,500');
    assert.equal(ctx.session_rate_vnd, '667,000');
    assert.equal(ctx.withholding_tax_rate, tc.expectedTaxRate);

    // Exactly 1 checked box in Fee Basis (VI+EN) and 1 checked box in Tax Option (VI+EN)
    const feeCheckedCount = [ctx.chk_fee_gross, ctx.chk_fee_net].filter((x) => x === '☑').length;
    const taxCheckedCount = [ctx.chk_tax_opt_a, ctx.chk_tax_opt_b, ctx.chk_tax_opt_c].filter((x) => x === '☑').length;
    assert.equal(feeCheckedCount, 1);
    assert.equal(taxCheckedCount, 1);

    doc.render(ctx);
    const renderedZip = doc.getZip();
    injectSignaturesIntoDocxZip(renderedZip, {
      partyASignatureDataUrl: majRecord.directorSignatureDataUrl,
      partyBSignatureDataUrl: majRecord.teacherSignatureDataUrl,
    });

    const outBytes = renderedZip.generate({ type: 'uint8array' });
    const verifyZip = new PizZip(outBytes);
    const outXml = verifyZip.file('word/document.xml').asText();

    assert.ok(!outXml.includes('{{') && !outXml.includes('}}'), 'Zero unmerged braces');
    assert.ok(!outXml.includes('[___]') && !outXml.includes('……'), 'Zero leftover brackets/dots');
    assert.ok(outXml.includes('MARJORIE PAGUNTALAN'));
    assert.ok(outXml.includes('333,500'));
    assert.ok(outXml.includes('667,000'));
    assert.ok(outXml.includes('Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15'));
    assert.ok(outXml.includes('Trung tâm Trọng tài Quốc tế Việt Nam (VIAC)'));
    assert.ok(outXml.includes('PHỤ LỤC 01: THỎA THUẬN XỬ LÝ'));

    // Both Main Agreement AND Annex 01 DPA have Party A & Party B signatures => 4 <wp:docPr> with unique IDs!
    const docPrIds = [...outXml.matchAll(/<wp:docPr id="(\d+)"/g)].map((m) => m[1]);
    assert.equal(docPrIds.length, 4, 'Expected 4 embedded signature drawings (2 Main + 2 DPA Annex)');
    assert.equal(new Set(docPrIds).size, 4, 'All 4 OpenXML wp:docPr IDs must be strictly unique');
  }
});

test('6. Payroll Gross vs Net (Gross-up) x 0%/5%/20% exact single-dong matrix for 667,000 VND 2h session (V2.2.1 PATCH 01/06)', () => {
  const g0 = computePayrollTaxAndPayout({ baseAmount: 667000, pitRate: 0, feeBasis: 'GROSS' });
  assert.equal(g0.companyTotalOutlayBeforeVat, 667000);
  assert.equal(g0.pitAmount, 0);
  assert.equal(g0.netAfterTaxPayout, 667000);

  const g5 = computePayrollTaxAndPayout({ baseAmount: 667000, pitRate: 5, feeBasis: 'GROSS' });
  assert.equal(g5.companyTotalOutlayBeforeVat, 667000);
  assert.equal(g5.pitAmount, 33350);
  assert.equal(g5.netAfterTaxPayout, 633650);

  const g20 = computePayrollTaxAndPayout({ baseAmount: 667000, pitRate: 20, feeBasis: 'GROSS' });
  assert.equal(g20.companyTotalOutlayBeforeVat, 667000);
  assert.equal(g20.pitAmount, 133400);
  assert.equal(g20.netAfterTaxPayout, 533600);

  const n0 = computePayrollTaxAndPayout({ baseAmount: 667000, pitRate: 0, feeBasis: 'NET' });
  assert.equal(n0.companyTotalOutlayBeforeVat, 667000);
  assert.equal(n0.pitAmount, 0);
  assert.equal(n0.netAfterTaxPayout, 667000);

  const n5 = computePayrollTaxAndPayout({ baseAmount: 667000, pitRate: 5, feeBasis: 'NET' });
  assert.equal(n5.companyTotalOutlayBeforeVat, 702105);
  assert.equal(n5.pitAmount, 35105);
  assert.equal(n5.netAfterTaxPayout, 667000);

  const n20 = computePayrollTaxAndPayout({ baseAmount: 667000, pitRate: 20, feeBasis: 'NET' });
  assert.equal(n20.companyTotalOutlayBeforeVat, 833750);
  assert.equal(n20.pitAmount, 166750);
  assert.equal(n20.netAfterTaxPayout, 667000);
});
