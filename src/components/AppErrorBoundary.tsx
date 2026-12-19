import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Beklenmeyen bir ekran hatası oluştu.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Reka ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100dvh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 14,
            padding: 24,
            background: '#F4F8FA',
            color: '#2A3944',
            textAlign: 'center',
          }}
        >
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Bir bağlantı veya ekran hatası oluştu</h2>
          <p style={{ margin: 0, maxWidth: 320, fontSize: '0.88rem', color: '#5F6D78' }}>
            {this.state.message}
          </p>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              style={{
                minHeight: 44,
                padding: '0 18px',
                borderRadius: 12,
                border: '1px solid #B8D6E0',
                background: '#D9F1F7',
                color: '#2A3944',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Tekrar dene
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.href = '/home';
              }}
              style={{
                minHeight: 44,
                padding: '0 18px',
                borderRadius: 12,
                border: '1px solid #D9DDE2',
                background: '#FFFFFF',
                color: '#5F6D78',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Ana sayfaya dön
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
