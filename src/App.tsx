import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import {
  ModuleTab,
  BatchMetadata,
  BatchRecord,
  PassNotification,
  ThemeMode
} from './types/hardware';
import { soundEngine } from './utils/soundEngine';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { QAChecklistBar } from './components/QAChecklistBar';
import { PassBanner } from './components/PassBanner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { KeyboardTester } from './components/KeyboardTester';

const MouseTester = lazy(() =>
  import('./components/MouseTester').then((m) => ({ default: m.MouseTester }))
);
const ScreenTester = lazy(() =>
  import('./components/ScreenTester').then((m) => ({ default: m.ScreenTester }))
);
const AudioMediaTester = lazy(() =>
  import('./components/AudioMediaTester').then((m) => ({
    default: m.AudioMediaTester
  }))
);
const GamepadTester = lazy(() =>
  import('./components/GamepadTester').then((m) => ({ default: m.GamepadTester }))
);
const TouchTester = lazy(() =>
  import('./components/TouchTester').then((m) => ({ default: m.TouchTester }))
);
const SystemInfoTester = lazy(() =>
  import('./components/SystemInfoTester').then((m) => ({
    default: m.SystemInfoTester
  }))
);
const BatchHistoryTable = lazy(() =>
  import('./components/BatchHistoryTable').then((m) => ({
    default: m.BatchHistoryTable
  }))
);

const VALID_TABS: ModuleTab[] = [
  'keyboard',
  'mouse',
  'screen',
  'media',
  'gamepad',
  'touch',
  'system',
  'history'
];

function getInitialTab(): ModuleTab {
  const hash = window.location.hash.replace('#', '') as ModuleTab;
  if (VALID_TABS.includes(hash)) {
    return hash;
  }
  const saved = localStorage.getItem('hw_active_tab') as ModuleTab | null;
  if (saved && VALID_TABS.includes(saved)) {
    return saved;
  }
  return 'keyboard';
}

function getInitialTheme(): ThemeMode {
  const saved = localStorage.getItem('hw_theme') as ThemeMode | null;
  return saved === 'light' || saved === 'dark' ? saved : 'dark';
}

function getInitialResetDuration(): number {
  const saved = Number(localStorage.getItem('hw_reset_duration'));
  return saved > 0 ? saved : 600;
}

function getInitialBatchHistory(): BatchRecord[] {
  try {
    const raw = localStorage.getItem('hw_batch_history');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BatchRecord[]) : [];
  } catch {
    return [];
  }
}

function getInitialBatchMetadata(): BatchMetadata {
  try {
    const raw = localStorage.getItem('hw_batch_metadata');
    if (!raw) return { technician: '', assetTag: '' };
    const parsed = JSON.parse(raw) as Partial<BatchMetadata>;
    return {
      technician: typeof parsed.technician === 'string' ? parsed.technician : '',
      assetTag: typeof parsed.assetTag === 'string' ? parsed.assetTag : ''
    };
  } catch {
    return { technician: '', assetTag: '' };
  }
}

function getInitialPassedModules(): Set<ModuleTab> {
  try {
    const raw = localStorage.getItem('hw_passed_modules');
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((t): t is ModuleTab => VALID_TABS.includes(t)));
  } catch {
    return new Set();
  }
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ModuleTab>(getInitialTab);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [resetDurationSec, setResetDurationSec] = useState<number>(getInitialResetDuration);
  const [remainingSec, setRemainingSec] = useState<number>(getInitialResetDuration);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [passNotification, setPassNotification] = useState<PassNotification | null>(null);
  const [passedModules, setPassedModules] = useState<Set<ModuleTab>>(
    getInitialPassedModules
  );
  const [batchHistory, setBatchHistory] = useState<BatchRecord[]>(getInitialBatchHistory);
  const [batchMetadata, setBatchMetadata] = useState<BatchMetadata>(getInitialBatchMetadata);

  const escTimesRef = useRef<number[]>([]);

  useEffect(() => {
    localStorage.setItem(
      'hw_passed_modules',
      JSON.stringify(Array.from(passedModules))
    );
  }, [passedModules]);

  useEffect(() => {
    localStorage.setItem('hw_batch_history', JSON.stringify(batchHistory));
  }, [batchHistory]);

  useEffect(() => {
    localStorage.setItem('hw_batch_metadata', JSON.stringify(batchMetadata));
  }, [batchMetadata]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('hw_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('hw_active_tab', activeTab);
    window.history.replaceState(null, '', `#${activeTab}`);
  }, [activeTab]);

  const triggerInstantReset = useCallback(() => {
    setPassNotification(null);
    setRemainingSec(resetDurationSec);
    setResetSignal((s) => s + 1);
  }, [resetDurationSec]);

  // 1-second master clock for post-PASS auto-reset & 10-minute inactivity reset
  useEffect(() => {
    const timer = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setPassNotification(null);
          setResetSignal((s) => s + 1);
          return resetDurationSec;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [resetDurationSec]);

  // Global Triple-ESC shortcut for instant reset
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && !document.fullscreenElement) {
        const now = Date.now();
        const recent = escTimesRef.current.filter((t) => now - t < 900);
        recent.push(now);
        if (recent.length >= 3) {
          escTimesRef.current = [];
          triggerInstantReset();
        } else {
          escTimesRef.current = recent;
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerInstantReset]);

  // Quick tab switching via Alt+1..8
  useEffect(() => {
    const onTabShortcut = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        const num = Number(e.key);
        if (num >= 1 && num <= VALID_TABS.length) {
          e.preventDefault();
          setActiveTab(VALID_TABS[num - 1]);
          setPassNotification(null);
        }
      }
    };
    window.addEventListener('keydown', onTabShortcut);
    return () => window.removeEventListener('keydown', onTabShortcut);
  }, []);

  const handleUserActivity = useCallback(() => {
    if (!passNotification) {
      setRemainingSec(resetDurationSec);
    }
  }, [passNotification, resetDurationSec]);

  const handleModulePass = useCallback(
    (title: string, description: string) => {
      soundEngine.playPassFanfare();
      setPassNotification({
        module: activeTab,
        title,
        description
      });
      setPassedModules((prev) => new Set(prev).add(activeTab));
      setRemainingSec(resetDurationSec);

      setBatchHistory((prev) => [
        {
          id: prev.length + 1,
          module: title,
          details: description,
          status: 'PASS',
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
          })
        },
        ...prev
      ]);
    },
    [activeTab, resetDurationSec]
  );

  const handleLogFail = useCallback((moduleName: string, details: string) => {
    setBatchHistory((prev) => [
      {
        id: prev.length + 1,
        module: moduleName,
        details,
        status: 'FAIL',
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        })
      },
      ...prev
    ]);
  }, []);

  const handleDurationChange = (seconds: number) => {
    setResetDurationSec(seconds);
    setRemainingSec(seconds);
    localStorage.setItem('hw_reset_duration', String(seconds));
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    soundEngine.enabled = next;
    setSoundEnabled(next);
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleSelectTab = (tab: ModuleTab) => {
    setActiveTab(tab);
    setPassNotification(null);
  };

  return (
    <>
      <Header
        passCount={batchHistory.length}
        resetDurationSec={resetDurationSec}
        remainingSec={remainingSec}
        soundEnabled={soundEnabled}
        theme={theme}
        onDurationChange={handleDurationChange}
        onToggleSound={handleToggleSound}
        onToggleTheme={handleToggleTheme}
        onInstantReset={triggerInstantReset}
      />

      <Navigation
        activeTab={activeTab}
        passedModules={passedModules}
        historyCount={batchHistory.length}
        onSelectTab={handleSelectTab}
      />

      <main className="main-container">
        <QAChecklistBar
          activeTab={activeTab}
          passedModules={passedModules}
          onSelectTab={handleSelectTab}
          onReportFail={handleLogFail}
        />

        <PassBanner
          notification={passNotification}
          remainingSec={remainingSec}
          onResetNow={triggerInstantReset}
        />

        <ErrorBoundary key={activeTab}>
          <Suspense
            fallback={
              <div className="card" style={{ textAlign: 'center', padding: '2rem' }}>
                Loading diagnostic module...
              </div>
            }
          >
          {activeTab === 'keyboard' && (
            <KeyboardTester
              isActive={activeTab === 'keyboard'}
              resetSignal={resetSignal}
              onActivity={handleUserActivity}
              onPass={handleModulePass}
            />
          )}

          {activeTab === 'mouse' && (
            <MouseTester
              isActive={activeTab === 'mouse'}
              resetSignal={resetSignal}
              onActivity={handleUserActivity}
              onPass={handleModulePass}
            />
          )}

          {activeTab === 'screen' && (
            <ScreenTester
              isActive={activeTab === 'screen'}
              resetSignal={resetSignal}
              onActivity={handleUserActivity}
              onPass={handleModulePass}
            />
          )}

          {activeTab === 'media' && (
            <AudioMediaTester
              resetSignal={resetSignal}
              onActivity={handleUserActivity}
              onPass={handleModulePass}
            />
          )}

          {activeTab === 'gamepad' && (
            <GamepadTester
              isActive={activeTab === 'gamepad'}
              onPass={handleModulePass}
            />
          )}

          {activeTab === 'touch' && (
            <TouchTester
              resetSignal={resetSignal}
              onActivity={handleUserActivity}
              onPass={handleModulePass}
            />
          )}

          {activeTab === 'system' && (
            <SystemInfoTester
              onActivity={handleUserActivity}
              onPass={handleModulePass}
            />
          )}

          {activeTab === 'history' && (
            <BatchHistoryTable
              records={batchHistory}
              metadata={batchMetadata}
              onMetadataChange={setBatchMetadata}
              onLogFail={handleLogFail}
              onImportRecords={(importedRecords, importedMeta) => {
                setBatchHistory(importedRecords);
                if (importedMeta) {
                  setBatchMetadata(importedMeta);
                }
              }}
              onClearHistory={() => {
                setBatchHistory([]);
                setPassedModules(new Set());
                localStorage.removeItem('hw_batch_history');
                localStorage.removeItem('hw_passed_modules');
              }}
            />
          )}
          </Suspense>
        </ErrorBoundary>
      </main>
    </>
  );
};
