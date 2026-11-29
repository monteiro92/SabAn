import React, { useEffect, useState } from 'react';
import { Bell, ChevronDown, Crown, Megaphone } from 'lucide-react';

type HeaderSaboroProps = {
  nomeUsuario?: string;
  cidadeAtual: string;
  cidadesDisponiveis: string[];
  onTrocarCidade: (cidade: string) => void;
  notificacoesNaoLidas: number;
  onAbrirClube: () => void;
  onAbrirNotificacoes: () => void;
};

export function HeaderSaboro({
  nomeUsuario = 'Olá',
  cidadeAtual,
  cidadesDisponiveis,
  onTrocarCidade,
  notificacoesNaoLidas,
  onAbrirClube,
  onAbrirNotificacoes,
}: HeaderSaboroProps) {
  const [mostrarBannerCupom, setMostrarBannerCupom] = useState(true);
  const [saindoBanner, setSaindoBanner] = useState(false);
  const [menuCidadesAberto, setMenuCidadesAberto] = useState(false);

  useEffect(() => {
    const timerSaida = window.setTimeout(() => {
      setSaindoBanner(true);
    }, 1700);

    const timerRemover = window.setTimeout(() => {
      setMostrarBannerCupom(false);
    }, 2000);

    return () => {
      window.clearTimeout(timerSaida);
      window.clearTimeout(timerRemover);
    };
  }, []);

  const obterSaudacao = () => {
    const hora = new Date().getHours();
    if (hora < 12) return 'Bom dia';
    if (hora < 18) return 'Boa tarde';
    return 'Boa noite';
  };

  return (
    <header className="relative z-30 space-y-3.5 rounded-b-3xl bg-[var(--saboro-red)] px-4 pb-8 pt-4 text-white shadow-md transition-all duration-300">
      <div className="flex items-center justify-between gap-3">
        <div className="relative min-w-0">
          <span className="block text-base font-bold text-white">
            {obterSaudacao()}{nomeUsuario && nomeUsuario !== 'Olá' ? `, ${nomeUsuario}` : ''}
          </span>

          <button
            type="button"
            aria-expanded={menuCidadesAberto}
            aria-haspopup="menu"
            onClick={() => setMenuCidadesAberto((aberto) => !aberto)}
            className="mt-0.5 flex max-w-[210px] items-center gap-1 text-left text-[15px] font-extrabold text-white transition active:opacity-80"
          >
            <span className="truncate">📍 {cidadeAtual}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-gray-400" />
          </button>

          {menuCidadesAberto && (
            <div
              role="menu"
              className="absolute left-0 z-50 mt-2 max-h-60 w-44 overflow-y-auto rounded-2xl border border-white/10 bg-[var(--saboro-red)] py-1.5 shadow-xl"
            >
              {cidadesDisponiveis.map((cidade) => (
                <button
                  key={cidade}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onTrocarCidade(cidade);
                    setMenuCidadesAberto(false);
                  }}
                  className={'flex w-full items-center justify-between px-3.5 py-2 text-left text-xs font-bold hover:bg-white/5 ' + (cidadeAtual === cidade ? 'text-[var(--saboro-yellow)]' : 'text-gray-200')}
                >
                  <span>{cidade}</span>
                  {cidadeAtual === cidade && <span>✓</span>}
                </button>
              ))}
              {cidadesDisponiveis.length === 0 && (
                <p className="px-3.5 py-2 text-xs text-gray-400">Nenhuma cidade disponível.</p>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            aria-label="Clube Saborô"
            onClick={onAbrirClube}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--saboro-yellow)] bg-white/10 transition hover:bg-white/20 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Crown className="h-5 w-5 text-[var(--saboro-yellow)]" />
          </button>

          <button
            type="button"
            aria-label={notificacoesNaoLidas > 0 ? `Notificações, ${notificacoesNaoLidas} não lidas` : 'Notificações'}
            onClick={onAbrirNotificacoes}
            className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Bell className="h-5 w-5 text-white" />
            {notificacoesNaoLidas > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--saboro-yellow)] px-1 text-[11px] font-extrabold text-[#241B19] shadow-sm">
                {notificacoesNaoLidas > 99 ? '99+' : notificacoesNaoLidas}
              </span>
            )}
          </button>
        </div>
      </div>

      {mostrarBannerCupom && (
        <div
          role="button"
          tabIndex={0}
          onClick={onAbrirClube}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onAbrirClube();
            }
          }}
          className={`relative cursor-pointer pt-1 transition-all duration-300 ${
            saindoBanner ? 'translate-y-[-8px] scale-95 opacity-0' : 'translate-y-0 scale-100 opacity-100'
          }`}
        >
          <div className="absolute -top-0.5 right-[68px] h-3.5 w-3.5 rotate-45 rounded-xs bg-[var(--saboro-red)]" />

          <div className="relative flex items-center gap-3 rounded-2xl border border-white/20 bg-white/10 px-4 py-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15">
              <Megaphone className="-rotate-12 h-4 w-4 text-[var(--saboro-yellow)]" />
            </div>
            <p className="text-[13px] font-bold leading-snug text-white">
              Confira os cupons disponíveis para pedir hoje!
            </p>
          </div>
        </div>
      )}
    </header>
  );
}
