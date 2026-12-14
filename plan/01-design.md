# 01 — დიზაინ-სისტემა: B2B FX ჰეჯირების desk + საჯარო საიტი

**პროდუქტი:** derivative.ge — იურიდიული პირების ვალუტის ჰეჯირების ოპერაციული სისტემა.
**ვერსია:** 2.0 (გეგმა) · **თარიღი:** 2026-12-14 · **სტატუსი:** დასამტკიცებელი — კოდი არ შეცვლილა.
**ბაზისი:** `index.html` (Dark Cinema: #0C0E14 / #D4A574, Fraunces + Outfit + Noto Georgian) და production Worker + Hono + D1.

---

## 1. Design Read

| პარამეტრი | მნიშვნელობა |
|---|---|
| **artifact** | ოპერაციული B2B desk (invoice → exposure → rate-lock → hedge → allocation) + საჯარო მარკეტინგული საიტი |
| **audience** | იმპორტიორი/დისტრიბუტორი კომპანიების CFO და ფინანსური მენეჯერი (პირველადი); ბანკები — კონტრაგენტები; სტუდენტები — მხოლოდ საჯაროზე |
| **visual-language** | **Dark Cinema → deal desk**: იგივე მელანი და ოქრო, მაგრამ terminal-ის დისციპლინით — ცხრილები, hairline-ები, mono ციფრები, ნულოვანი დეკორაცია |
| **mode** | **extension + product overhaul** — ბრენდი უცვლელი, პროდუქტის ბირთვი ახალი |
| **visual-variance** | 5 — ასიმეტრია მხოლოდ საჯარო გვერდებზე; desk მკაცრ ბადეზე |
| **motion-intensity** | 4 — მხოლოდ მდგომარეობის ცვლილება; შესვლის ანიმაცია desk-ში არა |
| **information-density** | **9** — ცხრილები, tabular nums, border-dividers, ბარათები არა |
| **asset-dependence** | 2 — დოკუმენტის preview და ლოგო; ფოტო არა |
| **brand-fidelity** | 9 — პალიტრა და ტიპოგრაფია უცვლელი |

**ერთი წინადადებით:** სავალუტო ჰეჯირების სამუშაო მაგიდა, რომელიც ჰგავს კარგად შედგენილ ტერმინშიტს — არა SaaS dashboard-ს.

---

## 2. Position

**surface archetype:** ბირთვი — **Operate** (deal desk); საჯარო საიტი — **Decide/Learn**; კალკულატორები — **Compare**. ერთი layout სამივესთვის არ გამოდგება.

**viewing distance & capacity:** 60–80 სმ, საათობრივი სესიები, 200+ ინვოისი/თვე, 30+ ღია მოთხოვნა. ამიტომ ლეგიბილობა დრამაზე მაღლა დგას: ცხრილში 13px, body 15–16px, >200 row-ზე ვირტუალიზაცია.

**temperature:** მშრალი, ზუსტი, სანდო. ოქრო — მხოლოდ ერთი primary მოქმედება ეკრანზე (lock, execute, დადასტურება).

**signature (მთავარი):** **„Deal ticket"** — ყოველ მოთხოვნას აქვს ბილეთი მუდმივი ID-ით (`HX-2026-0142`) და 7-ეტაპიანი rail-ით: `DRAFT → SUBMITTED → RFQ → QUOTES → APPROVED → EXECUTED → SETTLED` (+ `CANCELLED` გვერდზე). rail არის domain-ის 12 სტატუსის ვიზუალური projection (`04-fx-hedging-core.md §4.2`), არა ცალკე state machine: SUBMITTED = submitted+aggregated, QUOTES = quotes_received+repricing_required, EXECUTED = executed+allocated, SETTLED = settled+closed. იგივე rail მეორდება ცხრილის სვეტად და admin-ის რიგში.

**signature (მეორე):** **„provenance mark"** — ყოველ ფულად რიცხვს აქვს წყარო: დოკუმენტი, გვერდი, ველი, ვინ დაადასტურა და როდის. რიცხვი ყოველთვის კოდითაა გამოთვლილი; LLM მხოლოდ ველს სთავაზობს.

**AI-საზღვარი (დიზაინის კანონი):** AI-ის მნიშვნელობა არასდროს გამოიყურება დადასტურებულივით — შემოთავაზებული: dashed underline + `AI` tag + `--ink-3`; დადასტურებული: ✓ + `--ink`; დაფიქსირებული: lock glyph + ოქრო. Request-ში მხოლოდ დადასტურებული შედის; ჯამს server ითვლის, client არა.

**რას ვშლით:** 4 მოძრავი ბურუსი, ოქროს რგოლი ყოველ hover-ზე, gradient ღილაკი, 9-ბარათიანი `.svc` ბადე, იისფერი ლოგო `#B794F6`.

---

## 3. Token system

### 3.1 ფერი

| Token | Hex | კონტრასტი | გამოყენება |
|---|---|---|---|
| `--paper` | `#0C0E14` | — | body |
| `--surface` | `#13161F` | — | panel, table header, input |
| `--surface-2` | `#1B1F2A` | — | row hover, nested panel |
| `--surface-3` | `#232833` | — | selected row, active |
| `--ink` | `#F4F0E6` | 16.95:1 | ძირითადი ტექსტი, თანხები |
| `--ink-2` | `#C9C4B6` | 11.07:1 | მეორადი, ცხრილის body |
| `--ink-3` | `#9A9484` | 6.38 / 5.97 / 5.44 | label, meta, არადადასტურებელი |
| `--ink-4` | `#8B8678` | 5.31 / 4.97 / 4.53 | მხოლოდ დეკორატიული |
| `--accent` | `#D4A574` | 8.67 / 8.12 / 7.39 | lock, execute, focus |
| `--accent-hover` | `#E3B98C` | 10.64 | hover |
| `--accent-press` | `#C2935F` | 7.01 | pressed |
| `--accent-ink` | `#0C0E14` | 8.67 | ტექსტი ოქროზე |
| `--gain` | `#7FB89A` | 7.94 | დადებითი, executed |
| `--loss` | `#C97B7B` | 5.68 | უარყოფითი, cancelled |
| `--warn` | `#D9A05B` | 7.86 | needs_review, repricing, ვადის რისკი |
| `--info` | `#93A7BD` | 7.32 | scheduled, rfq_sent, ინფო |
| `--line` | `#262A36` | 1.35 — დეკორატიული | divider |
| `--line-2` | `#3A3F4E` | 1.84 | hover divider |
| `--line-strong` | `#6B7180` | 3.7 / 3.37 | input საზღვარი |
| `--grid` | `#1C2230` | — | chart grid |
| `--overlay` | `rgba(6,7,10,.74)` | — | modal |

**სტატუსების 3 ოჯახი** (ტექსტი + წერტილი, არა მხოლოდ ფერი; ყველა ≥4.87:1 tint ფონზე):
**invoice** — `uploaded/scanning/parsing #9A9484`, `needs_review #D9A05B`, `confirmed #C9C4B6`, `scheduled #93A7BD`, `paid #7FB89A`, `disputed #C97B7B`;
**request** — `draft #9A9484`, `submitted/aggregated #C9C4B6`, `rfq_sent #93A7BD`, `quotes_received #A9BFD4`, `repricing_required #D9A05B`, `approved #D4A574`, `executed/allocated #7FB89A`, `settled #7FB89A solid`, `cancelled #C97B7B`;
**rate lock** — `quoted #93A7BD`, `locked #D4A574`, `partially_used #D4A574 outline`, `used #7FB89A`, `expired/cancelled #C97B7B`.
ვალუტის badge ნეიტრალურია (`--surface-2` + `--ink-2`, კოდი ტექსტად) — ვალუტა ფერით არ კოდირდება.

### 3.2 ტიპოგრაფია

საჯარო გვერდები — fluid `clamp`; desk — **ფიქსირებული** rem (dashboard არ იცვლის ზომას viewport-თან).

| Token | საჯარო | desk | line-height | გამოყენება |
|---|---|---|---|---|
| `display-xl` | `clamp(2.5rem, 1.35rem + 5.2vw, 4.75rem)` 40→76 | — | 1.10 | საჯარო hero |
| `display-l` | `clamp(2rem, 1.35rem + 2.8vw, 3.375rem)` 32→54 | — | 1.12 | გვერდის h1 |
| `h2` | `clamp(1.5rem, 1.15rem + 1.5vw, 2.25rem)` 24→36 | 1.25rem / 20px | 1.25 | სექცია, panel |
| `h3` | `clamp(1.1875rem, 1.05rem + .55vw, 1.5rem)` 19→24 | 1rem / 16px | 1.35 | ბილეთის ბლოკი |
| `body` | 16 → 17 | 0.9375rem / 15px | 1.65 | ტექსტი |
| `data` | — | 0.8125rem / 13px mono | 1.40 | ცხრილი |
| `data-lg` | — | 1.125rem / 18px mono | 1.30 | თანხა ბილეთში |
| `small` | 14 | 0.75rem / 12px | 1.50 | meta, help |
| `label` | 12 mono uppercase | 0.6875rem / 11px mono | 1.20 | სვეტის header, tag |

ციფრები: `tabular-nums lining-nums` ყოველთვის. Input არასდროს <16px მობილურზე.

### 3.3 spacing, density, ბადე

Spacing: `4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 · 64 · 96`. Desk: row 44, header 32, cell 12, panel gap 16, page 24; sidebar 240/64, topbar 56, content max 1440. საჯარო: სექცია 48/64/96, hero 72/120. Grid 12 column, gutter 16/24; `--w-page 1200`, `--w-wide 1360`, `--w-prose 68ch`. Breakpoints **480 · 768 · 1024 · 1280 · 1536**; desk ≥1280, 768–1279 კომპაქტური, <768 card rows.

### 3.4 radii, borders, shadows

Radii: `2px` input/badge, `4px` panel/ticket, `8px` modal/drawer, `999px` მხოლოდ status pill. desk-ში 4px-ზე მეტი მხოლოდ pill-ს აქვს.
Borders: 1px ყოველთვის; ბადე იხატება ხაზებით, არა ბარათებით.
Shadows: desk-ში `none`; `--e-2: 0 8px 24px rgba(0,0,0,.35)` dropdown; `--e-3: 0 24px 64px rgba(0,0,0,.55)` modal.

### 3.5 Motion

`--dur-micro: 120ms` (hover) · `--dur-ui: 180ms` (toggle, tab) · `--dur-pop: 240ms` (drawer, toast) · `--dur-section: 480ms` (მხოლოდ საჯარო reveal).
Easing: `cubic-bezier(.16,1,.3,1)`. მხოლოდ `transform`/`opacity`; ცხრილის row-ის გახსნა — height ანიმაციის გარეშე.
`prefers-reduced-motion` → ყველა გადასვლა 0.01ms, canvas გამორთული.

### 3.6 z-index

`--z-canvas: -1` · `--z-base: 0` · `--z-sticky: 30` · `--z-nav: 40` · `--z-dropdown: 50` · `--z-overlay: 60` · `--z-modal: 70` · `--z-palette: 75` · `--z-toast: 80` · `--z-skip: 90` · `--z-grain: 100`.

### 3.7 CSS skeleton

```css
:root{
  --paper:#0C0E14; --surface:#13161F; --surface-2:#1B1F2A; --surface-3:#232833;
  --ink:#F4F0E6; --ink-2:#C9C4B6; --ink-3:#9A9484; --ink-4:#8B8678;
  --accent:#D4A574; --accent-hover:#E3B98C; --accent-press:#C2935F; --accent-ink:#0C0E14;
  --gain:#7FB89A; --loss:#C97B7B; --warn:#D9A05B; --info:#93A7BD; --quoted:#A9BFD4;
  --line:#262A36; --line-2:#3A3F4E; --line-strong:#6B7180; --grid:#1C2230;
  --f-display:"Fraunces","Noto Serif Georgian",serif;
  --f-body:"Outfit","Noto Sans Georgian",system-ui,sans-serif;
  --f-mono:"IBM Plex Mono",ui-monospace,monospace;
  --r-1:2px; --r-2:4px; --r-3:8px;
  --row:44px; --row-dense:36px; --cell-x:12px;
  --dur-micro:120ms; --dur-ui:180ms; --dur-pop:240ms;
  --ease-out:cubic-bezier(.16,1,.3,1);
}
```

---

## 4. კომპონენტები

state matrix: `default · hover · active · focus-visible · disabled · loading · selected · error · empty`.

### 4.1 Chrome

| კომპონენტი | ანატომია | მდგომარეობები | წესები |
|---|---|---|---|
| **Desk / Admin sidebar** | 240px (admin 248), 40px item, კოლაფსი 64px | active, collapsed | 6 პუნქტი max; badge ღია მოთხოვნებზე |
| **Topbar** | 56px: breadcrumb, search 320, lang, avatar | sticky | `⌘K` palette; კომპანიის სახელი მარცხნივ |
| **Command palette** | 640px, input 48, ჯგუფებად | open, empty, loading | `↑↓ Enter Esc`; ბოლო 5 მოქმედება |
| **Public header** | 72px, 5 nav + CTA | scrolled | CTA ყოველთვის → `/register` |
| **Mobile nav** | 56px + drawer 100dvh, 44×44 | open/closed | focus trap, Esc, scroll lock |
| **Language switcher** | 2×36px (44 hit), mono 12 | selected, hover | ინახავს path+query; `aria-pressed` |
| **Breadcrumb** | 12 mono, `/` | truncate | max 3 დონე; ბოლო non-link |
| **Footer** | 4 სვეტი ≥1024, 2 ≥768, 1 მობილურზე | — | disclaimer + register CTA |

### 4.2 Money & data

| კომპონენტი | ანატომია | მდგომარეობები | წესები |
|---|---|---|---|
| **Table** | header 32, row 44, sticky header + first col | sort, hover, selected, empty, loading, error | 50/გვერდი; `j/k`, `x` select; სვეტების არჩევა |
| **Input / Select / Range** | 44px, mono 15; range thumb 24 | focus, invalid, disabled | ერთეული მარჯვნივ; error ველის ქვეშ |
| **Amount cell** | მარჯვნივ გასწორებული, 13 mono, currency badge მარცხნივ | confirmed, suggested, edited, locked, negative, zero | არასდროს აბრევიატურა; `aria-label` სრული თანხით |
| **Date cell** | `14.12.2026` + ფარდობითი („7 დღე") | overdue, today, future | due/value/trade ცალკე label-ით |
| **Currency badge** | 20px, კოდი 11 mono, neutral | — | ფერით არ კოდირდება |
| **Status pill** | 22px, წერტილი + ტექსტი, 999 | 3 ოჯახი: invoice / request / rate lock | ტექსტი სავალდებულოა |
| **Provenance mark** | 14px glyph + tooltip | suggested (AI), confirmed, edited, locked | tooltip: დოკუმენტი, გვერდი, ავტორი, დრო |
| **Exposure strip** | 4 მეტრიკა, 72px, hairline გამყოფები | loading, stale (>15 წთ) | ბარათები არა; ერთი ზოლი |
| **Timeline** | 12 კვირა × ვალუტა; bar = თანხა; today line | hover, selected week, empty | კლავიატურით ←→ კვირა |

### 4.3 Deal flow

| კომპონენტი | ანატომია | მდგომარეობები | წესები |
|---|---|---|---|
| **Upload dropzone** | 100%, 160px, dashed `--line-strong` | idle, drag-over, uploading, scanning, parsing, rejected, partial | PDF/JPG/PNG/XLSX; 10MB; ანტივირუსი; სტადია ბარათზე |
| **Extraction review** | split: preview 55% / fields 45% | suggested, confirmed, low-confidence (<0.80), blocking validator | click → source span highlight; blocking-ზე confirm disabled |
| **Ticket rail** | 7 საფეხური, 24px სიმაღლე | done, current, blocked, cancelled | ბილეთის თავში და ცხრილის სვეტად |
| **Rate-lock panel** | lock rate 18 mono, NBG ref, spread bp, countdown | idle, expiring <60s, locked, expired | ერთადერთი ოქროს ღილაკი ეკრანზე |
| **Request form** | invoice selection → amount → value date → review | draft, invalid, submitting | ჯამი server-იდან; 100% allocation |
| **Quotes table** | bank, rate, spread bp, valid-until, allocation | live, expired, selected | სორტირება rate-ით; მინ. 3 ბანკი |
| **Allocation editor** | % და თანხა per bank, residual bar | balanced, unbalanced, over | 100%-ზე ნაკლები → submit disabled |
| **Confirm dialog** | თანხა, კურსი, თარიღი ტექსტად + checkbox | idle, submitting, error | ორსაფეხურიანი; 4-eye >50 000 GEL ან ახალი მიმწოდებელი |
| **Audit trail** | დრო, ავტორი, მოქმედება, before→after | — | append-only, ვერ იშლება |

### 4.4 Public & feedback

| კომპონენტი | ანატომია | წესები |
|---|---|---|
| **Hero** | 7/5, eyebrow, display-xl, 2 CTA | CTA → register / „როგორ მუშაობს" |
| **Service row** | 96px, code + title + 12 სიტყვა + 3 tag | ბარათი არაა |
| **Service card** | 2-up, 7/5 ან 5/7, 240px | არასდროს 3 ტოლი |
| **Article card / News row** | feature 16:9 / wire row | 3 ტოლი აკრძალულია |
| **Training card** | 320px prospectus | ფასი მხოლოდ დადასტურებული |
| **Glossary term** | 17/600 + EN + 2 ხაზი | მთლიანი row ბმულია |
| **Calculator shell** | inputs 280 / output 1fr | მობილურზე output პირველი |
| **Button** | 44px (sm 36, lg 52); primary მხოლოდ ერთი ეკრანზე | ბრტყელი `--accent`, gradient არა |
| **Form** | label 13 + input 44 + help 13 + error 13 | `aria-describedby` + `role="alert"` |
| **Alert / Toast** | 1px + 12% tint; toast 320px, 4s | 4 ტონი, inline; მაქს. 1 toast |
| **Empty / 404** | 3 ხაზი + 1 ქმედება; 404 term-sheet + search | ილუსტრაცია არა |
| **Skeleton** | line / card / row; shimmer 1.6s | მხოლოდ >300ms |

---

## 5. გვერდები

### 5.1 მთავარი (`/`)
Ticker → hero 7/5 („იყიდე ვალუტა დღეს — გადაიხადე ისე, როგორც დაგეგმე", CTA → `/register`) → 4-ნაბიჯიანი სქემა rail-ით → „ვისთვის" 3 სეგმენტი → 4 სიახლე wire-ად → 3 ტრენინგი → CTA band.

### 5.2 სერვისები (`/services`, `/services/[slug]`)
Index: 8 ledger row + მარცხენა ფილტრი. Detail: term-sheet header, 68ch body, sticky CTA → register.

### 5.3 სიახლეები (`/news`, `/news/[slug]`)
Index: feature 7/5 + wire row-ები, კატეგორიის pill-ები. Article: 720px, 19px/1.75, margin notes ≥1280, glossary popovers, CTA → register.

### 5.4 ტრენინგები (`/trainings`, `/trainings/[slug]`)
3 prospectus row დონეების კიბით; detail: syllabus ცხრილი, ფასი, რეგისტრაცია; კორპორატიული ბლოკი → register.

### 5.5 ლექსიკონი და ინსტრუმენტები (`/glossary`, `/tools`)
33-ასოიანი index, 2 სვეტი, term page + დაკავშირებული სტატიები. Tools: 6 row, calculator shell, მეთოდოლოგია, disclaimer, permalink.

### 5.6 ავტორიზაცია (`/login`, `/register`)
480px ფორმა + მუქი panel 3 ფაქტით. Register: კომპანია, ს/კ, სახელი, email, პაროლი, terms → ვერიფიკაცია.

### 5.7 Onboarding (`/onboarding`)
3 ნაბიჯი: კომპანია (სახელი, ს/კ, სექტორი, ბაზისური ვალუტა) → გუნდი (როლი) → პირველი ინვოისი.

### 5.8 Desk მთავარი (`/desk`)
Exposure strip (ღია ექსპოზიცია, 30 დღე, locked %, განსახილველი) → „საჭიროებს ყურადღებას" 3 row → 90-დღიანი timeline → ღია მოთხოვნები (5 row) → აქტივობა.

### 5.9 ინვოისები (`/desk/invoices`)
Collapsible dropzone + ცხრილი (მიმწოდებელი, #, გაცემა, ვადა, ვალუტა, თანხა, სტატუსი, წყარო). ფილტრები, bulk confirm/archive/request. ცარიელი: dropzone + 3 მაგალითი.

### 5.10 ინვოისის გადამოწმება (`/desk/invoices/[id]`)
მარცხნივ preview, მარჯვნივ ველები provenance/confidence/edit-ით; „კოდის შემოწმება" (ჯამი, დუბლიკატი, თარიღი) ✓/✗; footer „დაადასტურე". დაუდასტურებელი request-ში ვერ შევა.

### 5.11 Timeline და ექსპოზიცია (`/desk/timeline`, `/desk/exposure`)
12 კვირა × ვალუტა, today line, კვირაზე click → ფილტრი. Exposure: ვალუტა × კვირა ცხრილი, GEL ჯამი, % დაფარვა; SVG გრაფიკი 2 ფერით + data table.

### 5.12 მოთხოვნის შექმნა (`/desk/requests/new`)
4-ნაბიჯი: ინვოისები (confirmed, არა disputed) → value date/tenor → max_rate + lock rate/spread → review. Review: ჯამი, კურსი, GEL, ვადა + checkbox → `submitted`.

### 5.13 ბილეთი (`/desk/requests/[id]`)
Header (ID, სტატუსი, თანხა, value date) + ticket rail; lock details, bank quotes ცხრილი, allocation editor, execution, დოკუმენტები, audit trail. მოქმედებები როლის მიხედვით.

### 5.14 ჰეჯები, პარამეტრები, admin (`/desk/hedges`, `/desk/settings`, `/admin/desk`)
Hedges: ID, ბანკი, ინსტრუმენტი, notional, კურსი, value/settlement date, P&L; detail: allocations. Settings: კომპანია, როლები, რეკვიზიტები, notifications. Admin: SLA რიგი, quote entry, execution recorder; CMS — სიახლეები, სერვისები, ტრენინგები, ლექსიკონი, მედია, მომხმარებლები (52px ცხრილი, status chip, 2-pane editor KA/EN ტაბებით).

---

## 6. ქართული ტიპოგრაფია და ბილინგვიზმი

1. **Pairing:** `Fraunces` + `Noto Serif Georgian` (display), `Outfit` + `Noto Sans Georgian` (body/UI), `IBM Plex Mono` (ციფრები, ID, label). Fraunces-ს ქართული გლიფები არ აქვს — fallback ავტომატურია, მეტრიკა განსხვავდება.
2. **მხედრული ზომა:** ქართული x-height-ში ზის (აღმართებისა და ჩამოშვებების გარეშე), ამიტომ ~8–10%-ით პატარაა ჩანს. `[lang="ka"]` display-ზე `1.07em`, line-height +0.06.
3. **იტალიკა მხოლოდ ლათინურზე** — Noto Serif Georgian-ს ნამდვილი italic არ აქვს; ბრაუზერი სინთეზურ oblique-ს ქმნის. ქართული აქცენტი = `--accent` + weight 600.
4. **letter-spacing:** ქართულზე არასდროს უარყოფითი; ლათინურ display-ზე −0.02…−0.03em.
5. **Uppercase მხოლოდ ლათინურისთვის.** ქართული uppercase → მთავრული, რომელიც 11px label-ში არ იკითხება.
6. **აკრონიმები** (LCR, ALM, FX, NDF) body sans-ში, uppercase, +0.02em — არასდროს display ფონტში.
7. **Justify აკრძალულია;** `text-wrap: pretty`, `overflow-wrap: anywhere` მხოლოდ ვიწრო სვეტებში.
8. **თანხები:** ლათინური ციფრები, `tabular-nums`, ათასების გამყოფი თხელი space, ვალუტა წინ: `$ 1 250 000.00`; არასდროს „1.2M". კურსი — 4 ათწილადი (`2.7150`), spread — bp-ში.
9. **თარიღები:** ცხრილში `14.12.2026`, body-ში „14 დეკემბერი 2026"; სამი თარიღი ყოველთვის ცალკე label-ით (გაცემა / ვადა / value date).
10. **ენა:** `/en/...` prefix, `hreflang`, canonical თითო ენაზე, IP-ით redirect არა; switcher ინახავს path-ს. თარგმანის ნაკლებობა: ქართული + 1-ხაზიანი notice, `lang="ka"` body-ზე — ერთ აბზაცში ორი ენა არასდროს.
11. **ფორმები:** შეცდომა ლოკალიზებული, label ველის ზემოთ, placeholder არ ანაცვლებს label-ს.

---

## 7. ხელმისაწვდომობა

- **კონტრასტი** ≥4.5:1 ყველა ზედაპირზე; სტატუსის ფერები tint-ზეც ≥4.8 (§3.1).
- **focus-visible:** 2px + 2px offset; ოქროს ღილაკზე ბეჭედი `--ink`; არასდროს `outline:none`.
- **targets:** 44×44; desk-ის 36px row-ს აქვს 44px hit area; `pointer: coarse` აძლიერებს.
- **ცხრილები:** `<caption>`, `th scope`, `aria-sort`, row selection `aria-selected`; ვირტუალიზაცია ინარჩუნებს tab order-ს.
- **თანხა:** `aria-label` სრული მნიშვნელობით (`1250000.00 USD`), არა ვიზუალური აბრევიატურით; უარყოფითი — „minus".
- **სტატუსი:** ტექსტი + წერტილი, არა მხოლოდ ფერი; `aria-live` მხოლოდ სტატუსის ცვლილებაზე.
- **კლავიატურა:** `j/k` row, `x` არჩევა, `Enter` გახსნა, `⌘K` palette, `Esc` დახურვა; focus trap მოდალში და დაბრუნება.
- **დადასტურება:** ორსაფეხურიანი დიალოგი კითხულობს თანხას, კურსსა და თარიღს ტექსტად; შეცდომით lock შეუძლებელია.
- **motion:** `prefers-reduced-motion` → canvas, grain, reveal გამორთული.
- **zoom:** 200% და 320px reflow ჰორიზონტალური scroll-ის გარეშე.

---

## 8. Anti-slop აუდიტი

| # | Tell | ფიქსირდება? | მტკიცებულება | მკურნალობა |
|---|---|---|---|---|
| 1 | tech gradient | არა | მხოლოდ თბილი radial | ღილაკის gradient მაინც უნდა წავიდეს |
| 2 | default indigo | არა | — | — |
| 3 | feature-tile grid | **დიახ** | `.svc` 9 ბარათი, `.news-list` 3 ტოლი | ledger row + wire |
| 4 | accent rail | არა | — | არ დავამატოთ |
| 5 | unearned blur | **დიახ** | `.bg-orbs` 4 ფენა + blur(10px) | წაშლა |
| 6 | monument stat | არა | `.metrics` კალკულატორის output-ია | label „შედეგი" |
| 7 | icon topper | არა | — | — |
| 8 | center stack | არა | მარცხენა გასწორება | — |
| 9 | default type | არა | Fraunces/Outfit/Noto | — |
| 10 | wrong surface | **რისკი** | ერთი layout ყველგან | desk = Operate, საჯარო = Learn |

**ქულა: 2/10** — ფარული ტელები: ოქროს რგოლი ყოველ hover-ზე, gradient CTA, სინთეზური italic ქართულზე, იისფერი ლოგო, 9 nav პუნქტი, 7 breakpoint. სამიზნე **0/10**.

**desk-ის slop:** 4 მოტივტივე KPI ბარათი icon-ებით, gradient area chart, 16px radius, ფერადი chip ტექსტის გარეშე, fake sparkline, „AI magic" ბეჯი, აბრევიატურა, კონტექსტის გარეშე მეტრიკა.

**საჯაროზე აკრძალულია:** 3 ტოლი ბარათი, purple/blue gradient, Inter, Georgia/Times, გენერირებული მეტრიკები, stock ფოტო, glassmorphism, emoji, icon topper, ავტო-კარუსელი, ცენტრირებული hero.

**Signature ერთია:** Deal ticket + provenance. ყველა სხვა ეფექტი მას ემორჩილება.

---

## 9. Performance

| რესურსი | ბიუჯეტი |
|---|---|
| Canvas | მხოლოდ საჯარო: 1 ფენა, DPR cap **1.5**, 28 glyph <768 / 44 ≥, 30fps, pause `hidden`; desk-ში **არა** |
| ბურუსი | `.bg-orbs` წაშლილია — 4 სრულეკრანიანი blurred layer |
| Grain | 128×128 WebP tile ~2KB, opacity .03 |
| Fonts | ≤5 woff2, ≤160KB; preload 2; `font-display: swap`; `unicode-range`; fallback `size-adjust: 94%` |
| CSS | საჯარო critical ≤14KB; desk CSS ≤40KB, route-split |
| Images | AVIF/WebP, 16:9, `width/height`, srcset, lazy; PDF preview lazy + page-range |
| JS | საჯარო ≤90KB gz; desk shell ≤180KB gz; ცხრილი ვირტუალიზებული >200 row |
| მონაცემები | ყველა თანხა/ჯამი server-იდან; client არ აჯამებს; optimistic UI ფულად ოპერაციაზე **აკრძალულია** |
| CWV | LCP ≤2.0s p75 mobile · INP ≤150ms · CLS ≤0.05 · TTFB ≤400ms |
| Cache | hashed assets 1y; HTML 300s + SWR; API `no-store` ფულად endpoints-ზე |

---

## 10. Build order და QA gate

1. Tokens + base CSS + ფონტები.
2. Desk shell: sidebar, topbar, table, status, amount cell, provenance.
3. ინვოისები: upload → extraction → confirmation.
4. Timeline + exposure.
5. Rate-lock → request → quotes → allocation → execution.
6. Admin ops + audit.
7. საჯარო საიტის განახლება და CTA-ების გადამისამართება register-ზე.

**QA gate:** კონტრასტი ≥4.5:1 · target ≥44px · focus-visible · ცხრილის სემანტიკა · 320px reflow · reduced-motion · ნული slop tell · LCP/INP/CLS ბიუჯეტში · **ყოველი თანხა traceable წყარომდე** · **LLM-ის რიცხვი ვერასდროს აღწევს request-ს დადასტურების გარეშე** · ქართული ტიპოგრაფიის ჩეკლისტი · ორენოვანი fallback.
