import { StrictMode, Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles.css';

/** Last-resort boundary: a render crash shows a recovery button instead of a blank page. */
class RootBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('[BumpRoyale] render error', error, info.componentStack);
  }
  render(): ReactNode {
    if (this.state.failed) {
      return (
        <div className="screen error" role="alert">
          <div className="card">
            <h1>😵 Oops! / 糟糕！</h1>
            <button type="button" className="btn btn-big" onClick={() => window.location.reload()}>
              Reload / 重新載入
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('#root missing');
createRoot(rootEl).render(
  <StrictMode>
    <RootBoundary>
      <App />
    </RootBoundary>
  </StrictMode>,
);

// Offline play + installable app. Production only: the dev server must never be cached.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e: unknown) => {
      console.warn('[BumpRoyale] service worker not registered', e);
    });
  });
}
