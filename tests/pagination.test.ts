import test from 'node:test';
import assert from 'node:assert/strict';
import { paginationItems } from '../src/lib/pagination';

test('pagination shows every page when there are at most seven', () => {
  assert.deepEqual(paginationItems(1, 1), [1]);
  assert.deepEqual(paginationItems(4, 7), [1, 2, 3, 4, 5, 6, 7]);
});

test('pagination keeps seven slots and the current page in the middle when possible', () => {
  assert.deepEqual(paginationItems(4, 48), [1, 2, 3, 4, 5, '…', 48]);
  assert.deepEqual(paginationItems(5, 48), [1, '…', 4, 5, 6, '…', 48]);
  assert.deepEqual(paginationItems(45, 48), [1, '…', 44, 45, 46, 47, 48]);
  for (const total of [8, 9, 48]) {
    for (let page = 1; page <= total; page++) {
      const items = paginationItems(page, total);
      assert.equal(items.length, 7);
      assert.equal(items[0], 1);
      assert.equal(items[6], total);
      assert.ok(items.includes(page));
      if (page >= 4 && page <= total - 3) assert.equal(items[3], page);
    }
  }
});
