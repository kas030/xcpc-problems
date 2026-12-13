import { difficultyNames, type Contest, type Difficulty, type Problem } from './schema';

export const problemTypeOptions = [
  { value: 'all', label: '全部题型' },
  { value: 'standard', label: '普通题' },
  { value: 'interactive', label: '交互题' },
  { value: 'communication', label: '通信题' },
] as const;

export interface Filters {
  query: string;
  difficulties: Difficulty[];
  contests: string[];
  year: string;
  type: typeof problemTypeOptions[number]['value'];
  progress: 'all' | 'todo' | 'done';
  sort: 'recent' | 'difficulty' | 'rate';
  order: 'asc' | 'desc';
}
const defaultSortOrder = (sort: Filters['sort']): Filters['order'] => sort === 'recent' ? 'desc' : 'asc';
export const emptyFilters = (): Filters => ({ query: '', difficulties: [], contests: [], year: '', type: 'all', progress: 'all', sort: 'recent', order: 'desc' });
export function parseFilters(search: string): Filters {
  const params = new URLSearchParams(search);
  const type = params.get('type');
  const sort = params.get('sort') === 'difficulty' ? 'difficulty' : params.get('sort') === 'rate' ? 'rate' : 'recent';
  return {
    query: (params.get('q') ?? '').slice(0, 200),
    difficulties: [...new Set(params.getAll('level'))].filter((d): d is Difficulty => difficultyNames.includes(d as Difficulty)),
    contests: [...new Set(params.getAll('contest'))].filter(s => /^[a-z0-9-]+$/.test(s)),
    year: /^\d{4}$/.test(params.get('year') ?? '') ? params.get('year')! : '',
    type: problemTypeOptions.find(option => option.value === type)?.value ?? 'all',
    progress: params.get('status') === 'todo' ? 'todo' : params.get('status') === 'done' ? 'done' : 'all',
    sort,
    // Links shared before direction controls retain their original ordering.
    order: params.get('order') === 'asc' ? 'asc' : params.get('order') === 'desc' ? 'desc' : defaultSortOrder(sort),
  };
}
export function serializeFilters(filters: Filters) {
  const params = new URLSearchParams();
  if (filters.query) params.set('q', filters.query);
  filters.difficulties.forEach(d => params.append('level', d));
  filters.contests.forEach(c => params.append('contest', c));
  if (filters.year) params.set('year', filters.year);
  if (filters.type !== 'all') params.set('type', filters.type);
  if (filters.progress !== 'all') params.set('status', filters.progress);
  if (filters.sort !== 'recent') params.set('sort', filters.sort);
  if (filters.order !== defaultSortOrder(filters.sort)) params.set('order', filters.order);
  return params.toString();
}

export function contestLabel(contest: Pick<Contest, 'shortName'>) {
  return contest.shortName.replace(/^\d{2}-/, '').replace('-', ' ').replace(/-邀$/, '邀请赛');
}

export function filterContests(contests: Contest[], year: string, query: string) {
  const words = query.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean);
  return contests.filter(c => {
    if (year && String(c.year) !== year) return false;
    if (!words.length) return true;
    const text = `${c.year} ${c.shortName} ${contestLabel(c)} ${c.name} ${c.id}`.normalize('NFKC').toLowerCase();
    return words.every(word => text.includes(word));
  });
}

export function hasChinese(p: Problem) { return p.markdown?.language === 'zh' || p.statement?.language === 'zh'; }
export function filterProblems(problems: Problem[], filters: Filters, solved = new Set<string>(), contests: readonly Pick<Contest, 'id' | 'date'>[] = []) {
  const words = filters.query.normalize('NFKC').toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const result = problems.filter(p => {
    const types = { standard: !p.interactive && !p.communication, interactive: p.interactive, communication: p.communication };
    if (filters.type !== 'all' && !types[filters.type]) return false;
    if (words.length) {
      const labels = problemTypeOptions.filter(({ value }) => value !== 'all' && types[value]).map(option => option.label);
      const haystack = [p.title, p.label, p.qojId, p.contestShortName, p.contestId, ...labels].join(' ').normalize('NFKC').toLocaleLowerCase();
      if (!words.every(word => haystack.includes(word))) return false;
    }
    return (!filters.difficulties.length || filters.difficulties.includes(p.difficulty))
      && (!filters.contests.length || filters.contests.includes(p.contestId))
      && (!filters.year || String(p.year) === filters.year)
      && (filters.progress === 'all' || (filters.progress === 'done') === solved.has(p.id));
  });
  const contestTimes = new Map(contests.map(contest => [contest.id, Date.parse(contest.date)]));
  const direction = filters.order === 'asc' ? 1 : -1;
  result.sort((a, b) => {
    if (filters.sort === 'difficulty') return direction * (difficultyNames.indexOf(a.difficulty) - difficultyNames.indexOf(b.difficulty));
    if (filters.sort === 'rate') return direction * (a.solved / Math.max(1, a.participants) - b.solved / Math.max(1, b.participants));
    return direction * ((contestTimes.get(a.contestId) ?? 0) - (contestTimes.get(b.contestId) ?? 0));
  });
  return result;
}
