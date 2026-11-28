const assert = require('node:assert/strict');

async function seededPage(browser, origin, fixture) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ar-SA', acceptDownloads: true });
  context.setDefaultTimeout(12000);
  const page = await context.newPage();
  await page.goto(origin);
  await page.evaluate(s => localStorage.setItem('wufrah-source-demo-v3', JSON.stringify(s)), fixture);
  return { context, page, state: () => page.evaluate(() => JSON.parse(localStorage.getItem('wufrah-source-demo-v3'))) };
}

exports.reviewGates = async (browser, origin, fixture, listingId, orderId, log) => {
  for (const stop of ['book', 'start', 'arrive', 'confirm', 'expired-after-accept']) {
    const { context, page, state } = await seededPage(browser, origin, fixture);
    const click = id => page.getByTestId(`${id}-${orderId}`).click();
    const prep = ['book', 'start', 'arrive'];
    await page.goto(origin + '/logistics');
    if (stop !== 'expired-after-accept') for (const action of prep.slice(0, prep.indexOf(stop) < 0 ? 3 : prep.indexOf(stop))) await click(action);
    if (stop === 'expired-after-accept') {
      await page.goto(origin + '/farm'); await page.getByTestId('clock-advance-24').click();
    } else {
      await page.goto(`${origin}/passport?id=${encodeURIComponent(listingId)}`);
      await page.getByTestId('input-recipient-eligible').uncheck();
      await page.getByRole('button', { name: /حفظ/ }).click();
    }
    const before = await state();
    await page.goto(origin + '/logistics');
    await click(stop === 'expired-after-accept' ? 'book' : stop);
    const after = await state();
    assert.equal(after.listings.find(l => l.id === listingId).quantity, before.listings.find(l => l.id === listingId).quantity);
    assert.equal(after.orders.find(o => o.id === orderId).status, before.orders.find(o => o.id === orderId).status);
    assert.equal(after.ledger.length, before.ledger.length);
    assert.ok(after.reviews[orderId]?.reason);
    await context.close();
    log(`بوابة مراجعة متصفح حقيقية: ${stop} دون تكرار مخزون أو مال`);
  }
};

exports.smartMatch = async (page, origin, listingId, log) => {
  await page.goto(`${origin}/smart-match?id=${encodeURIComponent(listingId)}`);
  const fill = async (capacity, name) => {
    for (const [key, value] of Object.entries({ name, quantity: '2', capacity, hours: '1', cost: '10', price: '900', reference: 'P3 synthetic fixture only, no real entity' }))
      await page.getByTestId(`input-${key}`).fill(value);
    await page.getByTestId('input-source').selectOption('scenario');
    await page.getByTestId('input-eligible').check(); await page.getByTestId('input-storage').check();
    await page.getByTestId('button-add-candidate').click();
  };
  await fill('3', 'جهة سيناريو اختبار مؤهلة فقط');
  await fill('1', 'جهة سيناريو اختبار تتجاوز السعة');
  const rows = page.locator('[data-testid^="row-candidate-"]');
  assert.equal(await rows.count(), 2);
  assert.match(await rows.first().innerText(), /مؤهلة/);
  assert.ok((await rows.first().getAttribute('class')).includes('ok'));
  assert.match(await rows.nth(1).innerText(), /تتجاوز|السعة/);
  assert.match(await rows.first().innerText(), /مجهول/);
  log('المطابقة اليدوية في الواجهة: ترتيب مؤهل واستبعاد نقص السعة ومسافة مجهولة، دون حجز تلقائي');
};

exports.reportAndCsv = async (browser, origin, fixture, log) => {
  const s = structuredClone(fixture);
  // Synthetic "field" declaration exercises separation only; never becomes field evidence.
  s.listings[0].passport = { ...s.listings.at(-1).passport, mode: 'field', evidence: 'Synthetic software fixture only; not an actual field record.' };
  s.listings.at(-1).region = '=1+1';
  const { context, page, state } = await seededPage(browser, origin, s);
  const before = JSON.stringify(await state());
  await page.goto(origin + '/research');
  const [reportDownload] = await Promise.all([page.waitForEvent('download'), page.getByTestId('button-export-research').click()]);
  const fs = require('node:fs');
  const report = JSON.parse(fs.readFileSync(await reportDownload.path(), 'utf8'));
  assert.equal(report.mode, 'mixed-simulation-and-declared-field');
  assert.equal(report.metricsByMode.declaredField.fieldRecords, 1);
  assert.equal(report.metricsByMode.simulation.fieldRecords, 0);
  assert.equal(report.metricsByMode.simulation.avoidedWaste, null);
  await page.goto(origin + '/impact');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-listings').click()]);
  const bytes = fs.readFileSync(await download.path()), csv = bytes.toString('utf8');
  assert.deepEqual([...bytes.subarray(0, 3)], [239, 187, 191]);
  assert.equal(Buffer.from(csv, 'utf8').compare(bytes), 0);
  assert.ok(csv.includes('طماطم')); assert.ok(csv.includes(`"'=1+1"`));
  assert.ok(csv.includes('simulation')); assert.ok(csv.includes('field'));
  assert.equal(JSON.stringify(await state()), before);
  await context.close();
  log('تقرير مختلط ببيانات اصطناعية يفصل الإقرار الميداني؛ CSV عربي فعلي يحيد صيغة ويحتفظ بالأصل');
};

exports.failedRestore = async (browser, origin, fixture, log) => {
  const { context, page, state } = await seededPage(browser, origin, fixture);
  await page.goto(origin + '/data-safety');
  const raw = JSON.stringify(await state());
  const file = { product: 'WUFRAH', schema: 1, mode: 'simulation', exportedAt: new Date().toISOString(), state: fixture };
  await page.getByTestId('backup-file').setInputFiles({ name: 'fixture.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await page.getByRole('checkbox').check();
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k, v) {
      if (k.includes('before-restore')) throw new DOMException('Synthetic quota failure', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  });
  await page.getByRole('button', { name: 'تأكيد الاستعادة', exact: true }).click();
  assert.doesNotMatch(await page.getByTestId('backup-status').innerText(), /تمت الاستعادة/);
  assert.equal(JSON.stringify(await state()), raw);
  await context.close();
  log('تعذر حفظ النسخة السابقة يمنع استبدال بيانات التشغيل دون نجاح زائف');
};

exports.routesAndAccessibility = async (page, origin, log) => {
  const paths = ['/', '/farm', '/marketplace', '/routing', '/logistics', '/wallet', '/impact', '/passport', '/smart-match', '/economics', '/research', '/simulation', '/evidence', '/data-safety', '/judge', '/missing-page'];
  const measurements = [];
  for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    for (const path of paths) {
      await page.goto(origin + path, { waitUntil: 'networkidle' });
      const result = await page.evaluate(() => {
        const visible = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
        const hasName = e => e.getAttribute('aria-label')?.trim() || e.getAttribute('aria-labelledby')?.split(/\s+/).some(id => document.getElementById(id)?.textContent?.trim()) || e.labels?.length ||
          (e.tagName === 'BUTTON' && (e.innerText.trim() || e.getAttribute('title')?.trim()));
        const unnamed = [...document.querySelectorAll('button,input:not([type=hidden]),select,textarea')].filter(visible).filter(e => !hasName(e)).map(e => `${e.tagName}:${e.getAttribute('data-testid') ?? e.className}`);
        const images = [...document.querySelectorAll('img')].filter(visible).filter(e => !e.hasAttribute('alt')).map(e => e.src);
        const n = performance.getEntriesByType('navigation')[0];
        return { lang: document.documentElement.lang, dir: getComputedStyle(document.documentElement).direction,
          width: document.documentElement.scrollWidth, viewport: innerWidth, unnamed, images,
          navigation: { domContentLoadedMs: n.domContentLoadedEventEnd, loadMs: n.loadEventEnd, resources: performance.getEntriesByType('resource').length } };
      });
      assert.match(result.lang, /^ar/); assert.equal(result.dir, 'rtl');
      assert.ok(result.width <= result.viewport, `${path} overflow ${viewport.width}: ${JSON.stringify(result)}`);
      assert.deepEqual(result.unnamed, [], `${path} accessible form/control names`);
      assert.deepEqual(result.images, [], `${path} image alternatives`);
      measurements.push({ path, viewport, ...result });
    }
    log(`جميع المسارات16: RTL وأسماء الحقول والأزرار وبدائل الصور وعدم تجاوز العرض ${viewport.width}`);
  }
  await page.goto(origin + '/farm');
  await page.getByRole('button', { name: 'فتح القائمة', exact: true }).click();
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => !!document.activeElement?.closest('.sidebar')));
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('button', { name: 'فتح القائمة', exact: true }).getAttribute('aria-expanded'), 'false');
  assert.ok(await page.getByRole('button', { name: 'فتح القائمة', exact: true }).evaluate(e => e === document.activeElement));
  await page.goto(origin + '/judge', { waitUntil: 'networkidle' });
  await page.getByTestId('judge-step').waitFor({ state: 'visible' });
  await page.keyboard.press('ArrowLeft');
  await page.getByTestId('judge-step').filter({ hasText: '2 من 10' }).waitFor({ state: 'visible' });
  assert.match(await page.getByTestId('judge-step').innerText(), /2 من 10/);
  await page.waitForFunction(() => document.activeElement?.matches('.jg-head h1'));
  await page.keyboard.press('ArrowRight');
  await page.getByTestId('judge-step').filter({ hasText: '1 من 10' }).waitFor({ state: 'visible' });
  assert.match(await page.getByTestId('judge-step').innerText(), /1 من 10/);
  log('تنقل لوحة المفاتيح: احتواء تركيز قائمة الجوال وEscape واستعادة التركيز وأسهم التحكيم');
  await page.goto(origin + '/missing-page');
  return measurements;
};
