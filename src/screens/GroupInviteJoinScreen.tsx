import { ArrowLeft, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MainLayout } from '../components/social/MainLayout';
import { joinGroupByInvite } from '../services/messagingService';

export function GroupInviteJoinScreen() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const [status, setStatus] = useState<'joining' | 'error'>('joining');
  const [errorText, setErrorText] = useState<string>('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setErrorText('Davet bağlantısı eksik.');
      return;
    }

    let cancelled = false;
    void joinGroupByInvite(token)
      .then((convId) => {
        if (!cancelled) {
          navigate(`/messages/${convId}`, { replace: true });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStatus('error');
          setErrorText(
            err instanceof Error ? err.message : 'Davet bağlantısı geçersiz veya iptal edilmiş.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, navigate]);

  return (
    <MainLayout>
      <div className="reka-msg-shell">
        <header className="reka-inbox-header">
          <button
            type="button"
            className="reka-msg-icon-btn"
            onClick={() => navigate('/messages')}
            aria-label="Mesajlara dön"
          >
            <ArrowLeft size={20} />
          </button>
          <h2>Grup Daveti</h2>
          <span style={{ width: 40 }} />
        </header>

        <div className="reka-inbox-empty">
          <div className="reka-inbox-empty-circle">
            <Users size={28} />
          </div>
          {status === 'joining' ? (
            <>
              <h3>Gruba katılınıyor...</h3>
              <p>Davet bağlantısı doğrulanıyor.</p>
            </>
          ) : (
            <>
              <h3>Gruba katılınamadı</h3>
              <p>{errorText}</p>
              <button
                type="button"
                className="reka-pill-btn reka-pill-btn--primary"
                onClick={() => navigate('/messages')}
              >
                Mesajlara dön
              </button>
            </>
          )}
        </div>
      </div>
    </MainLayout>
  );
}
