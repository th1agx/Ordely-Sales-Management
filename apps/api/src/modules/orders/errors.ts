import { ConflictException } from '@nestjs/common';

const MESSAGES = {
  ORDER_NOT_DRAFT: 'Este pedido já foi confirmado.',
  ORDER_CANCELLED: 'Este pedido está cancelado.',
  ORDER_NOT_PAYABLE: 'Só pedidos confirmados recebem pagamento.',
  ORDER_NOT_CONFIRMED: 'Só um pedido confirmado recebe devolução.',
  RETURN_TOO_MANY: 'A devolução passa do que foi entregue.',
  RETURN_ALL_USE_CANCEL: 'Devolveu tudo: use a devolução do pedido inteiro.',
  RETURN_REFUND_TOO_MUCH: 'O estorno passa do valor que pode ser devolvido.',
  ORDER_HAS_DELIVERIES: 'Um pedido com itens entregues não pode ser cancelado.',
  ORDER_ITEM_BELOW_DELIVERED: 'A quantidade não pode ficar abaixo do que já foi entregue.',
  ORDER_ITEM_BELOW_ALLOCATED: 'Desfaça a alocação antes de diminuir esta quantidade.',
  ORDER_ITEM_IN_USE: 'Desfaça a alocação antes de remover este item.',
  ORDER_ITEM_DELIVERED: 'O preço de um item entregue não muda.',
  TOTAL_BELOW_PAID: 'O total ficaria abaixo do valor já pago. Registre antes um estorno.',
  PAYMENT_ABOVE_BALANCE: 'O pagamento é maior que o saldo do pedido.',
  RECEIPT_ABOVE_BALANCE: 'O valor é maior que a soma dos saldos em aberto deste cliente.',
  RECEIPT_SHARES_MISMATCH: 'A soma dos pedidos precisa ser igual ao valor recebido.',
  RECEIPT_ORDER_NOT_OPEN: 'Um dos pedidos não é deste cliente ou não tem saldo em aberto.',
  REFUND_ABOVE_PAYMENT: 'O estorno é maior que o que resta deste pagamento.',
  PAYMENT_DELETE_EXPIRED: 'O prazo para excluir passou. Registre um estorno.',
  PAYMENT_HAS_REFUNDS: 'Este pagamento tem estorno e não pode ser excluído.',
  REFUND_NOT_VIA_PROVIDER:
    'Este pagamento não foi feito pelo link, então não dá para devolvê-lo por aqui.',
  PROVIDER_REFUND_FAILED:
    'O Mercado Pago não aceitou a devolução. Confira o saldo e o prazo na conta da loja e tente de novo.',
  CANCEL_NEEDS_DECISION: 'Há valor pago: escolha estornar ou manter com um motivo.',
  ORDER_NOT_DELIVERABLE: 'Só pedidos confirmados recebem entrega.',
  NOTHING_TO_DELIVER: 'Não há unidades compradas esperando entrega.',
  DELIVERY_ABOVE_ALLOCATED: 'Só dá para entregar o que já foi comprado para o pedido.',
  DELIVERY_ALREADY_REVERTED: 'Esta entrega já foi desfeita.',
  RELEASE_ABOVE_ALLOCATED: 'Só dá para liberar unidades compradas e ainda não entregues.',
  IDEMPOTENCY_CONFLICT: 'Esta chave de repetição já foi usada em outra operação.',
} as const;

export const conflict = (code: keyof typeof MESSAGES) =>
  new ConflictException({ code, message: MESSAGES[code] });
