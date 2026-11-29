import React, { useEffect, useRef, useState } from 'react';
import { Bell, ChevronDown, Crown } from 'lucide-react';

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
  const [menuCidadesAberto, setMenuCidadesAberto] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuCidadesAberto) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuCidadesAberto(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuCidadesAberto(false);
    };
    const handleScroll = () => setMenuCidadesAberto(false);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [menuCidadesAberto]);

  const obterSaudacao = () => {
    const hora = new Date().getHours();
    if (hora < 12) return 'Bom dia';
    if (hora < 18) return 'Boa tarde';
    return 'Boa noite';
  };

  return (
    <header className="relative rounded-b-3xl bg-[var(--saboro-red)] px-4 pb-9 pt-[calc(env(safe-area-inset-top,0px)+1rem)] text-white shadow-md transition-all duration-300">
      <div className="flex items-center justify-between gap-3">
        <div ref={menuContainerRef} className="relative min-w-0 flex-1">
          <span className="block truncate text-base font-bold text-white">
            {obterSaudacao()}{nomeUsuario && nomeUsuario !== 'Olá' ? `, ${nomeUsuario}` : ''}
          </span>

          <button
            type="button"
            aria-expanded={menuCidadesAberto}
            aria-haspopup="menu"
            onClick={() => setMenuCidadesAberto((aberto) => !aberto)}
            className="mt-0.5 flex max-w-full items-center gap-1 text-left text-[15px] font-extrabold text-white transition active:opacity-80"
          >
            <span className="truncate">📍 {cidadeAtual}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-white/85" />
          </button>

          {menuCidadesAberto && (
            <div
              role="menu"
              className="absolute left-0 z-50 mt-2 max-h-60 w-52 overflow-y-auto rounded-2xl border border-white/15 bg-[#B51218] dark:bg-[#2A1C18] py-1.5 shadow-xl"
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
                  className={'flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-bold transition hover:bg-white/10 ' + (cidadeAtual === cidade ? 'text-[var(--saboro-yellow)]' : 'text-white/95')}
                >
                  <span>{cidade}</span>
                  {cidadeAtual === cidade && <span>✓</span>}
                </button>
              ))}
              {cidadesDisponiveis.length === 0 && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuCidadesAberto(false);
                    onTrocarCidade('');
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-bold text-white/90 hover:bg-white/10"
                >
                  Escolher bairro de entrega
                </button>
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
    </header>
  );
}
