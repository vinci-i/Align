import React, { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

import { createRoot } from 'react-dom/client';
import './style.css';

const patterns = [
 ['All-or-nothing thinking','If it isn’t perfect, it’s a failure.','What lies between those extremes?'],
 ['Mind reading','They think I’m unprepared.','What have they actually said?'],
 ['Predicting the future','Tomorrow will go badly.','What other outcomes are possible?'],
 ['Catastrophising','One mistake will ruin everything.','What is the most likely outcome?'],
 ['Mental filter','The only thing I remember is the criticism.','What else happened?'],
 ['Discounting positives','That compliment doesn’t count.','What would count if a friend did it?'],
 ['Overgeneralising','I missed once. I always mess up.','When was this different?'],
 ['Emotional reasoning','I feel guilty, so I must be at fault.','What evidence is there beyond the feeling?'],
 ['Should statements','I should know all the answers.','What would be a reasonable expectation?'],
 ['Labelling','I made a mistake. I’m a failure.','How could I describe the action without judging myself?'],
 ['Personalisation','It’s all my fault.','What other factors contributed?'],
 ['No clear pattern','This might be a genuine concern.','What is one useful next step?']
].map(([name,example,prompt],i)=>({id:'p'+i,name,example,prompt}));
type Distortion = typeof patterns[number];
type DistortionType = string;

const db = createClient(import.meta.env.VITE_SUPABASE_URL || 'https://ajvrlotdhduduffeaduq.supabase.co', import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_2JX_KeG19ipMQcEfBeYIUQ_n5H9KT0y');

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
      const { error } = await db.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: window.location.origin } });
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
  const [preview, setPreview] = useState(false);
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
  if (!uid && !preview) return <><Login /><button onClick={()=>setPreview(true)}>Try without saving</button></>;
  if (!uid) return <><header>Practice only · nothing saved<button onClick={()=>setPreview(false)}>Exit</button></header><Practice uid="" /></>;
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
  const [screen, setScreen] = useState<AppScreen>(uid?'splash':'landing');
  const [thought, setThought] = useState('');
  const [distortion, setDistortion] = useState<Distortion | null>(null);
  const [selectedReframe, setSelectedReframe] = useState('');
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
    setDistortion(patterns[patterns.length-1]);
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
    if (!uid) { setScreen('completion'); return; }
    const { error } = await db.from('align_thoughts').upsert({
      id: entryId, user_id: uid, original: thought, pattern_id: distortion.id,
      pattern_name: distortion.name, reframe: selectedReframe,
    }, { ignoreDuplicates: true });
    if (error) throw error;
    setEntryId(crypto.randomUUID());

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
    if (!uid) return;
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
    setSelectedPatternId(null);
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

    setSelectedReframe('');
  };

  return (
    <main className="min-h-screen">
      {error && <p role="alert">Couldn’t sync your data. Please try again.</p>}
      {busy && <p role="status">Syncing…</p>}
      <fieldset disabled={busy}>
      {screen !== 'landing' && screen !== 'splash' && screen !== 'name-onboarding' && screen !== 'onboarding' && screen !== 'profile' && screen !== 'notebook' && <button className="link" onClick={handleDone}>← Home</button>}
      {screen === 'splash' && <><h1>Take a moment.</h1><button onClick={handleSplashContinue}>Open my notebook</button></>}
      {screen === 'name-onboarding' && <form onSubmit={e=>{e.preventDefault(); if(name.trim()) handleNameComplete(name.trim())}}>
        <h1>What should we call you?</h1><input required maxLength={120} aria-label="First name" value={name} onChange={e=>setName(e.target.value)}/><button disabled={!name.trim()}>Continue</button></form>}
      {screen === 'onboarding' && <><h1>A little space to think.</h1><p>Explore a thought, notice a pattern and try a different perspective. Only reflections you choose to save go into your notebook.</p><button onClick={handleOnboardingComplete}>Begin</button></>}
      {screen === 'landing' && <>
        <small>{name ? 'Welcome, '+name : 'A moment for yourself'}</small>
        <h1>What’s on your mind?</h1>
        <p>Start with one thought. You can leave it unfinished.</p>
        <button className="primary" onClick={handleStartThought}>Explore a thought</button>
        <button onClick={handleStartDailyExercise}>Try a short exercise</button>
        <button onClick={handleViewPatterns}>Explore thinking patterns</button>
        {uid && <><button onClick={handleViewNotebook}>My notebook</button><button onClick={handleViewProfile}>Profile</button></>}
      </>}
      {screen==='capture' && <><small>01 / Notice</small><h1>What did you tell yourself?</h1>
        <textarea aria-label="Your thought" placeholder="I caught myself thinking…" value={thought} onChange={e=>setThought(e.target.value)}/>
        <button disabled={!thought.trim()} onClick={()=>handleThoughtSubmit(thought.trim())}>Look closer</button></>}
      {screen==='distortion' && distortion && <><small>02 / Consider</small><blockquote>{thought}</blockquote>
        <h1>Is this thought helping you?</h1><p>Which parts are facts? Which are assumptions? Pick a pattern only if one fits.</p>
        <select aria-label="Thinking pattern" value={distortion.id} onChange={e=>setDistortion(patterns.find(p=>p.id===e.target.value)!)}>
        {patterns.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <p>{distortion.example}</p><button onClick={handleDistortionContinue}>Try another perspective</button></>}
      {screen==='reframe' && distortion && <><small>03 / Reframe</small><h1>{distortion.prompt}</h1>
        <blockquote>{thought}</blockquote><textarea aria-label="Another perspective" placeholder="A fairer way to put it might be…" value={selectedReframe} onChange={e=>setSelectedReframe(e.target.value)}/>
        <button disabled={!selectedReframe.trim()} onClick={()=>handleReframeSelect(selectedReframe.trim())}>Review</button></>}
      {screen==='anchor' && <><h1>Take a breath.</h1><p>Notice how this version feels.</p><blockquote>{selectedReframe}</blockquote>
        <button className="primary" onClick={handleAnchorComplete}>{uid?'Save to my notebook':'Finish practice'}</button>
        <button onClick={()=>setScreen('reframe')}>Edit</button></>}
      {screen==='completion' && <><h1>{uid?'Reflection saved.':'Practice complete.'}</h1><button onClick={handleNewThought}>Explore another thought</button></>}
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

      {screen==='patterns' && <><h1>Thinking patterns</h1><button className="primary" onClick={handleStartQuiz}>Test yourself</button>{patterns.slice(0,-1).map(p=><button key={p.id} onClick={()=>handleSelectPattern(p.id)}>{p.name}</button>)}</>}
      {screen==='pattern-detail' && patterns.filter(p=>p.id===selectedPatternId).map(p=><article key={p.id}><h2>{p.name}</h2><p>{p.example}</p>{p.prompt}<button onClick={handleViewPatterns}>All patterns</button></article>)}
      {screen==='quiz' && <><h1>Which pattern fits?</h1><blockquote>{patterns[1].example}</blockquote>{patterns.slice(0,3).map(p=><button key={p.id} onClick={()=>setSelectedPatternId(p.id)}>{p.name}</button>)}{selectedPatternId && <p role="status">{selectedPatternId==='p1'?'Yes. The speaker assumes they know what others think.':'Look for an assumption about someone else’s opinion.'}</p>}</>}
      {screen==='daily-exercise' && <><h1>Separate fact from story</h1><blockquote>A friend hasn’t replied. They must be upset with me.</blockquote><p>Which part could a camera capture? Think of one other explanation for the silence.</p><details><summary>See one possibility</summary><p>The missing reply is observable. They may simply be busy.</p></details><button onClick={handleDailyExerciseComplete}>Done</button></>}
      </fieldset>
    </main>
  );
};
createRoot(document.getElementById('root')!).render(<><nav><span>Align</span></nav><Index /></>);
