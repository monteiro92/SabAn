import React, { useState } from 'react';
import { Zap, X, Check } from 'lucide-react';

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
        className="fixed bottom-20 right-3 z-40 w-9 h-9 rounded-full bg-[#EA580C] text-white shadow-md border-2 border-white flex items-center justify-center active:scale-95 transition"
      >
        <Zap className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
      </button>
    );
  }

  const handleCliquePrincipal = () => {
    const novoEstado = !ativo;
    onAlternarFiltro(novoEstado);
    if (novoEstado) onRolarParaLojas?.();
  };

  return (
    <div className="fixed bottom-20 right-3.5 z-40 flex flex-col items-end">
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
        className={`w-[54px] h-[54px] rounded-full border-2 border-white shadow-lg flex flex-col items-center justify-center text-center leading-none transition-all duration-200 active:scale-90 ${
          ativo
            ? 'bg-[#15803D] ring-2 ring-emerald-500/30'
            : 'bg-gradient-to-br from-[#EA580C] to-[#DC2626] hover:brightness-105'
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
            <Zap className="w-3.5 h-3.5 fill-amber-300 text-amber-300 mb-0.5" />
            <span className="font-black text-[8px] text-white uppercase tracking-tight leading-none">
              FOME
            </span>
            <span className="mt-0.5 bg-amber-300 text-gray-950 font-black text-[7.5px] px-1 py-[1px] rounded-full">
              20m
            </span>
          </>
        )}
      </button>
    </div>
  );
}
