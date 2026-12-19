import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Defensive DOM guard: prevents Android WebView / 3D canvas / translation DOM mismatches
// from throwing fatal `NotFoundError: Failed to execute 'removeChild' / 'insertBefore' on 'Node'`.
if (typeof Node === 'function' && Node.prototype) {
  const origRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(child: T): T {
    if (child && child.parentNode !== this) {
      return child;
    }
    return origRemoveChild.call(this, child) as T;
  };
  const origInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(newNode: T, refNode: Node | null): T {
    if (refNode && refNode.parentNode !== this) {
      return newNode;
    }
    return origInsertBefore.call(this, newNode, refNode) as T;
  };
}
import './styles/tokens.css';
import './styles/global.css';
import './styles/social.css';
import './styles/messaging.css';
import './styles/messaging-enhancements.css';
import './styles/billiards.css';
import './styles/chess.css';
import './styles/backgammon.css';
import './styles/uno.css';
import './styles/hangman.css';
import './styles/vampire.css';
import './styles/whoami.css';
import './styles/truthdare.css';
import './styles/liarcafe.css';
import './styles/drawguess.css';
import './styles/mole.css';
import './styles/emojiguess.css';
import './styles/racing.css';
import './styles/dark-mode.css';
import './styles/perf-mobile.css';
import App from './App';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element (#root) bulunamadı.');
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>
);
