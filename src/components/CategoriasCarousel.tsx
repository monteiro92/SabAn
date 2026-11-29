import React from 'react';
import type { CategoryKey } from '../types/saboro';

type Categoria = {
  id: CategoryKey;
  nome: string;
  iconeUrl: string;
  bgCard: string;
};

const CATEGORIAS_ATUAIS: Categoria[] = [
  {
    id: 'Lanches',
    nome: 'Lanches',
    iconeUrl: 'https://cdn-icons-png.flaticon.com/512/3075/3075977.png',
    bgCard: 'bg-[#F4EFEA]',
  },
  {
    id: 'Pizzas',
    nome: 'Pizzas',
    iconeUrl: 'https://cdn-icons-png.flaticon.com/512/3595/3595458.png',
    bgCard: 'bg-[#F5EFE6]',
  },
  {
    id: 'Restaurantes',
    nome: 'Restaurantes',
    iconeUrl: 'https://cdn-icons-png.flaticon.com/512/3480/3480618.png',
    bgCard: 'bg-[#ECEFED]',
  },
  {
    id: 'Bebidas',
    nome: 'Bebidas',
    iconeUrl: 'https://cdn-icons-png.flaticon.com/512/2405/2405479.png',
    bgCard: 'bg-[#F3ECEC]',
  },
  {
    id: 'Todos',
    nome: 'Todos',
    iconeUrl: 'https://cdn-icons-png.flaticon.com/512/3258/3258522.png',
    bgCard: 'bg-[#F9EBEB]',
  },
];

type CategoriasCarouselProps = {
  categoriaAtiva?: CategoryKey;
  onSelecionarCategoria: (categoria: CategoryKey) => void;
};

export function CategoriasCarousel({
  categoriaAtiva = 'Todos',
  onSelecionarCategoria,
}: CategoriasCarouselProps) {
  return (
    <section className="py-2" aria-label="Categorias de restaurantes">
      <div className="flex items-start gap-3 overflow-x-auto px-1 pb-2 scrollbar-none">
        {CATEGORIAS_ATUAIS.map((cat) => {
          const selecionada = categoriaAtiva === cat.id;

          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelecionarCategoria(cat.id)}
              aria-pressed={selecionada}
              className="flex min-w-[68px] shrink-0 flex-col items-center group active:scale-95 transition"
            >
              <div
                className={`flex h-16 w-16 items-center justify-center rounded-full p-2.5 transition ${cat.bgCard} ${
                  selecionada
                    ? 'ring-[2.5px] ring-[#DC2626] shadow-sm'
                    : 'hover:brightness-95'
                }`}
              >
                <img
                  src={cat.iconeUrl}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  className="h-10 w-10 object-contain drop-shadow-sm transition duration-200 group-hover:scale-110"
                />
              </div>

              <span
                className={`mt-1.5 text-center text-[12px] leading-tight ${
                  selecionada
                    ? 'font-extrabold text-[#DC2626]'
                    : 'font-semibold text-gray-800'
                }`}
              >
                {cat.nome}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
