import React from 'react';

export type OfertaEntregaGratis = {
  id: string;
  lojaId: string;
  titulo: string;
  precoPromo: string;
  precoOriginal?: string | null;
  tempo: string;
  entregaGratis: boolean;
  destaque?: boolean;
  imagemUrl: string;
};

type VitrineEntregaGratisProps = {
  itens?: OfertaEntregaGratis[];
  onSelecionarItem?: (item: OfertaEntregaGratis) => void;
  onVerMais?: () => void;
};

export function VitrineEntregaGratis({
  itens = [],
  onSelecionarItem,
  onVerMais,
}: VitrineEntregaGratisProps) {
  if (itens.length === 0) return null;

  return (
    <section className="space-y-3 py-3" aria-label="Itens com entrega grátis">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[17px] font-extrabold tracking-tight text-gray-900">
          Tudo com entrega grátis
        </h2>
        <button
          type="button"
          onClick={onVerMais}
          className="text-xs font-bold text-[#EA580C] transition hover:text-[#C2410C]"
        >
          Ver mais
        </button>
      </div>

      <div className="grid auto-cols-[276px] grid-flow-col grid-rows-2 gap-x-4 gap-y-3.5 overflow-x-auto snap-x px-1 pb-2 scrollbar-none">
        {itens.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelecionarItem?.(item)}
            className="group flex snap-start items-center gap-3 text-left transition active:scale-[0.98]"
          >
            <div className="relative h-[74px] w-[82px] shrink-0 overflow-hidden rounded-2xl bg-gray-100 shadow-sm">
              <img
                src={item.imagemUrl}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
              />
              {item.destaque && (
                <span className="absolute right-1.5 top-1.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[9px] font-extrabold text-white backdrop-blur-sm">
                  Top
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-0.5">
              <h3 className="line-clamp-2 text-[13px] font-bold leading-snug text-gray-900">
                {item.titulo}
              </h3>
              <div className="flex items-baseline gap-1.5">
                <span className="text-[13px] font-extrabold text-gray-900">
                  {item.precoPromo}
                </span>
                {item.precoOriginal && (
                  <span className="text-[11px] text-gray-400 line-through">
                    {item.precoOriginal}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 text-[11px] font-medium text-gray-500">
                <span>{item.tempo}</span>
                <span>•</span>
                <span className="font-bold text-[#15803D]">
                  {item.entregaGratis ? 'Grátis' : 'Entrega'}
                </span>
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
