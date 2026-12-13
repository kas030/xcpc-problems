import test from 'node:test';
import assert from 'node:assert/strict';
import { contestLabel, emptyFilters, filterContests, filterProblems, parseFilters, serializeFilters } from '../src/lib/filters';
import type { Contest, Problem } from '../src/lib/schema';

const problems = [
  { id: 'a/A', title: '金币', label: 'A', qojId: 11, contestId: 'a', contestShortName: '24-ICPC-昆明', year: 2024, difficulty: 'bronze', statement: { language: 'zh' } },
  { id: 'a/B', title: 'Tree', label: 'B', qojId: 12, contestId: 'a', contestShortName: '24-ICPC-昆明', year: 2024, difficulty: 'silver', statement: { language: 'en' } },
  { id: 'b/A', title: 'Tree Game', label: 'A', qojId: 13, contestId: 'b', contestShortName: '25-CCPC-重庆', year: 2025, difficulty: 'gold', statement: { language: 'zh' } },
] as Problem[];
test('shareable filter state round trips including multiple values and Chinese search', () => {
  const f = { ...emptyFilters(), query: '昆明 金币', difficulties: ['bronze', 'silver'] as const, contests: ['icpc-2024-kunming'], progress: 'todo' as const };
  const normalized = { ...f, difficulties: [...f.difficulties] };
  assert.deepEqual(parseFilters(serializeFilters(normalized)), normalized);
  assert.deepEqual(parseFilters('?level=invalid&sort=evil').difficulties, []);
});

test('contest search matches cities, full names, abbreviations and multiple keywords independently of problem search', () => {
  const contests = [
    { id: 'icpc-2026-wuhan', shortName: '26-ICPC-武汉', year: 2026, series: 'ICPC', name: '区域赛武汉站' },
    { id: 'icpc-2025-wuhan-invitational', shortName: '25-ICPC-武汉-邀', year: 2025, series: 'ICPC', name: '邀请赛武汉站' },
  ] as Contest[];
  assert.deepEqual(filterContests(contests, '2026', ''), [contests[0]]);
  assert.deepEqual(filterContests(contests, '2025', '区域赛'), []);
  assert.equal(contestLabel(contests[1]), 'ICPC 武汉邀请赛');
  assert.equal(filterContests(contests, '', '武汉').length, 2);
  assert.deepEqual(filterContests(contests, '', '武汉邀请赛'), [contests[1]]);
  assert.deepEqual(filterContests(contests, '', '区域赛'), [contests[0]]);
  assert.deepEqual(filterContests(contests, '', '  ｉｃｐｃ 2025 wuhan '), [contests[1]]);
  assert.deepEqual(filterContests(contests, '', '上海'), []);
});

test('OR within a facet, AND across facets, plus local progress', () => {
  const f = { ...emptyFilters(), difficulties: ['bronze', 'silver'] as ('bronze' | 'silver')[], contests: ['a'] };
  assert.equal(filterProblems(problems, f).length, 2);
  assert.equal(filterProblems(problems, { ...f, progress: 'todo' }, new Set(['a/A']))[0].id, 'a/B');
  assert.equal(filterProblems(problems, { ...emptyFilters(), query: 'tree 13' })[0].id, 'b/A');
});

test('communication and interactive filters overlap only for problems with both flags', () => {
  const all = [
    problems[0],
    { ...problems[1], communication: true },
    { ...problems[2], interactive: true },
    { ...problems[2], id: 'b/B', interactive: true, communication: true },
  ];
  const ids = (search: string) => filterProblems(all, parseFilters(search)).map(p => p.id);
  assert.deepEqual(ids('?type=communication'), ['a/B', 'b/B']);
  assert.deepEqual(ids('?type=interactive'), ['b/A', 'b/B']);
  assert.deepEqual(ids('?type=standard'), ['a/A']);
  assert.deepEqual(ids('?type=communication&year=2024&level=silver'), ['a/B']);
  assert.deepEqual(ids('?q=通信题'), ['a/B', 'b/B']);
  assert.deepEqual(ids('?q=通信题+交互题'), ['b/B']);
  assert.deepEqual(parseFilters('?type=invalid'), emptyFilters());
  assert.equal(serializeFilters(parseFilters('?type=communication')), 'type=communication');
});

test('old pending difficulty and language links still show results and preserve valid filters', () => {
  const filters = parseFilters('?level=pending&zh=1&contest=a');
  assert.deepEqual(filterProblems(problems, filters).map(p => p.id), ['a/A', 'a/B']);
  assert.equal(serializeFilters(filters), 'contest=a');
  assert.deepEqual(parseFilters('?level=pending&level=gold').difficulties, ['gold']);
});

test('warmup filters round trip and sort before bronze without changing progress IDs', () => {
  const warmup: Problem = { ...problems[0], id: 'a/C', label: 'C', difficulty: 'warmup' };
  const all = [...problems, warmup];
  const filters = parseFilters('?level=warmup&sort=difficulty');
  assert.deepEqual(parseFilters(serializeFilters(filters)), filters);
  assert.deepEqual(filterProblems(all, filters).map(p => p.id), ['a/C']);
  assert.deepEqual(filterProblems(all, { ...filters, progress: 'todo' }, new Set(['a/C'])), []);
  for (const order of ['asc', 'desc'] as const) {
    const sorted = filterProblems(all, { ...emptyFilters(), sort: 'difficulty', order });
    assert.deepEqual(sorted.map(p => p.id), order === 'asc' ? ['a/C', 'a/A', 'a/B', 'b/A'] : ['b/A', 'a/B', 'a/A', 'a/C']);
  }
});

test('all sort fields and directions survive sharing and restoring filters', () => {
  for (const sort of ['recent', 'difficulty', 'rate'] as const) {
    for (const order of ['asc', 'desc'] as const) {
      const filters = { ...emptyFilters(), sort, order, query: 'Tree', year: '2024', progress: 'todo' as const };
      assert.deepEqual(parseFilters(serializeFilters(filters)), filters);
    }
  }
});

test('legacy sorting links and invalid directions use the original defaults', () => {
  assert.equal(parseFilters('').order, 'desc');
  assert.equal(parseFilters('?sort=recent').order, 'desc');
  assert.equal(parseFilters('?sort=difficulty').order, 'asc');
  assert.equal(parseFilters('?sort=rate').order, 'asc');
  assert.equal(parseFilters('?sort=difficulty&order=invalid').order, 'asc');
  assert.deepEqual(parseFilters('?sort=invalid&order=invalid'), emptyFilters());
  assert.equal(serializeFilters(emptyFilters()), '');
});

test('time, difficulty and pass rate sort both ways while preserving ties and source data', () => {
  const sortableProblems: Problem[] = [
    { ...problems[0], solved: 80, participants: 100 },
    { ...problems[1], solved: 40, participants: 400 },
    { ...problems[2], solved: 30, participants: 100 },
    { ...problems[0], id: 'c/A', contestId: 'c', difficulty: 'challenge', solved: 0, participants: 0 },
    { ...problems[0], id: 'c/B', contestId: 'c', label: 'B', solved: 10, participants: 100 },
  ];
  const contests = [
    { id: 'a', date: '2024-11-24T01:00:00.000Z' },
    { id: 'b', date: '2024-12-01T01:00:00.000Z' },
    { id: 'c', date: '2024-11-24T02:00:00.000Z' },
  ];
  const original = structuredClone(sortableProblems);
  const cases = [
    ['recent', 'asc', ['a/A', 'a/B', 'c/A', 'c/B', 'b/A']],
    ['recent', 'desc', ['b/A', 'c/A', 'c/B', 'a/A', 'a/B']],
    ['difficulty', 'asc', ['a/A', 'c/B', 'a/B', 'b/A', 'c/A']],
    ['difficulty', 'desc', ['c/A', 'b/A', 'a/B', 'a/A', 'c/B']],
    ['rate', 'asc', ['c/A', 'a/B', 'c/B', 'b/A', 'a/A']],
    ['rate', 'desc', ['a/A', 'b/A', 'a/B', 'c/B', 'c/A']],
  ] as const;
  for (const [sort, order, expected] of cases) {
    const actual = filterProblems(sortableProblems, { ...emptyFilters(), sort, order }, new Set(), contests);
    assert.deepEqual(actual.map(problem => problem.id), expected, `${sort} ${order}`);
  }
  assert.deepEqual(sortableProblems, original);
});
