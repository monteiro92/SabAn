import React, { useState } from 'react';
import { Check, X, Zap } from 'lucide-react';

type BotaoFomeAgoraProps = {
  ativo: boolean;
  onAlternarFiltro: (ativo: boolean) => void;
  onRolarParaLojas?: () => void;
};

export function BotaoFomeAgora({
  ativo,
  onAlternarFiltro,
  onRolarParaLojas,
}: BotaoFomeAgoraProps) {
  const [minimizado, setMinimizado] = useState(false);

  if (minimizado) {
    return (
      <button
        type="button"
        onClick={() => setMinimizado(false)}
        title="Mostrar filtro Fome Agora"
        aria-label="Mostrar filtro Fome Agora"
        className="fixed bottom-20 right-3 z-40 w-10 h-10 rounded-full bg-[#EA580C] text-white shadow-lg border-2 border-white flex items-center justify-center active:scale-95 transition"
      >
        <Zap className="w-4 h-4 fill-amber-300 text-amber-300" />
      </button>
    );
  }

  const handleCliquePrincipal = () => {
    const novoEstado = !ativo;
    onAlternarFiltro(novoEstado);
    if (novoEstado) onRolarParaLojas?.();
  };

  return (
    <div className="fixed bottom-20 right-4 z-40 flex flex-col items-end">
      <button
        type="button"
        aria-label="Minimizar botão Fome Agora"
        onClick={(event) => {
          event.stopPropagation();
          setMinimizado(true);
        }}
        className="mb-[-10px] mr-[-2px] z-10 w-5 h-5 rounded-full bg-gray-900/85 text-white flex items-center justify-center shadow-xs hover:bg-gray-900 transition"
      >
        <X className="w-3 h-3" />
      </button>

      <button
        type="button"
        onClick={handleCliquePrincipal}
        aria-pressed={ativo}
        aria-label={ativo ? 'Desativar filtro de lojas até 25 minutos' : 'Mostrar lojas com entrega em até 25 minutos'}
        className={`w-[74px] h-[74px] rounded-full border-[3px] border-white shadow-xl flex flex-col items-center justify-center text-center leading-none transition-all duration-200 active:scale-90 ${
          ativo
            ? 'bg-[#15803D] ring-4 ring-emerald-500/30'
            : 'bg-gradient-to-br from-[#EA580C] to-[#DC2626] hover:brightness-105'
        }`}
      >
        {ativo ? (
          <>
            <Check className="w-4 h-4 text-white mb-0.5" />
            <span className="font-black text-[10px] text-white uppercase tracking-tight">
              RÁPIDAS
            </span>
            <span className="mt-0.5 bg-white text-[#15803D] font-extrabold text-[9px] px-1.5 py-0.5 rounded-full">
              ATIVO
            </span>
          </>
        ) : (
          <>
            <Zap className="w-4 h-4 fill-amber-300 text-amber-300 mb-0.5 animate-pulse" />
            <span className="font-black text-[10px] text-white uppercase tracking-tight leading-[1.05]">
              FOME
              <br />
              AGORA
            </span>
            <span className="mt-1 bg-amber-300 text-gray-950 font-black text-[8.5px] px-1.5 py-0.5 rounded-full">
              ⚡ ATÉ 25 MIN
            </span>
          </>
        )}
      </button>
    </div>
  );
}
