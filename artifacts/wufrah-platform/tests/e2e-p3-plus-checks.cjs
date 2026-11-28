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
    await page.evaluate(key => {
      const save = Storage.prototype.setItem;
      let failedWrites = 0;
      Storage.prototype.setItem = function(name, value) {
        if (name === key && failedWrites++ < 2) throw new DOMException('blocked', 'QuotaExceededError');
        return save.call(this, name, value);
      };
    }, key);
    const saveProfile = page.getByRole('button', { name: 'حفظ ملف المزرعة' });
    for (let attempt = 0; attempt < 2; attempt++) {
      await saveProfile.click();
      await page.getByRole('alert').filter({ hasText: 'تعذّر حفظ التغيير' }).waitFor();
      assert.equal(await page.evaluate(key => localStorage.getItem(key), key), raw);
    }
    await saveProfile.click();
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

    await page.goto(origin + `/passport?id=${second.id}`);
    await page.getByLabel('تغيّرت ظروف الحفظ وتحتاج إلى مراجعة').uncheck();
    await fillPassport(page);
    await page.getByRole('link', { name: 'متابعة رحلة الدفعة' }).click();
    await page.getByRole('link', { name: 'مراجعة المطابقة والعروض' }).click();
    async function addCandidate(name, capacity) {
      await page.getByTestId('input-name').fill(name);
      await page.getByTestId('input-source').selectOption('scenario');
      await page.getByTestId('input-quantity').fill('5');
      await page.getByTestId('input-capacity').fill(capacity);
      await page.getByTestId('input-hours').fill('1');
      await page.getByTestId('input-cost').fill('40');
      await page.getByTestId('input-price').fill('225');
      await page.getByTestId('input-reference').fill('بيانات سيناريو الاختبار');
      await page.getByTestId('input-eligible').check();
      await page.getByTestId('input-storage').check();
      await page.getByTestId('button-add-candidate').click();
    }
    await addCandidate('جهة اختبار ملائمة', '6');
    await addCandidate('جهة اختبار بسعة أقل', '2');
    const limited = page.getByTestId(/^row-candidate-/).filter({ hasText: 'جهة اختبار بسعة أقل' });
    assert.match(await limited.innerText(), /السعة/);
    assert.equal(await limited.getByRole('button', { name: 'تسجيل عرض الجهة' }).count(), 0);
    assert.equal((await state()).listings.at(-1).quantity, 7);
    await page.getByTestId(/^row-candidate-/).filter({ hasText: 'جهة اختبار ملائمة' })
      .getByRole('button', { name: 'تسجيل عرض الجهة' }).click();
    await page.getByText('سُجل عرض الجهة كمعلّق للمراجعة في رحلة الدفعة.').waitFor();
    const selectedOffer = (await state()).offers.at(-1);
    assert.equal(selectedOffer.origin.name, 'جهة اختبار ملائمة');
    await page.getByTestId('input-offer-qty').fill('5');
    await page.getByTestId('input-offer-price').fill('224');
    await page.getByTestId('button-create-offer').click();
    const competingOffer = (await state()).offers.at(-1);
    await page.getByRole('link', { name: 'راجع العرض في رحلة الدفعة' }).click();
    const offerCard = page.getByTestId(`journey-offer-${selectedOffer.id}`);
    await offerCard.getByLabel('الكمية المقبولة (طن)').fill('4');
    await offerCard.getByRole('button', { name: 'قبول العرض' }).click();
    assert.match(await offerCard.innerText(), /مقبول/);
    assert.match(await page.getByTestId(`journey-offer-${competingOffer.id}`).innerText(), /انتهى العرض/);
    const accepted = await state();
    assert.equal(accepted.listings.at(-1).quantity, 3);
    assert.equal(accepted.orders.length, 1);
    assert.equal(accepted.orders[0].quantity, 4);
    assert.equal(accepted.ledger.length, 0);
    assert.match(await priority.innerText(), /أولوية مرتفعة/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    log('P3+ مقارنة جهتين وعرض مرتبط بمصدره وقبول 4 من 5 أطنان مع بقاء 3 من أصل 7 ورفض المنافس المتقادم');

    const orderId = accepted.orders[0].id;
    await page.getByRole('link', { name: new RegExp(orderId) }).click();
    await page.getByRole('link', { name: 'متابعة الطلب' }).click();
    await page.waitForURL('**/logistics?order=*');
    assert.equal(new URL(page.url()).searchParams.get('order'), orderId);
    await page.setViewportSize({ width: 1280, height: 900 });
    const orderCard = page.getByTestId(`logistics-order-${orderId}`);
    await orderCard.getByLabel('الشاحنة التجريبية').selectOption(accepted.trucks[0].id);
    await orderCard.getByTestId(`book-${orderId}`).click();
    assert.equal(await orderCard.getByTestId(`start-${orderId}`).count(), 0);
    await orderCard.getByRole('button', { name: 'تجهيز الشحنة' }).click();
    await page.reload();
    await orderCard.getByTestId(`start-${orderId}`).waitFor();
    assert.ok((await state()).orders[0].preparedAt);

    await page.goto(origin + `/passport?id=${second.id}&order=${orderId}`);
    await page.getByLabel('تغيّرت ظروف الحفظ وتحتاج إلى مراجعة').check();
    await page.getByTestId('button-save-passport').click();
    await page.getByRole('link', { name: 'متابعة رحلة الدفعة' }).click();
    await page.getByRole('link', { name: 'متابعة الطلب' }).click();
    assert.equal(await orderCard.getByTestId(`start-${orderId}`).isDisabled(), true);

    await orderCard.getByRole('link', { name: 'مراجعة الجواز' }).click();
    await page.getByLabel('تغيّرت ظروف الحفظ وتحتاج إلى مراجعة').uncheck();
    await fillPassport(page);
    await page.getByRole('link', { name: 'متابعة رحلة الدفعة' }).click();
    await page.getByRole('link', { name: 'متابعة الطلب' }).click();
    await orderCard.getByTestId(`start-${orderId}`).click();
    await orderCard.getByTestId(`arrive-${orderId}`).click();
    assert.equal((await state()).orders[0].status, 'delivered');
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    log('P3+ حجز وتجهيز محفوظان مع استئناف الطلب نفسه، وتوقف بعد تغير الحفظ ثم تحميل ووصول افتراضيان');

    const deliveredRaw = await page.evaluate(key => localStorage.getItem(key), key);
    await orderCard.getByLabel('الكمية الفعلية المرصودة (طن)').fill('3');
    await orderCard.getByRole('button', { name: 'تسجيل الاستلام التجريبي' }).click();
    await orderCard.getByRole('alert').filter({ hasText: 'المطابقة الكاملة تتطلب تطابق الكميات' }).waitFor();
    assert.equal((await state()).ledger.length, 0);
    await orderCard.getByLabel('الكمية الفعلية المرصودة (طن)').fill('4');
    await orderCard.getByRole('button', { name: 'تسجيل الاستلام التجريبي' }).click();
    await orderCard.getByTestId(`receipt-summary-${orderId}`).waitFor();
    const closed = await state();
    assert.equal(closed.orders[0].status, 'confirmed');
    assert.equal(closed.orders[0].receipt.observedQuantity, 4);
    assert.equal(closed.ledger.length, 1);
    assert.deepEqual([closed.ledger[0].gross, closed.ledger[0].commission, closed.ledger[0].net], [900, 45, 855]);
    assert.equal(await orderCard.getByRole('button', { name: 'تسجيل الاستلام التجريبي' }).count(), 0);
    log('P3+ يقبل الاستلام عند تطابق الوزن ويغلق الطلب بقيد تجريبي واحد');
    await orderCard.getByRole('link', { name: 'العودة إلى رحلة الدفعة' }).click();
    const settlement = page.getByTestId(`settlement-${orderId}`);
    assert.match(await settlement.getByTestId(`operating-net-${orderId}`).innerText(), /التكاليف ناقصة/);
    await settlement.getByRole('link', { name: 'اقتصاديات الطلب' }).click();
    assert.equal(new URL(page.url()).searchParams.get('order'), orderId);
    for (const name of ['transport', 'sorting', 'packaging', 'cooling', 'storage', 'fees', 'other']) {
      await page.getByTestId(`input-cost-${name}`).fill(name === 'transport' ? '100' : '0');
    }
    await page.getByTestId('button-save-costs').click();
    await page.getByText('حُفظت التكاليف محليًا.').waitFor();
    await page.getByRole('link', { name: 'العودة إلى تسوية الدفعة' }).click();
    assert.match(await settlement.getByTestId(`operating-net-${orderId}`).innerText(), /٧٥٥|755/);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'تصدير تسوية الدفعة (CSV)' }).click(),
    ]);
    const csv = require('node:fs').readFileSync(await download.path());
    assert.deepEqual([...csv.slice(0, 3)], [0xef, 0xbb, 0xbf]);
    assert.match(csv.toString('utf8'), /"900","45","855","755","","محاكاة"/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    log('P3+ تقرير الدفعة يحسب 900 ناقص 45 ثم 100، ويصدر صافي 755 في ملف CSV عربي');

    const beforeJudge = await page.evaluate(key => localStorage.getItem(key), key);
    await page.goto(origin + '/judge');
    await page.getByText('مزرعة التحكيم الافتراضية · القصيم').waitFor();
    for (let step = 0; step < 4; step++) {
      await page.getByTestId('judge-next').click();
      await page.getByTestId('judge-step').filter({ hasText: `${step + 2} من 10` }).waitFor();
    }
    assert.match(await page.getByTestId('judge-receipt').innerText(), /4 طن مرصودة/);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), key), beforeJudge);
    log('P3+ يعرض التحكيم ملف المزرعة والاستلام ويترك بيانات الرحلة التشغيلية معزولة');

    const disputeContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ar-SA' });
    try {
      await disputeContext.addInitScript(({ key, raw }) => localStorage.setItem(key, raw), { key, raw: deliveredRaw });
      const disputePage = await disputeContext.newPage();
      await disputePage.goto(origin + `/logistics?order=${orderId}`);
      const card = disputePage.getByTestId(`logistics-order-${orderId}`);
      await card.getByLabel('نتيجة الاستلام').selectOption('dispute');
      await card.getByLabel('الكمية الفعلية المرصودة (طن)').fill('4');
      await card.getByLabel('الكمية المطابقة (طن)').fill('3.5');
      await card.getByLabel('سبب عدم المطابقة').fill('رفض جزئي في سيناريو الاختبار');
      await card.getByRole('button', { name: 'تسجيل الاستلام التجريبي' }).click();
      await card.getByTestId(`receipt-summary-${orderId}`).waitFor();
      const dispute = await disputePage.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
      assert.equal(dispute.orders[0].status, 'disputed');
      assert.equal(dispute.orders[0].receipt.acceptedQuantity, 3.5);
      assert.equal(dispute.listings.at(-1).quantity, 3);
      assert.equal(dispute.ledger.length, 0);
      await card.getByRole('link', { name: 'العودة إلى رحلة الدفعة' }).click();
      assert.match(await disputePage.getByTestId(`held-gross-${orderId}`).innerText(), /٩٠٠|900/);
      assert.equal(await disputePage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      log('P3+ يوثّق الرفض الجزئي والبلاغ ويحجز الأوزان دون قيد أو إعادة غير متحققة للمخزون');
    } finally {
      await disputeContext.close();
    }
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
