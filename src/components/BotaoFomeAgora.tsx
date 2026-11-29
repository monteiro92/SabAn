import React, { useEffect, useState } from 'react';
import { Zap, X, Check } from 'lucide-react';

type BotaoFomeAgoraProps = {
  ativo: boolean;
  onAlternarFiltro: (ativo: boolean) => void;
  onRolarParaLojas?: () => void;
  temSacolaAtiva?: boolean;
};

export function BotaoFomeAgora({
  ativo,
  onAlternarFiltro,
  onRolarParaLojas,
  temSacolaAtiva = false,
}: BotaoFomeAgoraProps) {
  const [minimizado, setMinimizado] = useState(false);
  const [ocultoAoRolar, setOcultoAoRolar] = useState(false);

  useEffect(() => {
    let ultimaPosicao = window.scrollY;
    const aoRolar = () => {
      const posicaoAtual = window.scrollY;
      if (posicaoAtual > 80 && posicaoAtual > ultimaPosicao + 2) setOcultoAoRolar(true);
      else if (posicaoAtual < ultimaPosicao - 2) setOcultoAoRolar(false);
      ultimaPosicao = posicaoAtual;
    };
    window.addEventListener('scroll', aoRolar, { passive: true });
    return () => window.removeEventListener('scroll', aoRolar);
  }, []);

  const posicaoVertical = temSacolaAtiva
    ? 'bottom-[calc(156px+env(safe-area-inset-bottom,0px))] md:bottom-[calc(168px+env(safe-area-inset-bottom,0px))]'
    : 'bottom-[calc(104px+env(safe-area-inset-bottom,0px))] md:bottom-[calc(116px+env(safe-area-inset-bottom,0px))]';
  const estadoRolagem = ocultoAoRolar ? 'translate-x-8 opacity-0 pointer-events-none' : 'translate-x-0 opacity-100';

  if (minimizado) {
    return (
      <button
        type="button"
        onClick={() => setMinimizado(false)}
        title="Mostrar filtro Fome Agora"
        aria-label="Mostrar filtro Fome Agora"
        className={`fixed ${posicaoVertical} right-4 z-40 w-9 h-9 rounded-full bg-[var(--saboro-yellow)] text-[#241B19] shadow-md border-2 border-[var(--saboro-surface)] flex items-center justify-center active:scale-95 transition-all duration-300 ${estadoRolagem}`}
      >
        <Zap className="w-3.5 h-3.5 fill-[var(--saboro-red)] text-[var(--saboro-red)]" />
      </button>
    );
  }

  const handleCliquePrincipal = () => {
    const novoEstado = !ativo;
    onAlternarFiltro(novoEstado);
    if (novoEstado) onRolarParaLojas?.();
  };

  return (
    <div className={`fixed ${posicaoVertical} right-4 z-40 flex flex-col items-end transition-all duration-300 ${estadoRolagem}`}>
      <button
        type="button"
        aria-label="Minimizar botão Fome Agora"
        onClick={(event) => {
          event.stopPropagation();
          setMinimizado(true);
        }}
        className="mb-[-8px] mr-[-2px] z-10 w-4 h-4 rounded-full bg-gray-900/85 text-white flex items-center justify-center shadow-xs hover:bg-gray-900 transition"
      >
        <X className="w-2.5 h-2.5" />
      </button>

      <button
        type="button"
        onClick={handleCliquePrincipal}
        aria-pressed={ativo}
        aria-label={ativo ? 'Desativar filtro de lojas até 20 minutos' : 'Mostrar lojas com entrega em até 20 minutos'}
        className={`w-[54px] h-[54px] rounded-full border-2 border-[var(--saboro-surface)] shadow-lg flex flex-col items-center justify-center text-center leading-none transition-all duration-200 active:scale-90 ${
          ativo
            ? 'bg-[var(--saboro-green)]'
            : 'bg-[var(--saboro-yellow)] hover:brightness-105'
        }`}
      >
        {ativo ? (
          <>
            <Check className="w-3.5 h-3.5 text-white mb-0.5" />
            <span className="font-black text-[8px] text-white uppercase">
              ATIVO
            </span>
          </>
        ) : (
          <>
            <Zap className="w-3.5 h-3.5 fill-[var(--saboro-red)] text-[var(--saboro-red)] mb-0.5" />
            <span className="font-black text-[8px] text-[#241B19] uppercase tracking-tight leading-none">
              FOME
            </span>
            <span className="mt-0.5 bg-[var(--saboro-red)] text-white font-black text-[7.5px] px-1 py-[1px] rounded-full">
              20m
            </span>
          </>
        )}
      </button>
    </div>
  );
}
