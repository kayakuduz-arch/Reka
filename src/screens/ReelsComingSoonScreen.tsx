import { Film } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/Button';
import { MainLayout } from '../components/social/MainLayout';

export function ReelsComingSoonScreen() {
  const navigate = useNavigate();

  return (
    <MainLayout>
      <header className="top-bar">
        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.05rem' }}>
          Kısa Videolar
        </span>
      </header>

      <section className="empty-state-card" style={{ marginTop: 28 }}>
        <div className="empty-state-icon">
          <Film size={28} aria-hidden="true" />
        </div>
        <h1 className="auth-title" style={{ fontSize: '1.25rem' }}>
          Kısa Videolar yakında
        </h1>
        <p className="auth-subtitle" style={{ maxWidth: 310 }}>
          Dikey kısa video akışı şu anda hazırlanıyor. Şimdilik ana akışta videolu
          gönderiler ve 24 saatlik hikâyeler paylaşabilirsin.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
          <Button variant="primary" onClick={() => navigate('/create/story')}>
            Hikâye paylaş
          </Button>
          <Button variant="secondary" onClick={() => navigate('/home')}>
            Ana sayfaya dön
          </Button>
        </div>
      </section>
    </MainLayout>
  );
}
