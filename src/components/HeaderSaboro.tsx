import React, { useState } from 'react';
import { Bell, ChevronDown, Crown, Megaphone, X } from 'lucide-react';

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
  const [menuCidadesAberto, setMenuCidadesAberto] = useState(false);

  const obterSaudacao = () => {
    const hora = new Date().getHours();
    if (hora < 12) return 'Bom dia';
    if (hora < 18) return 'Boa tarde';
    return 'Boa noite';
  };

  return (
    <header className="relative z-30 space-y-3.5 rounded-b-3xl bg-[#181512] px-4 pb-5 pt-4 text-white shadow-md">
      <div className="flex items-center justify-between gap-3">
        <div className="relative min-w-0">
          <span className="block text-xs font-medium text-gray-400">
            {obterSaudacao()}, {nomeUsuario}
          </span>
          <button
            type="button"
            aria-expanded={menuCidadesAberto}
            onClick={() => setMenuCidadesAberto((aberto) => !aberto)}
            className="mt-0.5 flex max-w-[210px] items-center gap-1 text-left text-[15px] font-extrabold text-white transition active:opacity-80"
          >
            <span className="truncate">📍 {cidadeAtual}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-gray-400" />
          </button>

          {menuCidadesAberto && (
            <div className="absolute left-0 z-50 mt-2 max-h-60 w-48 overflow-y-auto rounded-2xl border border-white/10 bg-[#24201C] py-1.5 shadow-xl">
              {cidadesDisponiveis.map((cidade) => (
                <button
                  key={cidade}
                  type="button"
                  onClick={() => {
                    onTrocarCidade(cidade);
                    setMenuCidadesAberto(false);
                  }}
                  className={'flex w-full items-center justify-between px-3.5 py-2 text-left text-xs font-bold hover:bg-white/5 ' + (cidadeAtual === cidade ? 'text-[#F97316]' : 'text-gray-200')}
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
            aria-label="Clube Saborô e cupons"
            onClick={onAbrirClube}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-orange-500/20 bg-[#2B2118] transition hover:bg-[#382A1E] active:scale-95"
          >
            <Crown className="h-5 w-5 fill-[#F97316]/20 text-[#F97316]" />
          </button>
          <button
            type="button"
            aria-label={notificacoesNaoLidas > 0 ? `Notificações, ${notificacoesNaoLidas} não lidas` : 'Notificações'}
            onClick={onAbrirNotificacoes}
            className="relative flex h-11 w-11 items-center justify-center rounded-full bg-[#26221E] transition hover:bg-[#322D28] active:scale-95"
          >
            <Bell className="h-5 w-5 text-white" />
            {notificacoesNaoLidas > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[11px] font-extrabold text-white shadow-sm">
                {notificacoesNaoLidas > 99 ? '99+' : notificacoesNaoLidas}
              </span>
            )}
          </button>
        </div>
      </div>

      {mostrarBannerCupom && (
        <div className="relative pt-1">
          <div className="absolute -top-0.5 right-[68px] h-3.5 w-3.5 rotate-45 rounded-xs bg-[#332214]" />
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
            className="relative flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-orange-500/25 bg-gradient-to-r from-[#2D1F14] to-[#3A2414] px-4 py-3 transition active:scale-[0.99]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EA580C]/20">
                <Megaphone className="-rotate-12 h-4 w-4 text-[#F97316]" />
              </div>
              <p className="text-[13px] font-bold leading-snug text-[#FDBA74]">
                Confira os cupons disponíveis para pedir hoje!
              </p>
            </div>
            <button
              type="button"
              aria-label="Fechar aviso de cupons"
              onClick={(event) => {
                event.stopPropagation();
                setMostrarBannerCupom(false);
              }}
              className="shrink-0 p-1 text-gray-400 transition hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
