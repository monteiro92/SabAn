import React, { useMemo, useState } from 'react';
import { Heart, Star, Zap, Ticket } from 'lucide-react';

export type LojaListaItem = {
  id: string;
  nome: string;
  nota: number;
  selo?: string;
  tempo: string;
  aberta: boolean;
  entregaGratis: boolean;
  taxaEntrega: string;
  cupomTexto?: string;
  icone: string;
  corFundo: string;
};

type ListaLojasSaboroProps = {
  lojas: LojaListaItem[];
  onAbrirLoja?: (loja: LojaListaItem) => void;
};

export function ListaLojasSaboro({ lojas, onAbrirLoja }: ListaLojasSaboroProps) {
  const [favoritos, setFavoritos] = useState<Record<string, boolean>>({});
  const lojasOrdenadas = useMemo(
    () => [...lojas].sort((a, b) => Number(b.aberta) - Number(a.aberta)),
    [lojas]
  );

  const alternarFavorito = (event: React.MouseEvent<HTMLButtonElement>, id: string) => {
    event.stopPropagation();
    setFavoritos((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="py-2 space-y-3" aria-label="Lista de lojas">
      <div className="flex items-center justify-between px-1">
        <h2 className="font-extrabold text-gray-900 text-[18px] tracking-tight">Lojas</h2>
        <span className="text-xs font-semibold text-gray-400">
          {lojas.length} {lojas.length === 1 ? 'disponível' : 'disponíveis'}
        </span>
      </div>

      {lojasOrdenadas.length === 0 ? (
        <div className="rounded-2xl border border-gray-100 bg-white p-6 text-center">
          <p className="text-sm font-bold text-gray-800">Nenhuma loja encontrada</p>
          <p className="mt-1 text-xs text-gray-500">Tente mudar a categoria ou limpar a busca.</p>
        </div>
      ) : (
        <div className="divide-y divide-gray-100">
          {lojasOrdenadas.map((loja) => {
            const favoritada = Boolean(favoritos[loja.id]);
            return (
              <div
                key={loja.id}
                role="button"
                tabIndex={0}
                onClick={() => onAbrirLoja?.(loja)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onAbrirLoja?.(loja);
                  }
                }}
                className={'py-3.5 px-1 flex items-start gap-3.5 cursor-pointer active:bg-gray-50 transition ' + (!loja.aberta ? 'opacity-70' : '')}
              >
                <div
                  className="relative w-[62px] h-[62px] rounded-full overflow-hidden border border-gray-200 shrink-0 shadow-sm flex items-center justify-center"
                  style={{ background: loja.corFundo }}
                  aria-hidden="true"
                >
                  <span className="text-[29px]">{loja.icone}</span>
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-bold text-gray-900 text-[14px] leading-snug line-clamp-1">
                      {loja.nome}
                    </h3>
                    {loja.selo && (
                      <span className="shrink-0 bg-gray-100 text-gray-600 text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                        {loja.selo}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="inline-flex items-center gap-0.5 font-extrabold text-gray-900">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      {loja.nota.toFixed(1)}
                    </span>
                    <span className="text-gray-400">•</span>
                    <span className={loja.aberta ? 'text-emerald-700 font-semibold' : 'text-gray-500 font-semibold'}>
                      {loja.aberta ? 'Aberta' : 'Fechada'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-gray-500 font-medium">
                    <span className="inline-flex items-center gap-0.5">
                      <Zap className="w-3 h-3 fill-gray-500 text-gray-500" />
                      {loja.tempo}
                    </span>
                    <span>•</span>
                    {loja.entregaGratis ? (
                      <strong className="text-[#15803D] font-bold">Entrega grátis</strong>
                    ) : (
                      <span>Entrega {loja.taxaEntrega}</span>
                    )}
                  </div>

                  {loja.cupomTexto && (
                    <div className="pt-0.5">
                      <span className="inline-flex items-center gap-1 bg-emerald-50 text-[#15803D] text-[11px] font-bold px-2 py-0.5 rounded-md">
                        <Ticket className="w-3 h-3" />
                        {loja.cupomTexto}
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  aria-label={favoritada ? 'Remover loja dos favoritos' : 'Favoritar loja'}
                  aria-pressed={favoritada}
                  onClick={(event) => alternarFavorito(event, loja.id)}
                  className="p-1.5 text-gray-400 hover:text-[#DC2626] transition shrink-0"
                >
                  <Heart className={'w-5 h-5 ' + (favoritada ? 'fill-[#DC2626] text-[#DC2626]' : '')} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
