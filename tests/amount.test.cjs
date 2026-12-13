const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../shared/store.js');

test('selection and palette preserve grouped amounts before applying units', () => {
  const parse = globalThis.PrismU.parseAmount;
  assert.equal(parse('12,50,000'), 1250000);
  assert.equal(parse('₹1,23,456.75'), 123456.75);
  assert.equal(parse('1,250.25 lakh'), 125025000);
  assert.equal(parse('3.5M'), 3500000);
  assert.equal(parse('1.2 crore'), 12000000);
  assert.ok(Number.isNaN(parse('no amount')));
});
