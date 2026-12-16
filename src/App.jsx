import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { supabase } from './supabaseClient';
import { Auth } from '@supabase/auth-ui-react';
import { ThemeSupa } from '@supabase/auth-ui-shared';
import { motion, AnimatePresence } from 'framer-motion';
import { buildCatalogDiagnostic, calculateUpscSubjectScores, findDiagnosticBankId, matchQuizSubject, normalizeDiagnosticResult, normalizeExamPlan, normalizeQuizQuestions, normalizeSubjectPerformance, parseQuizResponse, rankSubjects } from './studyPlan.js';
import { buildStudyPayload, fetchCountdowns, fetchExamCatalog, normalizeExamCatalog, refreshRoadmap, submitDiagnostic } from './studyApi.js';

const BACKEND_URL = import.meta.env.VITE_POLICY_PATH_API_URL || 'https://policy-path-ai-backend-1.onrender.com';
const STUDY_API_URL = import.meta.env.VITE_STUDY_API_URL || BACKEND_URL;

// Sanitize any legacy "Vault" text in AI responses or historical DB rows
const cleanCopy = (str) => {
  if (!str) return '';
  return str
    .replace(/Mixed Vault Test/gi, 'Mixed Polity Quiz')
    .replace(/your Vault/gi, 'Topics You Know')
    .replace(/\bVault\b/gi, 'Topics You Know');
};

// --- CURRICULUM DATA FOR LEARN & PRACTICE ---
const SUBJECTS_DATA = [
  {
    id: 'polity',
    icon: '📕',
    name: 'Indian Polity',
    totalTopics: 45,
    subtitle: 'Constitution, Parliament & Governance',
    chapters: [
      {
        id: 'source-of-authority',
        title: 'Source of Authority',
        defaultStatus: 'mastered',
        progress: 100,
        concept:
          'In India, constitutional sovereignty rests with "We, the People of India." The Constituent Assembly drafted and adopted the Constitution on 26 November 1949 on behalf of the citizens, making the people—not the British Parliament or any monarch—the ultimate fountainhead of legal and political authority.',
        keyPoints: [
          'Enacting clause of the Preamble establishes popular sovereignty ("We, the People of India").',
          'Adopted on 26 November 1949; came into full force on 26 January 1950.',
          'Constitution is supreme law; all three organs (Legislature, Executive, Judiciary) derive powers from it.',
        ],
        pyq: 'Asked in UPSC Prelims 2017, 2020 & 2021 (Nature of Indian Sovereignty & Preamble)',
      },
      {
        id: 'citizenship',
        title: 'Citizenship',
        defaultStatus: 'mastered',
        progress: 100,
        concept:
          'Articles 5 to 11 (Part II) of the Constitution deal with citizenship at the commencement of the Republic, while Parliament holds exclusive power under Article 11 to regulate acquisition and termination of citizenship via the Citizenship Act, 1955.',
        keyPoints: [
          'India follows Single Citizenship (borrowed from the UK), unlike dual citizenship in the USA.',
          'Five modes of acquisition under Citizenship Act 1955: Birth, Descent, Registration, Naturalisation, Incorporation of Territory.',
          'Three modes of loss: Renunciation, Termination, and Deprivation.',
        ],
        pyq: 'Asked in UPSC Prelims 2018 & 2021 (Single Citizenship & Constitutional Provisions)',
      },
      {
        id: 'fundamental-rights',
        title: 'Fundamental Rights',
        defaultStatus: 'in_progress',
        progress: 60,
        concept:
          'Articles 12 to 35 (Part III), known as the Magna Carta of India, guarantee six core civil and political rights enforceable directly by the Supreme Court (Article 32) and High Courts (Article 226) against arbitrary state action.',
        keyPoints: [
          'Six categories: Right to Equality (14–18), Freedom (19–22), Against Exploitation (23–24), Religion (25–28), Cultural & Educational (29–30), Constitutional Remedies (32).',
          'Article 20 and Article 21 can never be suspended even during a National Emergency (44th Amendment, 1978).',
          'Justiciable in nature and subject to reasonable restrictions in the interest of sovereignty, public order, and morality.',
        ],
        pyq: 'Asked in UPSC Prelims 2015, 2017, 2019, 2021 & 2023 (Article 14, 19, 21 & Writs)',
      },
      {
        id: 'directive-principles',
        title: 'Directive Principles',
        defaultStatus: 'not_started',
        progress: 60,
        concept:
          'Articles 36 to 51 (Part IV), borrowed from the Irish Constitution, are positive socio-economic obligations guiding the State to establish a Welfare State and economic democracy in India.',
        keyPoints: [
          'Non-justiciable in courts (Article 37), yet "fundamental in the governance of the country."',
          'Classified into three ideological streams: Socialistic, Gandhian, and Liberal-Intellectual principles.',
          'Minerva Mills case (1980) held that harmony and balance between Fundamental Rights and DPSP is part of the Basic Structure.',
        ],
        pyq: 'Asked in UPSC Prelims 2015, 2017, 2020 & 2023 (Welfare State & Separation of Judiciary)',
      },
      {
        id: 'fundamental-duties',
        title: 'Fundamental Duties',
        defaultStatus: 'not_started',
        progress: 0,
        concept:
          'Article 51A (Part IV-A) enumerates 11 civic and moral duties of Indian citizens, added on the recommendation of the Swaran Singh Committee to remind citizens that rights are inseparable from duties.',
        keyPoints: [
          'First 10 duties added by the 42nd Constitutional Amendment Act, 1976; 11th duty (education for children aged 6–14) added by 86th Amendment, 2002.',
          'Inspired by the Constitution of the erstwhile USSR; apply only to citizens (not foreigners).',
          'Non-enforceable directly by writs, though Parliament can enforce specific duties via statutes (e.g., Prevention of Insults to National Honour Act).',
        ],
        pyq: 'Asked in UPSC Prelims 2012, 2015 & 2017 (42nd Amendment & Enforceability)',
      },
    ],
  },
  {
    id: 'economy',
    icon: '📗',
    name: 'Indian Economy',
    totalTopics: 38,
    subtitle: 'Fiscal Policy, RBI, Inflation & Growth',
    chapters: [
      {
        id: 'monetary-policy',
        title: 'Monetary Policy & RBI',
        defaultStatus: 'not_started',
        progress: 0,
        concept:
          'The Reserve Bank of India regulates money supply, credit conditions, and inflation targeting (4% ± 2%) through the six-member Monetary Policy Committee (MPC) under the RBI Act, 1934.',
        keyPoints: [
          'Quantitative tools: Repo Rate, Reverse Repo, SDF, CRR, SLR, and Open Market Operations (OMOs).',
          'MPC consists of 3 RBI officials and 3 external members appointed by the Central Government.',
          'Headline inflation benchmark in India is CPI (Combined).',
        ],
        pyq: 'Asked in UPSC Prelims 2019, 2020 & 2022 (MPC & Liquidity Tools)',
      },
    ],
  },
  {
    id: 'geography',
    icon: '📘',
    name: 'Geography',
    totalTopics: 42,
    subtitle: 'Monsoon, Drainage, Resources & Maps',
    chapters: [
      {
        id: 'indian-monsoon',
        title: 'Indian Monsoon Mechanism',
        defaultStatus: 'not_started',
        progress: 0,
        concept:
          'The Indian Monsoon is a seasonal reversal of planetary winds driven by differential heating of land and sea, northward shift of the ITCZ, Tibetan Plateau heating, and Mascarene High pressure.',
        keyPoints: [
          'South-West Monsoon brings ~75% of India’s annual rainfall (June to September).',
          'El Niño suppresses Indian monsoon rainfall; La Niña and positive Indian Ocean Dipole (IOD) strengthen it.',
          'Tamil Nadu coast receives bulk of its rainfall from the North-East (retreating) Monsoon.',
        ],
        pyq: 'Asked in UPSC Prelims 2017 & 2021 (ITCZ, Jet Streams & IOD)',
      },
    ],
  },
  {
    id: 'history',
    icon: '📙',
    name: 'History',
    totalTopics: 50,
    subtitle: 'Ancient, Medieval, Modern & Art/Culture',
    chapters: [
      {
        id: 'constitutional-developments',
        title: 'Acts Before 1947',
        defaultStatus: 'not_started',
        progress: 0,
        concept:
          'British parliamentary statutes from the Regulating Act of 1773 to the Government of India Act of 1935 laid the institutional skeleton—federalism, bicameralism, and provincial autonomy—later adapted into the Indian Constitution.',
        keyPoints: [
          'Morley-Minto Reforms (1909) introduced separate electorates for Muslims.',
          'Montagu-Chelmsford Reforms (1919) introduced Dyarchy in provinces.',
          'Government of India Act (1935) introduced Provincial Autonomy and proposed an All-India Federation.',
        ],
        pyq: 'Asked in UPSC Prelims 2018, 2021 & 2023 (1919 & 1935 Acts)',
      },
    ],
  },
  {
    id: 'current-affairs',
    icon: '📓',
    name: 'Current Affairs',
    totalTopics: null,
    subtitle: 'Updated daily',
    chapters: [
      {
        id: 'daily-polity-digest',
        title: 'Supreme Court & Constitutional Updates',
        defaultStatus: 'not_started',
        progress: 0,
        concept:
          'Stay updated with landmark Supreme Court constitutional bench verdicts, Parliamentary committee reports, Governor-State relations, and Election Commission reforms relevant for Prelims and GS Paper II.',
        keyPoints: [
          'Focus on constitutional articles cited in recent judgments (Articles 14, 19, 21, 142, 200, 356).',
          'Link every current event back to static Laxmikanth/NCERT concepts.',
        ],
        pyq: 'High-yield area for UPSC Prelims & Mains GS-2',
      },
    ],
  },
];

// --- HELPER: STRUCTURED SECTION CARD & CLEAN MARKDOWN RENDERER ---
function FormattedAIMessage({ text }) {
  if (!text) return null;
  const sanitized = cleanCopy(text);
  const sectionIcons = ['📌', '🔑', '📚', '⚖️', '📝', '👉'];

  const renderInlineBold = (str) => {
    const parts = str.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={idx} className="font-semibold text-[#1E302D] dark:text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={idx}>{part.replace(/\*/g, '')}</span>;
    });
  };

  const rawLines = sanitized.split('\n');
  const blocks = [];
  let currentBlock = null;

  rawLines.forEach((rawLine) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    const startsWithSectionIcon = sectionIcons.some((icon) => trimmed.startsWith(icon));
    if (startsWithSectionIcon) {
      if (currentBlock) blocks.push(currentBlock);
      currentBlock = { header: trimmed, items: [] };
    } else if (currentBlock) {
      currentBlock.items.push(trimmed);
    } else {
      blocks.push({ header: null, items: [trimmed] });
    }
  });
  if (currentBlock) blocks.push(currentBlock);

  return (
    <div className="space-y-2.5 text-[15px] leading-[1.6] text-[#52625B] dark:text-[#D6D0C3]">
      {blocks.map((block, bIdx) => {
        const isStructuredCard = Boolean(block.header);
        return (
          <div
            key={bIdx}
            className={
              isStructuredCard
                ? 'bg-[#F2EEE4] dark:bg-[#102724] border border-[#E4DDD0] dark:border-[#38534F] rounded-[12px] p-3.5 space-y-1.5'
                : 'space-y-1.5'
            }
          >
            {block.header && (
              <div className="font-semibold text-[15px] text-[#1E302D] dark:text-white">
                {renderInlineBold(block.header.replace(/^#+\s*/, ''))}
              </div>
            )}
            {block.items.map((line, lIdx) => {
              if (line.startsWith('###') || line.startsWith('##')) {
                return (
                  <div
                    key={lIdx}
                    className="pt-1 font-semibold text-[15px] text-[#1E302D] dark:text-white"
                  >
                    {line.replace(/^#+\s*/, '').replace(/\*\*/g, '')}
                  </div>
                );
              }
              if (/^[-*•]\s+/.test(line)) {
                const content = line.replace(/^[-*•]\s+/, '');
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-0.5">
                    <span className="text-[#94673C] font-bold mt-0.5">•</span>
                    <div className="flex-1">{renderInlineBold(content)}</div>
                  </div>
                );
              }
              const numMatch = line.match(/^(\d+\.)\s+(.*)/);
              if (numMatch) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-0.5">
                    <span className="font-semibold text-[#183A37] dark:text-[#94673C]">
                      {numMatch[1]}
                    </span>
                    <div className="flex-1">{renderInlineBold(numMatch[2])}</div>
                  </div>
                );
              }
              return <p key={lIdx}>{renderInlineBold(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

// --- 1. THE FRONT DOOR (Landing Page + Auth Modal Wrapper) ---
export default function App() {
  const [session, setSession] = useState(null);
  const [isGuestMode, setIsGuestMode] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    try {
      return localStorage.getItem('pp_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [language, setLanguage] = useState(() => {
    try {
      const saved = localStorage.getItem('pp_lang');
      return saved === 'Hinglish' ? 'Hinglish' : 'EN';
    } catch {
      return 'EN';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDarkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('pp_theme', isDarkMode ? 'dark' : 'light');
    } catch {}
  }, [isDarkMode]);

  useEffect(() => {
    try {
      localStorage.setItem('pp_lang', language);
    } catch {}
  }, [language]);

  useEffect(() => {
    let isMounted = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!isMounted) return;
      setSession(session);
      setIsInitialLoad(false);
    }).catch((error) => {
      console.warn('Could not restore the saved session:', error);
      if (isMounted) setIsInitialLoad(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) {
        setShowAuthModal(false);
        setIsGuestMode(false);
      }
    });
    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const authAppearance = {
    theme: ThemeSupa,
    variables: {
      default: {
        colors: {
          brand: '#94673C',
          brandAccent: '#79512E',
          inputText: isDarkMode ? '#F2EEE4' : '#1E302D',
          inputBackground: isDarkMode ? '#141D2B' : '#FBF8F1',
          inputBorder: isDarkMode ? '#38534F' : '#E4DDD0',
        },
        radii: {
          borderRadiusButton: '12px',
          buttonBorderRadius: '12px',
          inputBorderRadius: '12px',
        },
        space: {
          spaceSmall: '5px',
          spaceMedium: '9px',
          spaceLarge: '16px',
          labelBottomMargin: '5px',
          anchorBottomMargin: '2px',
          emailInputSpacing: '9px',
          socialAuthSpacing: '10px',
          buttonPadding: '12px 16px',
          inputPadding: '12px 16px',
        },
      },
    },
  };

  const authLocalization = {
    variables: {
      sign_in: {
        email_label: 'Email address',
        password_label: 'Password',
        email_input_placeholder: 'you@example.com',
        password_input_placeholder: 'Your password',
        button_label: 'Sign in & continue',
        loading_button_label: 'Getting your study space ready…',
        social_provider_text: 'Continue with {{provider}}',
        link_text: 'New to PolicyPath? Create your free account',
      },
      sign_up: {
        email_label: 'Email address',
        password_label: 'Create a password',
        email_input_placeholder: 'you@example.com',
        password_input_placeholder: 'At least 6 characters',
        button_label: 'Create my free account',
        loading_button_label: 'Creating your account…',
        social_provider_text: 'Continue with {{provider}}',
        link_text: 'Already have an account? Sign in',
      },
    },
  };

  if (isInitialLoad) {
    return <div className="h-screen w-screen bg-[#FBF8F1] dark:bg-[#102724]" />;
  }

  // EXPLICIT LANDING PAGE (Default Warm English + Optional Hinglish)
  if (!session && !isGuestMode) {
    return (
      <div className="landing-shell">
        <header className="landing-topbar">
          <a className="landing-brand" href="#top" aria-label="PolicyPath home">
            <span className="brand-mark" aria-hidden="true">✦</span>
            <span>PolicyPath</span>
          </a>
          <div className="landing-controls">
            <button
              onClick={() => setLanguage((l) => (l === 'EN' ? 'Hinglish' : 'EN'))}
              aria-label="Toggle language"
              className="landing-control"
            >
              <span aria-hidden="true">🌐</span> {language}
            </button>
            <button
              onClick={() => setIsDarkMode((d) => !d)}
              aria-label="Toggle dark mode"
              className="landing-control"
            >
              <span aria-hidden="true">{isDarkMode ? '☀️' : '🌙'}</span>
              {isDarkMode ? 'Light' : 'Dark'}
            </button>
          </div>
        </header>

        <main id="top" className="landing-card animate-fade-in">
          <section className="landing-story" aria-labelledby="landing-title">
            <div className="landing-eyebrow"><span className="landing-eyebrow-dot" /> YOUR FREE UPSC STUDY COMPANION</div>
            <h1 id="landing-title" className="landing-title">
              {language === 'Hinglish' ? 'Aaj ka ek smart step. Kal ke sapne ke aur kareeb.' : 'One smart move today. One step closer to service.'}
            </h1>
            <p className="landing-description">
              {language === 'Hinglish'
                ? 'Apna target chunein, ek quick baseline lein, aur apni consistency ko roz mazboot banayein.'
                : 'Choose your target, take a quick baseline, and turn steady practice into real momentum.'}
            </p>

            <div className="landing-quest-card" aria-label="Your study journey: choose a goal, take a diagnostic, build your streak">
              <div className="landing-quest-heading">
                <span className="landing-quest-mark" aria-hidden="true">✦</span>
                <span className="landing-quest-kicker">YOUR FIRST QUEST</span>
                <span className="landing-quest-spark" aria-hidden="true">✧</span>
              </div>
              <div className="landing-quest-title">Start with one focused win</div>
              <div className="landing-quest-path" aria-hidden="true">
                <div className="landing-quest-stop is-current"><span>01</span><b>Set a goal</b></div>
                <span className="landing-quest-connector" />
                <div className="landing-quest-stop"><span>02</span><b>Check your base</b></div>
                <span className="landing-quest-connector" />
                <div className="landing-quest-stop"><span>03</span><b>Build a streak</b></div>
              </div>
              <div className="landing-quest-foot"><span>Small steps. Serious progress.</span><span aria-hidden="true">↗</span></div>
            </div>
            <div className="landing-streak-note"><span aria-hidden="true">🔥</span> Every great run begins with day one.</div>
            <div className="landing-orbit-art" aria-hidden="true"><i /><i /><i /><span>✦</span></div>
          </section>

          <section className="landing-auth" aria-label="Create an account or sign in">
            <div className="landing-auth-heading">
              <span className="landing-auth-kicker">READY WHEN YOU ARE</span>
              <h2>Make your next move.</h2>
              <p>Pick up the pace—your preparation starts here.</p>
            </div>
            <Auth
              supabaseClient={supabase}
              appearance={authAppearance}
              theme={isDarkMode ? 'dark' : 'light'}
              providers={['google']}
              localization={authLocalization}
            />

            <div className="landing-guest-divider"><span>OR TAKE A LOOK AROUND</span></div>
            <button
              onClick={() => setIsGuestMode(true)}
              className="landing-guest-button"
            >
              Explore as a guest <span aria-hidden="true">→</span>
            </button>
            <p className="landing-guest-note">Your progress stays on this device until you create an account.</p>
          </section>
        </main>
        <footer className="landing-footer">A clear path. A stronger you. <span>✦</span> Free to begin.</footer>
      </div>
    );
  }

  return (
    <>
      <MainApp
        key={session?.user?.id || 'guest'}
        session={session}
        triggerAuth={() => setShowAuthModal(true)}
        isDarkMode={isDarkMode}
        toggleDarkMode={() => setIsDarkMode((d) => !d)}
        language={language}
        toggleLanguage={() => setLanguage((l) => (l === 'EN' ? 'Hinglish' : 'EN'))}
      />

      <AnimatePresence>
        {showAuthModal && !session && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-[#1E302D]/60 px-4"
          >
            <motion.div
              initial={{ scale: 0.96, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              className="surface-card-elevated w-full max-w-md p-8 sm:p-10 relative"
            >
              <button
                onClick={() => setShowAuthModal(false)}
                className="absolute top-4 right-5 text-[#918D81] hover:text-[#1E302D] dark:hover:text-white text-lg font-bold"
              >
                ✕
              </button>
              <div className="text-center mb-6">
                <h2 className="type-h2 mb-1">Unlock PolicyPath</h2>
                <p className="type-body">
                  Your free AI mentor for UPSC — save notes, practice PYQs, and track your growth.
                </p>
              </div>
              <Auth
                supabaseClient={supabase}
                appearance={authAppearance}
                theme={isDarkMode ? 'dark' : 'light'}
                providers={['google']}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

// --- 2. EXAM PLANNING & DIAGNOSTIC BASELINE ---
const DIAGNOSTIC_BANK_META = [
  { id: 'polity', icon: '⚖️' },
  { id: 'economy', icon: '📈' },
  { id: 'geography', icon: '🌏' },
  { id: 'history', icon: '🏛️' },
  { id: 'environment', icon: '🌱' },
  { id: 'science', icon: '🔬' },
  { id: 'current-affairs', icon: '📰' },
  { id: 'csat', icon: '🧠' },
];

const STUDY_WINDOWS = [
  { id: 'morning', label: 'Morning', icon: '🌅', focus: 'New concepts and focused reading' },
  { id: 'afternoon', label: 'Afternoon', icon: '☀️', focus: 'Active recall and Mains answer writing' },
  { id: 'evening', label: 'Evening', icon: '🌙', focus: 'Timed MCQs, revision and error-log review' },
];

const SUBJECT_UNITS = {
  polity: ['Constitution & Preamble', 'Rights, DPSP & Duties', 'Parliament, federalism & local bodies', 'Judiciary, governance & constitutional bodies'],
  economy: ['Basic concepts & national income', 'Fiscal policy, budget & taxation', 'RBI, money & inflation', 'Growth, inclusion, agriculture & external sector'],
  geography: ['Physical geography & geomorphology', 'Indian climate, monsoon & rivers', 'Resources, agriculture & industries', 'Mapping, population & disasters'],
  history: ['Ancient & medieval India', 'Modern India & freedom struggle', 'Art, culture & heritage', 'World history and post-independence themes'],
  environment: ['Ecology & biodiversity', 'Protected areas and species', 'Climate change & conventions', 'Pollution, laws & environmental impact'],
  science: ['Space, defence & emerging technology', 'Biotechnology & health', 'Energy and digital technology', 'Everyday science and applications'],
  'current-affairs': ['Government programmes & policy', 'International relations', 'Reports, indices & institutions', 'Link news to static GS themes'],
  csat: ['Comprehension & communication', 'Logical reasoning', 'Numeracy & data interpretation', 'Timed practice and accuracy'],
  ethics: ['Ethical concepts & thinkers', 'Attitude, aptitude & emotional intelligence', 'Public-service values and case studies', 'Essay, examples & answer structure'],
};

const DEFAULT_EXAM_PLAN = {
  prelimsDate: '',
  mainsDate: '',
  interviewDate: '',
  subjects: [],
  optionalSubject: '',
  customOptionalSubject: '',
  studyWindows: ['morning', 'afternoon', 'evening'],
  hoursPerDay: 4,
};

const DIAGNOSTIC_QUESTIONS = [
  { subject: 'polity', prompt: 'Which part of the Constitution contains the Fundamental Rights?', options: ['Part II', 'Part III', 'Part IV', 'Part IVA'], answer: 1 },
  { subject: 'polity', prompt: 'The power to amend the Constitution is primarily provided under:', options: ['Article 32', 'Article 123', 'Article 368', 'Article 356'], answer: 2 },
  { subject: 'economy', prompt: 'The Monetary Policy Committee primarily targets which inflation measure?', options: ['WPI (Food)', 'CPI (Combined)', 'GDP deflator only', 'Core WPI'], answer: 1 },
  { subject: 'economy', prompt: 'A fiscal deficit is broadly the gap between:', options: ['Exports and imports', 'Total expenditure and total receipts excluding borrowings', 'Tax revenue and non-tax revenue', 'Revenue expenditure and capital expenditure'], answer: 1 },
  { subject: 'geography', prompt: 'Most of Tamil Nadu’s annual rainfall is received from the:', options: ['South-West Monsoon', 'North-East / retreating Monsoon', 'Western Disturbances', 'Local convection alone'], answer: 1 },
  { subject: 'geography', prompt: 'The Inter-Tropical Convergence Zone is associated with:', options: ['Convergence of trade winds', 'A permanent high-pressure belt', 'Polar easterlies', 'Ocean-floor spreading'], answer: 0 },
  { subject: 'history', prompt: 'The Government of India Act, 1935 introduced:', options: ['Separate electorates for the first time', 'Provincial autonomy', 'The office of the Viceroy', 'Universal adult franchise'], answer: 1 },
  { subject: 'history', prompt: 'The Non-Cooperation Movement was withdrawn after the incident at:', options: ['Dandi', 'Chauri Chaura', 'Bardoli', 'Jallianwala Bagh'], answer: 1 },
  { subject: 'environment', prompt: 'A biodiversity hotspot is identified using high endemism and:', options: ['High annual rainfall only', 'Significant habitat loss', 'A large human population', 'High soil fertility'], answer: 1 },
  { subject: 'environment', prompt: 'The Ramsar Convention focuses on the conservation of:', options: ['Wetlands', 'Deserts', 'Mountain glaciers', 'Tropical grasslands'], answer: 0 },
  { subject: 'science', prompt: 'A geostationary satellite appears stationary because it:', options: ['Orbits over the poles', 'Has the same orbital period as Earth’s rotation', 'Does not orbit Earth', 'Travels below the atmosphere'], answer: 1 },
  { subject: 'science', prompt: 'mRNA vaccines work by providing cells with instructions to make:', options: ['A harmless target protein', 'Antibiotics', 'Red blood cells', 'A complete virus'], answer: 0 },
  { subject: 'current-affairs', prompt: 'When using a news story for UPSC preparation, the strongest first step is to:', options: ['Memorize the headline', 'Link it to a syllabus topic and verify the source', 'Read only social-media summaries', 'Skip static concepts'], answer: 1 },
  { subject: 'current-affairs', prompt: 'A reliable way to revise current affairs is to:', options: ['Collect facts without context', 'Connect events to static syllabus concepts', 'Study only on the exam eve', 'Avoid revision questions'], answer: 1 },
  { subject: 'csat', prompt: 'If 20% of a number is 36, the number is:', options: ['72', '144', '180', '216'], answer: 2 },
  { subject: 'csat', prompt: 'A train covers 150 km in 3 hours. Its average speed is:', options: ['30 km/h', '45 km/h', '50 km/h', '60 km/h'], answer: 2 },
];

const readLocalJson = (key, fallback) => {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
};

const readCachedExamCatalog = () => {
  const cached = readLocalJson('pp_exam_catalog_cache_v1', null);
  if (!cached) return null;
  try {
    return { ...normalizeExamCatalog(cached), source: 'cache' };
  } catch {
    return null;
  }
};

const OFFLINE_EXAM_CATALOG = {
  examName: 'UPSC Civil Services Examination',
  source: 'offline',
  stages: [
    { name: 'Prelims', subjects: [
      { name: 'Indian Polity', stage: 'Prelims' },
      { name: 'Economy', stage: 'Prelims' },
      { name: 'Geography', stage: 'Prelims' },
      { name: 'History & Culture', stage: 'Prelims' },
      { name: 'Environment', stage: 'Prelims' },
      { name: 'Science & Technology', stage: 'Prelims' },
      { name: 'Current Affairs', stage: 'Prelims' },
      { name: 'Prelims CSAT · GS Paper II', stage: 'Prelims' },
    ] },
  ],
  subjects: [
    { name: 'Indian Polity', stage: 'Prelims' },
    { name: 'Economy', stage: 'Prelims' },
    { name: 'Geography', stage: 'Prelims' },
    { name: 'History & Culture', stage: 'Prelims' },
    { name: 'Environment', stage: 'Prelims' },
    { name: 'Science & Technology', stage: 'Prelims' },
    { name: 'Current Affairs', stage: 'Prelims' },
    { name: 'Prelims CSAT · GS Paper II', stage: 'Prelims' },
  ],
  starterFlow: { selected_subjects: ['Indian Polity', 'Economy', 'Geography'] },
  starterSubjects: ['Indian Polity', 'Economy', 'Geography'],
};

// --- 3. MAIN APP ---
function MainApp({ session, triggerAuth, isDarkMode, toggleDarkMode, language, toggleLanguage }) {
  const userStorageKey = session ? `pp_chat_history_${session.user.id}` : `pp_chat_history_guest`;
  const isHinglish = language === 'Hinglish';
  const backendLangPayload = isHinglish ? 'हिंदी' : 'English';

  const aiWelcomeMessage = isHinglish
    ? 'Namaste! 🙏 Main tumhara AI mentor hoon. Constitution, Polity, Economy — kuch bhi pucho. Shuru karte hain?'
    : "Welcome! 👋 I'm your AI mentor for UPSC. Ask me anything on Constitution, Polity, or Economy — let's begin!";

  // --- NAVIGATION & MODAL STATES ---
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'learn' | 'practice' | 'progress' | 'leaderboard' | 'profile'
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(() => {
    try {
      return localStorage.getItem('pp_reminder_enabled') === 'true';
    } catch {
      return false;
    }
  });
  const [showHelpModal, setShowHelpModal] = useState(false);

  // --- DAILY STUDY REMINDER OPT-IN & SCHEDULER ---
  const handleEnableReminders = async () => {
    if (!('Notification' in window)) {
      alert(
        isHinglish
          ? 'Is browser mein notification support nahi hai. Tumhara study plan home page par hamesha available hai.'
          : 'Browser notifications are not supported on this device. Your study plan remains available on the home page.'
      );
      return;
    }
    if (reminderEnabled) {
      setReminderEnabled(false);
      localStorage.setItem('pp_reminder_enabled', 'false');
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      setReminderEnabled(true);
      localStorage.setItem('pp_reminder_enabled', 'true');
      localStorage.setItem('pp_reminder_time', '20:00');
      new Notification('PolicyPath Mentor 🏛️', {
        body: isHinglish
          ? 'Shabaash! PolicyPath khula ho to roz 8:00 PM par study reminder milega. 🔥'
          : '8:00 PM study reminder enabled while PolicyPath is open. Keep building consistency! 🔥',
        icon: '/parliament-emblem.png',
      });
    } else {
      alert('Please allow notifications in your browser settings to receive daily study reminders.');
    }
  };

  useEffect(() => {
    if (!reminderEnabled || !('Notification' in window) || Notification.permission !== 'granted') return;
    const interval = setInterval(() => {
      const now = new Date();
      const todayKey = now.toDateString();
      if (now.getHours() === 20 && now.getMinutes() === 0 && localStorage.getItem('pp_reminder_last_sent') !== todayKey) {
        localStorage.setItem('pp_reminder_last_sent', todayKey);
        new Notification('PolicyPath Daily Revision ⏰', {
          body: isHinglish
            ? 'Aaj ka 10-question Polity quiz complete kiya kya? Chalo 5 minute revise karte hain! 🔥'
            : "Ready for today's 10-question Polity revision? Keep your streak alive! 🔥",
          icon: '/parliament-emblem.png',
        });
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [reminderEnabled, isHinglish]);

  // --- HOME TODAY'S PLAN STATE ---
  const localToday = new Date();
  const todaysPlanDateKey = `${localToday.getFullYear()}-${String(localToday.getMonth() + 1).padStart(2, '0')}-${String(localToday.getDate()).padStart(2, '0')}`;
  const todaysPlanStorageKey = `pp_todays_plan_${session?.user?.id || 'guest'}_${todaysPlanDateKey}`;
  const defaultTodaysPlan = [
    { id: 'revise-fr', label: 'Revise: Fundamental Rights', done: false, action: 'lesson', subjectId: 'polity', chapterId: 'fundamental-rights' },
    { id: 'new-dpsp', label: 'New: Directive Principles', done: false, action: 'lesson', subjectId: 'polity', chapterId: 'directive-principles' },
    { id: 'practice-polity', label: 'Practice: 10 MCQs on Polity', done: false, action: 'practice' },
  ];
  const [todaysPlan, setTodaysPlan] = useState(() => {
    const saved = readLocalJson(todaysPlanStorageKey, null);
    return defaultTodaysPlan.map((task) => ({
      ...task,
      done: Array.isArray(saved) && typeof saved.find((item) => item?.id === task.id)?.done === 'boolean'
        ? saved.find((item) => item?.id === task.id).done
        : false,
    }));
  });
  useEffect(() => {
    try { localStorage.setItem(todaysPlanStorageKey, JSON.stringify(todaysPlan)); }
    catch (error) { console.warn('Today’s study progress could not be saved locally:', error); }
  }, [todaysPlan, todaysPlanStorageKey]);

  // --- PERSONAL EXAM PLAN + ADAPTIVE DIAGNOSTIC (persists for guests and signed-in users) ---
  const examPlanStorageKey = `pp_exam_plan_${session?.user?.id || 'guest'}`;
  const diagnosticStorageKey = `pp_diagnostic_${session?.user?.id || 'guest'}`;
  const diagnosticDraftStorageKey = `pp_diagnostic_draft_${session?.user?.id || 'guest'}`;
  const performanceStorageKey = `pp_subject_performance_${session?.user?.id || 'guest'}`;
  const roadmapStorageKey = `pp_api_roadmap_${session?.user?.id || 'guest'}`;
  const [examPlan, setExamPlan] = useState(() => {
    const catalog = readCachedExamCatalog() || OFFLINE_EXAM_CATALOG;
    const savedPlan = normalizeExamPlan(
      readLocalJson(`pp_exam_plan_${session?.user?.id || 'guest'}`, {}),
      DEFAULT_EXAM_PLAN,
      null,
      STUDY_WINDOWS.map((window) => window.id)
    );
    const allowedNames = new Set(catalog.subjects.map((subject) => subject.name));
    const savedSubjects = savedPlan.subjects.filter((name) => allowedNames.has(name));
    const starterSubjects = catalog.starterSubjects.length
      ? catalog.starterSubjects
      : catalog.subjects.slice(0, 3).map((subject) => subject.name);
    return { ...savedPlan, subjects: (savedSubjects.length ? savedSubjects : starterSubjects).slice(0, 20) };
  });
  const [diagnosticResult, setDiagnosticResult] = useState(() => normalizeDiagnosticResult(
    readLocalJson(`pp_diagnostic_${session?.user?.id || 'guest'}`, null),
    null
  ));
  const [subjectPerformance, setSubjectPerformance] = useState(() => normalizeSubjectPerformance(
    readLocalJson(`pp_subject_performance_${session?.user?.id || 'guest'}`, {}),
    null
  ));
  const [isRoadmapLoading, setIsRoadmapLoading] = useState(false);
  const [pendingRoadmapResponse, setPendingRoadmapResponse] = useState(null);
  const [pendingRoadmapScores, setPendingRoadmapScores] = useState(null);
  const [hasPendingCheckIn, setHasPendingCheckIn] = useState(false);
  const [planUpdateNotice, setPlanUpdateNotice] = useState('');
  const [isEditingExamPlan, setIsEditingExamPlan] = useState(false);
  const [examCatalog, setExamCatalog] = useState(() => readCachedExamCatalog() || OFFLINE_EXAM_CATALOG);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState(() => readCachedExamCatalog()
    ? ''
    : 'Connecting to the live catalog. A local-only starter diagnostic is ready meanwhile.');
  const [roadmapResponse, setRoadmapResponse] = useState(() => readLocalJson(`pp_api_roadmap_${session?.user?.id || 'guest'}`, null));
  const [countdownResponse, setCountdownResponse] = useState(null);
  const [countdownLoading, setCountdownLoading] = useState(false);
  const [countdownError, setCountdownError] = useState('');
  const [studyApiError, setStudyApiError] = useState('');
  const [lastStudyRequestMode, setLastStudyRequestMode] = useState('diagnostic');
  const [diagnosticSubmitting, setDiagnosticSubmitting] = useState(false);
  const [diagnosticOpen, setDiagnosticOpen] = useState(false);
  const [diagnosticFinished, setDiagnosticFinished] = useState(false);
  const [diagnosticIndex, setDiagnosticIndex] = useState(0);
  const [diagnosticAnswers, setDiagnosticAnswers] = useState([]);
  const [activeDiagnosticQuestions, setActiveDiagnosticQuestions] = useState(null);
  const [activeDiagnosticSubjects, setActiveDiagnosticSubjects] = useState(null);
  const [activeDiagnosticCatalogSource, setActiveDiagnosticCatalogSource] = useState(null);
  const catalogSubjects = examCatalog?.subjects || [];
  const catalogSubjectNames = catalogSubjects.map((subject) => subject.name);
  const generatedDiagnosticQuestions = buildCatalogDiagnostic(
    (examPlan.subjects || []).filter((subject) => catalogSubjectNames.includes(subject)),
    DIAGNOSTIC_QUESTIONS,
    20
  );
  const diagnosticQuestions = activeDiagnosticQuestions || generatedDiagnosticQuestions;

  useEffect(() => {
    try {
      localStorage.setItem(examPlanStorageKey, JSON.stringify(examPlan));
    } catch (error) {
      console.warn('Study plan could not be saved locally:', error);
    }
  }, [examPlan, examPlanStorageKey]);

  useEffect(() => {
    try {
      if (diagnosticResult) localStorage.setItem(diagnosticStorageKey, JSON.stringify(diagnosticResult));
      else localStorage.removeItem(diagnosticStorageKey);
    } catch (error) {
      console.warn('Diagnostic result could not be saved locally:', error);
    }
  }, [diagnosticResult, diagnosticStorageKey]);

  useEffect(() => {
    if (!diagnosticOpen || diagnosticFinished || diagnosticAnswers.length === 0) return;
    try {
      localStorage.setItem(diagnosticDraftStorageKey, JSON.stringify({
        subjects: activeDiagnosticSubjects || examPlan.subjects,
        answers: diagnosticAnswers,
        index: diagnosticIndex,
        updatedAt: new Date().toISOString(),
      }));
    } catch (error) {
      console.warn('Diagnostic draft could not be saved locally:', error);
    }
  }, [diagnosticOpen, diagnosticFinished, diagnosticAnswers, diagnosticIndex, diagnosticDraftStorageKey, examPlan.subjects]);

  useEffect(() => {
    try {
      localStorage.setItem(performanceStorageKey, JSON.stringify(subjectPerformance));
    } catch (error) {
      console.warn('Subject performance could not be saved locally:', error);
    }
  }, [subjectPerformance, performanceStorageKey]);

  useEffect(() => {
    try {
      if (roadmapResponse) localStorage.setItem(roadmapStorageKey, JSON.stringify(roadmapResponse));
      else localStorage.removeItem(roadmapStorageKey);
    } catch (error) {
      console.warn('Study roadmap could not be saved locally:', error);
    }
  }, [roadmapResponse, roadmapStorageKey]);

  const loadExamCatalog = async () => {
    setCatalogLoading(true);
    setCatalogError(examCatalog?.source === 'offline'
      ? 'Connecting to the live catalog. Your starter diagnostic is available offline.'
      : '');
    try {
      const catalog = await fetchExamCatalog(STUDY_API_URL);
      try { localStorage.setItem('pp_exam_catalog_cache_v1', JSON.stringify(catalog)); } catch {}
      const liveCatalog = { ...catalog, source: 'live' };
      setExamCatalog(liveCatalog);
      const allowedNames = new Set(catalog.subjects.map((subject) => subject.name));
      setExamPlan((previous) => {
        const savedSubjects = previous.subjects.filter((name) => allowedNames.has(name)).slice(0, 20);
        const starters = catalog.starterSubjects.length
          ? catalog.starterSubjects
          : catalog.subjects.slice(0, 3).map((subject) => subject.name);
        return { ...previous, subjects: (savedSubjects.length ? savedSubjects : starters).slice(0, 20) };
      });
    } catch (error) {
      const cachedCatalog = readCachedExamCatalog();
      const fallbackCatalog = cachedCatalog || OFFLINE_EXAM_CATALOG;
      setExamCatalog(fallbackCatalog);
      setCatalogError(cachedCatalog
        ? 'Live catalog is unavailable. You can continue from the saved catalog; retry to check for updates.'
        : 'Live catalog is unavailable. Your offline diagnostic will save results on this device until the catalog reconnects.');
      const allowedNames = new Set(fallbackCatalog.subjects.map((subject) => subject.name));
      setExamPlan((previous) => {
        const savedSubjects = previous.subjects.filter((name) => allowedNames.has(name)).slice(0, 20);
        const starters = fallbackCatalog.starterSubjects.length
          ? fallbackCatalog.starterSubjects
          : fallbackCatalog.subjects.slice(0, 3).map((subject) => subject.name);
        return { ...previous, subjects: (savedSubjects.length ? savedSubjects : starters).slice(0, 20) };
      });
    } finally {
      setCatalogLoading(false);
    }
  };

  useEffect(() => {
    loadExamCatalog();
  }, []);

  useEffect(() => {
    const targetDates = {
      prelims: examPlan.prelimsDate || null,
      mains: examPlan.mainsDate || null,
      interview: examPlan.interviewDate || null,
    };
    if (!Object.values(targetDates).some(Boolean)) {
      setCountdownResponse(null);
      setCountdownError('');
      setCountdownLoading(false);
      return undefined;
    }
    let cancelled = false;
    const refreshServerCountdowns = async () => {
      setCountdownLoading(true);
      setCountdownError('');
      try {
        const data = await fetchCountdowns(STUDY_API_URL, targetDates);
        if (!cancelled) setCountdownResponse(data.countdowns ?? data);
      } catch (error) {
        if (!cancelled) setCountdownError(error.message || 'Could not refresh countdowns.');
      } finally {
        if (!cancelled) setCountdownLoading(false);
      }
    };
    const timer = setTimeout(refreshServerCountdowns, 300);
    const dailyTimer = setInterval(refreshServerCountdowns, 24 * 60 * 60 * 1000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearInterval(dailyTimer);
    };
  }, [examPlan.prelimsDate, examPlan.mainsDate, examPlan.interviewDate]);

  const startDiagnostic = () => {
    const questions = generatedDiagnosticQuestions;
    const selectedSubjects = [...new Set(questions.map((question) => question.catalogSubject))];
    const draft = readLocalJson(diagnosticDraftStorageKey, null);
    const canResume = draft && Array.isArray(draft.answers) &&
      JSON.stringify(draft.subjects) === JSON.stringify(selectedSubjects) &&
      draft.answers.length === questions.length;
    setActiveDiagnosticQuestions(questions);
    setActiveDiagnosticSubjects(selectedSubjects);
    setActiveDiagnosticCatalogSource(examCatalog?.source || 'offline');
    setDiagnosticAnswers(canResume ? draft.answers : questions.map(() => null));
    setDiagnosticIndex(canResume ? Math.min(questions.length - 1, Math.max(0, Number(draft.index) || 0)) : 0);
    setDiagnosticFinished(false);
    setDiagnosticOpen(true);
  };

  const saveDiagnosticAndClose = () => {
    try {
      if (!diagnosticFinished && diagnosticAnswers.length) {
        localStorage.setItem(diagnosticDraftStorageKey, JSON.stringify({
          subjects: activeDiagnosticSubjects || examPlan.subjects,
          answers: diagnosticAnswers,
          index: diagnosticIndex,
          updatedAt: new Date().toISOString(),
        }));
      }
    } catch (error) {
      console.warn('Diagnostic draft could not be saved locally:', error);
    }
    setDiagnosticOpen(false);
    setActiveDiagnosticQuestions(null);
    setActiveDiagnosticSubjects(null);
    setActiveDiagnosticCatalogSource(null);
  };

  const makeStudyPayload = (scores, selectedSubjects = examPlan.subjects) => buildStudyPayload({
    selectedSubjects: selectedSubjects.filter((subject) => catalogSubjectNames.includes(subject)),
    scores,
    dailyStudyMinutes: Math.round(Number(examPlan.hoursPerDay || 4) * 60),
    targetDates: {
      prelims: examPlan.prelimsDate || null,
      mains: examPlan.mainsDate || null,
      interview: examPlan.interviewDate || null,
    },
  });

  const requestStudyRoadmap = async (scores, mode = 'roadmap', catalogSource = examCatalog?.source, selectedSubjects = examPlan.subjects) => {
    if (!examCatalog || examPlan.subjects.length === 0) {
      setStudyApiError('Choose at least one catalog subject before submitting.');
      return;
    }
    if (catalogSource === 'offline') {
      setStudyApiError('Your diagnostic is saved on this device. The offline starter catalog is not sent to the API; reconnect and retry the live catalog before syncing scores.');
      return;
    }
    setIsRoadmapLoading(true);
    setDiagnosticSubmitting(mode === 'diagnostic');
    setLastStudyRequestMode(mode);
    setStudyApiError('');
    try {
      const payload = makeStudyPayload(scores, selectedSubjects);
      const response = mode === 'diagnostic'
        ? await submitDiagnostic(STUDY_API_URL, payload)
        : await refreshRoadmap(STUDY_API_URL, payload);
      const serverScores = response.diagnostic?.scores || scores;
      const serverOverall = Number(response.diagnostic?.overall_percent);
      const overall = Number.isFinite(serverOverall)
        ? Math.round(serverOverall)
        : Math.round(Object.values(serverScores).reduce((sum, value) => sum + Number(value), 0) / Math.max(1, Object.keys(serverScores).length));
      if (mode === 'diagnostic') {
        setDiagnosticResult((previous) => ({
          ...(previous || {}),
          completedAt: previous?.completedAt || new Date().toISOString(),
          correct: overall,
          total: 100,
          scores: serverScores,
          subjectStats: Object.fromEntries(Object.entries(serverScores).map(([subject, value]) => [subject, { correct: Number(value), total: 100 }])),
        }));
        setRoadmapResponse(response);
        setPlanUpdateNotice('Your first roadmap is ready from your diagnostic baseline.');
      } else {
        setPendingRoadmapResponse(response);
        setPendingRoadmapScores(serverScores);
      }
    } catch (error) {
      setStudyApiError(error.message || 'Could not update your study plan. Your scores are saved on this device; retry when online.');
    } finally {
      setIsRoadmapLoading(false);
      setDiagnosticSubmitting(false);
    }
  };

  const completeDiagnostic = (answers = diagnosticAnswers) => {
    try { localStorage.removeItem(diagnosticDraftStorageKey); } catch {}
    const scores = calculateUpscSubjectScores(diagnosticQuestions, answers);
    const overall = Math.round(Object.values(scores).reduce((sum, value) => sum + value, 0) / Math.max(1, Object.keys(scores).length));
    const result = {
      completedAt: new Date().toISOString(),
      correct: overall,
      total: 100,
      scores,
      subjectStats: Object.fromEntries(Object.entries(scores).map(([subject, value]) => [subject, { correct: value, total: 100 }])),
    };
    setDiagnosticResult(result);
    setDiagnosticFinished(true);
    requestStudyRoadmap(
      scores,
      'diagnostic',
      activeDiagnosticCatalogSource || examCatalog?.source,
      activeDiagnosticSubjects || examPlan.subjects
    );
  };

  const handleRefreshRoadmap = () => {
    const scores = { ...(diagnosticResult?.scores || {}) };
    examPlan.subjects.forEach((subject) => {
      const performance = subjectPerformance[subject];
      if (performance?.total > 0) scores[subject] = Math.round((performance.correct / performance.total) * 100);
    });
    setHasPendingCheckIn(false);
    requestStudyRoadmap(scores, 'roadmap');
  };

  const applyPendingRoadmap = () => {
    if (pendingRoadmapResponse) {
      setRoadmapResponse(pendingRoadmapResponse);
      setDiagnosticResult((previous) => previous ? {
        ...previous,
        scores: pendingRoadmapScores || previous.scores,
        subjectStats: Object.fromEntries(Object.entries(pendingRoadmapScores || previous.scores || {}).map(([subject, value]) => [subject, { correct: Number(value), total: 100 }])),
        correct: Math.round(Object.values(pendingRoadmapScores || previous.scores || {}).reduce((sum, value) => sum + Number(value), 0) / Math.max(1, Object.keys(pendingRoadmapScores || previous.scores || {}).length)),
        total: 100,
      } : previous);
      setPlanUpdateNotice('Roadmap updated from your latest check-in.');
    }
    setPendingRoadmapResponse(null);
    setPendingRoadmapScores(null);
    setHasPendingCheckIn(false);
  };

  const updateExamPlan = (field, value) => setExamPlan((previous) => ({ ...previous, [field]: value }));

  // --- LEARN STATE ---
  const [selectedSubjectId, setSelectedSubjectId] = useState(null);
  const [selectedLesson, setSelectedLesson] = useState(null);
  const [aiLessonExtra, setAiLessonExtra] = useState('');
  const [loadingLessonAI, setLoadingLessonAI] = useState(false);

  // --- PRACTICE STATE ---
  const [testState, setTestState] = useState("idle"); // 'idle' | 'topic_picker' | 'loading' | 'active' | 'result'
  const [quizTitle, setQuizTitle] = useState("Polity Quick Quiz — 10Q");
  const [quiz, setQuiz] = useState([]);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);

  // --- AI CHAT STATE ---
  const [messages, setMessages] = useState(() => {
    const saved = readLocalJson(userStorageKey, []);
    if (!Array.isArray(saved)) return [];
    return saved.filter(
      (message) => message && typeof message.text === 'string' &&
        message.text !== 'Welcome. I am ready to guide you through the Constitution. Ask me anything to start.'
    );
  });
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);

  // --- SUPABASE DATA STATES ---
  const [vault, setVault] = useState([]);
  const [examResults, setExamResults] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [userProfile, setUserProfile] = useState(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [formData, setFormData] = useState({ full_name: '', education_level: '', institution: '', city: '' });
  const [isNewUser, setIsNewUser] = useState(false);
  const [viewingSwot, setViewingSwot] = useState(null);

  const messagesEndRef = useRef(null);
  const chatInputRef = useRef(null);
  const diagnosticDialogRef = useRef(null);

  useEffect(() => {
    if (!diagnosticOpen) return undefined;
    const previouslyFocused = document.activeElement;
    const handleDialogKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        saveDiagnosticAndClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = diagnosticDialogRef.current?.querySelectorAll(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleDialogKey);
    requestAnimationFrame(() => diagnosticDialogRef.current?.focus());
    return () => {
      window.removeEventListener('keydown', handleDialogKey);
      if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) previouslyFocused.focus();
    };
  }, [diagnosticOpen]);

  // Derived User Display Info
  const canonicalizeIdentity = (value) => value?.normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '') || '';
  const knownHandles = [
    session?.user?.email?.split('@')[0],
    userProfile?.username,
    session?.user?.user_metadata?.username,
    session?.user?.user_metadata?.user_name,
  ].map(canonicalizeIdentity).filter(Boolean);
  const profileName = [userProfile?.full_name, session?.user?.user_metadata?.full_name]
    .map((name) => name?.trim())
    .find((name) => name && !knownHandles.includes(canonicalizeIdentity(name))) || '';
  const displayName = profileName || 'Aspirant';
  const firstName = profileName ? profileName.split(/\s+/)[0] : 'Aspirant';
  const streakCount = userProfile?.streak || 0;
  const totalXP = userProfile?.xp || 0;
  const isEmptyProgress = totalXP === 0 && streakCount === 0;
  const currentLevel = Math.floor(totalXP / 100) + 1;
  const xpInCurrentLevel = totalXP % 100;
  const xpToNextLevel = 100 - xpInCurrentLevel;
  const levelNames = ['Beginner', 'Learner', 'Scholar', 'Analyst', 'Officer', 'Topper'];
  const levelTitle = levelNames[Math.min(currentLevel - 1, levelNames.length - 1)];

  // Tab Navigation Protection
  const handleTabChange = (tabName) => {
    setIsSidebarOpen(false);
    setIsChatOpen(false);
    if (!session && tabName !== 'home') {
      triggerAuth();
      return;
    }
    if (tabName === 'learn') {
      setSelectedSubjectId(null);
      setSelectedLesson(null);
    }
    setActiveTab(tabName);
  };

  const startTodaysPlan = () => {
    const nextTask = todaysPlan.find((task) => !task.done) || todaysPlan[0];
    if (!nextTask) return;
    if (nextTask.action === 'practice') {
      handleTabChange('practice');
      return;
    }
    const subjectId = nextTask.subjectId || 'polity';
    const subject = SUBJECTS_DATA.find((entry) => entry.id === subjectId);
    const chapter = subject?.chapters.find((entry) => entry.id === nextTask.chapterId);
    handleTabChange('learn');
    setSelectedSubjectId(subjectId);
    if (chapter) openLesson(chapter);
  };

  // --- XP & STREAK LOGIC ---
  const updateXP = async (amount, type) => {
    if (!session?.user) return;
    const { data: profile } = await supabase.from('profiles').select('*').eq('id', session.user.id).single();
    if (!profile) return;

    const lastActive = new Date(profile.last_active);
    const today = new Date();
    const isSameDay = lastActive.toDateString() === today.toDateString();

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const isConsecutive = lastActive.toDateString() === yesterday.toDateString();

    let newStreak = profile.streak;
    let xpToAdd = amount;

    if (type === 'login' && !isSameDay) {
      xpToAdd = 10;
    }

    if (!isSameDay) {
      if (isConsecutive) {
        newStreak += 1;
      } else {
        newStreak = 1;
      }
    }

    const updates = {
      xp: profile.xp + xpToAdd,
      streak: newStreak,
      last_active: new Date().toISOString(),
      topics_mastered: type === 'mastery' ? profile.topics_mastered + 1 : profile.topics_mastered,
    };

    await supabase.from('profiles').update(updates).eq('id', session.user.id);
    fetchLeaderboard();
    fetchData();
  };

  const fetchLeaderboard = async () => {
    const { data } = await supabase
      .from('profiles')
      .select('username, full_name, xp, streak, topics_mastered')
      .order('xp', { ascending: false })
      .limit(10);
    if (data) setLeaderboard(data);
  };

  const saveProfile = async () => {
    if (!formData.full_name) {
      return alert(
        isHinglish
          ? 'Tumhara naam zaroori hai — please enter your full name!'
          : 'Please enter your full name to continue.'
      );
    }
    const { error } = await supabase.from('profiles').update(formData).eq('id', session.user.id);
    if (!error) {
      alert(isHinglish ? 'Shabaash! Your profile has been saved 🎉' : 'Profile saved successfully! 🎉');
      setUserProfile((prev) => ({ ...prev, ...formData }));
      setEditingProfile(false);
      setIsNewUser(false);
      fetchData();
    } else {
      alert('Could not save right now: ' + error.message);
    }
  };

  async function fetchData() {
    if (!session?.user) return;
    try {
      const { data: vData } = await supabase
        .from('vault')
        .select('*')
        .eq('user_id', session.user.id)
        .order('id', { ascending: false });
      if (vData) setVault(vData);

      const { data: eData } = await supabase
        .from('exam_results')
        .select('*')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false });
      if (eData) setExamResults(eData);

      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();

      if (profile) {
        setUserProfile(profile);
        setFormData((prev) => ({
          full_name: profile.full_name || prev.full_name || '',
          education_level: profile.education_level || prev.education_level || '',
          institution: profile.institution || prev.institution || '',
          city: profile.city || prev.city || '',
        }));

        if (!profile.full_name || profile.full_name.trim() === '') {
          setIsNewUser(true);
          setEditingProfile(true);
        } else {
          setIsNewUser(false);
        }
      }
    } catch (err) {
      console.error('Unexpected error:', err);
    }
  }

  useEffect(() => {
    fetchData();
    fetchLeaderboard();
    if (session) updateXP(0, 'login');
  }, [session]);

  useEffect(() => {
    localStorage.setItem(userStorageKey, JSON.stringify(messages));
    if (isChatOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, userStorageKey, isChatOpen]);

  // --- SAVE TOPIC TO "TOPICS YOU KNOW ✅" ---
  const saveTopicToMastered = async (title, notes) => {
    if (!session) {
      triggerAuth();
      return;
    }
    const cleanTitle = cleanCopy(title);
    const isDuplicate = vault.some((v) => v.title.toLowerCase() === cleanTitle.toLowerCase());
    if (isDuplicate) {
      alert(`"${cleanTitle}" is already saved in Topics You Know ✅!`);
      return;
    }
    const { error } = await supabase.from('vault').insert([
      {
        title: cleanTitle,
        status: 'Mastered',
        notes: cleanCopy(notes) || 'Mastered with PolicyPath AI',
        user_id: session.user.id,
      },
    ]);
    if (!error) {
      confetti({ particleCount: 150, spread: 60, colors: ['#94673C', '#5B795F', '#183A37'] });
      updateXP(25, 'mastery');
      fetchData();
      alert(
        isHinglish
          ? `Shabaash! "${cleanTitle}" saved to Topics You Know ✅ (+25 XP 🎉)`
          : `Saved! "${cleanTitle}" added to Topics You Know ✅ (+25 XP 🎉)`
      );
    } else {
      alert('Could not save topic right now: ' + error.message);
    }
  };

  // --- OPEN LESSON & FETCH AI DEEP-DIVE ---
  const openLesson = async (chapter) => {
    setSelectedLesson(chapter);
    setAiLessonExtra('');
    setLoadingLessonAI(true);
    try {
      const prompt = `Provide a crisp UPSC exam-focused breakdown for "${chapter.title}" with: 1) Constitutional Articles/Provisions, 2) Key Supreme Court case or committee, and 3) One Prelims trap to watch out for. Keep it concise in bullet points.`;
      const res = await fetch(`${BACKEND_URL}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_query: prompt,
          history: '',
          mode: 'chat',
          language: backendLangPayload,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const cleaned = cleanCopy(data.answer.split('||VAULT_START||')[0].trim());
        setAiLessonExtra(cleaned);
      }
    } catch (e) {
      console.error('Lesson AI fetch skipped:', e);
    } finally {
      setLoadingLessonAI(false);
    }
  };

  // --- AI CHAT SEND ---
  const sendChatMessage = async (customPrompt) => {
    const textToSend = (customPrompt ?? query).trim();
    if (!textToSend || loading) return;

    setLoading(true);
    if (!customPrompt) setQuery('');

    const newMessages = [...messages, { role: 'user', text: textToSend }];
    setMessages(newMessages);

    const historyContext = messages
      .slice(-3)
      .map((m) => `${m.role}: ${m.text}`)
      .join('\n');

    try {
      const res = await fetch(`${BACKEND_URL}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_query: textToSend,
          history: historyContext,
          mode: 'chat',
          language: backendLangPayload,
        }),
      });

      if (!res.ok) throw new Error(`Server error: ${res.status}`);

      const data = await res.json();
      let aiText = data.answer;

      if (aiText.includes('||VAULT_START||')) {
        const parts = aiText.split('||VAULT_START||');
        const visibleText = cleanCopy(parts[0].trim());
        const hiddenPart = parts[1].split('||VAULT_END||')[0];

        let topicTitle = 'Constitutional concept';
        let topicSummary = 'Mastered with PolicyPath AI';

        if (hiddenPart.includes('Topic:')) {
          topicTitle = hiddenPart.split('Topic:')[1].split('\n')[0].trim().replace(/\*/g, '');
        }
        if (hiddenPart.includes('Summary:')) {
          topicSummary = hiddenPart.split('Summary:')[1].trim().replace(/\*/g, '');
        }

        if (session) {
          const isDuplicate = vault.some((v) => v.title.toLowerCase() === topicTitle.toLowerCase());
          if (!isDuplicate) {
            const { error } = await supabase.from('vault').insert([
              { title: topicTitle, status: 'Mastered', notes: topicSummary, user_id: session.user.id },
            ]);
            if (!error) {
              confetti({ particleCount: 150, spread: 60, colors: ['#94673C', '#5B795F', '#183A37'] });
              updateXP(25, 'mastery');
              fetchData();
            }
          }
        }
        setMessages((prev) => [
          ...prev,
          { role: 'bot', text: visibleText, topicHint: topicTitle, saved: Boolean(session) },
        ]);
      } else {
        const inferredTopic = textToSend.length > 45 ? textToSend.slice(0, 45) + '...' : textToSend;
        setMessages((prev) => [
          ...prev,
          { role: 'bot', text: cleanCopy(aiText), topicHint: inferredTopic },
        ]);
      }
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'bot',
          text: isHinglish
            ? '⚠️ Connection thoda slow hai. Ek baar phir try karo!'
            : '⚠️ Connection is temporarily slow. Please try again in a moment!',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  // --- VOICE INPUT (🎤) ---
  const handleVoiceInput = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Voice input is not supported in this browser. Try Chrome on Android or Desktop.');
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = isHinglish ? 'hi-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setQuery((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };

    recognition.start();
  };

  // --- QUIZ ENGINE (SMART QUIZ, TOPIC-WISE, PYQs) ---
  const startQuizWithTopics = async (topicsPrompt, label = 'Polity Quick Quiz — 10Q') => {
    setIsChatOpen(false);
    setActiveTab('practice');
    setQuizTitle(label);
    setTestState('loading');

    try {
      const res = await fetch(`${BACKEND_URL}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_query: topicsPrompt,
          mode: 'quiz',
          history: '',
          language: backendLangPayload,
        }),
      });

      if (!res.ok) throw new Error(`Server error: ${res.status}`);

      const data = await res.json();
      const parsed = parseQuizResponse(data.answer ?? data);
      const questionsList = normalizeQuizQuestions(parsed, 10);

      if (questionsList.length === 0) {
        throw new Error('The quiz response did not contain valid questions and answer keys');
      }

      setQuiz(questionsList);
      setScore(0);
      setCurrentQIndex(0);
      setSelectedOption(null);
      setTestState('active');
    } catch (e) {
      console.error('Quiz Gen Error:', e);
      setTestState('idle');
      alert(
        isHinglish
          ? `Quiz abhi load nahi ho paya (${e.message}). Ek baar phir try karo!`
          : `Could not load quiz right now (${e.message}). Please try again!`
      );
    }
  };

  const handleSmartQuiz = () => {
    const weakAndSaved = ['Fundamental Rights', 'Preamble of India', ...vault.map((v) => v.title)]
      .slice(0, 6)
      .join(', ');
    startQuizWithTopics(weakAndSaved, 'Polity Quick Quiz — 10Q');
  };

  const handlePyqQuiz = () => {
    startQuizWithTopics(
      'Actual UPSC Civil Services Prelims Previous Year Questions (2015-2024) on Indian Constitution, Preamble, Fundamental Rights, Parliament, and Judiciary',
      'UPSC Prelims PYQs — 10Q'
    );
  };

  const finishTest = async (finalScore = score) => {
    setTestState('result');
    const passed = finalScore > 5;
    const earnedXP = passed ? 10 : 5;

    if (finalScore >= 7) {
      confetti({ particleCount: 150, spread: 60, colors: ['#94673C', '#5B795F', '#183A37'] });
    }

    let aiSwot = 'Strengths: Good conceptual grasp.\nWeakness: Needs deeper article revision.';
    try {
      const prompt = `Analyze this test performance: Score ${finalScore}/${quiz.length} on ${quizTitle}.
      Generate a brief 4-line encouraging SWOT analysis (Strengths, Weaknesses, Opportunities, Threats) addressed to the student.`;

      const res = await fetch(`${BACKEND_URL}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_query: prompt,
          history: '',
          mode: 'chat',
          language: backendLangPayload,
        }),
      });
      const data = await res.json();
      aiSwot = cleanCopy(data.answer);
    } catch (e) {
      console.error('SWOT reflection skipped');
    }

    const catalogMatchers = catalogSubjects.map((subject) => ({ id: subject.name, label: subject.name }));
    const exactQuizSubject = matchQuizSubject(quizTitle, catalogMatchers);
    const quizBankId = findDiagnosticBankId(quizTitle);
    const matchedSubject = catalogSubjects.find((subject) => subject.name === exactQuizSubject?.id) ||
      (quizBankId ? catalogSubjects.find((subject) => findDiagnosticBankId(subject.name) === quizBankId) : null);
    if (matchedSubject && quiz.length > 0) {
      const prior = subjectPerformance[matchedSubject.name] || { correct: 0, total: 0, attempts: 0 };
      setSubjectPerformance((previous) => ({
        ...previous,
        [matchedSubject.name]: {
          correct: prior.correct + finalScore,
          total: prior.total + quiz.length,
          attempts: prior.attempts + 1,
        },
      }));
      setHasPendingCheckIn(true);
    }

    if (session?.user) {
      await supabase.from('exam_results').insert([
        {
          score: finalScore,
          total_questions: quiz.length,
          topics_covered: quizTitle || 'Polity Quick Quiz — 10Q',
          user_id: session.user.id,
          swot_analysis: aiSwot,
        },
      ]);
      updateXP(earnedXP, 'quiz');
      fetchData();
    }
  };

  // --- COMPUTED METRICS (WITH TRUE EMPTY STATES) ---
  const hasQuizHistory = examResults.length > 0;
  const avgScore = hasQuizHistory
    ? Math.round(
        examResults.reduce((acc, curr) => acc + (curr.score / curr.total_questions) * 100, 0) /
          examResults.length
      )
    : null;
  const isLowAccuracy = hasQuizHistory && avgScore < 50;
  const displayedAccuracy = hasQuizHistory
    ? avgScore
    : diagnosticResult?.total
      ? Math.round((diagnosticResult.correct / diagnosticResult.total) * 100)
      : null;
  const selectedExamSubjects = catalogSubjects
    .filter((subject) => (examPlan.subjects || []).includes(subject.name))
    .map((subject) => {
      const bankId = findDiagnosticBankId(subject.name);
      const bankMeta = DIAGNOSTIC_BANK_META.find((entry) => entry.id === bankId);
      return { ...subject, id: subject.name, label: subject.name, icon: bankMeta?.icon || '📘', bankId };
    });
  const selectedStudyWindows = STUDY_WINDOWS.filter((window) => (examPlan.studyWindows || []).includes(window.id));
  const getSubjectAccuracy = (subjectName) => {
    const practice = subjectPerformance[subjectName];
    if (practice?.total > 0) return Math.round((practice.correct / practice.total) * 100);
    const scoreFromDiagnostic = Number(diagnosticResult?.scores?.[subjectName]);
    if (Number.isFinite(scoreFromDiagnostic)) return scoreFromDiagnostic;
    const baseline = diagnosticResult?.subjectStats?.[subjectName];
    if (baseline?.total > 0) return Math.round((baseline.correct / baseline.total) * 100);
    return null;
  };
  const hasCompleteBaseline = selectedExamSubjects.length > 0 && selectedExamSubjects.every((subject) =>
    Number.isFinite(Number(diagnosticResult?.scores?.[subject.name]))
  );
  const subjectMetrics = [
    ...selectedExamSubjects.map((subject) => ({ name: subject.name, score: getSubjectAccuracy(subject.name) })),
    ...Object.entries(subjectPerformance)
      .filter(([name]) => !selectedExamSubjects.some((subject) => subject.name === name))
      .map(([name, performance]) => ({ name, score: performance.total > 0 ? Math.round((performance.correct / performance.total) * 100) : null })),
  ].filter((subject) => subject.score !== null && Number.isFinite(subject.score));
  const strongestSubjects = [...subjectMetrics].filter((subject) => subject.score >= 70).sort((a, b) => b.score - a.score).slice(0, 3);
  const growthSubjects = [...subjectMetrics].sort((a, b) => a.score - b.score).slice(0, 3);
  const roadmapSubjects = rankSubjects(selectedExamSubjects, getSubjectAccuracy);
  const weakestSubject = roadmapSubjects.find((subject) => getSubjectAccuracy(subject.id) !== null) || roadmapSubjects[0];
  const examMilestones = [
    { id: 'prelims', label: 'Prelims', icon: '🎯', date: examPlan.prelimsDate },
    { id: 'mains', label: 'Mains', icon: '📝', date: examPlan.mainsDate },
    { id: 'interview', label: 'Interview', icon: '🎙️', date: examPlan.interviewDate },
  ].map((milestone) => ({ ...milestone, countdown: countdownResponse?.[milestone.id] || null }));
  const nextMilestone = examMilestones.find((milestone) => milestone.countdown?.status === 'upcoming') || null;

  const masteredTitlesSet = new Set(vault.map((v) => v.title.toLowerCase()));
  const politySubject = SUBJECTS_DATA[0];
  const polityMasteredCount = Math.max(
    vault.length,
    politySubject.chapters.filter((c) => c.defaultStatus === 'mastered').length
  );

  const getSubjectChapters = (subject) => {
    if (!subject) return [];
    const baseChapters = subject.chapters.map((ch) => {
      const isMasteredInDb = masteredTitlesSet.has(ch.title.toLowerCase());
      return {
        ...ch,
        status: isMasteredInDb ? 'mastered' : ch.defaultStatus,
        progress: isMasteredInDb ? 100 : ch.progress,
      };
    });

    if (subject.id === 'polity') {
      const baseTitles = new Set(baseChapters.map((c) => c.title.toLowerCase()));
      const extraFromDb = vault
        .filter((v) => !baseTitles.has(v.title.toLowerCase()))
        .map((v) => ({
          id: `db-${v.id}`,
          title: cleanCopy(v.title),
          status: 'mastered',
          progress: 100,
          concept: cleanCopy(v.notes) || 'Mastered with PolicyPath AI.',
          keyPoints: [
            'Saved directly from your AI Mentor revision.',
            'Ready for UPSC Prelims MCQ practice.',
          ],
          pyq: 'High-yield Constitutional concept',
        }));
      return [...baseChapters, ...extraFromDb];
    }

    return baseChapters;
  };

  // Refer a friend handler
  const handleShareApp = async () => {
    const shareData = {
      title: 'PolicyPath — Your free AI mentor for UPSC',
      text: isHinglish
        ? 'Lakhs aspirants ke saath aap bhi UPSC ki tayyari karo — bilkul free! Try PolicyPath AI:'
        : 'Prepare for UPSC Polity & GS with PolicyPath AI — your free AI mentor! Try it here:',
      url: 'https://policy-path-theta.vercel.app/',
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(`${shareData.text} ${shareData.url}`);
        alert('Invite link copied! Share it on WhatsApp with your UPSC study group 📤');
      }
    } catch (err) {
      console.log('Share cancelled');
    }
  };

  // --- BOTTOM NAVIGATION CONFIG (Home | Learn | Practice | Progress) ---
  const navTabs = [
    {
      id: 'home',
      label: 'Home',
      outlineIcon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
      ),
      filledIcon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
          <path d="M11.47 3.84a.75.75 0 0 1 1.06 0l8.69 8.69a.75.75 0 1 0 1.06-1.06l-8.689-8.69a2.25 2.25 0 0 0-3.182 0l-8.69 8.69a.75.75 0 0 0 1.061 1.06l8.69-8.69Z" />
          <path d="m12 5.432 8.159 8.159c.03.03.06.058.091.086v6.198c0 1.035-.84 1.875-1.875 1.875H15a.75.75 0 0 1-.75-.75v-4.5a.75.75 0 0 0-.75-.75h-3a.75.75 0 0 0-.75.75V21a.75.75 0 0 1-.75.75H5.625a1.875 1.875 0 0 1-1.875-1.875v-6.198a2.29 2.29 0 0 0 .091-.086L12 5.432Z" />
        </svg>
      ),
    },
    {
      id: 'learn',
      label: 'Learn',
      outlineIcon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
        </svg>
      ),
      filledIcon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
          <path d="M11.25 4.533A9.707 9.707 0 0 0 6 3a9.735 9.735 0 0 0-3.25.555.75.75 0 0 0-.5.707v14.25a.75.75 0 0 0 1 .707A8.237 8.237 0 0 1 6 18.75c1.995 0 3.823.707 5.25 1.886V4.533ZM12.75 20.636A8.214 8.214 0 0 1 18 18.75c.966 0 1.89.166 2.75.47a.75.75 0 0 0 1-.708V4.262a.75.75 0 0 0-.5-.707A9.735 9.735 0 0 0 18 3a9.707 9.707 0 0 0-5.25 1.533v16.103Z" />
        </svg>
      ),
    },
    {
      id: 'practice',
      label: 'Practice',
      outlineIcon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      ),
      filledIcon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
          <path d="M21.731 2.269a2.625 2.625 0 0 0-3.712 0l-1.157 1.157 3.712 3.712 1.157-1.157a2.625 2.625 0 0 0 0-3.712ZM19.513 8.199l-3.712-3.712-12.15 12.15a5.25 5.25 0 0 0-1.32 2.214l-.8 2.685a.75.75 0 0 0 .933.933l2.685-.8a5.25 5.25 0 0 0 2.214-1.32L19.513 8.2Z" />
        </svg>
      ),
    },
    {
      id: 'progress',
      label: 'Progress',
      outlineIcon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="20" x2="18" y2="10" />
          <line x1="12" y1="20" x2="12" y2="4" />
          <line x1="6" y1="20" x2="6" y2="14" />
        </svg>
      ),
      filledIcon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
          <path d="M18.375 2.25c-1.035 0-1.875.84-1.875 1.875v15.75c0 1.035.84 1.875 1.875 1.875h.75c1.035 0 1.875-.84 1.875-1.875V4.125c0-1.036-.84-1.875-1.875-1.875h-.75ZM9.75 8.625c0-1.036.84-1.875 1.875-1.875h.75c1.036 0 1.875.84 1.875 1.875v11.25c0 1.035-.84 1.875-1.875 1.875h-.75a1.875 1.875 0 0 1-1.875-1.875V8.625ZM3 13.125c0-1.036.84-1.875 1.875-1.875h.75c1.036 0 1.875.84 1.875 1.875v6.75c0 1.035-.84 1.875-1.875 1.875h-.75A1.875 1.875 0 0 1 3 19.875v-6.75Z" />
        </svg>
      ),
    },
  ];

  // --- UI RENDER ---
  return (
    <div className="app-shell h-[100dvh] w-full bg-[#FBF8F1] dark:bg-[#102724] text-[#52625B] dark:text-[#D6D0C3] font-sans overflow-hidden flex flex-col relative transition-colors duration-200">
      {/* TOP HEADER */}
      <header className="app-header shrink-0 h-[72px] px-4 sm:px-6 flex justify-between items-center z-40 bg-[#FBF8F1] dark:bg-[#183A37] border-b border-[#E4DDD0] dark:border-[#38534F]">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsSidebarOpen(true)}
            aria-label="Open menu"
            className="lg:hidden text-[#183A37] dark:text-white hover:text-[#94673C] transition p-1.5 rounded-[12px] hover:bg-[#F2EEE4] dark:hover:bg-[#224641]"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="brand-mark" aria-hidden="true"><span>✦</span></span>
              <h1 className="type-brand text-[#183A37] dark:text-white">PolicyPath</h1>
            </div>
            <p className="text-[11px] text-[#737C72] dark:text-[#918D81] leading-tight hidden sm:block">
              A thoughtful way to prepare for UPSC
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* EN / Hinglish Toggle */}
          <button
            onClick={toggleLanguage}
            aria-label="Toggle language"
            className="px-2.5 py-1.5 rounded-[12px] border border-[#E4DDD0] dark:border-[#38534F] bg-[#F2EEE4] dark:bg-[#102724] text-[12px] font-semibold text-[#94673C] hover:border-[#94673C] transition"
          >
            🌐 {language}
          </button>

          {/* Dark Mode Toggle */}
          <button
            onClick={toggleDarkMode}
            aria-label="Toggle dark mode"
            className="px-2.5 py-1.5 rounded-[12px] border border-[#E4DDD0] dark:border-[#38534F] bg-[#F2EEE4] dark:bg-[#102724] text-[12px] font-medium text-[#1E302D] dark:text-[#F2EEE4] hover:border-[#94673C] transition flex items-center gap-1"
          >
            <span>{isDarkMode ? '☀️' : '🌙'}</span>
            <span className="hidden sm:inline">{isDarkMode ? 'Light' : 'Dark'}</span>
          </button>

          <div className="studio-badge text-[10px] font-bold bg-[#183A37] text-white px-2.5 py-1 rounded-full tracking-[0.14em]">
            STUDY STUDIO
          </div>
        </div>
      </header>

      <aside className="desktop-rail hidden lg:flex" aria-label="Main navigation">
        <div className="rail-section-label">YOUR STUDY SPACE</div>
        <nav className="rail-nav" aria-label="Study sections">
          {navTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`rail-link ${isActive ? 'is-active' : ''}`}
              >
                <span className="rail-icon">{isActive ? tab.filledIcon : tab.outlineIcon}</span>
                <span>{tab.label}</span>
                {tab.id === 'home' && isActive && <span className="rail-current-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </nav>
        <div className="rail-divider" />
        <div className="rail-section-label">YOUR COMMUNITY</div>
        <button onClick={() => handleTabChange('leaderboard')} className={`rail-link ${activeTab === 'leaderboard' ? 'is-active' : ''}`} aria-current={activeTab === 'leaderboard' ? 'page' : undefined}>
          <span className="rail-icon" aria-hidden="true">♧</span><span>Hall of learners</span>
        </button>
        <button onClick={() => handleTabChange('profile')} className={`rail-link ${activeTab === 'profile' ? 'is-active' : ''}`} aria-current={activeTab === 'profile' ? 'page' : undefined}>
          <span className="rail-icon" aria-hidden="true">◉</span><span>My learner profile</span>
        </button>
        <div className="rail-invite-card">
          <div className="rail-invite-mark" aria-hidden="true">✦</div>
          <div className="rail-invite-title">Better, together.</div>
          <p>Invite a study partner and keep each other moving.</p>
          <button onClick={handleShareApp}>Invite a friend <span aria-hidden="true">↗</span></button>
        </div>
        <div className="rail-user">
          <div className="rail-avatar">{session ? firstName.charAt(0).toUpperCase() : '✦'}</div>
          <div className="min-w-0"><div className="rail-user-name">{session ? displayName : 'Future Officer'}</div><div className="rail-user-meta">{streakCount > 0 ? `${streakCount}-day study streak` : 'Your journey starts here'}</div></div>
        </div>
      </aside>

      {/* ===================================================================== */}
      {/* SIDEBAR / PROFILE DRAWER                                              */}
      {/* ===================================================================== */}
      <AnimatePresence>
        {isSidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSidebarOpen(false)}
              className="fixed inset-0 bg-[#1E302D]/50 z-50"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 260 }}
              className="fixed top-0 left-0 bottom-0 w-4/5 max-w-xs bg-[#FBF8F1] dark:bg-[#183A37] border-r border-[#E4DDD0] dark:border-[#38534F] z-50 flex flex-col p-5 shadow-xl overflow-y-auto"
            >
              <div className="flex justify-end">
                <button
                  onClick={() => setIsSidebarOpen(false)}
                  className="text-[12px] font-medium text-[#737C72] hover:text-[#1E302D] dark:hover:text-white px-2.5 py-1 rounded-[12px] hover:bg-[#F2EEE4] dark:hover:bg-[#224641] transition"
                >
                  ╳ Close
                </button>
              </div>

              <div className="mt-2 pb-5 border-b border-[#E4DDD0] dark:border-[#38534F]">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-[12px] bg-[#183A37] text-white flex items-center justify-center text-xl font-bold shrink-0">
                    {session ? firstName.charAt(0).toUpperCase() : '👤'}
                  </div>
                  <div className="min-w-0">
                    <h3 className="type-h3 font-semibold text-[#1E302D] dark:text-white truncate">
                      {session ? displayName : 'Future Officer'}
                    </h3>
                    {isEmptyProgress ? (
                      <div className="type-caption text-[#5B795F] font-semibold mt-0.5">
                        {isHinglish ? 'Aaj se shuru karte hain! 💪' : "Let's start today! 💪"}
                      </div>
                    ) : (
                      <div className="type-caption text-[#94673C] font-medium mt-0.5">
                        🔥 {streakCount}-day streak
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 bg-[#F2EEE4] dark:bg-[#102724] p-3 rounded-[12px] border border-[#E4DDD0] dark:border-[#38534F]">
                  <div className="text-[12px] font-medium text-[#1E302D] dark:text-white mb-1.5">
                    {isEmptyProgress
                      ? isHinglish
                        ? 'Aaj se shuru karte hain! 💪'
                        : "Start your first topic to earn XP! 💪"
                      : `⭐ ${totalXP} XP — Level ${currentLevel}: ${levelTitle}`}
                  </div>
                  <div className="w-full h-2 bg-[#E4DDD0] dark:bg-[#38534F] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#5B795F] rounded-full transition-all duration-300"
                      style={{ width: `${xpInCurrentLevel}%` }}
                    />
                  </div>
                  <div className="type-caption mt-1">
                    Level {currentLevel + 1} in {xpToNextLevel} XP
                  </div>
                </div>
              </div>

              <div className="py-4 space-y-1 flex-1">
                <button
                  onClick={() => handleTabChange('progress')}
                  className="w-full flex items-center gap-3 text-left px-3 py-2.5 rounded-[12px] hover:bg-[#F2EEE4] dark:hover:bg-[#224641] text-[15px] text-[#43544E] dark:text-white transition"
                >
                  <span>📊</span>
                  <span>My Progress</span>
                </button>
                <button
                  onClick={() => handleTabChange('home')}
                  className="w-full flex items-center gap-3 text-left px-3 py-2.5 rounded-[12px] hover:bg-[#F2EEE4] dark:hover:bg-[#224641] text-[15px] text-[#43544E] dark:text-white transition"
                >
                  <span>📖</span>
                  <span>Study Plan</span>
                </button>
                <button
                  onClick={() => handleTabChange('leaderboard')}
                  className="w-full flex items-center gap-3 text-left px-3 py-2.5 rounded-[12px] hover:bg-[#F2EEE4] dark:hover:bg-[#224641] text-[15px] text-[#43544E] dark:text-white transition"
                >
                  <span>🏆</span>
                  <span>Hall of Fame</span>
                </button>
                <button
                  onClick={() => handleTabChange('learn')}
                  className="w-full flex items-center gap-3 text-left px-3 py-2.5 rounded-[12px] hover:bg-[#F2EEE4] dark:hover:bg-[#224641] text-[15px] text-[#43544E] dark:text-white transition"
                >
                  <span>🔖</span>
                  <span>Topics You Know ✅</span>
                </button>
                <button
                  onClick={() => handleTabChange('profile')}
                  className="w-full flex items-center gap-3 text-left px-3 py-2.5 rounded-[12px] hover:bg-[#F2EEE4] dark:hover:bg-[#224641] text-[15px] text-[#43544E] dark:text-white transition"
                >
                  <span>📋</span>
                  <span>My Student ID</span>
                </button>
                <button
                  onClick={handleEnableReminders}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-[12px] hover:bg-[#F2EEE4] dark:hover:bg-[#224641] text-[15px] text-[#43544E] dark:text-white transition"
                >
                  <span className="flex items-center gap-3">
                    <span>🔔</span>
                    <span>Daily Reminder</span>
                  </span>
                  <span
                    className={`text-[12px] font-semibold ${
                      reminderEnabled ? 'text-[#5B795F]' : 'text-[#918D81]'
                    }`}
                  >
                    {reminderEnabled ? '8 PM · app open' : 'Off'}
                  </span>
                </button>
                <button
                  onClick={toggleDarkMode}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-[12px] hover:bg-[#F2EEE4] dark:hover:bg-[#224641] text-[15px] text-[#43544E] dark:text-white transition"
                >
                  <span className="flex items-center gap-3">
                    <span>⚙️</span>
                    <span>Theme</span>
                  </span>
                  <span className="type-caption">{isDarkMode ? 'Dark' : 'Light'}</span>
                </button>
                <button
                  onClick={toggleLanguage}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-[12px] hover:bg-[#F2EEE4] dark:hover:bg-[#224641] text-[15px] text-[#43544E] dark:text-white transition"
                >
                  <span className="flex items-center gap-3">
                    <span>🌐</span>
                    <span>Language</span>
                  </span>
                  <span className="text-[12px] font-semibold text-[#94673C]">{language}</span>
                </button>
                <button
                  onClick={() => {
                    setIsSidebarOpen(false);
                    setShowHelpModal(true);
                  }}
                  className="w-full flex items-center gap-3 text-left px-3 py-2.5 rounded-[12px] hover:bg-[#F2EEE4] dark:hover:bg-[#224641] text-[15px] text-[#43544E] dark:text-white transition"
                >
                  <span>❓</span>
                  <span>Help & Feedback</span>
                </button>
              </div>

              <div className="pt-4 border-t border-[#E4DDD0] dark:border-[#38534F] space-y-3">
                <div className="bg-[#5B795F]/10 border border-[#5B795F]/20 rounded-[12px] p-3">
                  <div className="text-[12px] font-semibold text-[#5B795F]">
                    🆓 PolicyPath is FREE forever
                  </div>
                  <div className="type-caption mt-0.5">Your free AI mentor for UPSC</div>
                </div>

                <button
                  onClick={handleShareApp}
                  className="w-full bg-[#F2EEE4] dark:bg-[#102724] hover:border-[#94673C] border border-[#E4DDD0] dark:border-[#38534F] text-[#1E302D] dark:text-white font-medium py-2.5 rounded-[12px] text-[14px] transition"
                >
                  Refer a friend 📤
                </button>

                {session ? (
                  <button
                    onClick={() => {
                      supabase.auth.signOut();
                      setIsSidebarOpen(false);
                    }}
                    className="w-full bg-[#EF4444]/10 hover:bg-[#EF4444]/15 text-[#EF4444] font-semibold py-2.5 rounded-[12px] text-[14px] transition"
                  >
                    Sign out
                  </button>
                ) : (
                  <button
                    onClick={triggerAuth}
                    className="w-full bg-[#94673C] hover:bg-[#79512E] text-white font-semibold py-2.5 rounded-[12px] text-[14px] transition"
                  >
                    Sign in / Register
                  </button>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ===================================================================== */}
      {/* MAIN CONTENT AREA (pb-40 CLEARS BOTH BOTTOM NAV AND FLOATING FAB)       */}
      {/* ===================================================================== */}
      <main className="app-main flex-1 min-h-0 overflow-y-auto pb-40 scroll-smooth bg-[#FBF8F1] dark:bg-[#102724]">
        {/* ------------------------------------------------------------------- */}
        {/* HOME SCREEN                                                         */}
        {/* ------------------------------------------------------------------- */}
        {activeTab === 'home' && (
          <div className="home-dashboard max-w-xl mx-auto p-5 space-y-5 animate-fade-in">
            <section className="home-welcome home-hero" aria-labelledby="home-welcome-title">
              <div className="hero-ornament" aria-hidden="true"><span>✦</span><i /><i /><i /></div>
              <div className="home-hero-copy">
                <div className="hero-kicker"><span className="hero-kicker-mark">✦</span> YOUR CIVIL SERVICES STUDY SPACE</div>
                <h1 id="home-welcome-title" className="hero-title">
                  {isHinglish
                    ? profileName ? `Namaste, ${firstName}.` : 'Namaste. Aaj se shuru karein.'
                    : profileName ? `A thoughtful path, ${firstName}.` : 'A thoughtful path starts here.'}
                </h1>
                <p className="hero-description">
                  {isHinglish
                    ? 'Ek focused step, har din. Aaj ki tayyari ko aapke bade goal ke kareeb le chalte hain.'
                    : 'One focused step at a time. Build the clarity, consistency, and confidence your goal deserves.'}
                </p>
                <div className="hero-actions">
                  <button onClick={startTodaysPlan} className="hero-primary-action">
                    {isHinglish ? (session ? 'Aaj ka focus shuru karein' : 'Sign in karke shuru karein') : (session ? 'Begin today’s focus' : 'Sign in to begin')} <span aria-hidden="true">→</span>
                  </button>
                  <button
                    type="button"
                    aria-expanded={isEditingExamPlan}
                    aria-controls="exam-plan-section"
                    onClick={() => {
                      const shouldOpen = !isEditingExamPlan;
                      setIsEditingExamPlan(shouldOpen);
                      if (shouldOpen) requestAnimationFrame(() => document.getElementById('exam-plan-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
                    }}
                    className="hero-secondary-action"
                  >{isEditingExamPlan ? (isHinglish ? 'Ho gaya' : 'Done editing') : isHinglish ? 'Apna plan set karein' : 'Personalize your plan'}</button>
                </div>
              </div>
              <div className="hero-progress-card" aria-label={streakCount > 0 ? `${streakCount}-day study streak` : `${todaysPlan.filter((task) => task.done).length} of ${todaysPlan.length} focus steps complete`}>
                <div className="hero-progress-seal" aria-hidden="true">✧</div>
                <div className="hero-progress-eyebrow">YOUR RHYTHM</div>
                <div className="hero-progress-number">{streakCount > 0 ? streakCount : todaysPlan.filter((task) => task.done).length}</div>
                <div className="hero-progress-label">{streakCount > 0 ? 'day study streak' : 'of today’s steps done'}</div>
                <div className="hero-progress-rule" aria-hidden="true" />
                <div className="hero-progress-note">{streakCount > 0 ? 'Consistency is your advantage.' : `${todaysPlan.filter((task) => task.done).length} / ${todaysPlan.length} focused steps`}</div>
              </div>
            </section>

            {/* Personal exam dates, focused subjects, diagnostic and adaptive study roadmap */}
            <section id="exam-plan-section" className="home-plan surface-card-elevated p-5 sm:p-6 space-y-4" aria-labelledby="exam-plan-title">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] uppercase tracking-[0.12em] text-[#94673C] font-bold">Your preparation, personalized</div>
                  <h2 id="exam-plan-title" className="type-h2 mt-1">{examCatalog?.examName || 'Exam plan'}</h2>
                  <p className="type-caption mt-1">Choose learner-set target dates and subjects from the live exam catalog. Your diagnostic shapes the roadmap.</p>
                </div>
                <button
                  type="button"
                  aria-expanded={isEditingExamPlan}
                  aria-controls="exam-plan-editor"
                  onClick={() => setIsEditingExamPlan((editing) => !editing)}
                  className="shrink-0 text-[12px] font-semibold text-[#94673C] px-3 py-2 rounded-[10px] border border-[#94673C]/25 hover:bg-[#94673C]/5"
                >
                  {isEditingExamPlan ? 'Done' : 'Edit plan'}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {examMilestones.map((milestone) => (
                  <div key={milestone.id} className={`rounded-[12px] border p-3 min-w-0 ${nextMilestone?.id === milestone.id ? 'border-[#94673C]/50 bg-[#94673C]/5' : 'border-[#E4DDD0] dark:border-[#38534F] bg-[#F2EEE4] dark:bg-[#102724]'}`}>
                    <div className="text-[11px] font-semibold text-[#737C72] dark:text-[#918D81] truncate">{milestone.icon} {milestone.label}</div>
                    {milestone.countdown ? (
                      <>
                        <div className="mt-1 text-[15px] font-bold text-[#1E302D] dark:text-white leading-tight">
                          {milestone.countdown.status === 'passed'
                            ? 'Date passed'
                            : Number(milestone.countdown.days_remaining) === 0
                              ? 'Exam day'
                              : `${milestone.countdown.days_remaining} days`}
                        </div>
                        <div className="text-[10px] text-[#918D81] mt-0.5">Personal target · {milestone.countdown.target_date || milestone.date}</div>
                      </>
                    ) : milestone.date && countdownLoading ? (
                      <div className="mt-1 text-[13px] font-semibold text-[#918D81]">Updating…</div>
                    ) : milestone.date && countdownError ? (
                      <div className="mt-1 text-[11px] font-semibold text-[#EF4444]">Countdown unavailable</div>
                    ) : (
                      <div className="mt-1 text-[13px] font-semibold text-[#918D81]">Set a target date</div>
                    )}
                  </div>
                ))}
              </div>

              {countdownError && <p role="status" className="text-[11px] text-[#B91C1C]">{countdownError}</p>}
              {studyApiError && (
                <div role="alert" className="rounded-[10px] border border-[#EF4444]/25 bg-[#EF4444]/5 p-3 text-[12px] text-[#B91C1C]">
                  <p>{studyApiError}</p>
                  {diagnosticResult?.scores && (
                    <button
                      onClick={() => lastStudyRequestMode === 'diagnostic'
                        ? requestStudyRoadmap(diagnosticResult.scores, 'diagnostic')
                        : handleRefreshRoadmap()}
                      className="mt-2 font-bold underline"
                    >Retry study plan update</button>
                  )}
                </div>
              )}
              {planUpdateNotice && <p role="status" className="text-[11px] text-[#45664A]">{planUpdateNotice}</p>}
              {catalogError && !isEditingExamPlan && (
                <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#94673C]/20 bg-[#94673C]/5 px-3 py-2.5">
                  <p className="min-w-0 flex-1 text-[11px] leading-relaxed text-[#43544E] dark:text-[#D6D0C3]">{catalogError}</p>
                  <button type="button" onClick={loadExamCatalog} disabled={catalogLoading} className="shrink-0 text-[11px] font-bold text-[#94673C] underline disabled:opacity-50">{catalogLoading ? 'Connecting…' : 'Retry'}</button>
                </div>
              )}

              {isEditingExamPlan && (
                <div id="exam-plan-editor" className="rounded-[12px] bg-[#F2EEE4] dark:bg-[#102724] border border-[#E4DDD0] dark:border-[#38534F] p-4 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {examMilestones.map((milestone) => (
                      <label key={milestone.id} className="text-[12px] font-semibold text-[#43544E] dark:text-[#D6D0C3]">
                        {milestone.label} personal target date
                        <input
                          type="date"
                          value={examPlan[`${milestone.id}Date`] || ''}
                          min={`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`}
                          onChange={(event) => updateExamPlan(`${milestone.id}Date`, event.target.value)}
                          className="mt-1 w-full rounded-[9px] border border-[#D6D0C3] dark:border-[#43544E] bg-white dark:bg-[#183A37] px-2 py-2 text-[13px] text-[#1E302D] dark:text-white"
                        />
                      </label>
                    ))}
                  </div>
                  <label className="block text-[12px] font-semibold text-[#43544E] dark:text-[#D6D0C3]">
                    Study hours available per day: <span className="text-[#94673C]">{examPlan.hoursPerDay || 4}h</span>
                    <input
                      type="range"
                      min="0.5"
                      max="15"
                      step="0.5"
                      value={examPlan.hoursPerDay || 4}
                      onChange={(event) => updateExamPlan('hoursPerDay', Number(event.target.value))}
                      className="mt-2 w-full accent-[#94673C]"
                    />
                  </label>
                  <div>
                    <div className="text-[12px] font-semibold text-[#43544E] dark:text-[#D6D0C3] mb-2">When are you usually available to study?</div>
                    <div className="grid grid-cols-3 gap-2">
                      {STUDY_WINDOWS.map((window) => {
                        const available = (examPlan.studyWindows || []).includes(window.id);
                        return (
                          <label key={window.id} className="flex items-center gap-1.5 rounded-[9px] border border-[#E4DDD0] dark:border-[#38534F] bg-white dark:bg-[#183A37] px-2 py-2 text-[11px] text-[#43544E] dark:text-[#D6D0C3] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={available}
                              onChange={() => updateExamPlan('studyWindows', available ? examPlan.studyWindows.filter((id) => id !== window.id) : [...(examPlan.studyWindows || []), window.id])}
                              className="accent-[#94673C]"
                            />
                            <span>{window.icon} {window.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] font-semibold text-[#43544E] dark:text-[#D6D0C3] mb-2">Subjects you want to take on</div>
                    {catalogLoading && !examCatalog ? (
                      <p role="status" className="text-[12px] text-[#737C72] dark:text-[#918D81]">Loading the exam catalog…</p>
                    ) : (
                      <>
                        {catalogError && (
                          <div role="status" className="mb-3 rounded-[10px] border border-[#94673C]/20 bg-[#94673C]/5 p-3 text-[11px] text-[#43544E] dark:text-[#D6D0C3]">
                            <p>{catalogError}</p>
                            <button onClick={loadExamCatalog} className="mt-1.5 font-bold text-[#94673C] underline">Retry live catalog</button>
                          </div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {catalogSubjects.map((subject) => {
                            const selected = (examPlan.subjects || []).includes(subject.name);
                            const selectionLimitReached = !selected && (examPlan.subjects || []).length >= 20;
                            return (
                              <label key={subject.name} className={`flex items-start gap-2 rounded-[9px] border border-[#E4DDD0] dark:border-[#38534F] bg-white dark:bg-[#183A37] px-2.5 py-2 text-[12px] text-[#43544E] dark:text-[#D6D0C3] ${selectionLimitReached ? 'opacity-50' : 'cursor-pointer'}`}>
                                <input
                                  type="checkbox"
                                  checked={selected}
                                  disabled={selectionLimitReached}
                                  onChange={() => updateExamPlan('subjects', selected ? examPlan.subjects.filter((name) => name !== subject.name) : [...(examPlan.subjects || []), subject.name])}
                                  className="mt-0.5 accent-[#94673C]"
                                />
                                <span className="min-w-0">
                                  <span className="block font-medium">{subject.name}</span>
                                  {(subject.stage || subject.category) && <span className="block text-[10px] text-[#918D81]">{subject.stage || subject.category}</span>}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                        {(examPlan.subjects || []).length >= 20 && <p className="text-[11px] text-[#918D81] mt-2">Baseline selection is limited to 20 subjects so each selected subject receives a score.</p>}
                        {selectedExamSubjects.length === 0 && <p className="text-[11px] text-[#EF4444] mt-2">Choose at least one subject to build a diagnostic and roadmap.</p>}
                      </>
                    )}
                  </div>
                  <p className="text-[11px] text-[#737C72] dark:text-[#918D81]">Dates are learner-set targets, not official UPSC dates unless you have verified them against a notification.</p>
                </div>
              )}

              <div className="rounded-[12px] border border-[#94673C]/20 bg-gradient-to-r from-[#94673C]/10 to-[#5B795F]/5 p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold text-[#1E302D] dark:text-white">{hasCompleteBaseline ? 'Baseline complete — plan is ready' : 'Step 1 · Take your diagnostic'}</div>
                    <p className="text-[12px] leading-relaxed text-[#737C72] dark:text-[#918D81] mt-1">
                      {hasCompleteBaseline
                        ? `You scored ${diagnosticResult.correct}/100. Weak areas are ranked first. New practice check-ins can propose a revised plan.`
                        : diagnosticResult
                          ? 'Your subject selection changed; take a refreshed baseline for all currently selected catalog subjects.'
                          : examCatalog?.source === 'offline'
                            ? `${diagnosticQuestions.length} local diagnostic items are ready. Your answers stay on this device until the live catalog reconnects.`
                            : `${diagnosticQuestions.length} items across your selected catalog subjects. MCQs use UPSC-style negative marking; unsupported subjects use an explicitly labeled self-rating.`}
                    </p>
                  </div>
                  <button
                    onClick={startDiagnostic}
                    disabled={(catalogLoading && !examCatalog) || diagnosticQuestions.length === 0 || diagnosticSubmitting}
                    className="shrink-0 bg-[#94673C] hover:bg-[#79512E] disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold px-4 py-2.5 rounded-[10px] text-[13px] transition"
                  >
                    {diagnosticSubmitting ? 'Saving diagnostic…' : hasCompleteBaseline ? 'Retake test' : examCatalog?.source === 'offline' ? 'Start offline diagnostic →' : 'Start diagnostic →'}
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="text-[13px] font-bold text-[#1E302D] dark:text-white">{hasCompleteBaseline ? 'Adaptive roadmap · weakest first' : 'Your roadmap preview'}</div>
                  <div className="text-[10px] text-[#737C72] dark:text-[#918D81]">{examPlan.hoursPerDay || 4}h/day · {selectedExamSubjects.length} subjects</div>
                </div>
                {!hasCompleteBaseline && <p className="text-[11px] text-[#737C72] dark:text-[#918D81] mb-2">Complete a baseline for every currently selected subject to rank this plan.</p>}
                <div className="space-y-2">
                  {roadmapSubjects.map((subject, index) => {
                    const accuracy = getSubjectAccuracy(subject.id);
                    const subjectUnits = SUBJECT_UNITS[subject.bankId] || [];
                    const focus = accuracy === null ? 'Baseline pending' : accuracy < 50 ? 'Rebuild core concepts' : accuracy < 75 ? 'Practice & review errors' : 'Advance to timed PYQs';
                    return (
                      <div key={subject.id} className="flex items-center gap-3 rounded-[10px] bg-[#F2EEE4] dark:bg-[#102724] px-3 py-2.5">
                        <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-bold ${index === 0 ? 'bg-[#94673C]/15 text-[#94673C]' : 'bg-[#E4DDD0] dark:bg-[#38534F] text-[#737C72] dark:text-[#918D81]'}`}>{index + 1}</div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[12px] font-semibold text-[#1E302D] dark:text-white">{subject.icon} {subject.label}</div>
                          <div className="text-[10px] text-[#737C72] dark:text-[#918D81]">{focus}</div>
                          <div className="text-[10px] leading-relaxed text-[#918D81] mt-0.5">{subjectUnits.length ? subjectUnits.join(' · ') : 'Use the live catalog and official syllabus to guide this subject.'}</div>
                          <div className="text-[9px] leading-relaxed text-[#918D81] mt-1">Daily cycle: {(Number(examPlan.hoursPerDay || 4) / Math.max(1, selectedExamSubjects.length)).toFixed(1)}h average · concepts · active recall · timed questions · error review</div>
                          <button
                            onClick={() => startQuizWithTopics(`Generate 10 UPSC Civil Services exam-style questions for ${subject.label}, covering: ${subjectUnits.join(', ') || 'the current official syllabus and previous exam themes'}. Include four options, correct answer and a brief explanation.`, `Adaptive ${subject.label} Practice`)}
                            className="mt-1 text-[10px] font-bold text-[#94673C] hover:underline"
                          >Practice this subject →</button>
                        </div>
                        <div className="text-right text-[11px] font-bold text-[#94673C]">{accuracy === null ? '—' : `${accuracy}%`}</div>
                      </div>
                    );
                  })}
                  {selectedExamSubjects.length === 0 && <div className="text-[12px] text-[#918D81]">Edit your plan to choose subjects and generate a roadmap.</div>}
                </div>
                <div className="mt-4">
                  <div className="text-[12px] font-bold text-[#1E302D] dark:text-white mb-2">Your daily study blocks</div>
                  {selectedStudyWindows.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {selectedStudyWindows.map((window, index) => {
                        const subject = roadmapSubjects[index % Math.max(1, roadmapSubjects.length)];
                        return (
                          <div key={window.id} className="rounded-[10px] border border-[#E4DDD0] dark:border-[#38534F] p-3 bg-white dark:bg-[#183A37]">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-bold text-[#1E302D] dark:text-white">{window.icon} {window.label}</span>
                              <span className="text-[10px] font-bold text-[#94673C]">{(Number(examPlan.hoursPerDay || 4) / selectedStudyWindows.length).toFixed(1)}h</span>
                            </div>
                            <div className="mt-1 text-[10px] leading-relaxed text-[#737C72] dark:text-[#918D81]">{window.focus}</div>
                            {subject && <div className="mt-1 text-[9px] font-semibold text-[#94673C]">Focus: {subject.label}</div>}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#737C72] dark:text-[#918D81]">Edit your plan to select your available study windows.</p>
                  )}
                </div>
                <div className="mt-3 text-[10px] leading-relaxed text-[#918D81]">Next cycle: {weakestSubject ? `${weakestSubject.label} foundation → active recall → timed practice → error-log review` : 'Select subjects to see the learning cycle.'} Adjust your daily blocks to your real available hours.</div>
                {hasPendingCheckIn && !pendingRoadmapResponse && (
                  <div className="mt-4 rounded-[11px] border border-[#94673C]/25 bg-[#94673C]/5 p-3.5">
                    <div className="text-[12px] font-bold text-[#1E302D] dark:text-white">New practice scores are ready for a weekly check-in</div>
                    <p className="mt-1 text-[11px] text-[#737C72] dark:text-[#918D81]">Recalculate with the study service, then review the proposal before replacing your current plan.</p>
                    <button onClick={handleRefreshRoadmap} disabled={isRoadmapLoading} className="mt-2 rounded-[9px] bg-[#94673C] px-3 py-2 text-[11px] font-bold text-white disabled:opacity-50">
                      {isRoadmapLoading ? 'Recalculating…' : 'Review updated roadmap →'}
                    </button>
                  </div>
                )}

                {pendingRoadmapResponse && (
                  <div className="mt-4 rounded-[11px] border border-[#94673C]/30 bg-[#94673C]/5 p-3.5">
                    <div className="text-[12px] font-bold text-[#1E302D] dark:text-white">Review proposed roadmap update</div>
                    <p className="mt-1 text-[11px] text-[#737C72] dark:text-[#918D81]">The check-in returned a new priority order: {(pendingRoadmapResponse.roadmap?.week_one || []).map((item) => item.subject).filter(Boolean).join(' → ') || 'a refreshed weekly plan'}.</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button onClick={applyPendingRoadmap} className="rounded-[9px] bg-[#5B795F] px-3 py-2 text-[11px] font-bold text-white">Apply updated plan</button>
                      <button onClick={() => { setPendingRoadmapResponse(null); setPendingRoadmapScores(null); setPlanUpdateNotice('Kept your current roadmap.'); }} className="rounded-[9px] border border-[#D6D0C3] dark:border-[#43544E] px-3 py-2 text-[11px] font-semibold text-[#43544E] dark:text-[#D6D0C3]">Keep current plan</button>
                    </div>
                  </div>
                )}

                {isRoadmapLoading && (
                  <div role="status" className="mt-4 rounded-[11px] border border-[#5B795F]/25 bg-[#5B795F]/5 p-3.5 text-[12px] text-[#45664A] dark:text-[#A1C39C]">
                    {diagnosticSubmitting ? 'Submitting your scored baseline…' : 'Requesting a fresh roadmap from your latest check-in…'}
                  </div>
                )}

                {roadmapResponse?.roadmap && (
                  <section className="mt-4 rounded-[11px] border border-[#5B795F]/25 bg-[#5B795F]/5 p-3.5" aria-labelledby="server-roadmap-title">
                    <div className="flex items-center justify-between gap-2">
                      <h3 id="server-roadmap-title" className="text-[13px] font-bold text-[#45664A] dark:text-[#A1C39C]">Your weekly roadmap</h3>
                      <span className="text-[10px] text-[#737C72] dark:text-[#918D81]">{roadmapResponse.roadmap.basis || 'Diagnostic performance'}</span>
                    </div>
                    <div className="mt-3 space-y-2">
                      {(roadmapResponse.roadmap.week_one || []).map((item, index) => (
                        <article key={`${item.subject}-${index}`} className="rounded-[10px] bg-white dark:bg-[#183A37] p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="text-[12px] font-bold text-[#1E302D] dark:text-white">{index + 1}. {item.subject}</h4>
                            <span className="text-[10px] font-bold text-[#94673C]">Score {item.score}/100 · {item.weekly_hours}h this week</span>
                          </div>
                          {Array.isArray(item.focus) && <div className="mt-2 flex flex-wrap gap-1.5">{item.focus.map((unit) => <span key={unit} className="rounded-full bg-[#F2EEE4] dark:bg-[#102724] px-2 py-1 text-[10px] text-[#52625B] dark:text-[#D6D0C3]">{unit}</span>)}</div>}
                          <p className="mt-2 text-[11px] leading-relaxed text-[#52625B] dark:text-[#D6D0C3]">{item.next_step}</p>
                          <button onClick={() => startQuizWithTopics(`Create a short UPSC practice check for ${item.subject}, focused on ${Array.isArray(item.focus) ? item.focus.join(', ') : item.focus || 'the current roadmap'}.`, `Adaptive ${item.subject} Practice`)} className="mt-2 text-[10px] font-bold text-[#94673C] hover:underline">Practice this focus →</button>
                        </article>
                      ))}
                    </div>
                    {Array.isArray(roadmapResponse.roadmap.weekly_loop) && (
                      <div className="mt-3">
                        <h4 className="text-[11px] font-bold text-[#1E302D] dark:text-white">Weekly loop</h4>
                        <ol className="mt-1 list-decimal pl-4 text-[10px] leading-relaxed text-[#737C72] dark:text-[#918D81]">{roadmapResponse.roadmap.weekly_loop.map((step) => <li key={step}>{step}</li>)}</ol>
                      </div>
                    )}
                  </section>
                )}
              </div>
            </section>

            {/* Duolingo-inspired daily learning path */}
            <section className="home-today surface-card-elevated p-5 sm:p-6 space-y-4" aria-labelledby="daily-path-title">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="eyebrow-label">TODAY’S LEARNING PATH</div>
                  <h2 id="daily-path-title" className="type-h2">One step at a time</h2>
                </div>
                <span className="path-progress-pill">{todaysPlan.filter((task) => task.done).length}/{todaysPlan.length} done</span>
              </div>

              <div className="duo-path" style={{ '--path-progress': `${(todaysPlan.filter((task) => task.done).length / Math.max(1, todaysPlan.length)) * 100}%` }}>
                {todaysPlan.map((item, index) => {
                  const isNext = item.id === (todaysPlan.find((task) => !task.done)?.id || todaysPlan[0]?.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={item.done}
                      aria-label={`${item.done ? 'Mark incomplete' : 'Mark complete'}: ${item.label}`}
                      onClick={() => setTodaysPlan((previous) => previous.map((task) => task.id === item.id ? { ...task, done: !task.done } : task))}
                      className={`duo-path-step ${item.done ? 'is-done' : ''} ${isNext ? 'is-next' : ''}`}
                    >
                      <span className="duo-path-node" aria-hidden="true">{item.done ? '✓' : isNext ? '▶' : index + 1}</span>
                      <span className="duo-path-copy">
                        <span className="duo-path-status">{item.done ? 'COMPLETED' : isNext ? 'YOUR NEXT STEP' : 'UP NEXT'}</span>
                        <span className="duo-path-title">{item.label.replace(/^(Revise|New|Practice):\s*/, '')}</span>
                      </span>
                      <span className="duo-path-action" aria-hidden="true">{item.done ? '✓' : isNext ? 'Start' : '· · ·'}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Quick Stats Strip (Actionable Empty States Instead of Zeros) */}
            <div className="home-stats grid grid-cols-3 gap-3">
              <button
                onClick={() => handleTabChange('learn')}
                className="surface-card p-3.5 text-center hover:border-[#94673C] transition"
              >
                <div className="text-[18px] font-bold text-[#1E302D] dark:text-white">
                  🏆 {polityMasteredCount}
                </div>
                <div className="type-caption mt-0.5">Topics Known</div>
              </button>
              <button
                onClick={() => handleTabChange('practice')}
                className="surface-card p-3.5 text-center hover:border-[#94673C] transition"
              >
                <div className="text-[18px] font-bold text-[#5B795F]">
                  {displayedAccuracy !== null ? `📈 ${displayedAccuracy}%` : '🎯 Start'}
                </div>
                <div className="type-caption mt-0.5">
                  {hasQuizHistory ? 'Accuracy' : diagnosticResult ? 'Baseline score' : '1st Quiz →'}
                </div>
              </button>
              <div className="surface-card p-3.5 text-center">
                <div className="text-[18px] font-bold text-[#94673C]">
                  {streakCount > 0 ? `🔥 ${streakCount}d` : '💪 Day 1'}
                </div>
                <div className="type-caption mt-0.5">
                  {streakCount > 0 ? 'Streak' : isHinglish ? 'Shuru karo' : 'Begin'}
                </div>
              </div>
            </div>

            {/* Motivational Nudge */}
            <div className="home-nudge surface-card p-4 bg-[#F2EEE4] dark:bg-[#183A37] flex items-start gap-3">
              <span className="text-xl shrink-0">💡</span>
              <p className="type-body text-[#1E302D] dark:text-[#F2EEE4] font-medium">
                {isHinglish
                  ? hasQuizHistory
                    ? `"Aapne ${examResults.length} quizzes complete kiye. Roz thoda sa focused practice aapko aage badhata hai."`
                    : '"Har achhi taiyari ek chhote kadam se shuru hoti hai. Aaj ek topic par focus karein."'
                  : hasQuizHistory
                  ? `You’ve completed ${examResults.length} quizzes. Keep your practice steady; each session gives you another chance to grow.`
                  : 'Every strong preparation starts with one focused step. Choose a topic, begin, and build your rhythm.'}
              </p>
            </div>

            {/* Continue Learning Section */}
            <div className="home-continue space-y-2.5">
              <h3 className="type-h3">
                {isHinglish ? 'Aaj ka recommended topic' : 'A thoughtful next lesson'}
              </h3>
              <button
                onClick={() => {
                  const subj = SUBJECTS_DATA[0];
                  const dpsp = subj.chapters.find((c) => c.id === 'directive-principles');
                  handleTabChange('learn');
                  setSelectedSubjectId('polity');
                  if (dpsp) openLesson(dpsp);
                }}
                className="w-full surface-card-elevated p-4 text-left hover:border-[#94673C] transition space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="type-caption">Indian Polity • Part IV</div>
                    <div className="text-[16px] font-semibold text-[#1E302D] dark:text-white mt-0.5">
                      Directive Principles of State Policy
                    </div>
                  </div>
                  <span className="text-xl">📘</span>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-semibold text-[#94673C]">
                  <span>Open this lesson</span><span aria-hidden="true">→</span>
                </div>
              </button>
            </div>

            {/* Daily Reminder Opt-in + Refer a Friend */}
            <div className="home-community grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                onClick={handleEnableReminders}
                className="surface-card p-4 text-left hover:border-[#94673C] transition flex items-center justify-between gap-2"
              >
                <div>
                  <div className="text-[14px] font-semibold text-[#1E302D] dark:text-white">
                    {reminderEnabled ? '🔔 Reminder Active (8 PM)' : '🔔 Daily Study Reminder'}
                  </div>
                  <div className="type-caption mt-0.5">
                    {reminderEnabled ? 'Notification while app is open' : '8 PM while PolicyPath is open'}
                  </div>
                </div>
                <span className="text-[12px] font-bold text-[#94673C]">
                  {reminderEnabled ? '✓' : 'Enable →'}
                </span>
              </button>

              <button
                onClick={handleShareApp}
                className="surface-card p-4 text-left hover:border-[#5B795F] transition flex items-center justify-between gap-2"
              >
                <div>
                  <div className="text-[14px] font-semibold text-[#1E302D] dark:text-white">
                    📤 Refer a friend
                  </div>
                  <div className="type-caption mt-0.5">Study UPSC together — free</div>
                </div>
                <span className="text-[12px] font-bold text-[#5B795F]">Invite →</span>
              </button>
            </div>
            <div className="h-10" />
          </div>
        )}

        {/* ------------------------------------------------------------------- */}
        {/* LEARN SCREEN ("Topics You Know ✅")                                  */}
        {/* ------------------------------------------------------------------- */}
        {activeTab === 'learn' && (
          <div className="max-w-xl mx-auto p-5 space-y-5 animate-fade-in">
            {!selectedSubjectId && (
              <>
                <div>
                  <h1 className="type-h1">Topics You Know ✅</h1>
                  <p className="type-body mt-0.5">
                    {isHinglish
                      ? 'Jo padh liya, woh yahan safe hai'
                      : 'All your mastered UPSC topics in one place'}
                  </p>
                </div>

                <div className="learn-subject-grid space-y-3">
                  {SUBJECTS_DATA.map((subj) => {
                    const masteredNum =
                      subj.id === 'polity' ? Math.min(polityMasteredCount, subj.totalTopics) : 0;
                    const pct =
                      subj.totalTopics && masteredNum > 0
                        ? Math.round((masteredNum / subj.totalTopics) * 100)
                        : 0;

                    return (
                      <button
                        key={subj.id}
                        onClick={() => setSelectedSubjectId(subj.id)}
                        className="w-full surface-card p-4 text-left hover:border-[#94673C] transition space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <span className="text-2xl">{subj.icon}</span>
                            <div>
                              <h3 className="type-h3 font-semibold text-[#1E302D] dark:text-white">
                                {subj.name}
                              </h3>
                              <p className="type-caption">{subj.subtitle}</p>
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-[#94673C]">
                            {subj.totalTopics
                              ? masteredNum > 0
                                ? `${masteredNum}/${subj.totalTopics} topics`
                                : 'Start now'
                              : 'Updated daily'}{' '}
                            →
                          </span>
                        </div>

                        {subj.totalTopics && (
                          <div className="w-full h-2 bg-[#E4DDD0] dark:bg-[#38534F] rounded-full overflow-hidden">
                            {pct > 0 && (
                              <div
                                className="h-full bg-[#5B795F] rounded-full transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="h-12" />
              </>
            )}

            {selectedSubjectId && !selectedLesson && (() => {
              const activeSubject = SUBJECTS_DATA.find((s) => s.id === selectedSubjectId);
              const chapters = getSubjectChapters(activeSubject);
              const chapterProgressPercent = chapters.length
                ? Math.round(chapters.reduce((total, chapter) => total + (chapter.status === 'mastered' ? 1 : chapter.status === 'in_progress' ? Math.max(0, Math.min(100, Number(chapter.progress) || 0)) / 100 : 0), 0) / chapters.length * 100)
                : 0;

              return (
                <>
                  <button
                    onClick={() => setSelectedSubjectId(null)}
                    className="text-[13px] font-semibold text-[#94673C] hover:underline"
                  >
                    ← Back to Topics You Know
                  </button>

                  <div>
                    <h1 className="type-h1">
                      {activeSubject.icon} {activeSubject.name}
                    </h1>
                    <p className="type-body mt-0.5">
                      Tap any chapter to revise your notes or ask a doubt
                    </p>
                  </div>

                  <div className="learn-chapter-path" style={{ '--lesson-progress': `${chapterProgressPercent}%` }}>
                    {chapters.map((ch, index) => {
                      const statusLabel = ch.status === 'mastered'
                        ? 'Completed'
                        : ch.status === 'in_progress'
                          ? `In progress · ${ch.progress}%`
                          : 'Ready to learn';
                      return (
                        <button
                          key={ch.id}
                          onClick={() => openLesson(ch)}
                          className={`learn-path-step ${ch.status === 'mastered' ? 'is-done' : ''} ${ch.status === 'in_progress' ? 'is-current' : ''}`}
                        >
                          <span className="learn-path-node" aria-hidden="true">{ch.status === 'mastered' ? '✓' : ch.status === 'in_progress' ? '▶' : index + 1}</span>
                          <span className="learn-path-copy">
                            <span className="learn-path-kicker">{ch.status === 'mastered' ? 'LESSON COMPLETE' : ch.status === 'in_progress' ? 'CONTINUE THIS LESSON' : `LESSON ${index + 1}`}</span>
                            <span className="learn-path-title">{ch.title}</span>
                            <span className="learn-path-status">{statusLabel}</span>
                          </span>
                          <span className="learn-path-arrow" aria-hidden="true">→</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="h-12" />
                </>
              );
            })()}

            {selectedLesson && (
              <div className="space-y-4 animate-fade-in">
                <button
                  onClick={() => setSelectedLesson(null)}
                  className="text-[13px] font-semibold text-[#94673C] hover:underline"
                >
                  ← Back to Chapters
                </button>

                <div className="surface-card-elevated p-6 space-y-5">
                  <div>
                    <span
                      className={`inline-block text-[12px] font-medium px-2.5 py-0.5 rounded-[12px] mb-2 ${
                        selectedLesson.status === 'mastered'
                          ? 'bg-[#5B795F]/10 text-[#5B795F]'
                          : 'bg-[#94673C]/10 text-[#94673C]'
                      }`}
                    >
                      {selectedLesson.status === 'mastered' ? '✅ Mastered' : '🔵 Active Lesson'}
                    </span>
                    <h1 className="type-h1">{selectedLesson.title}</h1>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="type-h3 font-semibold text-[#1E302D] dark:text-white">
                      📌 Concept Explanation
                    </h3>
                    <p className="type-body">{selectedLesson.concept}</p>
                  </div>

                  <div className="space-y-2">
                    <h3 className="type-h3 font-semibold text-[#1E302D] dark:text-white">
                      🔑 Key Points
                    </h3>
                    <ul className="space-y-2">
                      {selectedLesson.keyPoints.map((pt, idx) => (
                        <li key={idx} className="flex items-start gap-2 type-body">
                          <span className="text-[#94673C] font-bold">•</span>
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {loadingLessonAI && (
                    <div className="bg-[#F2EEE4] dark:bg-[#102724] p-3.5 rounded-[12px] border border-[#E4DDD0] dark:border-[#38534F] type-caption">
                      🤖 Preparing UPSC Prelims & Mains exam notes...
                    </div>
                  )}
                  {aiLessonExtra && (
                    <div className="space-y-1.5">
                      <div className="text-[12px] font-semibold text-[#94673C]">
                        🤖 Mentor Exam Notes
                      </div>
                      <FormattedAIMessage text={aiLessonExtra} />
                    </div>
                  )}

                  <div className="bg-[#183A37] text-white p-4 rounded-[12px] space-y-1">
                    <div className="text-[12px] font-semibold text-[#94673C]">
                      📝 PYQ Connections
                    </div>
                    <p className="text-[14px] text-white/90">{selectedLesson.pyq}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <button
                      onClick={() => {
                        saveTopicToMastered(selectedLesson.title, selectedLesson.concept);
                        setSelectedLesson((prev) => ({ ...prev, status: 'mastered' }));
                      }}
                      className="w-full bg-[#5B795F] hover:bg-[#5B795F] text-white font-semibold py-3 rounded-[12px] text-[14px] transition"
                    >
                      ✅ Mark as Mastered
                    </button>
                    <button
                      onClick={() => {
                        const topic = selectedLesson.title;
                        setIsChatOpen(true);
                        sendChatMessage(`Explain ${topic} for UPSC Prelims and Mains with landmark cases.`);
                      }}
                      className="w-full bg-[#94673C] hover:bg-[#79512E] text-white font-semibold py-3 rounded-[12px] text-[14px] transition"
                    >
                      Ask a doubt about this topic 💬
                    </button>
                  </div>
                </div>
                <div className="h-12" />
              </div>
            )}
          </div>
        )}

        {/* ------------------------------------------------------------------- */}
        {/* PRACTICE SCREEN                                                     */}
        {/* ------------------------------------------------------------------- */}
        {activeTab === 'practice' && (
          <div className="practice-page max-w-xl mx-auto p-5 animate-fade-in">
            {testState === 'idle' && (
              <div className="space-y-5">
                <div>
                  <h1 className="type-h1">
                    {isHinglish ? '✍️ Thoda practice karte hain?' : '✍️ Ready for quick practice?'}
                  </h1>
                  <p className="type-body italic mt-1">
                    {isHinglish
                      ? '"Revision ke bina preparation adhuri hai"'
                      : '"Consistent practice turns concepts into UPSC Prelims marks"'}
                  </p>
                </div>

                <div className="surface-card-elevated p-5 space-y-3">
                  <div>
                    <h2 className="type-h2">🎯 Polity Quick Quiz — 10Q</h2>
                    <p className="type-body mt-1">
                      AI picks from your weak areas automatically so you improve faster
                    </p>
                  </div>
                  <button
                    onClick={handleSmartQuiz}
                    className="w-full bg-[#94673C] hover:bg-[#79512E] text-white font-semibold py-3 rounded-[12px] text-[15px] transition shadow-sm"
                  >
                    Start Practice →
                  </button>
                </div>

                <div className="surface-card p-5 space-y-3">
                  <div>
                    <h2 className="type-h2">📚 Topic-wise Practice</h2>
                    <p className="type-body mt-1">Choose a subject & topic to master</p>
                  </div>
                  <button
                    onClick={() => setTestState('topic_picker')}
                    className="w-full bg-[#183A37] hover:bg-[#224641] text-white font-semibold py-3 rounded-[12px] text-[15px] transition"
                  >
                    Select Topic →
                  </button>
                </div>

                <div className="surface-card p-5 space-y-3">
                  <div>
                    <h2 className="type-h2">📝 Previous Year Questions</h2>
                    <p className="type-body mt-1">Solve actual UPSC Prelims questions</p>
                  </div>
                  <button
                    onClick={handlePyqQuiz}
                    className="w-full bg-[#183A37] hover:bg-[#224641] text-white font-semibold py-3 rounded-[12px] text-[15px] transition"
                  >
                    Start PYQs →
                  </button>
                </div>
                <div className="h-12" />
              </div>
            )}

            {testState === 'topic_picker' && (
              <div className="space-y-4 animate-fade-in">
                <button
                  onClick={() => setTestState('idle')}
                  className="text-[13px] font-semibold text-[#94673C] hover:underline"
                >
                  ← Back to Practice Zone
                </button>
                <h2 className="type-h2">Choose a topic to practice</h2>
                <div className="space-y-2.5">
                  {SUBJECTS_DATA.flatMap((s) =>
                    s.chapters.map((c) => ({ ...c, subjectName: s.name, icon: s.icon }))
                  ).map((item) => (
                    <button
                      key={item.id}
                      onClick={() =>
                        startQuizWithTopics(item.title, `${item.title} Quick Quiz — 10Q`)
                      }
                      className="w-full surface-card p-4 text-left hover:border-[#94673C] transition flex items-center justify-between"
                    >
                      <div>
                        <div className="type-caption">
                          {item.icon} {item.subjectName}
                        </div>
                        <div className="text-[15px] font-semibold text-[#1E302D] dark:text-white mt-0.5">
                          {item.title}
                        </div>
                      </div>
                      <span className="text-[#94673C] font-semibold text-sm">Start Practice →</span>
                    </button>
                  ))}
                </div>
                <div className="h-12" />
              </div>
            )}

            {testState === 'loading' && (
              <div className="surface-card-elevated p-10 text-center space-y-3 mt-12">
                <div className="w-7 h-7 border-2 border-[#94673C] border-t-transparent rounded-full animate-spin mx-auto" />
                <h3 className="type-h3 font-semibold text-[#1E302D] dark:text-white">
                  Preparing {quizTitle}...
                </h3>
                <p className="type-caption">Setting up 10 UPSC-level conceptual MCQs for you</p>
              </div>
            )}

            {testState === 'active' && (
              <div className="animate-fade-in space-y-5">
                <div className="flex justify-between type-caption font-medium">
                  <span>
                    Question {currentQIndex + 1} of {quiz.length}
                  </span>
                  <span className="text-[#5B795F] font-semibold">Score: {score}</span>
                </div>

                <div className="surface-card-elevated p-6 min-h-[130px] flex items-center">
                  <h3 className="type-h3 text-[#1E302D] dark:text-white font-semibold">
                    {quiz[currentQIndex].question}
                  </h3>
                </div>

                <div className="space-y-2.5">
                  {quiz[currentQIndex].options.map((opt, i) => (
                    <button
                      key={i}
                      onClick={() => setSelectedOption(opt)}
                      className={`w-full p-4 text-left rounded-[12px] border text-[15px] transition-all flex justify-between items-center ${
                        selectedOption === opt
                          ? 'bg-[#183A37] border-[#183A37] text-white font-medium shadow-sm'
                          : 'surface-card text-[#52625B] dark:text-[#D6D0C3] hover:border-[#94673C]'
                      }`}
                    >
                      <span>{opt}</span>
                      {selectedOption === opt && <span className="text-[#94673C]">●</span>}
                    </button>
                  ))}
                </div>

                <button
                  disabled={!selectedOption}
                  onClick={() => {
                    const nextScore = score + (selectedOption === quiz[currentQIndex].answer ? 1 : 0);
                    setScore(nextScore);
                    setSelectedOption(null);
                    if (currentQIndex + 1 < quiz.length) {
                      setCurrentQIndex((i) => i + 1);
                    } else {
                      finishTest(nextScore);
                    }
                  }}
                  className={`w-full py-3.5 rounded-[12px] font-semibold text-[15px] transition-all ${
                    selectedOption
                      ? 'bg-[#94673C] hover:bg-[#79512E] text-white shadow-sm'
                      : 'bg-[#E4DDD0] dark:bg-[#38534F] text-[#918D81] cursor-not-allowed'
                  }`}
                >
                  {currentQIndex + 1 === quiz.length ? 'Finish practice' : 'Next question →'}
                </button>
                <div className="h-12" />
              </div>
            )}

            {testState === 'result' && (
              <div className="surface-card-elevated p-8 text-center space-y-5 mt-6">
                <h2 className="type-h2">
                  {score >= 6 ? 'Great effort! 🎉' : 'Good attempt! Keep going 💪'}
                </h2>
                <div className="type-stat">
                  {score}{' '}
                  <span className="text-[18px] text-[#918D81] font-normal">/ {quiz.length}</span>
                </div>
                <div className="inline-block bg-[#5B795F]/10 text-[#5B795F] text-[12px] font-semibold px-3 py-1 rounded-[12px]">
                  {score >= 6
                    ? 'Strong performance! +10 XP earned 📈'
                    : 'Every topper started from zero. +5 XP earned!'}
                </div>
                <p className="type-body">
                  {score < 6
                    ? 'A quick revision will boost your accuracy!'
                    : 'Check Progress for your detailed AI SWOT breakdown.'}
                </p>
                {score < 6 && (
                  <button
                    onClick={handleSmartQuiz}
                    className="w-full bg-[#94673C] hover:bg-[#79512E] text-white font-semibold py-3 rounded-[12px] text-[15px] transition"
                  >
                    Score low? Let's practice →
                  </button>
                )}
                <button
                  onClick={() => setTestState('idle')}
                  className="w-full bg-[#183A37] hover:bg-[#224641] text-white font-semibold py-3 rounded-[12px] text-[15px] transition"
                >
                  Back to Practice Zone
                </button>
              </div>
            )}
          </div>
        )}

        {/* ------------------------------------------------------------------- */}
        {/* PROGRESS SCREEN (FIXED BADGE LOGIC + CLEAN QUIZ CARDS + FAB CLEAR)  */}
        {/* ------------------------------------------------------------------- */}
        {activeTab === 'progress' && (
          <div className="progress-page max-w-xl mx-auto p-5 space-y-5 animate-fade-in">
            <h1 className="type-h1 progress-title">📊 Your Progress</h1>

            {!hasQuizHistory ? (
              <div className="progress-empty surface-card-elevated p-7 text-center space-y-4">
                <div className="text-4xl">🚀</div>
                <h2 className="type-h2">
                  {isHinglish ? 'Aaj se shuru karte hain! 💪' : "Let's start your progress chart! 💪"}
                </h2>
                <p className="type-body">
                  "Every UPSC topper started from zero. Take your first 10-question Polity quiz to unlock your accuracy and growth insights!"
                </p>
                <div className="inline-block bg-[#5B795F]/10 text-[#5B795F] text-[12px] font-semibold px-3 py-1 rounded-[12px]">
                  ✅ {polityMasteredCount} topics already in Topics You Know
                </div>
                <button
                  onClick={handleSmartQuiz}
                  className="w-full bg-[#94673C] hover:bg-[#79512E] text-white font-semibold py-3.5 rounded-[12px] text-[15px] transition shadow-sm"
                >
                  Start Practice →
                </button>
              </div>
            ) : (
              <>
                {isLowAccuracy && (
                  <div className="progress-nudge surface-card-elevated p-4 border-l-4 border-l-[#94673C] space-y-2.5">
                    <p className="type-body text-[#1E302D] dark:text-white font-medium">
                      "Har topper ne zero se shuru kiya tha. Keep going."
                    </p>
                    <button
                      onClick={handleSmartQuiz}
                      className="text-[13px] font-semibold text-[#94673C] hover:underline"
                    >
                      Score low? Let's practice →
                    </button>
                  </div>
                )}

                <div className="progress-summary surface-card-elevated p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="type-h3 font-semibold text-[#1E302D] dark:text-white">Practice summary</h3>
                    <span className="text-[12px] font-bold text-[#45664A] bg-[#5B795F]/10 px-2.5 py-0.5 rounded-[12px]">
                      {examResults.length} {examResults.length === 1 ? 'quiz' : 'quizzes'} saved
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-[#E4DDD0] dark:bg-[#38534F] rounded-full overflow-hidden">
                    {avgScore > 0 && (
                      <div
                        className="h-full bg-[#5B795F] rounded-full transition-all"
                        style={{ width: `${avgScore}%` }}
                      />
                    )}
                  </div>
                  <p className="type-caption text-[#45664A] font-medium">Average accuracy across your saved quiz attempts.</p>
                </div>

                <div className="progress-stats grid grid-cols-2 gap-4">
                  <div className="surface-card p-5 text-center space-y-1">
                    <div className="type-stat">📈 {avgScore}%</div>
                    <div className="type-caption">Accuracy</div>
                  </div>
                  <div className="surface-card p-5 text-center">
                    <div className="type-stat text-[#183A37] dark:text-white">
                      ✅ {polityMasteredCount}
                    </div>
                    <div className="type-caption mt-1">Topics Known</div>
                  </div>
                </div>

                <div className="progress-strong surface-card p-5 space-y-3">
                  <h3 className="type-h3 font-semibold text-[#1E302D] dark:text-white">Areas you’re building on</h3>
                  {strongestSubjects.length ? (
                    <div className="space-y-2">
                      {strongestSubjects.map((subject) => (
                        <div key={subject.name} className="flex items-center justify-between gap-3 rounded-[10px] bg-[#5B795F]/10 px-3 py-2.5">
                          <span className="text-[13px] font-medium text-[#43544E] dark:text-[#D6D0C3]">{subject.name}</span>
                          <span className="text-[12px] font-bold text-[#45664A] dark:text-[#A1C39C]">{subject.score}%</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="type-caption">Your strongest subjects will appear here as you complete diagnostics and practice check-ins.</p>
                  )}
                </div>

                <div className="progress-focus surface-card p-5 space-y-3">
                  <h3 className="type-h3 font-semibold text-[#1E302D] dark:text-white">A useful next focus</h3>
                  {growthSubjects.length ? (
                    <div className="space-y-2">
                      {growthSubjects.map((subject) => (
                        <div key={subject.name} className="flex items-center justify-between gap-3 rounded-[10px] bg-[#94673C]/10 px-3 py-2.5">
                          <span className="text-[13px] font-medium text-[#43544E] dark:text-[#D6D0C3]">{subject.name}</span>
                          <span className="text-[12px] font-bold text-[#94673C]">{subject.score}%</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="type-caption">Take a diagnostic to get a subject-by-subject focus suggestion.</p>
                  )}
                  <button
                    onClick={() => growthSubjects.length
                      ? startQuizWithTopics(growthSubjects.map((subject) => subject.name).join(', '), `Practice · ${growthSubjects[0].name}`)
                      : handleSmartQuiz()}
                    className="w-full bg-[#94673C] hover:bg-[#79512E] text-white font-semibold py-3 rounded-[12px] text-[14px] transition"
                  >
                    Practice a focus area →
                  </button>
                </div>

                {/* Recent Quizzes (Strict Badge Conditional + Clean Card Layout) */}
                <div className="progress-history space-y-3">
                  <h3 className="type-h3 font-semibold text-[#1E302D] dark:text-white">
                    Recent Quizzes
                  </h3>
                  {examResults.slice(0, 5).map((res, i) => {
                    const pct = Math.round((res.score / res.total_questions) * 100);
                    const prevRes = examResults[i + 1];

                    // Fixed conditional logic: never show "Improvement detected!" on 0/10
                    let badgeText = null;
                    let badgeStyle = '';
                    if (prevRes) {
                      if (res.score > prevRes.score && res.score > 0) {
                        badgeText = 'Improvement detected! 📈';
                        badgeStyle = 'bg-[#5B795F]/10 text-[#5B795F]';
                      } else if (res.score < prevRes.score || res.score === 0) {
                        badgeText = 'Needs Revision ⚠️';
                        badgeStyle = 'bg-[#94673C]/10 text-[#94673C]';
                      }
                    } else {
                      if (res.score >= 6) {
                        badgeText = 'Great Start! 📈';
                        badgeStyle = 'bg-[#5B795F]/10 text-[#5B795F]';
                      } else if (res.score < 5) {
                        badgeText = 'Needs Revision ⚠️';
                        badgeStyle = 'bg-[#94673C]/10 text-[#94673C]';
                      }
                    }

                    return (
                      <div key={i} className="surface-card p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-[15px] font-semibold text-[#1E302D] dark:text-white">
                            {cleanCopy(res.topics_covered) || 'Polity Quick Quiz — 10Q'} •{' '}
                            <span className="type-caption font-normal">
                              {new Date(res.created_at).toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                              })}
                            </span>
                          </div>
                          {badgeText && (
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-[12px] shrink-0 ${badgeStyle}`}
                            >
                              {badgeText}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-[13px] font-bold text-[#1E302D] dark:text-white">
                            {res.score}/{res.total_questions}
                          </span>
                          <div className="flex-1 h-2 bg-[#E4DDD0] dark:bg-[#38534F] rounded-full overflow-hidden">
                            {pct > 0 && (
                              <div
                                className={`h-full rounded-full ${
                                  pct >= 50 ? 'bg-[#5B795F]' : 'bg-[#94673C]'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            )}
                          </div>
                          <span className="type-caption font-semibold">{pct}%</span>
                        </div>

                        <div>
                          <button
                            onClick={() => setViewingSwot(res)}
                            className="text-[13px] font-semibold text-[#94673C] hover:underline"
                          >
                            View Analysis →
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="h-12" />
              </>
            )}

              {viewingSwot && (
              <div className="fixed inset-0 z-[70] bg-[#1E302D]/60 flex items-center justify-center p-4 animate-fade-in">
                <div className="surface-card-elevated w-full max-w-sm p-7 relative max-h-[80vh] overflow-y-auto">
                  <button
                    onClick={() => setViewingSwot(null)}
                    className="absolute top-4 right-4 text-[#918D81] hover:text-[#1E302D] dark:hover:text-white font-bold"
                  >
                    ✕
                  </button>
                  <h2 className="type-h2 mb-1">Mentor Feedback & SWOT</h2>
                  <div className="type-caption text-[#94673C] font-medium mb-4">
                    Score: {viewingSwot.score}/{viewingSwot.total_questions}
                  </div>
                  <div className="bg-[#F2EEE4] dark:bg-[#102724] p-4 rounded-[12px] border border-[#E4DDD0] dark:border-[#38534F]">
                    <FormattedAIMessage
                      text={
                        viewingSwot.swot_analysis ||
                        'Keep practicing — detailed analysis unlocks on your next quiz!'
                      }
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: LEADERBOARD */}
        {activeTab === 'leaderboard' && (
          <div className="p-5 max-w-xl mx-auto space-y-5 animate-fade-in">
            <div>
              <h1 className="type-h1">🏆 Hall of Fame</h1>
              <p className="type-body mt-0.5">Top UPSC learners growing together</p>
            </div>
            <div className="surface-card overflow-hidden">
              {leaderboard.length === 0 ? (
                <div className="p-6 text-center type-body">
                  Complete a topic or quiz to appear on the Hall of Fame! 💪
                </div>
              ) : (
                leaderboard.map((user, index) => (
                  <div
                    key={index}
                    className={`flex items-center justify-between p-4 border-b border-[#E4DDD0] dark:border-[#38534F] last:border-0 ${
                      index === 0 ? 'bg-[#94673C]/5' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <div
                        className={`w-8 h-8 rounded-[12px] flex items-center justify-center font-bold text-[12px] ${
                          index === 0
                            ? 'bg-[#94673C] text-white'
                            : index === 1
                            ? 'bg-[#183A37] text-white'
                            : 'bg-[#F2EEE4] dark:bg-[#102724] text-[#737C72] border border-[#E4DDD0] dark:border-[#38534F]'
                        }`}
                      >
                        {index + 1}
                      </div>
                      <div>
                        <div className="font-semibold text-[15px] text-[#1E302D] dark:text-white">
                          {user.full_name || user.username || 'Aspirant'}
                        </div>
                        <div className="type-caption flex gap-2.5 mt-0.5">
                          <span>🔥 {user.streak || 1}d streak</span>
                          <span>✅ {user.topics_mastered || 0} topics known</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-[15px] font-bold text-[#5B795F]">{user.xp || 0} XP</div>
                  </div>
                ))
              )}
            </div>
            <div className="h-12" />
          </div>
        )}

        {/* TAB 6: STUDENT ID PROFILE */}
        {activeTab === 'profile' && (
          <div className="p-5 max-w-xl mx-auto animate-fade-in">
            <h1 className="type-h1 mb-5">📋 My Student ID</h1>
            <div className="surface-card-elevated p-6 mb-6">
              <div className="flex items-center gap-4 mb-6">
                <div className="w-14 h-14 bg-[#183A37] text-white rounded-[12px] flex items-center justify-center text-2xl font-bold">
                  {firstName.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h2 className="type-h2">{displayName}</h2>
                  <span className="inline-block mt-1 text-[12px] font-medium bg-[#5B795F]/10 text-[#5B795F] px-2.5 py-0.5 rounded-[12px]">
                    {isEmptyProgress
                      ? isHinglish
                        ? 'Aaj se shuru karte hain! 💪'
                        : "Let's start today! 💪"
                      : `Level ${currentLevel}: ${levelTitle} • ${totalXP} XP`}
                  </span>
                </div>
              </div>
              <div className="space-y-3 type-body">
                <div className="flex justify-between border-b border-[#E4DDD0] dark:border-[#38534F] pb-2.5">
                  <span className="text-[#737C72] dark:text-[#918D81]">Education</span>
                  <span className="font-medium text-[#1E302D] dark:text-white">
                    {userProfile?.education_level || 'Not set'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#E4DDD0] dark:border-[#38534F] pb-2.5">
                  <span className="text-[#737C72] dark:text-[#918D81]">Institution</span>
                  <span className="font-medium text-[#1E302D] dark:text-white">
                    {userProfile?.institution || 'Not set'}
                  </span>
                </div>
                <div className="flex justify-between pb-1">
                  <span className="text-[#737C72] dark:text-[#918D81]">City</span>
                  <span className="font-medium text-[#1E302D] dark:text-white">
                    {userProfile?.city || 'Not set'}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setEditingProfile(true)}
                className="mt-6 w-full bg-[#183A37] hover:bg-[#224641] text-white py-3 rounded-[12px] text-[15px] font-semibold transition"
              >
                Edit profile
              </button>
            </div>

            {editingProfile && (
              <div className="fixed inset-0 z-[60] bg-[#1E302D]/60 flex items-center justify-center p-4">
                <div className="surface-card-elevated w-full max-w-md p-6">
                  <h2 className="type-h2 mb-4">
                    {isNewUser ? 'Set up your Student ID' : 'Edit your details'}
                  </h2>
                  <div className="space-y-3">
                    <input
                      placeholder="Full name (required)"
                      value={formData.full_name}
                      onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                      className="w-full bg-[#F2EEE4] dark:bg-[#102724] border border-[#E4DDD0] dark:border-[#38534F] rounded-[12px] p-3 text-[15px] text-[#1E302D] dark:text-white focus:outline-none focus:border-[#94673C]"
                    />
                    <input
                      placeholder="Class / Degree"
                      value={formData.education_level}
                      onChange={(e) => setFormData({ ...formData, education_level: e.target.value })}
                      className="w-full bg-[#F2EEE4] dark:bg-[#102724] border border-[#E4DDD0] dark:border-[#38534F] rounded-[12px] p-3 text-[15px] text-[#1E302D] dark:text-white focus:outline-none focus:border-[#94673C]"
                    />
                    <input
                      placeholder="Institution"
                      value={formData.institution}
                      onChange={(e) => setFormData({ ...formData, institution: e.target.value })}
                      className="w-full bg-[#F2EEE4] dark:bg-[#102724] border border-[#E4DDD0] dark:border-[#38534F] rounded-[12px] p-3 text-[15px] text-[#1E302D] dark:text-white focus:outline-none focus:border-[#94673C]"
                    />
                    <input
                      placeholder="City"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      className="w-full bg-[#F2EEE4] dark:bg-[#102724] border border-[#E4DDD0] dark:border-[#38534F] rounded-[12px] p-3 text-[15px] text-[#1E302D] dark:text-white focus:outline-none focus:border-[#94673C]"
                    />
                  </div>
                  <div className="flex gap-3 mt-5">
                    {!isNewUser && (
                      <button
                        onClick={() => setEditingProfile(false)}
                        className="flex-1 py-3 rounded-[12px] text-[15px] font-medium text-[#737C72] hover:bg-[#F2EEE4] dark:hover:bg-[#224641]"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      onClick={saveProfile}
                      className="flex-1 bg-[#94673C] hover:bg-[#79512E] text-white py-3 rounded-[12px] text-[15px] font-semibold shadow-sm"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </div>
            )}
            <div className="h-12" />
          </div>
        )}
      </main>

      <AnimatePresence>
        {diagnosticOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-[#1E302D]/65 p-3 sm:p-5"
            ref={diagnosticDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="diagnostic-title"
          >
            <motion.section
              initial={{ y: 16, scale: 0.98 }}
              animate={{ y: 0, scale: 1 }}
              exit={{ y: 12, scale: 0.98 }}
              className="surface-card-elevated w-full max-w-lg max-h-[92dvh] overflow-y-auto p-5 sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#94673C]">Your starting point</div>
                  <h2 id="diagnostic-title" className="type-h2 mt-1">{diagnosticFinished ? 'Diagnostic complete' : 'UPSC baseline diagnostic'}</h2>
                </div>
                <button onClick={saveDiagnosticAndClose} className="rounded-[9px] px-2 py-1 text-[#737C72] hover:bg-[#F2EEE4] dark:hover:bg-[#224641]" aria-label="Save progress and close diagnostic">✕</button>
              </div>

              {diagnosticFinished ? (
                <div className="mt-5 space-y-4">
                  <div className="rounded-[12px] bg-[#94673C]/10 p-4 text-center">
                    <div className="text-[30px] font-bold text-[#94673C]">{diagnosticResult?.correct}/{diagnosticResult?.total}</div>
                    <div className="text-[13px] text-[#43544E] dark:text-[#D6D0C3]">Your baseline score</div>
                  </div>
                  <div className="space-y-2">
                    {Object.entries(diagnosticResult?.scores || {}).map(([subjectName, percent]) => {
                      const bankId = findDiagnosticBankId(subjectName);
                      const icon = selectedExamSubjects.find((subject) => subject.name === subjectName)?.icon ||
                        DIAGNOSTIC_BANK_META.find((subject) => subject.id === bankId)?.icon || '📘';
                      return (
                        <div key={subjectName} className="flex items-center justify-between rounded-[10px] bg-[#F2EEE4] dark:bg-[#102724] p-3">
                          <span className="text-[13px] font-semibold text-[#1E302D] dark:text-white">{icon} {subjectName}</span>
                          <span className="text-[12px] font-bold text-[#94673C]">{Math.round(Number(percent))}%</span>
                        </div>
                      );
                    })}
                  </div>
                  {diagnosticSubmitting && <p role="status" className="text-[12px] text-[#737C72]">Submitting scores to the study service and building your first roadmap…</p>}
                  {activeDiagnosticCatalogSource === 'offline' && <p role="status" className="text-[12px] text-[#737C72]">Offline diagnostic · your answers are saved on this device. Reconnect the live catalog to sync them.</p>}
                  {studyApiError && <p role="alert" className="text-[12px] text-[#B91C1C]">{studyApiError}</p>}
                  <p className="text-[11px] leading-relaxed text-[#737C72] dark:text-[#918D81]">This diagnostic is a baseline, not a pass/fail label or selection prediction. MCQs use +2 for correct, −⅔ for incorrect, and 0 for skipped; subjects without a question bank are clearly marked as self-ratings.</p>
                  <button onClick={saveDiagnosticAndClose} className="w-full rounded-[11px] bg-[#94673C] py-3 text-[14px] font-semibold text-white hover:bg-[#79512E]">{roadmapResponse ? 'See my roadmap →' : 'Close and keep your result'}</button>
                </div>
              ) : diagnosticQuestions.length === 0 ? (
                <div className="mt-5 space-y-4">
                  <p className="type-body">Choose at least one subject in your plan before starting the diagnostic.</p>
                  <button onClick={saveDiagnosticAndClose} className="w-full rounded-[11px] bg-[#183A37] py-3 text-[14px] font-semibold text-white">Close and edit plan</button>
                </div>
              ) : (
                <>
                  <div className="mt-4 flex items-center justify-between text-[11px] text-[#737C72] dark:text-[#918D81]">
                    <span>Question {diagnosticIndex + 1} of {diagnosticQuestions.length}</span>
                    <span>{Math.round(((diagnosticIndex + 1) / diagnosticQuestions.length) * 100)}% complete</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#E4DDD0] dark:bg-[#38534F]">
                    <div className="h-full rounded-full bg-[#94673C] transition-all" style={{ width: `${((diagnosticIndex + 1) / diagnosticQuestions.length) * 100}%` }} />
                  </div>
                  <div className="mt-5 rounded-[12px] border border-[#E4DDD0] dark:border-[#38534F] p-4">
                    <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#94673C]">{diagnosticQuestions[diagnosticIndex]?.catalogSubject}</div>
                    <h3 className="mt-2 text-[16px] font-semibold leading-relaxed text-[#1E302D] dark:text-white">{diagnosticQuestions[diagnosticIndex]?.prompt}</h3>
                    {diagnosticQuestions[diagnosticIndex]?.kind === 'self' ? (
                      <label className="mt-5 block text-[13px] font-semibold text-[#43544E] dark:text-[#D6D0C3]">
                        {diagnosticAnswers[diagnosticIndex] === null || diagnosticAnswers[diagnosticIndex] === undefined
                          ? 'Choose your confidence level'
                          : `Confidence: ${diagnosticAnswers[diagnosticIndex]}%`}
                        <input
                          type="range"
                          min="0"
                          max="100"
                          step="5"
                          value={diagnosticAnswers[diagnosticIndex] ?? 50}
                          onChange={(event) => setDiagnosticAnswers((previous) => previous.map((answer, index) => index === diagnosticIndex ? Number(event.target.value) : answer))}
                          className="mt-3 w-full accent-[#94673C]"
                        />
                        <span className="mt-1 flex justify-between text-[10px] font-normal text-[#918D81]"><span>New to this</span><span>Very confident</span></span>
                      </label>
                    ) : (
                      <div className="mt-4 space-y-2" role="radiogroup" aria-label="Answer choices">
                        {diagnosticQuestions[diagnosticIndex]?.options.map((option, optionIndex) => {
                          const selected = diagnosticAnswers[diagnosticIndex] === optionIndex;
                          return (
                            <button
                              key={option}
                              role="radio"
                              aria-checked={selected}
                              onClick={() => setDiagnosticAnswers((previous) => previous.map((answer, index) => index === diagnosticIndex ? optionIndex : answer))}
                              className={`w-full rounded-[10px] border p-3 text-left text-[13px] transition ${selected ? 'border-[#94673C] bg-[#94673C]/10 text-[#1E302D] dark:text-white' : 'border-[#E4DDD0] dark:border-[#38534F] text-[#43544E] dark:text-[#D6D0C3] hover:border-[#94673C]/50'}`}
                            >
                              <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-bold">{String.fromCharCode(65 + optionIndex)}</span>{option}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <button
                      onClick={() => setDiagnosticIndex((index) => Math.max(0, index - 1))}
                      disabled={diagnosticIndex === 0}
                      className="rounded-[10px] border border-[#E4DDD0] dark:border-[#38534F] px-3 py-2.5 text-[12px] font-semibold text-[#43544E] dark:text-[#D6D0C3] disabled:opacity-40"
                    >Back</button>
                    {diagnosticQuestions[diagnosticIndex]?.kind === 'mcq' && (
                      <button
                        onClick={() => {
                          const nextAnswers = diagnosticAnswers.map((answer, index) => index === diagnosticIndex ? -1 : answer);
                          setDiagnosticAnswers(nextAnswers);
                          if (diagnosticIndex === diagnosticQuestions.length - 1) completeDiagnostic(nextAnswers);
                          else setDiagnosticIndex((index) => index + 1);
                        }}
                        className="rounded-[10px] border border-[#E4DDD0] dark:border-[#38534F] px-3 py-2.5 text-[12px] font-semibold text-[#737C72] dark:text-[#D6D0C3]"
                      >Skip · 0 marks</button>
                    )}
                    <button
                      onClick={() => diagnosticIndex === diagnosticQuestions.length - 1 ? completeDiagnostic() : setDiagnosticIndex((index) => index + 1)}
                      disabled={diagnosticAnswers[diagnosticIndex] === null || diagnosticAnswers[diagnosticIndex] === undefined}
                      className="rounded-[10px] bg-[#94673C] px-3 py-2.5 text-[12px] font-semibold text-white hover:bg-[#79512E] disabled:opacity-40"
                    >{diagnosticIndex === diagnosticQuestions.length - 1 ? 'Finish diagnostic' : 'Next →'}</button>
                  </div>
                  <p className="mt-3 text-[10px] text-[#918D81]">Your answer choices remain on this device during the test. Answers are not revealed before submission.</p>
                </>
              )}
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ===================================================================== */}
      {/* FLOATING "Ask Doubt 💬" FAB BUTTON (BOTTOM RIGHT)                     */}
      {/* ===================================================================== */}
      {!isChatOpen && (
        <button
          onClick={() => {
            setIsChatOpen(true);
            setTimeout(() => chatInputRef.current?.focus(), 120);
          }}
          className="fixed bottom-20 right-4 z-40 bg-[#94673C] hover:bg-[#79512E] active:scale-95 text-white font-semibold text-[14px] px-4 py-3 rounded-full shadow-lg flex items-center gap-2 transition-all"
        >
          <span>Ask Doubt 💬</span>
        </button>
      )}

      {/* ===================================================================== */}
      {/* AI CHAT MODAL (SOLID STICKY HEADER + TOP/BOTTOM PADDING CLEARANCE)    */}
      {/* ===================================================================== */}
      <AnimatePresence>
        {isChatOpen && (
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            className="fixed inset-0 z-50 bg-[#FBF8F1] dark:bg-[#102724] flex flex-col overflow-hidden"
          >
            {/* Solid Top Bar (Zero Clipping) */}
            <div className="shrink-0 z-50 px-4 sm:px-5 py-3.5 bg-[#FBF8F1] dark:bg-[#183A37] border-b border-[#E4DDD0] dark:border-[#38534F] flex items-center justify-between gap-2 shadow-sm">
              <div>
                <h2 className="type-h2 flex items-center gap-2">
                  <span>🤖</span>
                  <span>PolicyPath Mentor</span>
                </h2>
                <p className="type-caption">"Your free AI mentor for UPSC"</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={toggleLanguage}
                  className="px-2.5 py-1.5 rounded-[12px] border border-[#E4DDD0] dark:border-[#38534F] bg-[#F2EEE4] dark:bg-[#102724] text-[12px] font-semibold text-[#94673C] hover:border-[#94673C] transition"
                >
                  🌐 {language}
                </button>
                <button
                  onClick={() => setIsChatOpen(false)}
                  className="px-3 py-1.5 rounded-[12px] border border-[#E4DDD0] dark:border-[#38534F] bg-[#F2EEE4] dark:bg-[#102724] text-[12px] font-semibold text-[#1E302D] dark:text-white hover:border-[#94673C] transition"
                >
                  Close ✕
                </button>
              </div>
            </div>

            {/* Scrollable Chat Feed with Proper Top & Bottom Clearance */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pt-5 pb-24 space-y-4 max-w-2xl w-full mx-auto">
              {/* AI Welcome Card */}
              <div className="surface-card-elevated p-5 space-y-3">
                <div className="text-[12px] font-bold text-[#94673C]">AI Mentor</div>
                <p className="type-body text-[#1E302D] dark:text-white font-medium">
                  {aiWelcomeMessage}
                </p>
                <div className="pt-1">
                  <div className="type-caption mb-2">Quick options:</div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      'Fundamental Rights',
                      'Continue Polity',
                      'Explain a concept',
                      'Solve a PYQ',
                    ].map((chip) => (
                      <button
                        key={chip}
                        onClick={() => sendChatMessage(chip)}
                        className="px-3 py-1.5 rounded-[12px] bg-[#F2EEE4] dark:bg-[#102724] border border-[#E4DDD0] dark:border-[#38534F] hover:border-[#94673C] text-[13px] font-medium text-[#1E302D] dark:text-white transition"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Conversation History */}
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'} animate-fade-in`}
                >
                  {m.role === 'user' ? (
                    <div className="max-w-[82%] bg-[#183A37] text-white p-4 rounded-[12px] shadow-sm">
                      <div className="text-[11px] font-semibold text-white/60 mb-1">You</div>
                      <div className="text-[15px] leading-[1.6] whitespace-pre-wrap">{m.text}</div>
                    </div>
                  ) : (
                    <div className="max-w-[94%] surface-card-elevated p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-bold text-[#94673C]">AI Mentor</span>
                        {m.saved && (
                          <span className="text-[11px] font-semibold text-[#5B795F]">
                            ✓ Saved to Topics You Know ✅
                          </span>
                        )}
                      </div>

                      <FormattedAIMessage text={m.text} />

                      {/* Action Buttons After Each AI Response */}
                      <div className="pt-3 border-t border-[#E4DDD0] dark:border-[#38534F] flex flex-wrap gap-2">
                        <button
                          onClick={() =>
                            saveTopicToMastered(
                              m.topicHint || 'Constitutional Concept',
                              m.text
                            )
                          }
                          className="px-3 py-1.5 rounded-[12px] bg-[#5B795F]/10 hover:bg-[#5B795F]/20 text-[#5B795F] text-[12px] font-semibold transition"
                        >
                          Save to Notes 📌
                        </button>
                        <button
                          onClick={() =>
                            startQuizWithTopics(
                              m.topicHint || m.text.slice(0, 80),
                              'Polity Quick Quiz — 10Q'
                            )
                          }
                          className="px-3 py-1.5 rounded-[12px] bg-[#94673C]/10 hover:bg-[#94673C]/20 text-[#94673C] text-[12px] font-semibold transition"
                        >
                          Quiz me on this ✍️
                        </button>
                        <button
                          onClick={() =>
                            sendChatMessage(
                              'Explain this more simply in easy language with a practical Indian example.'
                            )
                          }
                          className="px-3 py-1.5 rounded-[12px] bg-[#F2EEE4] dark:bg-[#102724] border border-[#E4DDD0] dark:border-[#38534F] hover:border-[#183A37] text-[#43544E] dark:text-[#D6D0C3] text-[12px] font-medium transition"
                        >
                          Explain more simply 🔄
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {/* Typing Indicator */}
              {loading && (
                <div className="flex justify-start">
                  <div className="surface-card px-4 py-3 flex items-center gap-2.5 text-[13px] font-medium text-[#737C72] dark:text-[#918D81]">
                    <span className="w-2 h-2 rounded-full bg-[#94673C] animate-bounce" />
                    <span>
                      {isHinglish
                        ? 'PolicyPath soch raha hai... 🤔'
                        : 'PolicyPath Mentor is drafting your note... 🤔'}
                    </span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} className="h-16" />
            </div>

            {/* Bottom Input Bar with Voice (🎤) & Send (➤) */}
            <div className="shrink-0 p-3.5 bg-[#FBF8F1] dark:bg-[#183A37] border-t border-[#E4DDD0] dark:border-[#38534F]">
              <div className="max-w-2xl mx-auto flex items-center gap-2">
                <input
                  ref={chatInputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && sendChatMessage()}
                  placeholder={isListening ? 'Listening... speak now' : 'Type or speak your doubt...'}
                  disabled={loading}
                  className="flex-1 bg-[#F2EEE4] dark:bg-[#102724] border border-[#E4DDD0] dark:border-[#38534F] rounded-[12px] px-4 py-3 text-[15px] text-[#1E302D] dark:text-white focus:outline-none focus:border-[#94673C] placeholder-[#918D81]"
                />
                <button
                  type="button"
                  onClick={handleVoiceInput}
                  aria-label="Voice input"
                  className={`w-11 h-11 rounded-[12px] border flex items-center justify-center text-lg transition ${
                    isListening
                      ? 'bg-[#EF4444] border-[#EF4444] text-white animate-pulse'
                      : 'bg-[#F2EEE4] dark:bg-[#102724] border-[#E4DDD0] dark:border-[#38534F] text-[#1E302D] dark:text-white hover:border-[#94673C]'
                  }`}
                >
                  🎤
                </button>
                <button
                  type="button"
                  onClick={() => sendChatMessage()}
                  disabled={loading || !query.trim()}
                  aria-label="Send message"
                  className={`w-11 h-11 rounded-[12px] flex items-center justify-center font-bold text-base transition ${
                    loading || !query.trim()
                      ? 'bg-[#E4DDD0] dark:bg-[#38534F] text-[#918D81]'
                      : 'bg-[#94673C] hover:bg-[#79512E] text-white'
                  }`}
                >
                  ➤
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HELP & FEEDBACK MODAL */}
      {showHelpModal && (
        <div className="fixed inset-0 z-[70] bg-[#1E302D]/60 flex items-center justify-center p-4 animate-fade-in">
          <div className="surface-card-elevated w-full max-w-sm p-6 relative space-y-3">
            <button
              onClick={() => setShowHelpModal(false)}
              className="absolute top-4 right-4 text-[#918D81] hover:text-[#1E302D] dark:hover:text-white font-bold"
            >
              ✕
            </button>
            <h2 className="type-h2">❓ Help & Feedback</h2>
            <p className="type-body">
              {isHinglish
                ? 'Koi bhi doubt ho ya feedback dena ho, tap "Ask Doubt 💬" anytime — main hamesha yahin hoon!'
                : 'Have a UPSC question or product feedback? Tap "Ask Doubt 💬" anytime — your mentor is always here!'}
            </p>
            <button
              onClick={() => setShowHelpModal(false)}
              className="w-full bg-[#183A37] text-white font-semibold py-2.5 rounded-[12px] text-[14px]"
            >
              Got it 👍
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* BOTTOM NAVIGATION (Home | Learn | Practice | Progress)                */}
      {/* ===================================================================== */}
      <nav aria-label="Primary navigation" className="mobile-nav fixed bottom-0 left-0 right-0 z-40 bg-[#FBF8F1] dark:bg-[#183A37] border-t border-[#E4DDD0] dark:border-[#38534F] px-2 py-2">
        <div className="max-w-lg mx-auto grid grid-cols-4 gap-1">
          {navTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                className={`flex flex-col items-center justify-center py-1.5 px-2 rounded-[12px] transition-colors ${
                  isActive
                    ? 'text-[#94673C]'
                    : 'text-[#737C72] dark:text-[#918D81] hover:text-[#1E302D] dark:hover:text-white'
                }`}
              >
                {isActive ? tab.filledIcon : tab.outlineIcon}
                <span
                  className={`text-[12px] mt-1 leading-none ${
                    isActive ? 'font-bold text-[#94673C]' : 'font-normal'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
