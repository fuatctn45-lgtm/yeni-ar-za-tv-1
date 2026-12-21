import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  error: Error | null;
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('[App Render Error]:', error);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6 font-sans">
          <div className="max-w-lg w-full border-2 border-red-500 bg-slate-900 p-5 space-y-3">
            <h1 className="text-base font-black uppercase text-red-400">
              Ekran Yüklenirken Hata Oluştu
            </h1>
            <p className="text-xs font-mono text-slate-300 break-words">
              {this.state.error.message || String(this.state.error)}
            </p>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3 py-1.5 bg-cyan-500 text-black text-xs font-black uppercase cursor-pointer"
              >
                Sayfayı Yenile
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.clear();
                  } catch {
                    // ignore
                  }
                  window.location.reload();
                }}
                className="px-3 py-1.5 bg-slate-800 text-white border border-slate-600 text-xs font-bold uppercase cursor-pointer"
              >
                Ayarları Sıfırla ve Yenile
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

(window as unknown as { __APP_MOUNTED__?: boolean }).__APP_MOUNTED__ = true;

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <App />
  </RootErrorBoundary>
);
