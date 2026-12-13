import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import { contestLabel, filterContests } from '../lib/filters';
import type { Contest } from '../lib/schema';
import { useDropdown } from './useDropdown';

interface ContestSelectProps {
  contests: Contest[];
  years: number[];
  year: string;
  selected: string[];
  onToggle: (id: string) => void;
}

export default function ContestSelect({ contests, years, year, selected, onToggle }: ContestSelectProps) {
  const { open, setOpen, trigger, menu, menuStyle } = useDropdown<HTMLDivElement>(300);
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const count = selected.length;
  const summary = count ? `已选 ${count} 场比赛` : '全部比赛';
  const close = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };

  useLayoutEffect(() => {
    if (!open) return;
    // Keep the on-screen keyboard closed until the user taps the search field.
    const target = window.matchMedia('(pointer: coarse)').matches ? menu : search;
    target.current?.focus({ preventScroll: true });
  }, [open, menu]);

  return <>
    <button ref={trigger} id="contest" type="button" className="select-trigger"
      aria-label={`所属比赛，${summary}`} aria-haspopup="dialog" aria-expanded={open}
      aria-controls={open ? 'contest-menu' : undefined}
      onClick={() => { setQuery(''); setOpen(!open); }}
      onKeyDown={e => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setQuery('');
          setOpen(true);
        }
      }}>
      <span className="select-value">{summary}</span>
      <ChevronDown className="select-chevron" size={14} aria-hidden="true"/>
    </button>
    {open && createPortal(
      <div ref={menu} id="contest-menu" role="dialog" aria-label="选择比赛，可多选" tabIndex={-1}
        className="select-menu contest-menu" style={menuStyle}
        onBlur={e => {
          if (e.relatedTarget && e.relatedTarget !== trigger.current && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
        }}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Escape' || e.key === 'Tab') {
            if (e.key === 'Escape' || e.shiftKey) e.preventDefault();
            close();
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const rows = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'));
            const index = rows.indexOf(e.target as HTMLButtonElement);
            if (e.key === 'ArrowDown') rows[index + 1]?.focus();
            else (rows[index - 1] ?? search.current)?.focus();
          }
        }}>
        <label className="contest-search">
          <Search size={15} aria-hidden="true"/>
          <input ref={search} type="search" aria-label="搜索比赛或城市" placeholder="搜索比赛或城市…"
            value={query} onChange={e => setQuery(e.target.value)}/>
        </label>
        <ContestOptions key={`${year}:${query}`} contests={filterContests(contests, year, query)}
          years={years} year={year} selected={selected} onToggle={onToggle} />
      </div>, document.body
    )}
  </>;
}

function ContestOptions({ contests, years, year, selected, onToggle }: ContestSelectProps) {
  const groups = years.map(y => ({ year: y, items: contests.filter(c => c.year === y) }))
    .filter(group => group.items.length > 0);
  const [currentGroup, setCurrentGroup] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const dividers = list.querySelectorAll<HTMLElement>('.contest-year');
    const fadeSize = parseFloat(getComputedStyle(list).getPropertyValue('--edge-fade'));
    const fade = (distance: number) => `${distance > 1 ? Math.min(distance, fadeSize) : 0}px`;
    const syncScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = list;
      // A divider becomes the fixed heading only after it has scrolled out of view.
      setCurrentGroup(Array.from(dividers).filter(el => el.offsetTop + el.offsetHeight <= scrollTop + 0.5).length);
      list.style.setProperty('--fade-top', fade(scrollTop));
      list.style.setProperty('--fade-bottom', fade(scrollHeight - clientHeight - scrollTop));
    };
    const resize = new ResizeObserver(() => {
      list.style.setProperty('--scrollbar-size', `${list.offsetWidth - list.clientWidth}px`);
      syncScroll();
    });
    resize.observe(list);
    list.addEventListener('scroll', syncScroll);
    return () => {
      resize.disconnect();
      list.removeEventListener('scroll', syncScroll);
    };
  }, []);

  if (!groups.length) return <p className="contest-no-results" role="status">没有匹配的比赛</p>;

  return <div className="contest-results">
    {!year && <div className="contest-year" aria-hidden="true">
      <span className="contest-current-year">
        {groups.map((group, index) => <span key={group.year} data-current={index === currentGroup}>{group.year}</span>)}
      </span>
    </div>}
    <div ref={listRef} className="contest-options" role="listbox" aria-label="比赛" aria-multiselectable="true">
      {groups.map(({ year: y, items }, index) => <div key={y} role="group" aria-label={`${y} 年`}>
        {index > 0 && <div className="contest-year" aria-hidden="true">{y}</div>}
        {items.map(c => <button type="button" key={c.id} className="select-option" title={c.name}
          role="option" tabIndex={-1} aria-selected={selected.includes(c.id)} onClick={() => onToggle(c.id)}>
          {contestLabel(c)}
          {selected.includes(c.id) && <Check size={14} aria-hidden="true"/>}
        </button>)}
      </div>)}
    </div>
  </div>;
}
