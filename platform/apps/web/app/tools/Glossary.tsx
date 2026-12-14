'use client';

import { useMemo, useState } from 'react';
import glossaryData from '@/data/glossary.json';
import { Card, t, type Lang } from './ui';
import s from './tools.module.css';

const GLOSSARY = glossaryData as [string, string, string, string][];

export function Glossary({ lang }: { lang: Lang }) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return GLOSSARY;
    return GLOSSARY.filter((g) => g.join(' ').toLowerCase().includes(q));
  }, [query]);

  return (
    <Card
      id="glossary"
      no="09"
      title={t(lang, 'ლექსიკონი', 'Glossary')}
      desc={t(lang, 'ტერმინის ძიება', 'Search terms')}
      wide
    >
      <input
        id="q"
        type="search"
        className={s.search}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t(lang, 'მაგ. ოფციონი, delta, მარჟა…', 'e.g. option, delta, margin…')}
        aria-label={t(lang, 'ტერმინის ძიება', 'Search terms')}
        autoComplete="off"
      />
      <p className={s.glossCount}>
        {filtered.length} / {GLOSSARY.length} {t(lang, 'ტერმინი', 'terms')}
      </p>
      {filtered.length ? (
        <dl className={s.gloss}>
          {filtered.map((g, i) => {
            const term = lang === 'ka' ? g[0] : g[1];
            const alt = lang === 'ka' ? g[1] : g[0];
            const def = lang === 'ka' ? g[2] : g[3];
            return (
              <div key={`${term}-${i}`} className={s.glossItem}>
                <dt>
                  {term} <small>{alt}</small>
                </dt>
                <dd>{def}</dd>
              </div>
            );
          })}
        </dl>
      ) : (
        <p className={s.empty}>{t(lang, 'ტერმინი ვერ მოიძებნა.', 'No matching term.')}</p>
      )}
    </Card>
  );
}
