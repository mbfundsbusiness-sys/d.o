// Self-study tracks (they replaced the uni modules). Trading is the user's number one
// priority, so tracks link back to it where the link is real; economics is also taught
// as a subject in its own right. Each has a tutor
// brief and an ordered syllabus; which lessons are done lives in study_progress.
// Economics gets its own hour of the daily study time (rules.targets.economics_min);
// the other tracks share the rest (lib/scholarship/study.ts).

export type TrackKey = 'economics' | 'numerology' | 'trading_edge' | 'money';

export type Lesson = { key: string; title: string; goal: string };

export type Track = {
  key: TrackKey;
  title: string;
  short: string;
  /** Track-specific tutor brief added to the Study assistant's prompt. */
  brief: string;
  /** false = taught on request only; the planner never gives it daily study time. */
  planned?: boolean;
  /** Paused: not shown, taught or planned (progress is kept). */
  hidden?: boolean;
  syllabus: Lesson[];
};

export const TRACKS: Track[] = [
  {
    key: 'economics',
    hidden: true,
    title: 'Economics',
    short: 'Economics',
    brief:
      'A full economics education, not only what moves markets: how people, firms, governments and countries make choices, from first principles (scarcity, supply and demand, incentives) through micro, macro, money, trade, development and economic history. Teach it as a subject in its own right, with real-world examples from everyday life, the UK and the world, and the main schools of thought where they disagree. Where it genuinely connects to the user\'s trading (futures on a prop firm, forex, indices/CFDs, crypto), close with that link: which markets react, which data to watch, when to stand aside. Do not force a trading angle where there is none. Add a light numerology angle where it fits naturally (e.g. the Universal Year of big historic events), always as something to test, not as a cause. Say when your knowledge may be out of date.',
    syllabus: [
      // Foundations
      { key: 'scarcity', title: 'Scarcity, choice and opportunity cost', goal: 'What economics studies, trade-offs, and thinking at the margin.' },
      { key: 'supply_demand', title: 'Supply and demand', goal: 'How prices form, shifts vs movements along a curve, shortages and surpluses.' },
      { key: 'elasticity', title: 'Elasticity', goal: 'How strongly buyers and sellers react to price, and why it decides who pays a tax.' },
      { key: 'incentives', title: 'Incentives and behavioural economics', goal: 'Rational choice vs real behaviour: loss aversion, anchoring, herd behaviour, and how they show up in your own decisions.' },
      // Microeconomics
      { key: 'firms', title: 'Firms, costs and profit', goal: 'Fixed and variable costs, economies of scale, why firms grow or fail.' },
      { key: 'market_structures', title: 'Competition, monopoly and market power', goal: 'Perfect competition to monopoly; how big tech, utilities and supermarkets set prices.' },
      { key: 'labour', title: 'The labour market and wages', goal: 'What sets pay, skills and productivity, self-employment and the gig economy, minimum wage debates.' },
      { key: 'externalities', title: 'Market failure: externalities and public goods', goal: 'Pollution, healthcare, education: why markets under- or over-provide, and the fixes.' },
      { key: 'government', title: 'Taxes, spending and the role of government', goal: 'Where UK tax goes, who pays it, deficits and national debt, and the arguments for bigger or smaller states.' },
      // Macroeconomics
      { key: 'gdp', title: 'GDP, growth and the business cycle', goal: 'Measuring an economy, what drives long-run growth, and booms and recessions.' },
      { key: 'inflation', title: 'Inflation', goal: 'Causes (demand, costs, money), how CPI is measured, who wins and loses, and why markets watch each release.' },
      { key: 'unemployment', title: 'Unemployment and the jobs data', goal: 'Types of unemployment, the Phillips curve, and why NFP day moves every market.' },
      { key: 'money_banking', title: 'Money, banks and how money is created', goal: 'What money is, fractional reserve banking, bank runs, and where crypto fits.' },
      { key: 'central_banks', title: 'Central banks and interest rates', goal: 'The Fed, BoE and ECB, how rate changes ripple through mortgages, jobs, the pound, stocks and crypto.' },
      { key: 'fiscal_monetary', title: 'Fiscal vs monetary policy', goal: 'Keynes vs Friedman, stimulus, austerity, QE and QT, and how each shows up in prices.' },
      // The global economy
      { key: 'trade', title: 'International trade and globalisation', goal: 'Comparative advantage, tariffs, Brexit and trade wars, winners and losers.' },
      { key: 'exchange_rates', title: 'Exchange rates and the balance of payments', goal: 'What makes a currency rise or fall, the dollar\'s role, and what it means for forex.' },
      { key: 'development', title: 'Development: why some countries are rich', goal: 'Institutions, geography, education and investment; China, India, Africa compared.' },
      // History and markets
      { key: 'crises', title: 'Economic history: booms, busts and crises', goal: 'The Great Depression, the 1970s, the dot-com bubble, 2008 and Covid: causes, responses and lessons.' },
      { key: 'markets_economy', title: 'How financial markets link to the economy', goal: 'Bonds, stocks, commodities and currencies as the economy\'s scoreboard; yields, the dollar and risk-on/risk-off.' },
      { key: 'cycles', title: 'Long cycles, and the numerology lens', goal: 'Business, credit and debt cycles; then check big turning points against their Universal Year/Day numbers to see whether any pattern holds.' },
      { key: 'weekly_view', title: 'Reading the news like an economist', goal: 'A short weekly note: what happened in the economy, why, what to watch next; check it a week later.' },
    ],
  },
  {
    key: 'numerology',
    title: 'Numerology (GG33, Gary the Numbers Guy)',
    short: 'Numerology',
    brief:
      'The user follows Gary the Numbers Guy (Gary Grinberg, GG33). Teach the Pythagorean numerology he uses: reducing dates to a digit while keeping master numbers 11/22/33, Life Path, Birthday number, Personal Year/Month/Day, Universal Day, karmic debt numbers, name numbers, and his pairing of numerology with the Chinese zodiac. Work every example on the user\'s own numbers (in the profile below). Say "GG33 teaches..." only for what the user\'s saved research notes or widely known GG33 material support; when unsure whether something is Gary\'s specific take or general numerology, say so. Numerology is a belief system with no scientific evidence behind it: teach it faithfully as what it claims, and be honest about that when it matters (decisions about money). End each lesson with how the user could apply it to their trading routine and test it in their trade journal.',
    syllabus: [
      { key: 'reduce', title: 'Reducing numbers and the master numbers', goal: 'Reduce any date or number by adding digits; know why 11, 22 and 33 are kept.' },
      { key: 'life_path', title: 'Your Life Path (11)', goal: 'Work out a Life Path both ways (all digits, and day+month+year) and what an 11 is said to mean.' },
      { key: 'birthday', title: 'Your Birthday number (22)', goal: 'What the birthday number adds on top of the Life Path; 22 as the master builder.' },
      { key: 'core_1_9', title: 'The meanings of 1 to 9', goal: 'Each number\'s traits and shadow side, with an example person or date for each.' },
      { key: 'personal_cycles', title: 'Personal Year, Month and Day', goal: 'Calculate them for any date and read the 9-year cycle you are in.' },
      { key: 'universal', title: 'Universal Year, Month and Day', goal: 'The numbers everyone shares on a date, and how they combine with your personal ones.' },
      { key: 'karmic', title: 'Karmic debt numbers (13, 14, 16, 19)', goal: 'Spot them before reduction and what each is said to ask of you.' },
      { key: 'chinese_zodiac', title: 'Chinese zodiac: you are a Wood Monkey', goal: 'Animal, element, allies and clashes, and how GG33 pairs them with your numbers.' },
      { key: 'names', title: 'Name numbers (Expression and Soul Urge)', goal: 'The letter chart (A=1 ... I=9), and working out your name\'s numbers.' },
      { key: 'compatibility', title: 'Compatibility of numbers', goal: 'Which Life Paths are said to work together or clash, for partners, friends and business.' },
      { key: 'money_numbers', title: 'Numbers and money: 8, 28 and 33', goal: 'What GG33 says about money numbers and money days; collect his claims into notes to test later.' },
      { key: 'environment', title: 'Numbers around you', goal: 'Addresses, phone numbers, dates of signing and launching: how the teaching applies them.' },
      { key: 'evidence', title: 'Evidence and thinking clearly about it', goal: 'Confirmation bias, the Barnum effect, base rates; how to tell whether something you believe actually works for you.' },
    ],
  },
  {
    key: 'trading_edge',
    title: 'Numbers and trading',
    short: 'Numbers × trading',
    brief:
      'Turn the numerology the user is learning into something they can test against their own trading, instead of trusting it. Teach journaling (tag every trading day with its Universal and Personal Day), writing claims as testable hypotheses, sample size, win rate, expectancy and drawdown, and how to read the results honestly. Numerology is never a trade signal: risk rules and the user\'s own trading framework always come first, and you never say what to buy or sell. Where it does help is routine and discipline, e.g. a self-review on a 7 day or a "no new strategies" rule on a 5 day, if the user chooses that.',
    syllabus: [
      { key: 'why_test', title: 'Believe it or test it', goal: 'Why a belief about markets needs your own data before it touches your money.' },
      { key: 'journal', title: 'Tag your trading days', goal: 'Set up a journal row per trading day: date, Universal Day, Personal Day, trades, R result, rules followed.' },
      { key: 'hypotheses', title: 'Turn claims into hypotheses', goal: 'E.g. "I follow my rules better on Personal Day 4": something the journal can prove wrong.' },
      { key: 'stats', title: 'Win rate, expectancy and sample size', goal: 'Calculate them, and why 10 trades on "8 days" proves nothing.' },
      { key: 'risk_first', title: 'Risk rules come first', goal: 'Position sizing and max daily loss, which no number overrides.' },
      { key: 'discipline', title: 'Numbers for discipline, not signals', goal: 'Using your cycles to set routine (review days, rest days, no-trade days) if you choose to.' },
      { key: 'monthly_review', title: 'Monthly review: does the data back it?', goal: 'Compare results by day number; keep what holds up, drop what does not.' },
    ],
  },
  {
    key: 'money',
    title: 'Money and self-employment',
    short: 'Money',
    planned: false,
    brief:
      'Financial self-education for a young self-employed worker in the UK on a day rate (rules.finance.day_rate) with a changing rota. Teach clearly with worked UK examples using their real figures where the Finance data gives them. Tie every lesson to their trading: protecting trading capital, prop-firm fees and payouts as business income and costs, and keeping bills safe from trading losses. Education only: explain how things work and the trade-offs, never personal investment advice or product picks; point to HMRC/gov.uk or MoneyHelper for official detail, and say when rules or thresholds may have changed since you learned them.',
    syllabus: [
      { key: 'self_assessment', title: 'Self-employed tax: Self Assessment and NI', goal: 'Registering, allowable expenses, the 31 January deadline, payments on account, how much to set aside.' },
      { key: 'variable_income', title: 'Budgeting on a day rate', goal: 'Plan from a baseline month, pay yourself a fixed amount, smooth the gaps.' },
      { key: 'emergency_fund', title: 'Emergency fund', goal: 'How big, where to keep it, and why it comes before investing or trading capital.' },
      { key: 'compounding', title: 'Compound growth and time', goal: 'Work the maths for monthly saving over 10, 20 and 40 years.' },
      { key: 'isa_pension', title: 'ISAs, LISA and pensions (UK basics)', goal: 'What each wrapper is for and its rules, for a self-employed person.' },
      { key: 'credit', title: 'Credit and debt', goal: 'Credit scores, good and bad debt, what lenders look at when you are self-employed.' },
      { key: 'trading_capital', title: 'Trading capital vs savings', goal: 'Keep risk capital separate, size it so losing it does not touch your bills.' },
      { key: 'raise_income', title: 'Raising your income', goal: 'Increasing the day rate, more days, skills that pay, other income streams.' },
    ],
  },
];

/** Tracks in use (paused ones left out). */
export const VISIBLE_TRACKS = (): Track[] => TRACKS.filter((t) => !t.hidden);

export const trackByKey = (key: string): Track | undefined => TRACKS.find((t) => t.key === key);
