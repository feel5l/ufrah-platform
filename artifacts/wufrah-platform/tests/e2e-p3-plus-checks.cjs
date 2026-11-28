const assert = require('node:assert/strict');

const key = 'wufrah-source-demo-v3';

async function farmWorkspace(browser, origin, log) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ar-SA' });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  try {
    await page.goto(origin + '/farm');
    await page.getByRole('button', { name: 'بدء تجربة المزارع' }).click();
    await page.getByLabel('اسم المزرعة').fill('مزرعة الاختبار');
    await page.getByLabel('منطقة المزرعة').fill('القصيم');
    await page.getByRole('button', { name: 'حفظ ملف المزرعة' }).click();
    await page.getByText('حُفظ ملف المزرعة على هذا المتصفح.').waitFor();
    const data = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
    assert.equal(data.farmProfile.name, 'مزرعة الاختبار');
    await page.reload();
    await page.getByText('مزرعة الاختبار · القصيم').waitFor();
    const listingId = data.listings[0].id;
    await page.getByTestId(`farm-journey-${listingId}`).click();
    const journey = page.getByTestId('farm-journey');
    await journey.waitFor();
    assert.match(await journey.innerText(), new RegExp(listingId));
    await page.reload();
    assert.match(await journey.innerText(), new RegExp(listingId));

    for (const size of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      assert.deepEqual(await page.evaluate(() => ({
        rtl: document.documentElement.dir,
        fits: document.documentElement.scrollWidth <= innerWidth,
      })), { rtl: 'rtl', fits: true });
    }

    await page.goto(origin + `/farm/journey?id=${listingId}&order=wrong`);
    await journey.getByText(/غير مرتبط بهذه الدفعة/).waitFor();
    await page.goto(origin + '/farm/journey?id=missing');
    await journey.getByText(/الدفعة المطلوبة غير موجودة/).waitFor();
    assert.deepEqual(pageErrors, []);
    log('P3+ ملف مزرعة محلي واستئناف سياق الدفعة ورفض المعرفات غير الصالحة على سطح المكتب والجوال');

    const legacy = { ...data };
    delete legacy.farmProfile;
    const raw = JSON.stringify(legacy);
    await page.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key, raw });
    await page.goto(origin + '/farm');
    await page.evaluate(() => {
      const save = Storage.prototype.setItem;
      Storage.prototype.setItem = function(name, value) {
        if (name.includes('.before-p3-plus.')) throw new DOMException('blocked', 'QuotaExceededError');
        return save.call(this, name, value);
      };
    });
    await page.getByRole('button', { name: 'بدء تجربة المزارع' }).click();
    await page.getByLabel('اسم المزرعة').fill('مزرعة الاختبار');
    await page.getByLabel('منطقة المزرعة').fill('القصيم');
    await page.getByRole('button', { name: 'حفظ ملف المزرعة' }).click();
    await page.getByRole('alert').filter({ hasText: 'تعذّر حفظ التغيير' }).waitFor();
    assert.equal(await page.evaluate(key => localStorage.getItem(key), key), raw);
    await page.reload();
    await page.getByRole('button', { name: 'بدء تجربة المزارع' }).click();
    await page.getByLabel('اسم المزرعة').fill('مزرعة الاختبار');
    await page.getByLabel('منطقة المزرعة').fill('القصيم');
    await page.getByRole('button', { name: 'حفظ ملف المزرعة' }).click();
    await page.getByText('حُفظ ملف المزرعة على هذا المتصفح.').waitFor();
    assert.deepEqual(await page.evaluate(key => Object.keys(localStorage)
      .filter(name => name.startsWith(key + '.before-p3-plus.'))
      .map(name => localStorage.getItem(name)), key), [raw]);
    log('P3+ يحفظ البايتات السابقة قبل أول كتابة ويمنع استبدالها عند تعذر حفظ النسخة');
  } finally {
    await context.close();
  }
}

module.exports = { farmWorkspace, guidedListing };


async function guidedListing(browser, origin, log) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ar-SA' });
  const page = await context.newPage();
  const state = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j50cAAAAASUVORK5CYII=', 'base64');
  try {
    await page.goto(origin + '/farm');
    await page.getByRole('button', { name: 'بدء تجربة المزارع' }).click();
    await page.getByLabel('اسم المزرعة').fill('مزرعة الاختبار');
    await page.getByLabel('منطقة المزرعة').fill('القصيم');
    await page.getByRole('button', { name: 'حفظ ملف المزرعة' }).click();
    await page.getByText('حُفظ ملف المزرعة على هذا المتصفح.').waitFor();

    const harvest = new Date(Date.now() + 2 * 3600000).toISOString();
    const pickup = new Date(Date.now() + 27 * 3600000).toISOString();
    async function fillListing() {
      await page.getByTestId('add-surplus-open').click();
      assert.equal(await page.getByTestId('surplus-location').inputValue(), 'القصيم');
      await page.getByTestId('surplus-quantity').fill('7');
      await page.getByTestId('surplus-price').fill('225');
      await page.getByTestId('surplus-harvest').fill(harvest.slice(0, 10));
      await page.getByTestId('surplus-harvest-time').fill(harvest.slice(11, 16));
      await page.getByTestId('surplus-pickup').fill(pickup.slice(0, 10));
    }

    await fillListing();
    const file = page.getByLabel('صورة الدفعة (اختيارية)');
    await file.setInputFiles({ name: 'invalid.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
    await page.getByTestId('surplus-submit').click();
    assert.match(await page.getByTestId('status-farm').innerText(), /اختر صورة JPEG/);
    assert.equal((await state()).listings.length, 1);
    await file.setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: png });
    await page.getByTestId('surplus-submit').click();
    await page.waitForURL('**/passport?id=*');
    let data = await state();
    assert.equal(data.listings.length, 2);
    const first = data.listings.at(-1);
    assert.equal(first.quantity, 7);
    assert.equal(new URL(page.url()).searchParams.get('id'), first.id);
    assert.ok(await page.getByRole('img', { name: 'صورة محلية للدفعة' }).evaluate(img => img.decode().then(() => img.naturalWidth)));
    assert.match(await page.getByTestId('status-decision').innerText(), /يحتاج مراجعة/);
    await page.getByRole('link', { name: 'متابعة رحلة الدفعة' }).click();
    await page.getByTestId('farm-journey').waitFor();

    await page.goto(origin + '/farm');
    await page.setViewportSize({ width: 1280, height: 900 });
    await fillListing();
    await page.getByTestId('surplus-submit').click();
    await page.waitForURL('**/passport?id=*');
    data = await state();
    const second = data.listings.at(-1);
    assert.notEqual(second.id, first.id);
    assert.equal(second.photo, undefined);
    await page.reload();
    assert.equal(new URL(page.url()).searchParams.get('id'), second.id);
    assert.match(await page.getByTestId('status-decision').innerText(), /يحتاج مراجعة/);
    log('P3+ إدراج موجّه لدفعتين مع صورة محلية اختيارية، وفتح الجواز الصحيح بعد إعادة التحميل');
    await fillPassport(page);
    await page.getByRole('link', { name: 'متابعة رحلة الدفعة' }).click();
    const priority = page.getByTestId('disposition-priority');
    assert.match(await priority.innerText(), /أولوية عادية/);
    for (let increment = 0; increment < 3; increment++) {
      await page.getByTestId('clock-advance-6').click();
    }
    await priority.filter({ hasText: 'أولوية مرتفعة' }).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(origin + `/passport?id=${second.id}`);
    await page.getByLabel('تغيّرت ظروف الحفظ وتحتاج إلى مراجعة').check();
    await page.getByTestId('button-save-passport').click();
    await page.getByTestId('status-decision').filter({ hasText: 'يحتاج مراجعة' }).waitFor();
    await page.getByRole('link', { name: 'متابعة رحلة الدفعة' }).click();
    await priority.filter({ hasText: 'أولوية للتحقق' }).waitFor();
    assert.equal((await state()).listings.at(-1).quantity, 7);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    log('P3+ أولوية تصريف مفسّرة تتغير مع الوقت وتوقف المسار بعد تغير ظروف الحفظ');
  } finally {
    await context.close();
  }
}


async function fillPassport(page) {
  await page.getByTestId('input-maturity').selectOption('crop-appropriate');
  await page.getByTestId('input-temperature').fill('22');
  await page.getByTestId('input-temp-source').selectOption('declared');
  await page.getByTestId('input-transport-hours').fill('1');
  await page.getByTestId('input-recipient-eligible').check();
  await page.getByTestId('input-recipient-evidence').fill('سيناريو محلي للاختبار');
  await page.getByTestId('input-source').fill('مزرعة اختبار افتراضية');
  await page.getByTestId('button-save-passport').click();
  await page.getByTestId('status-decision').filter({ hasText: 'مستوفٍ للقواعد' }).waitFor();
}
