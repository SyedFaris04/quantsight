# QuantSight UI redesign brief

This brief is written for an AI design assistant (ChatGPT). It describes every
screen of the QuantSight website as it exists on 30 November 2026: what each
screen is for, what data it shows, where that data comes from, how each state
is handled, and which information matters most. Use it to propose a better
interface without losing any feature, any data, or any honesty label.

Live site: https://quantsight.vercel.app

---

## 1. What I want from you

1. **A redesign proposal for each screen in section 6.** For each one give:
   - the layout from top to bottom on desktop (1440px) and on a phone (390px)
   - which components to use
   - how the priority order in that section is reflected visually
2. **One consistent design system**: colours with their roles, type scale,
   spacing scale, radius, table style, chart style, and the states for buttons
   and inputs.
3. **Component specs** that a developer can build in React 18 + Tailwind CSS 3
   + Recharts 2 (the current stack). No new UI framework.
4. **Respect the rules in section 7.** They come from the project's academic
   honesty requirements, not from taste.

Do not invent data, metrics or features. Every number on screen must come from
an endpoint listed in section 9. If a design needs a value that doesn't exist,
say so as a suggestion instead of drawing it as if it were real.

---

## 2. The product in one page

**QuantSight** is a final-year university project: a decision-support website
for stock signals.

**What it predicts.** For 44 large US stocks and ETFs, it predicts whether the
price will be higher **five trading sessions later** (BUY = up, SELL = down).
It explains *why*, and shows *how far the evidence can be trusted*.

**Who uses it**
- the student's supervisor and lecturer (assessment)
- classmates
- beginner investors who want to learn how model signals work

They read numbers carefully. They are not day traders who need real-time speed.

**The models.** The site serves four models:

| Model | What it uses |
|---|---|
| XGBoost Finance | price and technical indicators |
| XGBoost + Sentiment | adds news and Reddit text features |
| LSTM Finance | attention-based sequence model on price |
| LSTM + Sentiment | same, plus the text features |

Their votes are combined into a **consensus** (BUY, SELL or HOLD):

| Consensus | Rule |
|---|---|
| BUY | majority vote up |
| SELL | majority vote down |
| HOLD | 2–2 split |

Agreement levels:

| Agreement | Rule |
|---|---|
| Strong | 4 of 4 agree |
| Moderate | 3 of 4 agree |
| Mixed | 2–2 |

Agreement is not accuracy.

**The honest truth the design must carry.** The models are only slightly
better than simple baselines:
- Test accuracy is about 52–55%.
- Always predicting "UP" scores about 54%.
- Probabilities (P(up)) almost always sit between 35% and 58%.

This is a real, documented research finding, not a bug. **The interface must
never look more certain than the evidence.** A big glowing gauge at "58%"
lies by design. Plain numbers placed next to their baseline tell the truth.

**Two kinds of data**

1. **Historical snapshot.** Saved predictions for 6 Feb 2023 to 20 Dec 2024.
   The latest saved signal date is **20 December 2024**. Most pages show this.
   It must always be labelled as historical, not current advice.
2. **Live data.** A daily job records a new forecast for each ticker after
   each US market close and checks it five sessions later (the "forward
   results"). Market can also show a live XGBoost signal on demand, fetched
   from Yahoo Finance.

**Two training histories.** The served models exist in two versions: trained
on data from **2015** (default) or from **2005** (includes the 2008 crisis).
The Dashboard has a switch between them. A dedicated page compares them.

**Accounts are optional.** Everything works as a guest. Signing in (Google or
email, via Supabase) only syncs Portfolio holdings and quiz progress across
devices, and puts you on the quiz leaderboard.

---

## 3. Global information priority

When you decide what goes first, biggest, or above the fold, use this order
on every screen:

| Priority | Information | Why |
|---|---|---|
| **P1** | **The signal itself**: ticker, consensus (BUY/SELL/HOLD), P(up), model agreement, and the **date** of the signal | The core answer the user came for |
| **P2** | **Is it historical or live?** The date and a short label | Wrong context makes the signal misleading |
| **P3** | **How good is the evidence**: accuracy next to its baseline (always-UP, constant probability), the forward record, calibration | The project's main message: compare against baselines |
| **P4** | **Why**: explanations (TreeSHAP contributions, bull vs bear case, indicators) | Decision support, not a black box |
| **P5** | **Risk**: volatility and ATR as a percentage of price, risk level | Context for the decision |
| **P6** | **Deeper research**: backtests, studies, model comparisons, method notes | For the supervisor; on demand |
| **P7** | **Learning and account**: glossary, quiz, settings | Engagement and education |

Rules that follow from this order:

- **Limitations stay visible, but quiet.** "Historical, not current advice" and
  "agreement is not accuracy" sit next to the numbers they qualify, in small
  secondary text. Don't hide them in a footer, and don't shout them in a big
  coloured box (except the real warning panels listed per page).
- **Detail goes behind a click.** Method notes, full tables and downloads use
  expandable sections, tabs or "show all", so P1–P3 stay at the top.
- **Tables before cards for lists.** Users compare instruments and models side
  by side.

---

## 4. Global layout and navigation

### Sidebar (desktop: fixed on the left; phone: hamburger drawer)

- Product name "QuantSight" with the sub-label "Financial research".

**Workspace**
- Dashboard `/`
- Market explorer `/market`
- Portfolio `/portfolio`

**Evaluation**
- Backtesting `/backtesting`
- Training history `/timeline`
- Forward results `/track-record`
- Model health `/model-health`
- Model comparison `/compare`
- Model results `/leaderboard`

**Learning & account**
- Prediction quiz `/game`
- Settings `/settings`

**Bottom of the sidebar**
- "AI Assistant" button (desktop)
- "Sign in" button, or the signed-in user's avatar and email with "Sign out"
- Footer text: "Research & learning · Five-session horizon"

Hidden routes: `/detail/:ticker` (opened from any ticker link) and `/login`.

### AI Assistant (on every page)

- **Placement:** on desktop it opens from the sidebar button. On phones it is a
  small labelled "AI Assistant" button at the bottom right.
- **Panel:** about 24rem wide by 34rem tall. Header "QuantSight Assistant ·
  Grounded in real model data", plus Clear and Close buttons.
- **How it answers:** the AI (Groq, with tool-calling) answers from real data:
  - ticker list
  - market overview
  - per-ticker explanation
  - live price signal
  - market sentiment
  - historical track record
  - live track record
- **Page awareness:** it receives the current ticker on a Detail page, or the
  current path on any other page.
- **Starter prompts:**
  - "Explain AAPL's saved signal"
  - "Explain RSI in simple terms"
  - "Summarize the saved news sentiment"
  - "Should I look at AAPL?"
- **Behaviour:** answers stream in as text. History is kept in the browser.
  The limit is 12 messages per minute per visitor, with a "Too many messages"
  error when exceeded.
- **States:** empty (show the starter prompts), streaming (typing indicator),
  error (message plus retry), rate-limited.

### Global states every page handles

- **Loading:** a skeleton or a short status line. The backend runs on Render's
  free tier and can take 30–60 seconds to wake. After a few seconds, show
  "Still waiting. The server may be starting or busy."
- **Error:** what failed, plus a "Try again" button.
- **Empty:** the reason, plus the next action.
- **Accessibility:**
  - keyboard focus visible everywhere
  - tables use real `<th>`
  - colour is never the only signal (BUY/SELL always written as text, with an
    arrow)
  - reduced-motion respected
  - phone width 320–390px with no sideways page scroll (wide tables scroll
    inside their own container)

---

## 5. Value formats and vocabulary

| Thing | Format | Typical values |
|---|---|---|
| Signal | `▲ BUY`, `▼ SELL`, `◆ HOLD` (text always present) | — |
| P(up) | percent, 1 decimal: `53.1%` | 35–58% |
| Accuracy | percent, 1–2 decimals | 47–56% |
| Brier loss (probability error, lower is better) | 4–6 decimals | 0.247–0.258 |
| Agreement | Strong / Moderate / Mixed | — |
| Risk | Low / Medium / High | — |
| Returns | percent, signed | — |
| Sharpe | 2 decimals | — |
| Differences | signed with a 95% range: `−0.0005 [−0.0010, −0.0001]` | — |
| Dates | ISO `2024-12-20` | — |

Difference ranges are read as follows. If the range includes zero, show
"could be zero". If it doesn't, show "clear".

Terms the site uses (keep them; the Learn tab explains them):
- P(up)
- BUY/SELL signal
- Strong/Moderate/Mixed agreement
- RSI
- MACD
- Bollinger Bands
- SMA/EMA
- AUC-ROC
- LSTM attention weights
- VADER/GDELT sentiment
- WSB sentiment
- Decision timeline
- Investment risk level

---

## 6. Screen by screen

The priority labels below map to section 3. **Must see first** = above the fold.

### 6.1 Dashboard `/`

**Job:** the home screen. Pick a training history, see the latest saved
signals, find an instrument, and jump to the evidence.
**Data:** `GET /dashboard?timeline=2015|2005`. The news archive panel uses
`GET /market-sentiment`.

**Current content, top to bottom**

1. **Header.**
   - Title "Dashboard" and the line "Find an instrument, inspect its
     prediction, and check the evidence."
   - **Training history switch:** two options, "Trained from 2015" (default)
     and "Trained from 2005". The choice is stored in the URL (`?timeline=2005`)
     and works with the arrow keys. Unknown values fall back to 2015.
   - Link "Compare timelines →" to `/timeline`.
2. **Snapshot strip "Historical model snapshot".**
   - "Saved outputs · five NYSE trading sessions ahead · models trained from {year}"
   - Signal dates (`2024-12-20`)
   - Coverage ("44 stocks and ETFs")
   - Warning "Historical outputs are not current trading signals."
   - If signal dates differ between models, an extra notice.
3. **"Find an instrument".**
   - A search box for ticker or company.
   - A table with columns: Instrument (ticker with company name; links to the
     Detail page), Saved vote (BUY/SELL/HOLD), Model agreement.
   - Shows 8 rows, with "Show all instruments" (44).
   - Footnotes: "agreement is not measured accuracy" and "Votes here come from
     the models trained from {year}; the analysis page shows the live models,
     so a few can differ."
4. **"Historical performance"** (backtest of the selected training history).
   - Evaluation window, session count and "net of costs".
   - A table of Model ensemble vs SPY benchmark: net return, Sharpe, maximum
     drawdown.
   - Explanations of Sharpe and drawdown, the costs (10 bps commission +
     5 bps slippage per side), and the risk-free rate.
   - Warning: "Exploratory simulation on reused historical data; not an
     independent test or a live result."
   - Link "Full backtest →".
5. **"Forward evaluation"** card.
   - Text: forecasts are recorded before their outcomes and resolve after five
     sessions.
   - Button "Check forecast outcomes →" to `/track-record`.
   - Sub-block "Model research" with "Open comparison →" to `/compare`.
6. **"Saved news archive"** (collapsed by default).
   - Archive window, article age ("not a live news feed"), headline count, and
     positive / neutral / negative percentages (VADER on the GDELT archive,
     January–April 2026).
   - An expandable table of daily values.
   - Labelled "Not a model output; the same for both training histories."

**Data available but not displayed yet**
- `kpis`: `buy_signals`, `sell_signals`, `hold_signals`, `strong_agreement`,
  `avg_confidence`
- `top_opportunities`: up to 5 BUY tickers, strongest agreement first, then by
  P(up)

You may use these. For example, a P1 strip reading "BUY 18 · SELL 6 · HOLD 20 ·
all four agree on 17" (current 2015 values).

**Priority**

| Level | Content |
|---|---|
| Must see first | timeline switch, signal date and historical label, the instrument search/table with votes, the BUY/SELL/HOLD counts |
| Next | backtest summary vs SPY, the link to forward results |
| On demand | news archive, method text |

**States**
- `/dashboard` 503 shows "Timeline predictions are not available on this server."
- Loading, error with retry, and "No instruments match your search."

### 6.2 Market explorer `/market`

**Job:** scan and compare all 44 instruments and every model's vote.
**Data:** `GET /overview` and `GET /metrics` (model accuracies for the column
headers). Live mode uses `GET /live-overview`.

**Current content**

1. **Header** "Market" with a sentence, and a button "Show live signals" /
   "Show saved votes".
2. **Summary strip:**
   - Instruments 44
   - BUY / SELL / HOLD, e.g. `4 / 17 / 23`
   - All four models agree (count)
   - Mean P(up)
   - Note: "Agreement and averages describe the models, not their accuracy."
3. **Filters:**
   - search (ticker or company)
   - signal filter: All / BUY / SELL / HOLD
   - agreement filter: All / Strong / Moderate / Mixed
   - the count "N of 44 instruments"
4. **Table.** Sortable by Instrument, Consensus and Mean P(up). Columns:

   | Column | Content |
   |---|---|
   | Instrument | ticker, linked; company name |
   | Consensus | BUY/SELL/HOLD |
   | Mean P(up) | percent |
   | XGB fin. | vote + P(up) |
   | XGB +sent. | vote + P(up) |
   | LSTM fin. | vote + P(up) |
   | LSTM +sent. | vote + P(up) |
   | Agreement | Strong/Moderate/Mixed |
   | Risk | Low/Medium/High |

   Each model column header also shows that model's saved test accuracy
   (e.g. "52.9% acc.").
5. **Footnote** explaining the model columns.

**Live mode**
- One XGBoost finance model on the latest completed session.
- Columns: Instrument, Direction, Direction P, Data close, Target close.
- Instruments that fail show their error text.
- A loading notice: Yahoo is queried per stock, which takes 20–40 seconds.
- An explanation line. A refresh button.

**Priority**

| Level | Content |
|---|---|
| Must see first | the consensus, P(up) and agreement for each ticker; the filters |
| Next | per-model votes and risk |
| On demand | model descriptions |

### 6.3 Stock analysis `/detail/:ticker` (most detailed page)

**Data**
- `GET /explain/{ticker}`
- `GET /stock/{ticker}?days=N` (OHLCV + indicators)
- `GET /history/{ticker}?days=7`
- `GET /accuracy-history/{ticker}`
- `GET /news/{ticker}?limit=8`
- TreeSHAP attribution endpoints (the FeatureAttribution component)

**Header**
- "← Back to Market", the ticker, company name, and "Saved votes and
  explanations from all four models".
- On the right: Consensus (▲ BUY), Mean P(up) (53.1%), Agreement (Moderate).

**Tabs:** Overview · Technical · Sentiment & Emotion · History · Learn

**Overview tab, in order**

1. **Summary line.** A plain-language reading (e.g. "AAPL shows mixed
   technical signals… 3 of 4 available model variants vote BUY. Agreement
   does not establish prediction accuracy."), plus the risk level
   ("High risk").
2. **Price chart.**
   - Modes: Candle / RSI / MACD.
   - Ranges: 1W, 1M, 3M (default), 1Y, 5Y, All.
   - Volume bars underneath.
3. **"Indicator & Model Summary".**
   - Four position bars (0–100) with labels and Bullish / Neutral / Bearish
     text: Technical indicators, Sentiment (GDELT + WSB), Emotion (WSB /
     GoEmotions), Average model P(up).
   - Then "4 Model Signals": each model's vote, P(up) and a small bar.
4. **"What moved this model's prediction?"** (TreeSHAP, XGBoost only).
   - A selector for the explanation model.
   - The saved input date and direction, plus "Output reconstruction verified".
   - Three figures: Raw model P(up), Calibrated P(up), Explained raw score.
   - A diverging bar chart of the top 8 feature contributions (toward DOWN on
     the left, toward UP on the right), plus "Other N inputs (sum)".
   - Text: baseline + contributions = raw score. A note that these are
     associations, not causes.
   - Expandable "All 30 inputs and verification details".
5. **"Bull Case vs Bear Case"** (rule-based).
   - **"How much to trust this signal":** historical accuracy at this
     agreement level and its coverage. For example, on AAPL: "3 of 4 models
     agree. Historically these were right about 52.1% of the time."
   - **"The honest read":** a verdict sentence.
   - Two columns, Bull case and Bear case: indicator reasons, and how many
     models voted each way.
   - **"Indicator and vote scenarios":** counterfactuals, e.g. "If RSI slipped
     under 70…" or "If 1 model flipped…".
6. **"Risk Assessment".**
   - Risk level on a Low / Medium / High scale.
   - 20-day volatility (% of price) and ATR (% of price).
   - An explanation sentence.
**Technical tab**
- "Technical Indicator Analysis": a rule-based reading per indicator (RSI,
  MACD, Bollinger, SMA/EMA, ATR …), each with a value, a signal and a reason.
- "AI Model Attention — Last 10 Trading Days" for both LSTMs: attention
  weight per input day, labelled as internal weighting, not an explanation of
  causes.

**Sentiment & Emotion tab**
- "Input variant comparison": finance vs finance + sentiment outputs for this
  ticker, with the note that differences don't establish a sentiment benefit.
- "Sentiment Analysis": GDELT news and Reddit WSB sources, each with a score,
  signal and reason.
- "Emotion Impact": six GoEmotions emotions from WSB posts (fear, optimism,
  anger, excitement, confusion, disappointment).
- "Recent News": up to 8 headlines with date and source.
- Coverage is sparse. Many tickers have no text data, so empty states matter
  here ("no data for this ticker" is the common case, not an error).

**History tab**
- "Track Record": for each model, how often it was right on this ticker over
  the test period.
- "Decision Timeline": how the signal changed over the last 7 trading days.

**Learn tab**
- Glossary cards: BUY/SELL signal, P(up), agreement levels, RSI, MACD,
  Bollinger Bands, SMA/EMA, AUC-ROC, LSTM attention weights, VADER/GDELT
  sentiment, WSB sentiment, decision timeline, investment risk level.

**Priority**

| Level | Content |
|---|---|
| Must see first | consensus, P(up), agreement, signal date, summary sentence, risk level, the four model votes |
| Next | "How much to trust this signal" (baseline context), TreeSHAP "what moved it", bull vs bear |
| Then | price chart and indicator detail |
| On demand | attention weights, sentiment/emotion (sparse), news, glossary |

### 6.4 Portfolio `/portfolio`

**Job:** track a personal watch-portfolio against the models' saved votes.

**Storage**
- Guests: browser `localStorage`.
- Signed in: Supabase table `portfolio_holdings`, private to each user.
- On first sign-in, the user is offered an import of their guest holdings.

**Data**
- `GET /tickers` (choices)
- `GET /realtime/{ticker}` (current price, daily change %)
- `GET /explain/{ticker}` (saved model signal)
- `GET /overview` (suggestions)

**Content**
1. **Header** "My Portfolio".
2. **Summary figures:**
   - Total Value
   - Total Return
   - Daily quote P&L (today's change based on the live quote)
3. **"Add a stock to your portfolio":** ticker select, number of shares, buy
   price (USD).
   - Validation: "Please select a ticker." "Shares must be a positive number."
     "Buy price must be a positive number."
4. **Holdings table:** ticker (link) with a "● live" badge when the quote is
   live, Shares, Buy Price, Current Price, P&L, Model Signal, Signal date,
   remove button, "View →".
   - Empty state: "Your portfolio is empty".
5. **"Other historical BUY votes":** up to 5 tickers not in the portfolio
   whose saved consensus is BUY with Strong agreement.
   - Warning: "These votes come from a historical snapshot and are not
     current trading instructions."

**Priority:** first the value, return and daily P&L, plus the holdings with
their current signal. Next, add a stock. Last, the suggestions.

### 6.5 Backtesting `/backtesting`

**Job:** a historical trading simulation of each model, against benchmarks.
**Data:** `GET /backtest`. CSV/JSON downloads come from
`GET /backtest/export?kind=metrics|trades|daily|report|periods&strategy=…`.

**Content**
1. **Header** with a sentence, plus a **Strategy selector**. There are 15
   strategies:
   - SPY buy and hold
   - Equal-weight universe
   - each of the 12 model variants (XGBoost, LSTM, GRU, Random Forest,
     Logistic Regression and Transformer, each in finance and sentiment
     versions)
   - the four-model probability ensemble (default)
2. **Warning panel:** "Exploratory results. These models were developed using
   this historical period…"
3. **Evaluation strip:** dates (2023-02-22 → 2024-12-20), 462 trading sessions,
   starting capital $100,000, costs 15 bps per side, risk-free 0%.
4. **Headline figures:**
   - Net total return (with ending value)
   - Sharpe ratio (with SPY's value and the bootstrap interval)
   - Maximum drawdown (with SPY's value and the longest underwater period)
   - Return minus SPY
5. **"How to read these results"** (expandable).
6. **Charts:**
   - "Growth of $100,000": lines for the strategy, SPY and the equal-weight
     universe.
   - "Decline from previous peak": the drawdown area.
7. **Secondary figures:** annualised return (CAGR) and volatility,
   Sortino / Calmar, average market exposure and costs paid, positive-return
   days.
8. **"Performance over time":**
   - months beating SPY, best and worst month
   - a year table: period, dates, sessions, net return, SPY, equal-weight,
     difference
   - an expandable monthly table
9. **"All strategies · same evaluation period":** a table of net return, CAGR,
   Sharpe, Sortino, max drawdown and exposure for all 15 strategies.
10. **"Prediction quality is a separate measurement":** accuracy, always-UP,
    balanced accuracy, macro F1, ROC-AUC, MCC, Brier, BUY prediction rate.
11. **"Could random selection do this?":** where the strategy's Sharpe ranks
    among 1,000 random portfolios.
12. **"Cost sensitivity":** returns at 0, 5, 15, 30 and 50 bps.
13. **"Methodology and study limitations"** (expandable).
14. **"Download the evidence":** five buttons, plus the run id and generated
    time.

**Priority**

| Level | Content |
|---|---|
| Must see first | strategy vs SPY: net return, Sharpe, drawdown, plus the warning, the period and costs |
| Next | the growth and drawdown charts, the random-portfolio check, cost sensitivity |
| On demand | all-strategies table, prediction quality, method, downloads |

### 6.6 Training history `/timeline`

**Job:** compare the served models trained from 2015 with the same models
trained from 2005 (which adds the 2008 crisis). The test days are identical:
6 Feb 2023 to 20 Dec 2024, 20,812 rows.
**Data:** `GET /research/timeline-comparison`.

**Content**
1. **Header:** "Training history: 2015 vs 2005", the question "Does training
   on ten more years, including 2008, change the predictions?", and the link
   "Dashboard with 2005 models →".
2. **"What each version learned from":**
   - a table: version, training period, rows, share up after 5 days, crises
     seen in training
   - a line chart of instruments available each year
3. **"Prediction quality on the same test days":** a table per model (four
   rows):
   - accuracy for 2015 and for 2005, the difference in points with its 95%
     range
   - Brier for 2015 and for 2005, the difference with its range
   - AUC for both
   - Below it: the baselines, and the LSTM spread over three training seeds.
4. **"When a version says 60%, how often was it right?":** a calibration chart
   (10 equal-sized groups, stated vs observed), with a perfect-calibration line
   and a model selector.
5. **"How often the two versions agree":** a table of same-call %,
   disagreements, and who was right when they disagreed.
6. **"Trading simulation":** a table of the two ensembles vs SPY: net return,
   yearly return, Sharpe, worst drop, turnover.
7. **"What each version relies on":** top TreeSHAP indicator ranks for 2015 vs
   2005, with the rank change (XGBoost).
8. **"Crisis years, one year at a time":**
   - a line chart of yearly Brier from 2008 to 2024 for both versions, a
     dashed baseline line, and shaded crisis years
   - a paired summary sentence with ranges
   - a "Named episodes" table: 2008 crisis, 2011 debt ceiling, 2015–16 China
     and oil, late 2018, COVID, 2022 rate shock
   - an expandable yearly table
9. **"Limits of this comparison"** (a list).

**Key finding to communicate:** more history did **not** clearly improve
accuracy. Most differences "could be zero". The 2015 ensemble's simulated
return was higher, but that is a single exploratory path.

**Priority:** the quality table with differences and ranges first. Then the
crisis-years chart (the lecturer's question). Then calibration and agreement.
The rest after.

### 6.7 Forward results `/track-record`

**Job:** the only genuinely out-of-sample evidence. Forecasts are recorded
each day before their outcomes are known, and resolved five sessions later.
**Data:** `GET /live-track-record?days=30|90|180|365` (default 90).

Current values: 880 forecasts logged (44 a day), 660 resolved, 220 pending.

**Content**
1. **Header** "Forward results", a window selector (last 30 / 90 / 180 / 365
   days), and an export button.
2. **Headline figures:**
   - Recorded model accuracy
   - Always-UP accuracy (on the same resolved stocks and dates)
   - Resolved forecast dates ("Stocks from one date share market conditions")
   - Pending forecasts ("Excluded from performance scores")
3. **"What these results show"** (an assessment).
   - States such as "Early results…", "Recorded accuracy equals always
     predicting UP", or "A baseline difference is not available yet".
4. **Probability quality:** observed probability groups (calibration) and
   Brier loss.
5. **Forecast date results:** accuracy per date cohort.
6. **Exploratory uncertainty intervals:** 95% ranges for direction accuracy and
   for accuracy minus always-UP.
7. **Forward model version results:** grouped by model / feature / calibration
   version.
8. **"Recent forecasts":** Resolved | Pending tabs. A table of instrument,
   forecast session, target session, recorded direction, P(up), actual
   direction, status (Correct / Incorrect / pending).

**Priority:** accuracy next to always-UP, plus the sample size (resolved
dates) first, since it is the most honest number on the site. Then the
assessment sentence and the intervals. Then the recent forecasts table.

### 6.8 Model health `/model-health`

**Job:** an operations check that the daily collection ran and that the model
inputs look normal. These are not accuracy scores.
**Data:** `GET /model-health?days=7|30|90`.

**Content**
1. **Window selector:** 7 / 30 / 90 days.
2. **"Collection freshness":** whether today's records exist. If not: "The
   recording window is still open; the scheduled collector may still run."
3. **"Recorded snapshot":**
   - Snapshot coverage (e.g. 44/44, "All monitored tickers are represented")
   - Records with input issues
   - Features to review (historical range checks)
4. **"What the checks mean"** (an assessment).
5. **Expandable sections:**
   - "Input ranges by feature": a table of raw and calibrated P(up) and each
     input against its historical range
   - "Record checks and versions": the counts of off-list tickers, invalid
     probabilities, decisions that disagree with the 50% rule, bad timing
     metadata, and missing inputs
   - "Historical reference and method"
6. **Empty state:** "No saved forecasts in this window".

**Priority:** freshness and coverage first (green or problem), then issues to
review. Everything else on demand.

### 6.9 Model comparison `/compare`

**Job:** the research evidence: do the models beat baselines, does news help,
and how do the explanation methods compare.

**Data**
- `GET /research/xai-comparison`
- `GET /research/development-models` (plus its export)
- `GET /research/development-confidence` (plus its export)
- `GET /research/news-comparison`
- `GET /metrics`
- `GET /confidence-boost`
- `GET /tickers`

**Content**
1. **"Explanation method comparison":** TreeSHAP vs LIME for XGBoost, and
   Integrated Gradients vs day-window occlusion for the LSTM. The full study
   opens on "Open XAI study".
2. **"Do the models beat a simple baseline?"** (development study, 2022–2024).
   - Badges "Development only · 2022–2024" and "2025 candidate test remains
     unopened".
   - Figures: 32,472 validation observations, 44 instruments / 13 fixed
     inputs, 9 + 9 fits.
   - A finding panel: no tested predictor beat the training-prior baseline on
     mean Brier loss.
   - An evaluation period selector.
   - A table of 9 candidates (3 baselines + 6 models) with accuracy, balanced
     accuracy, MCC, ROC-AUC, Brier loss and "Predicts UP".
   - Expandable "Probability reliability, uncertainty and method" and "Does
     stronger confidence improve accuracy?" (the confidence audit).
   - A JSON download.
3. **"Does financial news improve prediction?"** (2023 study).
   - Figures: 10,780 observations, 3,658 with news, 26/44 instruments covered.
   - A model selector.
   - A table: constant prior, Finance, + coverage, + VADER, + FinBERT, with
     accuracy, balanced accuracy and Brier.
   - The FinBERT vs VADER interval.
   - Method notes.
4. **Historical variant notice** (amber): the saved 2023–2024 text inputs are
   zero, so the older variants can't show a sentiment benefit.
5. **Figure strip:** highest accuracy (with model), sentiment variant accuracy
   change, F1 change, XGBoost P(up) change.
6. **"Accuracy Metrics — All 4 Model Variants":** a table of accuracy, F1,
   precision, recall and AUC, with the best in each column marked.
7. **"Performance Bar Chart":** grouped bars for the four models across the
   five metrics.
8. **"Historical Variant Differences":** paired bars, finance vs sentiment, for
   XGBoost and for the LSTM.
9. **"Per-Ticker Signal Comparison":** pick a ticker to see all four models'
   signals.

**Priority:** the baseline study's finding (no model beats the baseline) first,
since it is the core academic result. Then the news study, then the XAI study.
The older variant metrics come last.

### 6.10 Model results `/leaderboard`

**Job:** rank every trained model variant by its saved test-set metrics.
**Data:** `GET /metrics`. There are 13 entries: XGBoost, LSTM, GRU, Random
Forest, Logistic Regression and Transformer, each in Finance Only and Finance
+ Sentiment versions, plus the four-model ensemble.

**Content**
- A sortable table: Rank, Model (with its colour dot), Data (Finance or
  + Sentiment), Accuracy, F1, Precision, Recall, AUC-ROC.
- A "Random Guess" reference row at 50%.
- Error state: "Could not load model metrics…".

**Priority:** the ranking with the 50% reference row visible.

### 6.11 Prediction quiz `/game`

**Job:** learning by play. The player sees a real historical case (ticker,
date, close price, plus hints such as the RSI value and MACD direction) and
guesses what the model predicted.

**Data**
- `GET /game/question?difficulty=easy|medium|hard&model_key=…`
- `POST /game/answer` returns `correct`, `actual_signal`, `confidence`,
  `explanation`, `points_earned`, and `reasons` ("Why the model saw a BUY
  here").

**Progress**
- Score, streak, level, high score, totals and history are kept in
  `localStorage`. Signed-in players sync them to Supabase `game_progress`.
- Levels: Rookie Analyst (0), Junior (250), Senior (750), Lead (1500),
  Master Trader (3000).

**Content**
1. **Header** with the level badge, score, streak ("🔥 N streak!") and high
   score.
2. **Settings:** difficulty and model selector, plus a "Your Progress" summary.
3. **Question card:** ticker | date | close price; hint rows; buttons [▲ BUY]
   [▼ SELL].
4. **Result card:** correct or wrong, points, explanation, reasons, and "Next
   Question →".
5. **Recent results** history list.
6. **Leaderboard:** top high scores across all users. "Sign in to appear on the
   leaderboard yourself."
7. **Celebrations:** confetti, sound and toast on streaks and level-ups. All of
   these respect reduced motion and the sound setting.

This is the one playful page; emoji and celebration are acceptable here.

### 6.12 Settings `/settings`

All settings are real and persisted.

- **Account:** the signed-in email, or "You're browsing as a guest". When
  signed in: a display name (shown on the quiz leaderboard instead of the
  email) and change password (new and confirm fields). Sign-out is in the
  sidebar.
- **Game Preferences:** sound effects toggle, default difficulty
  (Easy / Medium / Hard), default model (the four served models).
- **Accessibility:** reduce motion (turns off confetti and count-up even if the
  system doesn't request it).
- **Data:**
  - Export Portfolio (CSV)
  - Export Game History (CSV)
  - Clear local guest-mode data (needs a second click to confirm)

### 6.13 Login `/login`

- A single page for sign-in and sign-up: "Continue with Google", or email and
  password with a sign-in / sign-up toggle.
- Messages: "Enter both an email and a password." and "Check your email to
  confirm your account, then sign in."
- States that signing in is optional; everything works in guest mode.

---

## 7. Rules the redesign must keep

### Honesty

1. Every historical number is labelled historical, with its date. Never imply
   that 2024 votes are current advice.
2. Accuracy always appears next to its baseline (always-UP, or the constant
   probability).
3. Show uncertainty ranges and say "could be zero" when a range includes zero.
4. Keep these exact disclaimers near the numbers they qualify:
   - "agreement is not accuracy"
   - "Exploratory simulation on reused historical data; not an independent
     test or a live result."
   - "Historical outputs are not current trading signals."
   - "These associations explain this model output, not causes of price
     changes."
5. Missing text data shows "not covered", never a fake neutral score.
6. No invented data, placeholder charts or decorative numbers.

### Visual (from the project's design contract)

- **No AI-default styling:**
  - radial gauges
  - glowing cyan or purple accents
  - gradients and gradient text
  - glassmorphism
  - coloured-border KPI tiles
  - cards inside cards
  - emoji icons (except on the quiz page)
  - small uppercase labels above every heading
  - uppercase company names
- **Plain figures, not hero gauges.** P(up) values sit near 50%, so a gauge or
  big ring exaggerates the certainty.
- **Lists of instruments or models are tables.** Numbers are right-aligned and
  use tabular figures.
- **Colours carry meaning.**
  - Green = BUY or better, red = SELL or worse, amber = HOLD or caution.
  - The text label is always present.
  - Keep one accent colour for links, focus and selection.
- **Chart colours.** Model identity colours in charts are XGB finance blue
  `#3b82f6`, XGB sentiment indigo `#6366f1`, LSTM finance amber `#f59e0b` and
  LSTM sentiment purple `#a855f7`. If you change them, keep four distinct,
  colour-blind-safe colours.
- **Current tokens** (you may change them, but justify it):
  - IBM Plex Sans and Mono
  - warm graphite dark theme: page `#111214`, surface `#18191c`, lines
    `#26282c`, text `#ebe9e6`
  - accent blue `#6ea0f2`
  - radius 6px
  - no shadows

  A light theme option would be welcome. The current site is dark only.

### Functional

- Keep every route, link, filter, sort, selector, download and state listed in
  section 6.
- Keep URL state: `?timeline=` on the Dashboard.
- Keyboard and screen reader support: real buttons and links, `<th scope>`,
  labelled inputs, `aria-sort` on sortable headers, `aria-pressed` and radio
  roles on toggles, a visible focus ring.
- Phone layout at 320–390px with no page-level sideways scroll.

---

## 8. Known pain points to solve

1. **Some pages are long scrolls.** Detail, Compare, Backtesting and Timeline
   need a clearer hierarchy: a P1 summary, then progressive disclosure.
2. **The navigation has 11 entries.** "Evaluation" alone has six. Consider
   grouping (e.g. an "Evidence" hub) without removing pages.
3. **Two numbers can disagree.** The Dashboard shows timeline-model votes, and
   Detail shows the live models. The difference must be obvious but calm.
4. **The models can feel too similar.** On the Market table, the four model
   columns look alike; make the consensus and its agreement stand out.
5. **Wide tables on phones.** The Market table (10 columns) and Backtesting's
   all-strategies table need a mobile pattern (e.g. a pinned first column, or
   a row-to-card switch on phones).
6. **Sentiment and emotion coverage is sparse.** Design good empty states,
   not empty charts.
7. **Slow first load.** Design the slow-loading state ("server waking up") so
   it doesn't look broken.

---

## 9. API reference (backend `https://quantsight-rikc.onrender.com`)

| Endpoint | Used by | Key fields |
|---|---|---|
| `GET /dashboard?timeline=2015\|2005` | Dashboard | `timeline`, `snapshot{latest_signal_date, earliest_signal_date, mixed_signal_dates, undated_signals, model_count}`, `instruments[]` (same rows as /overview), `kpis{total_tickers, buy_signals, sell_signals, hold_signals, strong_agreement, avg_confidence}`, `top_opportunities[{ticker, overall_signal, confidence, agreement_level, risk_level}]`, `backtest{evaluation{start,end,sessions}, config{commission_bps, slippage_bps, top_n, annual_risk_free_rate}, ensemble{total_return, cagr, sharpe, sortino, max_drawdown, …}, spy{…}}`, `news[]` |
| `GET /overview` | Market, Portfolio | `data[{ticker, signals{xgb_finance\|xgb_sentiment\|lstm_finance\|lstm_sentiment: {signal_label, confidence, date}}, overall_signal, overall_confidence, agreement_level, risk_level}]` |
| `GET /live-overview` | Market live mode | `data{TICKER: {signal_label, direction_confidence, probability_up, date, target_date, source, error}}`, `generated`, `disclaimer` |
| `GET /metrics` | Market, Compare, Leaderboard | per model: `model, variant, accuracy, f1, precision, recall, auc_roc` (13 entries) |
| `GET /explain/{ticker}` | Detail, Portfolio | `date, overall_signal, overall_confidence, agreement_level, risk_level, risk_score, risk_reason, risk_volatility_pct, risk_atr_pct, summary, bull_case, bear_case, verdict, counterfactuals, reliability{level, historical_accuracy, coverage, statement}, technical_score, sentiment_score, emotion_score, model_score, models[{model_key, model_label, signal_label, confidence, uses_sentiment}], indicator_signals[{name, value, signal, reason, weight}], sentiment_signals[…], emotion_signals[…], lstm_attention` |
| `GET /stock/{ticker}?days=N` | Detail chart | daily OHLCV + indicators (RSI, MACD, Bollinger, SMA, EMA, ATR, volume) |
| `GET /history/{ticker}?days=7` | Detail decision timeline | per day: each model's signal and P(up) |
| `GET /accuracy-history/{ticker}` | Detail track record | per model: hit rate on this ticker over the test period |
| `GET /news/{ticker}?limit=8` | Detail | headlines with date and source |
| `GET /market-sentiment` | Dashboard archive | `window_start, window_end, age_days, article_count, positive_pct, neutral_pct, negative_pct`, daily values |
| `GET /realtime/{ticker}` | Portfolio | current price, `change_pct`, live flag |
| `GET /live/{ticker}` | live signal | `signal_label, probability_up, raw_probability_up, direction_confidence, date, target_date, rsi, macd_direction, bb_position_pct, close_price, model_version, feature_version` |
| `GET /backtest`, `/backtest/export` | Backtesting | strategies with metrics, curve, intervals, classification, random null, cost sensitivity, periods |
| `GET /live-track-record?days=N` | Forward results | `as_of, total_logged, total_resolved, total_pending, accuracy_pct, always_up_accuracy_pct, brier_score, evidence{…intervals, cohorts, versions}, recent_resolved[], recent_pending[]` |
| `GET /model-health?days=N` | Model health | freshness, coverage, quality counts, feature range checks |
| `GET /research/timeline-comparison` | Training history | timelines (training, models, backtest, shap), differences, agreement, shap_rank_changes, crisis{years, episodes, arm_comparison}, limitations |
| `GET /research/development-models`, `/development-confidence`, `/news-comparison`, `/xai-comparison` | Compare | study reports |
| `GET /confidence-boost` | Compare | P(up) difference between variants |
| `GET /tickers` | Portfolio, Compare | 44 tickers |
| `GET /game/question`, `POST /game/answer` | Quiz | question, hints; result, points, reasons |
| `POST /chat` | AI Assistant | streamed text; 429 when rate-limited |

**The 44 instruments**
- **Tech and communication:** AAPL, MSFT, NVDA, ADBE, CRM, ORCL, INTC, AMD,
  GOOGL, META, NFLX, SNAP
- **Consumer:** AMZN, TSLA, MCD, NKE, TGT, UBER, WMT, COST
- **Finance:** JPM, BAC, C, GS, MS, WFC, PYPL
- **Health:** UNH, JNJ, PFE, MRNA, ABBV, CVS
- **Energy:** XOM, CVX, COP, SLB, OXY
- **ETFs:** SPY, QQQ, DIA, IWM, GLD, TLT

---

## 10. A prompt you can paste with this file

> You are a senior product designer for data-heavy research tools. Read the
> attached QuantSight UI redesign brief. Propose a redesigned interface that
> follows the global priority order (section 3) and keeps every feature in
> section 6 and every rule in section 7.
>
> Start with the design system. Then go screen by screen in this order:
> Dashboard, Stock analysis, Market explorer, Forward results, Backtesting,
> Training history, Model comparison, Portfolio, then the rest. For each
> screen give the desktop and phone layout, the components, and how P1 to P3
> stay above the fold.
>
> Do not invent data. Where you would like data that doesn't exist, list it
> separately as a suggestion. End with the build order you recommend for a
> React + Tailwind + Recharts codebase.
