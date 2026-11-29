import React, { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';

export const PWAInstallMenuRow: React.FC<{ onToast: (msg: string) => void }> = ({ onToast }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onToast('App Saborô. instalado na tela inicial!');
      }
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        className="w-full px-5 py-4 flex items-center justify-between text-left bg-[#FFF6E3]/65 hover:bg-[#FFF6E3] dark:bg-amber-950/30 dark:hover:bg-amber-950/45 transition"
      >
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/pwa-192x192.png"
            alt="Ícone Saborô."
            className="w-9 h-9 rounded-xl shadow-xs shrink-0 border border-amber-200/70 dark:border-amber-700/50"
          />
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-[var(--saboro-red)]">
              Instalar App Saborô.
            </p>
            <p className="text-xs text-[var(--saboro-muted)] truncate">
              {isInstallable
                ? 'Adicionar atalho direto na tela inicial'
                : 'Adicionar à Tela de Início (iOS e Android)'}
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[var(--saboro-red)] text-white text-[10px] font-extrabold shrink-0">
          Instalar
        </span>
      </button>

      {showGuideModal && (
        <div
          onClick={() => setShowGuideModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Como instalar o Saborô."
          className="fixed inset-0 z-50 bg-black/60 flex items-end md:items-center justify-center p-0 md:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="sheet-slide-up w-full max-w-[440px] bg-[var(--saboro-surface)] text-[var(--saboro-text)] border-t md:border border-[var(--saboro-border)] rounded-t-3xl md:rounded-3xl p-5 shadow-2xl space-y-4"
          >
            <div className="w-10 h-1.5 bg-[var(--saboro-border)] rounded-full mx-auto md:hidden" />

            <div className="flex items-center gap-3.5">
              <img
                src="/pwa-192x192.png"
                alt="Ícone Saborô."
                className="w-14 h-14 rounded-2xl shadow-sm border border-amber-200/80 dark:border-amber-700/50 shrink-0"
              />
              <div>
                <h3 className="text-lg font-extrabold text-[var(--saboro-text)] leading-tight">
                  Instalar Saborô<span className="text-[#FFB52E]">.</span>
                </h3>
                <p className="text-xs text-[var(--saboro-muted)] mt-0.5">
                  Acesse em tela cheia com ícone oficial na tela inicial
                </p>
              </div>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 bg-[#FFF6E3]/60 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 rounded-2xl p-3.5 text-xs text-[var(--saboro-text)]">
                <li className="font-semibold">
                  1. Toque no ícone de <strong>Compartilhar</strong> na barra do Safari.
                </li>
                <li className="font-semibold">
                  2. Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
                </li>
                <li className="font-semibold">
                  3. Confirme o nome <strong>Saborô.</strong> e toque em <strong>Adicionar</strong>.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 bg-[#FFF6E3]/60 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 rounded-2xl p-3.5 text-xs text-[var(--saboro-text)]">
                <li className="font-semibold">
                  1. Abra o menu do navegador (três pontos no canto superior).
                </li>
                <li className="font-semibold">
                  2. Toque em <strong>Instalar aplicativo</strong> ou{' '}
                  <strong>Adicionar à tela inicial</strong>.
                </li>
                <li className="font-semibold">
                  3. Confirme para abrir o <strong>Saborô.</strong> como aplicativo independente.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full min-h-[44px] py-3 rounded-2xl bg-[var(--saboro-red)] hover:brightness-95 text-white text-xs font-extrabold transition"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[95] px-3.5 py-2 rounded-full bg-amber-600 text-white text-xs font-extrabold shadow-lg flex items-center gap-2 whitespace-nowrap"
    >
      <span className="w-2 h-2 rounded-full bg-white shrink-0" />
      <span>Modo offline — exibindo dados salvos</span>
    </div>
  );
};
