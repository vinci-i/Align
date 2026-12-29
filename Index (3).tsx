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
import { ThoughtsNotebook } from '@/components/ThoughtsNotebook';
import { ProfilePage } from '@/components/ProfilePage';
import { PatternLibrary } from '@/components/PatternLibrary';
import { PatternDetail } from '@/components/PatternDetail';
import { DistortionQuiz } from '@/components/DistortionQuiz';
import { DailyExercise } from '@/components/DailyExercise';
import { classifyThought, getReframes, type Distortion, type DistortionType } from '@/lib/distortions';
import { 
  isOnboardingComplete, 
  setOnboardingComplete, 
  saveThought, 
  generateId,
  isNameSet,
  setUserName,
  logDailyActivity,
} from '@/lib/storage';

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

const Index = () => {
  const [screen, setScreen] = useState<AppScreen>('splash');
  const [thought, setThought] = useState('');
  const [distortion, setDistortion] = useState<Distortion | null>(null);
  const [reframes, setReframes] = useState<string[]>([]);
  const [selectedReframe, setSelectedReframe] = useState('');
  const [hasSeenAnchor, setHasSeenAnchor] = useState(false);
  const [selectedPatternId, setSelectedPatternId] = useState<DistortionType | null>(null);

  useEffect(() => {
    // Log app open for streak tracking
    logDailyActivity();
  }, []);

  const handleSplashContinue = () => {
    if (!isNameSet()) {
      setScreen('name-onboarding');
    } else if (!isOnboardingComplete()) {
      setScreen('onboarding');
    } else {
      setScreen('landing');
    }
  };

  const handleNameComplete = (name: string) => {
    setUserName(name);
    setScreen('onboarding');
  };

  const handleOnboardingComplete = () => {
    setOnboardingComplete();
    setScreen('landing');
  };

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

  const handleAnchorComplete = () => {
    // Save the thought
    if (distortion) {
      saveThought({
        id: generateId(),
        originalThought: thought,
        distortionType: distortion.id,
        distortionName: distortion.name,
        reframedThought: selectedReframe,
        timestamp: Date.now(),
      });
    }
    setHasSeenAnchor(true);
    setScreen('completion');
  };

  const handleDone = () => {
    resetFlow();
    setScreen('landing');
  };

  const handleNewThought = () => {
    resetFlow();
    setScreen('capture');
  };

  const handleViewNotebook = () => {
    setScreen('notebook');
  };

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
        <ThoughtsNotebook
          onBack={() => setScreen('landing')}
          onNewThought={handleNewThought}
        />
      )}

      {screen === 'profile' && (
        <ProfilePage
          onBack={() => setScreen('landing')}
        />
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
    </main>
  );
};

export default Index;
