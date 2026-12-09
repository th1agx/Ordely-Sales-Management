/**
 * Há cobrança de verdade? Enquanto não houver provedor de assinatura (T4, ROADMAP E12), nada é
 * cobrado: o plano não pode ser contratado e nenhum aviso de cobrança pode sair. Quem integrar o
 * provedor muda este valor, e a tela do plano e o aviso por e-mail passam a valer juntos.
 */
export const billingActive = (): boolean => false;
