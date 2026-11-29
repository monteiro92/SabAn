import React, { useEffect, useState } from 'react';

export interface DadosEntregaSaboro {
  nome: string;
  whatsapp: string;
  bairroCidade: string;
  enderecoNumero: string;
  referencia: string;
}

interface FormularioEntregaSaboroProps {
  dadosIniciais?: Partial<DadosEntregaSaboro>;
  onAlterarDados: (dados: DadosEntregaSaboro) => void;
  onOpenNeighborhoodModal: () => void;
}

const formatarWhatsapp = (valor: string) => {
  const nums = valor.replace(/\\D/g, '').slice(0, 11);
  if (nums.length <= 2) return nums;
  if (nums.length <= 7) return `(${nums.slice(0, 2)}) ${nums.slice(2)}`;
  return `(${nums.slice(0, 2)}) ${nums.slice(2, 7)}-${nums.slice(7)}`;
};

export const FormularioEntregaSaboro: React.FC<FormularioEntregaSaboroProps> = ({
  dadosIniciais = {},
  onAlterarDados,
  onOpenNeighborhoodModal,
}) => {
  const [form, setForm] = useState<DadosEntregaSaboro>({
    nome: dadosIniciais.nome || '',
    whatsapp: dadosIniciais.whatsapp || '',
    bairroCidade: dadosIniciais.bairroCidade || '',
    enderecoNumero: dadosIniciais.enderecoNumero || '',
    referencia: dadosIniciais.referencia || '',
  });

  useEffect(() => {
    setForm((atual) => ({ ...atual, bairroCidade: dadosIniciais.bairroCidade || '' }));
  }, [dadosIniciais.bairroCidade]);

  const atualizarCampo = (campo: keyof DadosEntregaSaboro, valor: string) => {
    const valorFinal = campo === 'whatsapp' ? formatarWhatsapp(valor) : valor;
    setForm((atual) => {
      const novoForm = { ...atual, [campo]: valorFinal };
      onAlterarDados(novoForm);
      return novoForm;
    });
  };

  return (
    <section className="bg-white rounded-3xl p-4 shadow-sm border border-gray-100 space-y-3">
      <h2 className="font-extrabold text-gray-900 text-[16px] tracking-tight">
        Entrega e Seus Dados
      </h2>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1 min-w-0">
          <label className="text-[11px] font-bold text-gray-600 block pl-1" htmlFor="entrega-nome">
            Seu Nome *
          </label>
          <input
            id="entrega-nome"
            type="text"
            required
            autoComplete="name"
            placeholder="Ex: Maria Silva"
            value={form.nome}
            onChange={(e) => atualizarCampo('nome', e.target.value)}
            className="w-full min-w-0 bg-gray-100/90 border border-gray-200/80 focus:border-[#D92027] focus:bg-white rounded-2xl px-3 py-2.5 text-[13px] font-semibold text-gray-900 outline-none transition"
          />
        </div>

        <div className="space-y-1 min-w-0">
          <label className="text-[11px] font-bold text-gray-600 block pl-1" htmlFor="entrega-whatsapp">
            WhatsApp *
          </label>
          <input
            id="entrega-whatsapp"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            maxLength={15}
            required
            placeholder="(99) 99999-9999"
            value={form.whatsapp}
            onChange={(e) => atualizarCampo('whatsapp', e.target.value)}
            className="w-full min-w-0 bg-gray-100/90 border border-gray-200/80 focus:border-[#D92027] focus:bg-white rounded-2xl px-3 py-2.5 text-[13px] font-semibold text-gray-900 outline-none transition"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1 min-w-0">
          <label className="text-[11px] font-bold text-gray-600 block pl-1" htmlFor="entrega-bairro">
            Bairro / Cidade *
          </label>
          <div className="relative">
            <input
              id="entrega-bairro"
              type="text"
              readOnly
              required
              value={form.bairroCidade}
              placeholder="Selecione o bairro"
              className="w-full min-w-0 bg-gray-100/90 border border-gray-200/80 rounded-2xl px-3 py-2.5 pr-8 text-[13px] font-semibold text-gray-900 outline-none"
            />
            <button
              type="button"
              onClick={onOpenNeighborhoodModal}
              aria-label="Alterar bairro e cidade"
              className="absolute inset-y-0 right-0 px-2 text-[#D92027] text-xs font-extrabold"
            >
              Alterar
            </button>
          </div>
        </div>

        <div className="space-y-1 min-w-0">
          <label className="text-[11px] font-bold text-gray-600 block pl-1" htmlFor="entrega-endereco">
            Rua e Número *
          </label>
          <input
            id="entrega-endereco"
            type="text"
            required
            autoComplete="street-address"
            placeholder="Rua Principal, 120"
            value={form.enderecoNumero}
            onChange={(e) => atualizarCampo('enderecoNumero', e.target.value)}
            className="w-full min-w-0 bg-gray-100/90 border border-gray-200/80 focus:border-[#D92027] focus:bg-white rounded-2xl px-3 py-2.5 text-[13px] font-semibold text-gray-900 outline-none transition"
          />
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-[11px] font-bold text-gray-600 block pl-1" htmlFor="entrega-referencia">
          Ponto de Referência (opcional)
        </label>
        <input
          id="entrega-referencia"
          type="text"
          autoComplete="address-line2"
          placeholder="Ex: Próximo à praça / portão preto"
          value={form.referencia}
          onChange={(e) => atualizarCampo('referencia', e.target.value)}
          className="w-full bg-gray-100/90 border border-gray-200/80 focus:border-[#D92027] focus:bg-white rounded-2xl px-3.5 py-2.5 text-[13px] font-medium text-gray-900 outline-none transition"
        />
      </div>
    </section>
  );
};
