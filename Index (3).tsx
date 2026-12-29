import { useState, useEffect } from 'react';
import { SplashScreen } from '@/components/SplashScreen';
import { NameOnboarding } from '@/components/NameOnboarding';
import { Onboarding } from '@/components/Onboarding';
import { LandingPage } from '@/components/LandingPage';
import { ThoughtCapture } from '@/components/ThoughtCapture';
import { DistortionResult } from '@/components/DistortionResult';
import { ReframeCarousel } from '@/components/ReframeCarousel';
import { SomaticAnchor } from '@/components/SomaticAnchor';
import { Completion } from '@/components/Completion';
import { PatternLibrary } from '@/components/PatternLibrary';
import { PatternDetail } from '@/components/PatternDetail';
import { DistortionQuiz } from '@/components/DistortionQuiz';
import { DailyExercise } from '@/components/DailyExercise';
import { classifyThought, getReframes, type Distortion, type DistortionType } from '@/lib/distortions';
import { createClient } from '@supabase/supabase-js';

const db = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);

function Login() {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return <form className="mx-auto max-w-sm p-6 space-y-5" onSubmit={async event => {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email')).trim();
    setBusy(true);
    setError(false);
    try {
      const { error } = await db.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
      if (error) throw error;
      setSent(true);
    } catch { setError(true); }
    finally { setBusy(false); }
  }}>
    <h1 className="text-3xl">Welcome to Align</h1>
    <p>Enter your email to sign in or create your own notebook.</p>
    <input aria-label="Email" className="w-full rounded border p-3" name="email" type="email" autoComplete="email" placeholder="Email address" required onChange={() => setSent(false)} />
    <button className="rounded-full bg-primary text-primary-foreground px-5 py-3" disabled={busy}>{busy ? 'Sending…' : 'Email me a sign-in link'}</button>
    {sent && <p role="status">Check your inbox and open the link to continue.</p>}
    {error && <p role="alert">Couldn’t send the link. Please try again later.</p>}
  </form>;
}

function Index() {
  const [uid, setUid] = useState<string | null>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((_, session) => {
      setUid(session?.user.id ?? null);
      setFailed(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (uid === undefined) return <p>Opening Align…</p>;
  if (!uid) return <Login />;
  return <>
    <header className="flex justify-end p-3">
      {failed && <span role="alert">Sign out failed. Try again.</span>}
      <button onClick={async () => {
        try {
          const { error } = await db.auth.signOut({ scope: 'local' });
          if (error) setFailed(true);
        } catch { setFailed(true); }
      }}>Sign out</button>
    </header>
    <Practice key={uid} uid={uid} />
  </>;
}

type Entry = { id: string; original: string; pattern_name: string; reframe: string; created_at: string };

type AppScreen = 
  | 'splash'
  | 'name-onboarding'
  | 'onboarding'
  | 'landing'
  | 'capture'
  | 'distortion'
  | 'reframe'
  | 'anchor'
  | 'completion'
  | 'notebook'
  | 'profile'
  | 'patterns'
  | 'pattern-detail'
  | 'quiz'
  | 'daily-exercise';

const Practice = ({ uid }: { uid: string }) => {
  const [screen, setScreen] = useState<AppScreen>('splash');
  const [thought, setThought] = useState('');
  const [distortion, setDistortion] = useState<Distortion | null>(null);
  const [reframes, setReframes] = useState<string[]>([]);
  const [selectedReframe, setSelectedReframe] = useState('');
  const [hasSeenAnchor, setHasSeenAnchor] = useState(false);
  const [selectedPatternId, setSelectedPatternId] = useState<DistortionType | null>(null);

  const [name, setName] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [entryId, setEntryId] = useState(() => crypto.randomUUID());

  async function run(operation: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(false);
    try { await operation(); }
    catch { setError(true); }
    finally { setBusy(false); }
  }

  const handleSplashContinue = () => run(async () => {
    const { data, error } = await db.from('align_profiles').select('name,onboarded')
      .eq('user_id', uid).maybeSingle();
    if (error) throw error;
    setName(data?.name ?? '');
    setScreen(!data ? 'name-onboarding' : data.onboarded ? 'landing' : 'onboarding');
  });

  const handleNameComplete = (value: string) => run(async () => {
    const { error } = await db.from('align_profiles').upsert({ user_id: uid, name: value.trim() });
    if (error) throw error;
    setName(value.trim());
    setScreen('onboarding');
  });

  const handleOnboardingComplete = () => run(async () => {
    const { error } = await db.from('align_profiles').update({ onboarded: true })
      .eq('user_id', uid).select().single();
    if (error) throw error;
    setScreen('landing');
  });

  const handleStartThought = () => {
    setScreen('capture');
  };

  const handleThoughtSubmit = (inputThought: string) => {
    setThought(inputThought);
    const identified = classifyThought(inputThought);
    setDistortion(identified);
    setReframes(getReframes(identified, inputThought));
    setScreen('distortion');
  };

  const handleDistortionContinue = () => {
    setScreen('reframe');
  };

  const handleReframeSelect = (reframe: string) => {
    setSelectedReframe(reframe);
    setScreen('anchor');
  };

  const handleAnchorComplete = () => run(async () => {
    if (!distortion) throw new Error('Missing pattern');
    const { error } = await db.from('align_thoughts').upsert({
      id: entryId, user_id: uid, original: thought, pattern_id: distortion.id,
      pattern_name: distortion.name, reframe: selectedReframe,
    }, { ignoreDuplicates: true });
    if (error) throw error;
    setEntryId(crypto.randomUUID());
    setHasSeenAnchor(true);
    setScreen('completion');
  });

  const handleDone = () => {
    resetFlow();
    setScreen('landing');
  };

  const handleNewThought = () => {
    resetFlow();
    setScreen('capture');
  };

  const handleViewNotebook = () => run(async () => {
    const { data, error } = await db.from('align_thoughts')
      .select('id,original,pattern_name,reframe,created_at')
      .eq('user_id', uid).order('created_at', { ascending: false });
    if (error) throw error;
    setEntries(data);
    setScreen('notebook');
  });

  const handleViewProfile = () => {
    setScreen('profile');
  };

  const handleViewPatterns = () => {
    setScreen('patterns');
  };

  const handleSelectPattern = (patternId: DistortionType) => {
    setSelectedPatternId(patternId);
    setScreen('pattern-detail');
  };

  const handleStartQuiz = () => {
    setScreen('quiz');
  };

  const handleStartDailyExercise = () => {
    setScreen('daily-exercise');
  };

  const handleDailyExerciseComplete = () => {
    setScreen('landing');
  };

  const resetFlow = () => {
    setThought('');
    setDistortion(null);
    setReframes([]);
    setSelectedReframe('');
  };

  return (
    <main className="min-h-screen">
      {error && <p role="alert">Couldn’t sync your data. Please try again.</p>}
      {busy && <p role="status">Syncing…</p>}
      <fieldset disabled={busy}>
      {screen === 'splash' && (
        <SplashScreen onContinue={handleSplashContinue} />
      )}

      {screen === 'name-onboarding' && (
        <NameOnboarding onComplete={handleNameComplete} />
      )}

      {screen === 'onboarding' && (
        <Onboarding onComplete={handleOnboardingComplete} />
      )}
      
      {screen === 'landing' && (
        <LandingPage
          onStartThought={handleStartThought}
          onViewNotebook={handleViewNotebook}
          onViewPatterns={handleViewPatterns}
          onViewProfile={handleViewProfile}
          onStartDailyExercise={handleStartDailyExercise}
        />
      )}
      
      {screen === 'capture' && (
        <ThoughtCapture 
          onSubmit={handleThoughtSubmit}
          onBack={() => setScreen('landing')}
        />
      )}
      
      {screen === 'distortion' && distortion && (
        <DistortionResult
          thought={thought}
          distortion={distortion}
          onContinue={handleDistortionContinue}
        />
      )}
      
      {screen === 'reframe' && (
        <ReframeCarousel
          reframes={reframes}
          onSelect={handleReframeSelect}
          distortionType={distortion?.id}
        />
      )}
      
      {screen === 'anchor' && (
        <SomaticAnchor
          onComplete={handleAnchorComplete}
          isFirstTime={!hasSeenAnchor}
        />
      )}
      
      {screen === 'completion' && (
        <Completion
          reframe={selectedReframe}
          onDone={handleDone}
          onNewThought={handleNewThought}
        />
      )}
      
      {screen === 'notebook' && (
        <section className="mx-auto max-w-lg p-6 space-y-5">
          <button onClick={() => setScreen('landing')}>Back</button>
          <h1 className="text-2xl">{name}’s notebook</h1>
          {!entries.length && <p>Your reflections will appear here.</p>}
          {entries.map(item => <article className="border-b py-4 break-words" key={item.id}>
            <small>{new Date(item.created_at).toLocaleDateString()} · {item.pattern_name}</small>
            <p>{item.original}</p>
            <p className="mt-3 font-medium">{item.reframe}</p>
          </article>)}
          <button onClick={handleNewThought}>New thought</button>
        </section>
      )}

      {screen === 'profile' && (
        <section className="mx-auto max-w-lg p-6 space-y-5">
          <button onClick={() => setScreen('landing')}>Back</button>
          <h1 className="text-2xl">{name}</h1>
          <button onClick={handleViewNotebook}>My notebook</button>
        </section>
      )}

      {screen === 'patterns' && (
        <PatternLibrary
          onBack={() => setScreen('landing')}
          onSelectPattern={handleSelectPattern}
          onStartQuiz={handleStartQuiz}
        />
      )}

      {screen === 'pattern-detail' && selectedPatternId && (
        <PatternDetail
          patternId={selectedPatternId}
          onBack={() => setScreen('patterns')}
        />
      )}

      {screen === 'quiz' && (
        <DistortionQuiz
          onBack={() => setScreen('patterns')}
        />
      )}

      {screen === 'daily-exercise' && (
        <DailyExercise
          onBack={() => setScreen('landing')}
          onComplete={handleDailyExerciseComplete}
        />
      )}
    </fieldset>
    </main>
  );
};

export default Index;
