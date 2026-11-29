import React, { useState } from 'react';
import { Bike, CheckCircle2, Clock, MessageCircle, XCircle } from 'lucide-react';
import { formatBRL } from '../data/saboroData';
import { updateFirestoreOrderStatus } from '../firebase';
import { AdminOrderLifecycleStatus, BranchOrderStatus } from '../types/saboro';
import { gerarLinkWhatsAppPedido } from '../utils/whatsappOrder';

export interface AdminOrderCardPedido {
  id: string;
  codigo: string;
  clienteNome: string;
  clienteTelefone: string;
  resumoItens: string;
  formaPagamento: string;
  endereco?: string;
  horario?: string;
  total?: number;
  status: BranchOrderStatus;
}

interface AdminOrderCardProps {
  pedido: AdminOrderCardPedido;
  lojaNome: string;
  onStatusChange: (orderId: string, novoStatus: AdminOrderLifecycleStatus) => void;
  onToast: (msg: string) => void;
}

export function normalizeAdminOrderStatus(
  status: BranchOrderStatus
): AdminOrderLifecycleStatus {
  if (status === 'novo' || status === 'aguardando_pix') return 'aguardando_pix';
  if (status === 'preparo' || status === 'pix_recebido') return 'pix_recebido';
  if (status === 'entrega' || status === 'em_rota') return 'em_rota';
  if (status === 'concluido') return 'concluido';
  if (status === 'recusado') return 'recusado';
  return 'aguardando_pix';
}

export const AdminOrderCard: React.FC<AdminOrderCardProps> = ({
  pedido,
  lojaNome,
  onStatusChange,
  onToast,
}) => {
  const [loading, setLoading] = useState(false);

  const normalizedStatus = normalizeAdminOrderStatus(pedido.status);
  const cleanId = pedido.id.replace(/^#/, '').trim();
  const cleanCodigo = pedido.codigo.replace(/^#/, '').trim();

  const waPayload = {
    id: cleanId,
    codigo: cleanCodigo,
    clienteNome: pedido.clienteNome,
    clienteTelefone: pedido.clienteTelefone,
    lojaNome,
  };

  const waPixUrl = gerarLinkWhatsAppPedido(waPayload, 'pix_recebido');
  const waRotaUrl = gerarLinkWhatsAppPedido(waPayload, 'em_rota');

  const atualizarStatus = async (novoStatus: AdminOrderLifecycleStatus) => {
    if (loading) return;
    setLoading(true);
    try {
      onStatusChange(pedido.id, novoStatus);
      await updateFirestoreOrderStatus(cleanId, novoStatus);
    } catch (error) {
      console.error('Erro ao atualizar pedido:', error);
      onToast('Status atualizado localmente. Sincronize com o Google no topo do painel.');
    } finally {
      setLoading(false);
    }
  };

  const badges: Record<AdminOrderLifecycleStatus, { texto: string; cor: string }> = {
    aguardando_pix: { texto: 'Aguardando PIX', cor: 'bg-amber-100 text-amber-800' },
    pix_recebido: {
      texto: 'PIX Recebido • Em Preparo',
      cor: 'bg-emerald-100 text-emerald-800',
    },
    em_rota: { texto: 'Em rota de entrega', cor: 'bg-sky-100 text-sky-800' },
    concluido: { texto: 'Concluído', cor: 'bg-gray-100 text-gray-600' },
    recusado: { texto: 'Recusado', cor: 'bg-red-100 text-red-700' },
  };

  const badgeAtual = badges[normalizedStatus];

  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-3">
      {/* Cabeçalho do Card */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-bold text-gray-900 text-base truncate">
            {pedido.clienteNome}
          </h3>
          <p className="text-xs text-gray-500 tabular-nums">
            Pedido #{cleanCodigo} • {pedido.horario || 'Agora mesmo'}
          </p>
        </div>
        <span
          className={`text-xs font-semibold px-3 py-1 rounded-full shrink-0 ${badgeAtual.cor}`}
        >
          {badgeAtual.texto}
        </span>
      </div>

      {/* Resumo dos Itens e Pagamento */}
      <div className="bg-gray-50 rounded-xl p-3 text-sm space-y-1 text-gray-700">
        <p>
          <span className="text-gray-500">Item:</span>{' '}
          <strong>{pedido.resumoItens}</strong>
        </p>
        <p className="flex items-center justify-between gap-2 flex-wrap">
          <span>
            <span className="text-gray-500">Forma:</span>{' '}
            <strong className="text-[#D94E1F]">{pedido.formaPagamento}</strong>
          </span>
          {typeof pedido.total === 'number' && (
            <strong className="text-gray-900 tabular-nums">
              {formatBRL(pedido.total)}
            </strong>
          )}
        </p>
        {pedido.endereco && (
          <p className="text-xs text-gray-500 pt-1">📍 {pedido.endereco}</p>
        )}
      </div>

      {/* Botões de Ação Dinâmicos */}
      <div className="pt-1 flex flex-col gap-2">
        {normalizedStatus === 'aguardando_pix' && (
          <div className="flex gap-2">
            <a
              href={waPixUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void atualizarStatus('pix_recebido')}
              aria-disabled={loading}
              className={`flex-1 bg-[#15803D] hover:bg-[#166534] text-white font-semibold py-2.5 px-4 rounded-xl text-sm flex items-center justify-center gap-2 transition active:scale-95 min-h-[42px] ${
                loading ? 'opacity-60 pointer-events-none' : ''
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Confirmar PIX + WhatsApp</span>
            </a>
            <button
              type="button"
              disabled={loading}
              onClick={() => void atualizarStatus('recusado')}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-100 transition flex items-center justify-center gap-1.5 min-h-[42px]"
            >
              <XCircle className="w-4 h-4 text-red-500 shrink-0" />
              <span>Recusar</span>
            </button>
          </div>
        )}

        {normalizedStatus === 'pix_recebido' && (
          <a
            href={waRotaUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => void atualizarStatus('em_rota')}
            aria-disabled={loading}
            className={`w-full bg-[#EA580C] hover:bg-[#C2410C] text-white font-semibold py-2.5 px-4 rounded-xl text-sm flex items-center justify-center gap-2 transition active:scale-95 min-h-[42px] ${
              loading ? 'opacity-60 pointer-events-none' : ''
            }`}
          >
            <Bike className="w-4 h-4 shrink-0" />
            <span>Enviar Rota (WhatsApp)</span>
          </a>
        )}

        {normalizedStatus === 'em_rota' && (
          <div className="flex gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void atualizarStatus('concluido')}
              className="flex-1 bg-[#15803D] hover:bg-[#166534] text-white font-semibold py-2.5 px-4 rounded-xl text-sm transition active:scale-95 min-h-[42px]"
            >
              Concluir Entrega
            </button>
            <a
              href={waRotaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2.5 rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 flex items-center justify-center min-h-[42px]"
              title="Reenviar link no WhatsApp"
              aria-label="Reenviar link no WhatsApp"
            >
              <MessageCircle className="w-4 h-4 text-[#15803D]" />
            </a>
          </div>
        )}

        {(normalizedStatus === 'concluido' || normalizedStatus === 'recusado') && (
          <div className="flex items-center justify-between text-xs font-semibold text-gray-500 px-1 pt-0.5">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {normalizedStatus === 'concluido'
                ? 'Entrega finalizada'
                : 'Pedido recusado'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
