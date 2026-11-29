import React, { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';

type Destaque = {
  id: string;
  lojaId: string;
  lojaNome?: string;
  cidade?: string;
  bannerUrl?: string;
  descontoTexto?: string;
  icone?: string;
  ativo?: boolean;
  expiraEm?: string;
};

type Props = {
  onSelecionarLoja?: (lojaId: string) => void;
};

export function RestaurantesDestaqueCarousel({ onSelecionarLoja }: Props) {
  const [destaques, setDestaques] = useState<Destaque[]>([]);

  useEffect(() => {
    const atualizarAtivos = (items: Destaque[]) => {
      const agora = Date.now();
      setDestaques(
        items
          .filter((item) => {
            if (!item.ativo || !item.lojaId || !item.bannerUrl || !item.expiraEm) return false;
            const expiracao = Date.parse(item.expiraEm);
            return Number.isFinite(expiracao) && expiracao > agora;
          })
          .sort((a, b) => Date.parse(a.expiraEm || '') - Date.parse(b.expiraEm || ''))
      );
    };

    let documentos: Destaque[] = [];
    const unsubscribe = onSnapshot(
      collection(db, 'destaques_ativos'),
      (snapshot) => {
        documentos = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        })) as Destaque[];
        atualizarAtivos(documentos);
      },
      (error) => {
        console.error('Erro ao carregar restaurantes em destaque:', error);
        setDestaques([]);
      }
    );

    // Remove da tela destaques que expirarem enquanto o app estiver aberto.
    const timer = window.setInterval(() => atualizarAtivos(documentos), 60_000);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
  }, []);

  if (destaques.length === 0) return null;

  return (
    <section className="space-y-2.5" aria-label="Restaurantes em destaque">
      <h2 className="px-1 text-base font-extrabold text-gray-900">
        Restaurantes em destaque
      </h2>

      <div className="scrollbar-none flex snap-x gap-3 overflow-x-auto px-1 pb-2">
        {destaques.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelecionarLoja?.(item.lojaId)}
            className="group relative h-[126px] w-[172px] shrink-0 snap-start overflow-hidden rounded-2xl bg-[#14110F] text-center shadow-sm transition active:scale-95"
            aria-label={`Abrir ${item.lojaNome || 'restaurante em destaque'}`}
          >
            <img
              src={item.bannerUrl}
              alt=""
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover opacity-55 transition duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/60" />

            <div className="absolute right-0 top-0 rounded-bl-xl bg-[#DC2626] px-2.5 py-1.5 leading-none text-white shadow-sm">
              <span className="block text-sm font-black">{item.descontoTexto || '50%'}</span>
              <span className="mt-0.5 block text-[10px] font-bold uppercase">OFF</span>
            </div>

            <div className="relative z-10 flex h-full flex-col items-center justify-center px-3 pt-2">
              <span className="mb-0.5 text-base leading-none drop-shadow">{item.icone || '🔥'}</span>
              <h3 className="line-clamp-2 text-base font-extrabold leading-tight text-amber-400 drop-shadow">
                {item.lojaNome || 'Saborô'}
              </h3>
              <span className="mt-0.5 text-xs font-medium text-gray-200 drop-shadow">
                {item.cidade || 'Balsas'}
              </span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
