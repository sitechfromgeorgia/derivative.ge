import styles from './page.module.css';

const rail = ['DRAFT', 'SUBMITTED', 'RFQ', 'QUOTES', 'APPROVED', 'EXECUTED', 'SETTLED'];

export default function Home() {
  return (
    <main>
      <header className={styles.top}>
        <div className={`wrap ${styles.topInner}`}>
          <a className={styles.brand} href="/">
            <span className={styles.mark} aria-hidden="true">∂</span>
            <span>Derivative<span className={styles.dot}>.ge</span></span>
          </a>
          <nav className={styles.nav} aria-label="Main">
            <a href="#services">სერვისები</a>
            <a href="/tools">კალკულატორები</a>
            <a href="#how">როგორ მუშაობს</a>
            <a href="#news">სიახლეები</a>
            <a href="#training">ტრენინგები</a>
            <a className={styles.ctaSmall} href="#register">რეგისტრაცია</a>
          </nav>
        </div>
      </header>

      <section className={styles.hero}>
        <div className={`wrap ${styles.heroGrid}`}>
          <div>
            <div className="eyebrow">ხაზინა · რისკები · დერივატივები</div>
            <h1>
              იყიდე ვალუტა დღეს —<br />
              გადაიხადე ისე, <em className={styles.em}>როგორც დაგეგმე</em>.
            </h1>
            <p className={styles.lead}>
              ატვირთე ინვოისები, ნახე როდის და რამდენი ვალუტა გჭირდება, დააფიქსირე კურსი და
              დაჰეჯე ბანკების საუკეთესო პირობებში. ერთი სამუშაო მაგიდა — ინვოისიდან
              ანგარიშსწორებამდე.
            </p>
            <div className={styles.actions}>
              <a className={styles.primary} href="#register">დაიწყე უფასოდ</a>
              <a className={styles.secondary} href="/tools">კალკულატორები</a>
            </div>
          </div>

          <div className={styles.ticket} aria-label="Deal ticket example">
            <div className={styles.ticketHead}>
              <span className="mono">HX-2026-0142</span>
              <span className={styles.status}>QUOTES</span>
            </div>
            <div className={styles.amount}>USD 500 000.00</div>
            <div className={styles.meta}>
              <span>value date 15.03.2027</span>
              <span>90d forward</span>
            </div>
            <ol className={styles.rail}>
              {rail.map((s, i) => (
                <li key={s} className={i < 3 ? styles.done : i === 3 ? styles.current : styles.todo}>
                  <span className={styles.dotMark} />
                  {s}
                </li>
              ))}
            </ol>
            <div className={styles.quote}>
              <span>საუკეთესო კოტირება</span>
              <strong className="mono">2.7302</strong>
            </div>
            <p className={styles.note}>NBG reference 2.7150 · spread 45 bp · all-in GEL</p>
          </div>
        </div>
      </section>

      <section id="how" className={styles.section}>
        <div className="wrap">
          <div className="eyebrow">04 ნაბიჯი</div>
          <h2>ინვოისიდან დაჰეჯებულ გადახდამდე</h2>
          <div className={styles.steps}>
            {[
              ['01', 'ატვირთე ინვოისი', 'PDF, Excel ან სკანი. სისტემა ამოიღებს მიმწოდებელს, თანხას, ვალუტასა და ვადას.'],
              ['02', 'ნახე ექსპოზიცია', 'გადახდების timeline და ვალუტის ჯამები: როდის, რა ვალუტა, რამდენი.'],
              ['03', 'დააფიქსირე კურსი', 'შეადარე NBG-ის reference და ბანკის ცოცხალი კოტირება.'],
              ['04', 'დაჰეჯე', 'მოთხოვნა მიდის ბანკებზე; იღებ საუკეთესო all-in კურსს და დაზღვეულ თანხას.'],
            ].map(([n, t, d]) => (
              <article key={n} className={styles.step}>
                <span className="mono">{n}</span>
                <h3>{t}</h3>
                <p>{d}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="services" className={styles.sectionAlt}>
        <div className="wrap">
          <div className="eyebrow">სერვისები</div>
          <h2>ხაზინის ყველა ფუნქცია — ერთ სისტემაში</h2>
          <div className={styles.services}>
            {[
              ['FX', 'ვალუტის ყიდვა-გაყიდვა', 'კურსები, სპრედები, ღია პოზიცია და ლიმიტები.'],
              ['INV', 'ინვოისები და ექსპოზიცია', 'ატვირთვა, ამოღება, დადასტურება და გადახდების კალენდარი.'],
              ['HDG', 'ჰეჯირება', 'ფორვარდები, სვოპები და ოფციონები ბანკების კონკურენტული კოტირებით.'],
              ['RSK', 'რისკი და ლიკვიდობა', 'LCR, NSFR, ვადიანი გეპი და სტრეს-სცენარები.'],
            ].map(([code, t, d]) => (
              <article key={code} className={styles.service}>
                <span className={`mono ${styles.code}`}>{code}</span>
                <h3>{t}</h3>
                <p>{d}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <div className={`wrap ${styles.footerInner}`}>
          <span>© 2026 Derivative.ge</span>
          <span>საინფორმაციო ხასიათისაა · არ არის საინვესტიციო რჩევა</span>
        </div>
      </footer>
    </main>
  );
}
