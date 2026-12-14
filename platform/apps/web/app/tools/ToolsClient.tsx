'use client';

import { useEffect, useState } from 'react';
import { CashCalculator, ForwardCalculator, FxPositionCalculator, FxSpreadCalculator, LcrCalculator, OptionCalculator, SwapCalculator } from './Calculators';
import { Glossary } from './Glossary';
import { Quiz } from './Quiz';
import { t, type Lang } from './ui';
import s from './tools.module.css';

export default function ToolsClient() {
  const [lang, setLang] = useState<Lang>('ka');

  useEffect(() => {
    try {
      const saved = localStorage.getItem('dg-lang');
      if (saved === 'ka' || saved === 'en') setLang(saved);
    } catch {
      /* private mode */
    }
  }, []);

  const change = (next: Lang) => {
    setLang(next);
    document.documentElement.lang = next;
    try {
      localStorage.setItem('dg-lang', next);
    } catch {
      /* private mode */
    }
  };

  return (
    <div className={s.page}>
      <header className={s.top}>
        <div className={`${s.wrap} ${s.topInner}`}>
          <a className={s.brand} href="/">
            <span className={s.mark} aria-hidden="true">∂</span>
            <span>Derivative<span className={s.dot}>.ge</span></span>
          </a>
          <nav className={s.nav} aria-label="Primary">
            <a href="/">{t(lang, 'მთავარი', 'Home')}</a>
            <a href="#tools" aria-current="page" className={s.active}>{t(lang, 'კალკულატორები', 'Calculators')}</a>
            <a href="#quiz">{t(lang, 'ქვიზი', 'Quiz')}</a>
            <a href="#glossary">{t(lang, 'ლექსიკონი', 'Glossary')}</a>
          </nav>
          <div className={s.lang} role="group" aria-label="Language">
            <button type="button" aria-pressed={lang === 'ka'} onClick={() => change('ka')}>KA</button>
            <button type="button" aria-pressed={lang === 'en'} onClick={() => change('en')}>EN</button>
          </div>
        </div>
      </header>

      <main>
        <section className={s.hero}>
          <div className={s.wrap}>
            <div className={s.eyebrow}>Treasury toolkit · 01—09</div>
            <h1>
              {t(lang, 'კალკულატორები, ქვიზი და ლექსიკონი', 'Calculators, quiz and glossary')}
            </h1>
            <p className={s.lead}>
              {t(
                lang,
                'ხაზინის ყოველდღიური არითმეტიკა — ლიკვიდობა, ვალუტის პოზიცია, სპრედი, ფორვარდი, სვოპი და ოფციონი. ყველა ფორმულა იგივეა, რაც საჯარო გვერდზე; მონაცემები სამაგალითოა.',
                'The daily arithmetic of a treasury — liquidity, FX position, spread, forward, swap and options. Every formula matches the public site; inputs are examples.',
              )}
            </p>
            <div className={s.heroMeta}>
              <a href="#tools"><b>7</b> {t(lang, 'კალკულატორი', 'calculators')}</a>
              <a href="#quiz"><b>30</b> {t(lang, 'კითხვა', 'questions')}</a>
              <a href="#glossary"><b>44</b> {t(lang, 'ტერმინი', 'terms')}</a>
            </div>
          </div>
        </section>

        <section className={`${s.wrap} ${s.tools}`} id="tools">
          <div className={s.sectionHead}>
            <span className={s.sectionNo}>01</span>
            <div>
              <h2>{t(lang, 'კალკულატორები', 'Calculators')}</h2>
              <p>{t(lang, 'შეცვალე შეყვანის მონაცემები — შედეგი და გრაფიკი მყისიერად განახლდება.', 'Change an input — the result and chart update instantly.')}</p>
            </div>
          </div>

          <div className={s.toolsGrid}>
            <CashCalculator lang={lang} />
            <LcrCalculator lang={lang} />
            <FxPositionCalculator lang={lang} />
            <FxSpreadCalculator lang={lang} />
            <OptionCalculator lang={lang} />
            <ForwardCalculator lang={lang} />
            <SwapCalculator lang={lang} />
          </div>
        </section>

        <section className={`${s.wrap} ${s.knowledge}`}>
          <div className={s.sectionHead}>
            <span className={s.sectionNo}>02</span>
            <div>
              <h2>{t(lang, 'ცოდნა', 'Knowledge')}</h2>
              <p>{t(lang, 'სამი დონის ქვიზი და 44-ტერმინიანი ლექსიკონი — იგივე შინაარსი, რაც ლენდინგზე.', 'A three-level quiz and a 44-term glossary — the same content as the landing page.')}</p>
            </div>
          </div>
          <div className={s.knowledgeStack}>
            <Quiz lang={lang} />
            <Glossary lang={lang} />
          </div>
        </section>
      </main>

      <footer className={s.footer}>
        <div className={`${s.wrap} ${s.footerInner}`}>
          <span>© 2026 Derivative.ge</span>
          <span>{t(lang, 'საინფორმაციო ხასიათისაა · არ არის საინვესტიციო რჩევა', 'For information only · not investment advice')}</span>
        </div>
      </footer>
    </div>
  );
}
