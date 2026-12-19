import { ArrowLeft, MessageCircle } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../components/Button';
import { MainLayout } from '../components/social/MainLayout';

interface MessagesState {
  targetUsername?: string;
  fromShare?: boolean;
}

export function MessagesComingSoonScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as MessagesState | null) || null;

  return (
    <MainLayout>
      <header className="top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="icon-action-btn"
            onClick={() => navigate(-1)}
            aria-label="Geri dön"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>
            Mesajlar
          </span>
        </div>
      </header>

      <section className="empty-state-card" style={{ marginTop: 28 }}>
        <div className="empty-state-icon">
          <MessageCircle size={28} aria-hidden="true" />
        </div>
        <h1 className="auth-title" style={{ fontSize: '1.25rem' }}>
          Direkt mesajlar yakında
        </h1>
        <p className="auth-subtitle" style={{ maxWidth: 310 }}>
          {state?.targetUsername
            ? `@${state.targetUsername} ile birebir sohbet edebileceğin güvenli mesajlaşma alanı sonraki Reka sürümünde açılacak.`
            : state?.fromShare
              ? 'Gönderileri arkadaşlarına direkt mesajla iletme özelliği sonraki Reka sürümünde aktif olacak.'
              : 'Reka 0.1.2’de sosyal akış, profiller ve hikâyeler aktif. Güvenli direkt mesajlaşma yakında geliyor.'}
        </p>
        <Button variant="secondary" onClick={() => navigate('/home')}>
          Ana akışa dön
        </Button>
      </section>
    </MainLayout>
  );
}
