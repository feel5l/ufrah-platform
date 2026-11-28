// End-to-end journey in an isolated Chromium. Needs a running server (see tests/run-e2e.mjs).
function loadPlaywright() {
  for (const name of ['playwright-core', 'playwright']) {
    try { return require(name); } catch { /* try next */ }
  }
  console.error('Playwright غير مثبت. ثبّت playwright-core أو playwright (مثال: npm i -D playwright && npx playwright install chromium).');
  process.exit(2);
}
const { chromium } = loadPlaywright();
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const extra = require('./e2e-p3-checks.cjs');
const plus = require('./e2e-p3-plus-checks.cjs');
if (process.env.P3_FINAL_GATE && process.env.WUFRAH_E2E_RESUME) throw new Error('P3 requires a complete non-resumed journey.');
const ORIGIN = process.env.WUFRAH_URL || 'http://127.0.0.1:3000';
const KEY = 'wufrah-source-demo-v3';
const OLD_KEYS = ['wufrah-source-demo-v1', 'wufrah-source-demo-v2'];
const browserReport = { startedAt: new Date().toISOString(), finishedAt: null, mode: process.env.WUFRAH_E2E_RESUME || 'complete',
  passed: 0, failed: 0, skipped: 0, checks: [], unverified: ['Real iPhone/Safari', 'QR scan on independent physical device', 'Full offline reload/PWA', 'Full WCAG audit', 'Agricultural validity and field impact'] };
let activePage;
const saveReport = () => { if (process.env.WUFRAH_GATE_DIR) fs.writeFileSync(path.join(process.env.WUFRAH_GATE_DIR, 'browser-result.json'), JSON.stringify(browserReport, null, 2)); };
const log = (label) => { browserReport.passed++; browserReport.checks.push({ label, status: 'passed', at: new Date().toISOString() }); console.log('PASS', label); saveReport(); };
const ymd = days => new Date(Date.now() + days * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
// Riyadh is UTC+3 all year.
const riyadh = hours => { const d = new Date(Date.now() + hours * 3600000 + 3 * 3600000); return { date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 16) }; };
async function fillHarvest(target, hoursAgo) { const h = riyadh(-hoursAgo); await target.getByTestId('surplus-harvest').fill(h.date); await target.getByTestId('surplus-harvest-time').fill(h.time); }

(async () => {
  const launch = { headless: true, args: ['--no-sandbox'] };
  if (process.env.CHROMIUM_PATH) launch.executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(launch);
  browserReport.chromium = browser.version();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ar-SA', acceptDownloads: true });
  context.setDefaultTimeout(12000);
  const page = await context.newPage(); const pageErrors = [];
  activePage = page;
  page.on('pageerror', e => pageErrors.push(e.message));
  const go = async path => { await page.goto(ORIGIN + path, { waitUntil: 'networkidle' }); };
  const state = async () => JSON.parse(await page.evaluate(key => localStorage.getItem(key), KEY));
  const testid = id => page.getByTestId(id);
  let data, protectedRaw;

  if (!['lab', 'mobile'].includes(process.env.WUFRAH_E2E_RESUME)) {
  // 1) محاكي الشلال الزمني
  if (process.env.WUFRAH_E2E_RESUME === 'quarantine') {
    await go('/routing'); await testid('routing-check-mold').check(); await testid('run-routing').click();
    assert.match(await testid('routing-error').innerText(), /عزل/);
    assert.equal(await testid('routing-stage-1').count(), 0);
    log('إعادة فحص موضع الفشل فقط: عزل الاشتباه بالتلف بلا خطة حيوية، ثم استكمال بقية الرحلة غير المنفذة');
  } else {
  await go('/routing');
  if (process.env.WUFRAH_EXPECTED_SCRIPT) {
    assert.equal(await page.locator('script[type=module][src]').first().getAttribute('src'), process.env.WUFRAH_EXPECTED_SCRIPT);
    log('المتصفح يستخدم ملف JavaScript نفسه من بناء الإنتاج الحديث المتحقق من بايتاته');
  }
  await testid('routing-quantity').fill('201'); await testid('run-routing').click();
  assert.match(await testid('routing-error').innerText(), /0.1|200/);
  await testid('routing-quantity').fill('0.1001'); await testid('run-routing').click();
  assert.match(await testid('routing-error').innerText(), /ثلاث/);
  await testid('routing-quantity').fill('10'); await testid('routing-crop').selectOption({ label: 'طماطم' }); await testid('run-routing').click();
  assert.equal(await testid('routing-stage-3').count(), 1);
  assert.match(await testid('routing-stage-1').innerText(), /بيع مباشر طازج/);
  assert.match(await testid('routing-stage-2').innerText(), /خيري/);
  assert.match(await testid('routing-stage-3').innerText(), /تحويل حيوي/);
  const tomato = await testid('routing-stage-window-1').innerText();
  await testid('routing-crop').selectOption({ label: 'تمور' }); await testid('routing-maturity').selectOption('tamr'); await testid('run-routing').click();
  assert.notEqual(await testid('routing-stage-window-1').innerText(), tomato, 'crop changes the sale window');
  assert.match(await testid('routing-evidence').innerText(), /مصدر القيم/);
  await testid('routing-crop').selectOption({ label: 'طماطم' }); await testid('routing-storage').selectOption('cold'); await testid('run-routing').click();
  assert.notEqual(await testid('routing-stage-window-1').innerText(), tomato, 'cold storage changes the window');
  await testid('routing-storage').selectOption('ambient');
  await testid('routing-check-cracks').check(); await testid('run-routing').click();
  assert.match(await testid('routing-grade-result').innerText(), /ب/);
  assert.match(await testid('routing-stage-1').innerText(), /تصنيع غذائي/);
  await testid('routing-check-mold').check(); await testid('run-routing').click();
  assert.match(await testid('routing-error').innerText(), /عزل/);
  assert.equal(await testid('routing-stage-1').count(), 0, 'suspected spoilage is quarantined, not automatically bio-converted');
  log('محاكي الشلال الزمني: مراحل ونوافذ تختلف بالمحصول، والدرجة من قائمة الفحص');
  }

  // 2) الإدراج بقائمة الفحص، ودون تقسيم
  await go('/farm'); await testid('add-surplus-open').click();
  await testid('surplus-crop').selectOption({ label: 'طماطم' });
  await testid('surplus-quantity').fill('201'); await testid('surplus-price').fill('900');
  await testid('surplus-location').fill('القصيم'); await fillHarvest(page, 1); await testid('surplus-pickup').fill(ymd(1));
  await testid('surplus-submit').click(); assert.match(await testid('surplus-errors').innerText(), /200/);
  await testid('surplus-quantity').fill('10'); await testid('surplus-pickup').fill(ymd(-2)); await testid('surplus-submit').click();
  assert.ok((await testid('surplus-errors').count()) > 0, 'past pickup error visible');
  await testid('surplus-pickup').fill(ymd(3));
  await fillHarvest(page, -2); await testid('surplus-submit').click();
  assert.match(await testid('surplus-errors').innerText(), /المستقبل/);
  await fillHarvest(page, 30);
  assert.match(await testid('late-listing-note').innerText(), /خيري/);
  await fillHarvest(page, 1);
  assert.equal(await testid('late-listing-note').count(), 0);
  assert.match(await testid('surplus-grade').innerText(), /\(أ\)/);
  await testid('surplus-check-insects').check();
  assert.match(await testid('surplus-grade').innerText(), /\(ج\)/);
  assert.equal(await testid('cascade-preview-2').count(), 0);
  await testid('surplus-check-insects').uncheck();
  assert.match(await testid('cascade-preview-1').innerText(), /بيع مباشر طازج/);
  assert.match(await testid('cascade-preview-2').innerText(), /خيري/);
  await testid('surplus-submit').click(); assert.match(await testid('status-farm').innerText(), /نُشر/);
  data = await state();
  const fresh = data.listings.at(-1);
  assert.deepEqual([fresh.route, fresh.stage, fresh.quantity, fresh.originalQuantity, fresh.price, fresh.history.length, fresh.storage], ['بيع مباشر طازج', 'sale', 10, 10, 900, 1, 'ambient']);
  assert.ok(Date.parse(fresh.createdAt) - Date.parse(fresh.harvestAt) >= 3600000 - 60000, 'window starts at harvest, not at publication');
  assert.equal(data.listings.length, 2, 'one listing, no split');
  await page.reload({ waitUntil: 'networkidle' }); data = await state(); assert.ok(data.listings.some(x => x.id === fresh.id));
  assert.match(await testid(`time-left-${fresh.id}`).innerText(), /التبرع/);
  const seedOffer = data.offers.find(item => item.status === 'pending');
  await testid(`reject-${seedOffer.id}`).click();
  data = await state(); assert.equal(data.offers.find(item => item.id === seedOffer.id).status, 'rejected');
  assert.ok(data.offers.find(item => item.id === seedOffer.id).decidedAt);
  log('إدراج كامل من لحظة القطف، ورفض قطف مستقبلي، وتنبيه الإدراج المتأخر، وحفظ بعد إعادة التحميل');

  // 3) عرض وقبول
  await go(`/passport?id=${encodeURIComponent(fresh.id)}`);
  assert.match(await testid('status-decision').innerText(), /مراجعة/);
  await testid('input-maturity').selectOption('crop-appropriate');
  await testid('input-temperature').fill('22'); await testid('input-temp-source').selectOption('declared');
  await testid('input-transport-hours').fill('1'); await testid('input-recipient-eligible').check();
  await testid('input-recipient-evidence').fill('سيناريو اختبار برمجي منعزل، لا جهة فعلية');
  await testid('input-source').fill('دفعة اختبار فقط');
  await page.getByRole('button', { name: /حفظ/ }).click();
  assert.match(await testid('status-decision').innerText(), /مستوف/);
  assert.ok((await testid('img-qr').getAttribute('src')).startsWith('data:image/png'));
  const qrLink = new URL(await page.locator('.cp-qr code').innerText());
  assert.equal(qrLink.searchParams.get('id'), fresh.id); assert.equal(qrLink.searchParams.size, 1);
  assert.equal(qrLink.origin, new URL(ORIGIN).origin);
  log('الجواز يعرض QR مولدًا محليًا ورابطًا لا يحتوي سوى معرف الدفعة؛ المسح بجهاز مستقل غير متحقق');
  const matchBefore = JSON.stringify(await state());
  await extra.smartMatch(page, ORIGIN, fresh.id, log);
  assert.equal(JSON.stringify(await state()), matchBefore);
  await go('/marketplace'); await testid(`buy-${fresh.id}`).click();
  assert.equal(await testid('market-cascade-1').count(), 1);
  await testid('market-kind-offer').check(); await testid('offer-quantity').fill('100'); await testid('offer-price').fill('900'); await testid('confirm-purchase').click();
  assert.match(await testid('market-errors').innerText(), /تتجاوز/);
  await testid('offer-quantity').fill('1'); await testid('offer-price').fill('-1'); await testid('confirm-purchase').click();
  assert.match(await testid('market-errors').innerText(), /سعر/);
  await testid('offer-price').fill('900.001'); await testid('confirm-purchase').click();
  assert.match(await testid('market-errors').innerText(), /منزلتين/);
  await testid('offer-price').fill('900'); await testid('confirm-purchase').click();
  data = await state(); const offer = data.offers.find(x => x.listingId === fresh.id && x.status === 'pending'); assert.ok(offer);
  await go('/farm'); await testid(`accept-${offer.id}`).click(); data = await state();
  const order = data.orders.find(x => x.offerId === offer.id);
  assert.equal(order.status, 'accepted'); assert.equal(data.listings.find(x => x.id === fresh.id).quantity, 9); assert.equal(data.ledger.length, 0);
  assert.equal(await testid(`accept-${offer.id}`).count(), 0, 'accepted offer cannot be accepted twice from UI');
  await extra.reviewGates(browser, ORIGIN, data, fresh.id, order.id, log);
  await extra.reportAndCsv(browser, ORIGIN, data, log);
  await extra.failedRestore(browser, ORIGIN, data, log);
  log('عرض بسعر صحيح وقبول صريح وخصم المخزون دون تسوية مبكرة');

  // 4) النقل والمطابقة والمحفظة
  await go('/logistics'); const truck = data.trucks[0];
  await testid(`book-${order.id}`).click();
  assert.match(await testid(`truck-remaining-${truck.id}`).innerText(), /١٩|19/);
  await testid(`start-${order.id}`).click(); await testid(`arrive-${order.id}`).click();
  data = await state(); assert.equal(data.ledger.length, 0);
  await testid(`confirm-${order.id}`).click(); data = await state();
  const closed = data.orders.find(x => x.id === order.id);
  assert.equal(closed.status, 'confirmed'); assert.ok(closed.startedAt && closed.deliveredAt && closed.closedAt);
  assert.deepEqual([data.ledger[0].gross, data.ledger[0].commission, data.ledger[0].net], [900, 45, 855]);
  await page.reload({ waitUntil: 'networkidle' }); assert.equal(await testid(`confirm-${order.id}`).count(), 0);
  await go('/wallet'); assert.match(await testid('wallet-balance').innerText(), /٨٥٥|855/);
  log('السعة وتسلسل النقل والمطابقة بأوقات مسجلة والرصيد المشتق بلا تكرار');

  // 5) الشلال الزمني: انتقال تلقائي إلى التبرع
  await go('/marketplace'); await testid(`buy-${fresh.id}`).click(); await testid('purchase-quantity').fill('0.5'); await testid('confirm-purchase').click();
  data = await state(); const staleOffer = data.offers.find(x => x.listingId === fresh.id && x.status === 'pending'); assert.ok(staleOffer);
  await go('/farm'); await testid('clock-advance-24').click();
  assert.match(await testid('clock-message').innerText(), /قُدّمت/);
  assert.equal(await testid('clock-offset').count(), 1);
  data = await state();
  const moved = data.listings.find(x => x.id === fresh.id);
  assert.deepEqual([moved.route, moved.stage, moved.price, moved.quantity, moved.history.length], ['خيري', 'donation', 0, 9, 2]);
  assert.equal(data.offers.find(x => x.id === staleOffer.id).status, 'expired');
  assert.equal(await testid(`accept-${staleOffer.id}`).count(), 0);
  assert.match(await testid(`farm-route-${fresh.id}`).innerText(), /خيري/);
  log('الشلال الزمني: ينتقل غير المبيع تلقائياً إلى التبرع وتنتهي العروض التجارية المعلقة');

  // 6) تبرع مؤكد بلا قيد مالي
  await go('/marketplace'); await testid(`buy-${fresh.id}`).click();
  assert.equal(await testid('offer-price').count(), 0); await testid('purchase-quantity').fill('0.01'); await testid('confirm-purchase').click();
  data = await state(); const gift = data.offers.find(x => x.listingId === fresh.id && x.status === 'pending'); assert.equal(gift.price, 0); assert.equal(gift.route, 'خيري');
  await go('/farm'); await testid(`accept-${gift.id}`).click(); data = await state(); const giftOrder = data.orders.find(x => x.offerId === gift.id);
  await go('/logistics'); await testid(`book-${giftOrder.id}`).click(); await testid(`start-${giftOrder.id}`).click(); await testid(`arrive-${giftOrder.id}`).click(); await testid(`confirm-${giftOrder.id}`).click();
  data = await state(); assert.equal(data.ledger.length, 1); assert.equal(data.orders.find(x => x.id === giftOrder.id).status, 'confirmed');
  log('تبرع بعد الانتقال دون سعر أو قيد مالي');

  // 7) بلاغ عدم مطابقة
  await go('/marketplace'); await testid(`buy-${fresh.id}`).click(); await testid('purchase-quantity').fill('0.02'); await testid('confirm-purchase').click();
  data = await state(); const disputedOffer = data.offers.find(x => x.listingId === fresh.id && x.status === 'pending');
  await go('/farm'); await testid(`accept-${disputedOffer.id}`).click(); data = await state();
  const disputedOrder = data.orders.find(x => x.offerId === disputedOffer.id);
  await go('/logistics'); await testid(`book-${disputedOrder.id}`).click(); await testid(`start-${disputedOrder.id}`).click(); await testid(`arrive-${disputedOrder.id}`).click();
  page.once('dialog', dialog => dialog.accept('لين أعلى من المعلن'));
  await testid(`dispute-${disputedOrder.id}`).click();
  data = await state(); const disputed = data.orders.find(x => x.id === disputedOrder.id);
  assert.equal(disputed.status, 'disputed'); assert.equal(disputed.issue, 'لين أعلى من المعلن'); assert.equal(data.ledger.length, 1);
  assert.match(await testid(`dispute-note-${disputedOrder.id}`).innerText(), /لين أعلى/);
  assert.match(await testid(`order-status-${disputedOrder.id}`).innerText(), /بلاغ/);
  log('بلاغ عدم مطابقة بعد الوصول، بلا قيد مالي');

  // 8) مؤشرات السؤال البحثي والتصدير
  await go('/impact');
  assert.match(await testid('kpi-dispute-rate').innerText(), /33[.,]33|٣٣[٫.,]٣٣/);
  assert.match(await testid('kpi-human-share').innerText(), /%/);
  assert.match(await testid('kpi-net-per-ton').innerText(), /855/);
  assert.match(await testid('kpi-match-time').innerText(), /ساعة/);
  assert.match(await testid('kpi-cascade').innerText(), /التبرع/);
  const [download] = await Promise.all([page.waitForEvent('download'), testid('export-listings').click()]);
  assert.equal(download.suggestedFilename(), 'wufrah-listings.csv');
  const csv = fs.readFileSync(await download.path(), 'utf8');
  assert.deepEqual([...fs.readFileSync(await download.path()).subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.ok(csv.includes(fresh.id)); assert.ok(csv.includes('donation@'));
  const [ordersDownload] = await Promise.all([page.waitForEvent('download'), testid('export-orders').click()]);
  assert.ok(fs.readFileSync(await ordersDownload.path(), 'utf8').includes('لين أعلى من المعلن'));
  log('مؤشرات السؤال البحثي الأربعة وتصدير CSV');

  // 9) انتقال إلى التحويل الحيوي، ثم إلغاء طلب قبل النقل
  await go('/farm'); await testid('clock-advance-24').click(); data = await state();
  assert.equal(data.listings.find(x => x.id === fresh.id).stage, 'bio');
  assert.equal(data.listings.find(x => x.id === fresh.id).history.length, 3);
  await go(`/passport?id=${encodeURIComponent(fresh.id)}`);
  await testid('input-bio-accepted').check();
  await page.getByRole('button', { name: /حفظ/ }).click();
  await go('/marketplace'); await testid(`buy-${fresh.id}`).click(); assert.equal(await testid('offer-price').count(), 0); await testid('purchase-quantity').fill('0.2'); await testid('confirm-purchase').click();
  data = await state(); const bioOffer = data.offers.find(x => x.listingId === fresh.id && x.status === 'pending'); assert.equal(bioOffer.route, 'تحويل حيوي'); assert.equal(bioOffer.price, 0, 'bio-conversion is a no-payment handover');
  await go('/farm'); await testid(`accept-${bioOffer.id}`).click(); data = await state();
  const cancelOrder = data.orders.find(x => x.offerId === bioOffer.id);
  const before = data.listings.find(x => x.id === fresh.id).quantity;
  await go('/logistics'); await testid(`book-${cancelOrder.id}`).click();
  page.once('dialog', dialog => dialog.accept()); await testid(`cancel-${cancelOrder.id}`).click();
  data = await state(); assert.equal(data.orders.find(x => x.id === cancelOrder.id).status, 'cancelled');
  assert.equal(Math.round(data.listings.find(x => x.id === fresh.id).quantity * 1000), Math.round((before + 0.2) * 1000));
  assert.match(await testid(`truck-remaining-${truck.id}`).innerText(), /١٨[٫.,]٩٧|18[.,]97/);
  log('انتقال إلى التحويل الحيوي، وإلغاء الطلب قبل النقل يعيد المخزون والسعة');

  // Competition extensions, same isolated context and current production build.
  await go('/economics');
  await testid('select-order').selectOption(order.id);
  assert.match(await testid('text-net').innerText(), /مجهولة/);
  for (const key of ['transport', 'sorting', 'packaging', 'cooling', 'storage', 'fees', 'other']) await testid(`input-cost-${key}`).fill(key === 'transport' ? '100' : '0');
  await testid('button-save-costs').click();
  data = await state(); assert.equal(data.costs[order.id].transport, 100);
  assert.match(await testid('text-net').innerText(), /755|٧٥٥/);
  await go('/research');
  const [researchDownload] = await Promise.all([page.waitForEvent('download'), testid('button-export-research').click()]);
  const research = JSON.parse(fs.readFileSync(await researchDownload.path(), 'utf8'));
  assert.equal(research.mode, 'simulation');
  assert.equal(research.metricsByMode.simulation.avoidedWaste, null);
  assert.equal(research.metricsByMode.declaredField.fieldRecords, 0);
  log('اقتصاد بتكاليف صريحة وتقرير يفصل المحاكاة عن الميدان ولا يختلق الأثر البيئي');

  protectedRaw = await page.evaluate(key => localStorage.getItem(key), KEY);
  await go('/judge');
  for (let cycle = 0; cycle < 2; cycle++) {
    for (let step = 0; step < 10; step++) {
      assert.match(await testid('judge-step').innerText(), new RegExp(`${step + 1} من 10`));
      if (step === 4) assert.match(await testid('judge-ledger').innerText(), /1|١/);
      if (step < 9) await testid('judge-next').click();
    }
    await testid('judge-reset').click();
  }
  const perf = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0];
    return { environment: 'headless Chromium, no throttling, one desktop sample', domContentLoadedMs: Math.round(n.domContentLoadedEventEnd), loadMs: Math.round(n.loadEventEnd), transferBytes: n.transferSize, resources: performance.getEntriesByType('resource').length };
  });
  console.log('MEASURED_JUDGE_NAVIGATION', JSON.stringify(perf));
  await context.setOffline(true);
  await testid('judge-next').click(); assert.match(await testid('judge-step').innerText(), /2 من 10/);
  await context.setOffline(false);
  await testid('judge-exit').click();
  assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), protectedRaw);
  log('تكرار التحكيم مرتين وعزل البيانات وتفاعل الخطوة المحملة دون اتصال');
  } else {
    await go('/farm'); await testid('clock-advance-6').click();
    protectedRaw = await page.evaluate(key => localStorage.getItem(key), KEY);
    assert.ok(protectedRaw);
    log('استكمال من موضع المختبر فقط ببيانات تشغيل معزولة جديدة؛ دون تكرار ما اجتاز قبل ذلك');
  }
  if (process.env.WUFRAH_E2E_RESUME !== 'mobile') {
  await go('/simulation'); await testid('button-example').click();
  await page.getByRole('button', { name: /تشغيل/ }).click();
  await page.locator('table').waitFor({ state: 'visible' });
  assert.ok(await page.locator('table').count());
  assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), protectedRaw);
  log('المختبر يعرض نتيجة المثال دون تغيير بايت واحد من معاملات التشغيل');

  await go('/data-safety');
  const [backupDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'تصدير نسخة احتياطية', exact: true }).click()]);
  const backupBytes = fs.readFileSync(await backupDownload.path());
  const backup = JSON.parse(backupBytes.toString('utf8'));
  assert.equal(backup.product, 'WUFRAH');
  for (const [content, expected] of [
    ['{broken', /ملف JSON غير صالح/],
    [JSON.stringify({ ...backup, schema: 999 }), /نسخة غير متوافقة/],
  ]) {
    await testid('backup-file').setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from(content) });
    await testid('backup-status').filter({ hasText: expected }).waitFor();
    assert.match(await testid('backup-status').innerText(), expected);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), protectedRaw);
  }
  await testid('backup-file').setInputFiles({ name: 'valid.json', mimeType: 'application/json', buffer: backupBytes });
  await testid('backup-status').filter({ hasText: /نسخة متسقة/ }).waitFor();
  const restoreButton = page.getByRole('button', { name: 'تأكيد الاستعادة', exact: true });
  assert.ok(await restoreButton.isDisabled());
  await page.getByRole('checkbox').check(); await restoreButton.click();
  assert.match(await testid('backup-status').innerText(), /تمت الاستعادة/);
  assert.deepEqual(await state(), backup.state);
  assert.ok(await page.evaluate(() => Object.keys(localStorage).some(k => k.includes('.before-restore.'))));
  log('تصدير واستيراد صحيح ورفض التالف وغير المتوافق واشتراط التأكيد وحفظ نسخة سابقة');
  await go('/evidence');
  await page.getByText('استيراد واستعادة سجلات الميدان أو المساهمات', { exact: true }).click();
  await page.getByLabel('نسخة بحثية للاستيراد').setInputFiles({ name: 'empty-field-backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ product: 'WUFRAH', schema: 1, kind: 'field', records: [] })) });
  await page.getByRole('checkbox', { name: /أوافق على استبدال هذا السجل/ }).check();
  await page.getByRole('button', { name: 'تأكيد استعادة السجل البحثي', exact: true }).click();
  await page.waitForLoadState('networkidle');
  assert.equal(await page.evaluate(() => localStorage.getItem('wufrah-field-records-v1')), '[]');
  assert.deepEqual(await state(), backup.state);
  log('استعادة مستقلة لسجل بحثي فارغ لا تغير التشغيل؛ تفاعل التحكيم المحمل يعمل عند قطع الشبكة دون ادعاء PWA');
  }

  // 10) الهاتف
  await page.setViewportSize({ width: 390, height: 844 });
  const mobilePaths = process.env.WUFRAH_E2E_RESUME === 'mobile' ? ['/evidence', '/data-safety', '/judge', '/missing-page'] : ['/', '/farm', '/marketplace', '/routing', '/logistics', '/wallet', '/impact', '/passport', '/smart-match', '/economics', '/research', '/simulation', '/evidence', '/data-safety', '/judge', '/missing-page'];
  if (process.env.P3_FINAL_GATE) {
    browserReport.routeMeasurements = await extra.routesAndAccessibility(page, ORIGIN, log);
  }
  for (const path of mobilePaths) {
    await go(path); const sizes = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: innerWidth }));
    assert.ok(sizes.document <= sizes.viewport, `${path} overflow: ${JSON.stringify(sizes)}`);
  }
  assert.equal(await testid('not-found').count(), 1);
  const small = await page.evaluate(() => [...document.querySelectorAll('button, a.btn, input[type=checkbox]')]
    .filter(el => el.offsetParent !== null && el.closest('.clock-bar'))
    .map(el => el.getBoundingClientRect().height).filter(h => h < 44));
  assert.deepEqual(small, [], 'clock controls are at least 44px tall');
  log(`لا تجاوز أفقي في ${mobilePaths.length} مسارات هذه الجولة بعرض 390px، وأزرار الساعة ≥ 44px`);

  // 11) إعادة الضبط وحماية البيانات المحلية
  await page.setViewportSize({ width: 1280, height: 900 }); await go('/farm');
  page.on('dialog', dialog => dialog.accept()); await testid('reset-demo').click(); data = await state();
  assert.equal(data.ledger.length, 0); assert.equal(data.orders.length, 0); assert.equal(data.clockOffsetMinutes, 0);
  log('إعادة الضبط بعد تأكيد تعيد الساعة التجريبية إلى الصفر');
  await page.evaluate(key => localStorage.setItem(key, '{broken'), KEY); await page.reload({ waitUntil: 'networkidle' });
  assert.match(await page.locator('[role=alert]').first().innerText(), /تعذر قراءة/);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), '{broken');
  await testid('reset-demo').click(); data = await state(); assert.equal(data.version, 3); log('البيانات التالفة لا تستبدل قبل إعادة الضبط المؤكدة');
  const orphan = JSON.stringify({ version: 3, clockOffsetMinutes: 0, listings: [], offers: [], orders: [{ id: 'x', offerId: 'missing', listingId: 'missing', crop: 'طماطم', route: 'تصنيع غذائي', quantity: 1, price: 100, status: 'delivered', truckId: 't', createdAt: '2024-02-29T17:30:00Z' }], trucks: [], ledger: [] });
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: KEY, value: orphan }); await page.reload({ waitUntil: 'networkidle' });
  assert.match(await page.locator('[role=alert]').first().innerText(), /تعذر قراءة/);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), orphan);
  await testid('reset-demo').click();
  await page.evaluate(key => { const value = JSON.parse(localStorage.getItem(key)); value.listings[0].history[0].price = 1; localStorage.setItem(key, JSON.stringify(value)); }, KEY);
  await page.reload({ waitUntil: 'networkidle' }); assert.match(await page.locator('[role=alert]').first().innerText(), /تعذر قراءة/);
  await testid('reset-demo').click(); log('رفض السجلات اليتيمة وسجل الانتقال المزوّر دون استبدال صامت');

  const oldContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await oldContext.addInitScript(keys => { if (!sessionStorage.getItem('seeded')) { keys.forEach((key, index) => localStorage.setItem(key, `{"version":${index + 1}}`)); sessionStorage.setItem('seeded', '1'); } }, OLD_KEYS);
  const oldPage = await oldContext.newPage(); await oldPage.goto(ORIGIN + '/farm', { waitUntil: 'networkidle' });
  assert.equal(await oldPage.locator('.storage-warning').count(), 0);
  assert.deepEqual(await oldPage.evaluate(keys => keys.map(key => localStorage.getItem(key)), OLD_KEYS), ['{"version":1}', '{"version":2}']);
  await oldContext.close(); log('بيانات الإصدارين 1 و2 القديمة تبقى كما هي ولا تعطل الإصدار 3');

  const blockedContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await blockedContext.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('blocked', 'SecurityError'); }; });
  const blockedPage = await blockedContext.newPage();
  await blockedPage.goto(ORIGIN + '/farm', { waitUntil: 'networkidle' });
  await blockedPage.getByTestId('add-surplus-open').click();
  await blockedPage.getByTestId('surplus-quantity').fill('10'); await blockedPage.getByTestId('surplus-price').fill('1000');
  await blockedPage.getByTestId('surplus-location').fill('الرياض'); await fillHarvest(blockedPage, 1); await blockedPage.getByTestId('surplus-pickup').fill(ymd(1));
  await blockedPage.getByTestId('surplus-submit').click();
  assert.match(await blockedPage.getByTestId('status-farm').innerText(), /تعذّر حفظ/);
  await blockedPage.getByTestId('clock-advance-6').click();
  assert.match(await blockedPage.getByTestId('clock-message').innerText(), /تعذّر حفظ/);
  assert.equal(await blockedPage.evaluate(key => localStorage.getItem(key), KEY), null);
  await blockedContext.close(); log('فشل التخزين لا يعرض حفظاً ناجحاً ولا يطبق الإجراء ولا يقدّم الساعة');
  assert.deepEqual(pageErrors, []); log('لا توجد أخطاء JavaScript أثناء الرحلة');
  if (!process.env.WUFRAH_E2E_RESUME) {
    await plus.farmWorkspace(browser, ORIGIN, log);
    await plus.guidedListing(browser, ORIGIN, log);
  }
  browserReport.finishedAt = new Date().toISOString(); saveReport();
  await browser.close(); console.log(process.env.WUFRAH_E2E_RESUME ? `ALL REMAINING CHECKS PASSED FROM ${process.env.WUFRAH_E2E_RESUME}` : 'ALL END-TO-END CHECKS PASSED');
  console.log('BROWSER_COUNTS', JSON.stringify({ passed: browserReport.passed, failed: 0, skipped: 0 }));
})().catch(async error => {
  browserReport.failed++; browserReport.finishedAt = new Date().toISOString(); browserReport.error = String(error?.stack ?? error); saveReport();
  if (process.env.WUFRAH_GATE_DIR && activePage) await activePage.screenshot({ path: path.join(process.env.WUFRAH_GATE_DIR, 'failure.png') }).catch(() => {});
  console.error('E2E FAILURE:', error); process.exit(1);
});
