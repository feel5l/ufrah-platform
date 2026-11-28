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

module.exports = { farmWorkspace };
