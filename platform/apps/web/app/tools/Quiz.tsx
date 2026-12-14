'use client';

import { useMemo, useState } from 'react';
import quizData from '@/data/quiz.json';
import { Card, t, type Lang } from './ui';
import s from './tools.module.css';

type Question = {
  q: [string, string];
  o: [string, string][];
  a: number;
  e: [string, string];
};

const QUIZ = quizData as Record<'easy' | 'medium' | 'hard', Question[]>;
const LEVELS: { id: 'easy' | 'medium' | 'hard'; ka: string; en: string }[] = [
  { id: 'easy', ka: 'მარტივი', en: 'Easy' },
  { id: 'medium', ka: 'საშუალო', en: 'Medium' },
  { id: 'hard', ka: 'რთული', en: 'Hard' },
];

export function Quiz({ lang }: { lang: Lang }) {
  const [level, setLevel] = useState<'easy' | 'medium' | 'hard'>('easy');
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);

  const questions = QUIZ[level];
  const q = questions[idx];
  const total = questions.length;

  const reset = (next: 'easy' | 'medium' | 'hard' = level) => {
    setLevel(next);
    setIdx(0);
    setPicked(null);
    setScore(0);
    setDone(false);
  };

  const choose = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    if (i === q.a) setScore((v) => v + 1);
  };

  const next = () => {
    if (idx + 1 >= total) {
      setDone(true);
      return;
    }
    setIdx((v) => v + 1);
    setPicked(null);
  };

  const progress = useMemo(() => ((idx + (picked !== null ? 1 : 0)) / total) * 100, [idx, picked, total]);

  return (
    <Card
      id="quiz"
      no="08"
      title={t(lang, 'შეამოწმე ცოდნა', 'Test yourself')}
      desc={t(
        lang,
        'სამი დონე, თითოეულში 10 კითხვა: ეკონომიკა, ხაზინა და სახაზინო პროდუქტები. პასუხის არჩევისთანავე ნახავთ ახსნას.',
        'Three levels, ten questions each: economics, treasury and treasury products. You see the explanation as soon as you answer.',
      )}
      wide
    >
      <div className={s.quizTop}>
        <div className={s.tabs} role="tablist" aria-label={t(lang, 'დონე', 'Level')}>
          {LEVELS.map((l) => (
            <button
              key={l.id}
              type="button"
              role="tab"
              aria-selected={level === l.id}
              className={level === l.id ? s.tabOn : ''}
              onClick={() => reset(l.id)}
            >
              {t(lang, l.ka, l.en)}
            </button>
          ))}
        </div>
        <div className={s.quizScore}>
          {t(lang, 'ქულა', 'Score')} <b>{score}</b> / {idx + (picked !== null ? 1 : 0)} · {total}
        </div>
      </div>

      {done ? (
        <div className={s.quizDone}>
          <strong>{score} / {total}</strong>
          <p>
            {score === total
              ? t(lang, 'ყველა სწორია. შემდეგი დონე?', 'All correct. Next level?')
              : score >= total * 0.7
                ? t(lang, 'კარგი შედეგია. გადადი შემდეგ დონეზე.', 'A solid result. Move to the next level.')
                : t(lang, 'ჯერ კიდევ საკითხავია — სცადე ხელახლა.', 'Still worth reading — try again.')}
          </p>
          <button type="button" className={s.primary} onClick={() => reset()}>
            {t(lang, 'თავიდან', 'Start over')}
          </button>
        </div>
      ) : (
        <>
          <div className={s.progress} aria-hidden="true">
            <span style={{ width: `${progress}%` }} />
          </div>
          <p className={s.qCount}>
            {t(lang, 'კითხვა', 'Question')} {idx + 1} / {total}
          </p>
          <h3 className={s.question}>{q.q[lang === 'ka' ? 0 : 1]}</h3>
          <div className={s.options}>
            {q.o.map((opt, i) => {
              const isPicked = picked === i;
              const isRight = picked !== null && i === q.a;
              const isWrong = isPicked && i !== q.a;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={picked !== null}
                  className={`${s.option} ${isRight ? s.optionRight : ''} ${isWrong ? s.optionWrong : ''}`}
                  onClick={() => choose(i)}
                >
                  <span className="mono">{String.fromCharCode(65 + i)}</span>
                  {opt[lang === 'ka' ? 0 : 1]}
                </button>
              );
            })}
          </div>
          {picked !== null ? (
            <div className={`${s.explain} ${picked === q.a ? s.explainOk : s.explainNo}`}>
              <b>{picked === q.a ? t(lang, 'სწორია.', 'Correct.') : t(lang, 'არა.', 'Not quite.')}</b>{' '}
              {q.e[lang === 'ka' ? 0 : 1]}
              <button type="button" className={s.next} onClick={next}>
                {idx + 1 >= total ? t(lang, 'შედეგი', 'Result') : t(lang, 'შემდეგი', 'Next')}
              </button>
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}
