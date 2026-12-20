import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ContactEmail, PublicShell } from '@/features/public/public-shell';

export const metadata: Metadata = {
  title: 'Ajuda',
  description:
    'Como usar a Ordely: pedidos, lista de compras, entrega, pagamentos, equipe e dados.',
};

// As regras vêm do PRODUCT §6; mudar a regra lá é mudar o texto aqui.
const topics: { id: string; title: string; items: [string, ReactNode][] }[] = [
  {
    id: 'comecar',
    title: 'Começar',
    items: [
      [
        'Criar a conta e a loja',
        'Crie a conta com e-mail e senha ou com o Google e dê um nome à loja. A moeda em que você vende é escolhida aí. Enquanto a loja não tem pedidos, o painel mostra os primeiros passos, na ordem.',
      ],
      [
        'Esqueci a senha',
        'Na entrada, "Esqueci a senha" envia um link para o seu e-mail. Quem entra pelo Google não precisa de senha.',
      ],
    ],
  },
  {
    id: 'pedidos',
    title: 'Pedidos',
    items: [
      [
        'Registrar um pedido',
        'Em "Novo pedido", escolha ou crie o cliente e os produtos, só com o nome. O pedido já sai confirmado; "Salvar como rascunho" guarda sem gerar compra. Um adiantamento pode entrar no mesmo passo.',
      ],
      [
        'Mudar ou cancelar',
        'O rascunho muda à vontade. No pedido confirmado, tudo fica no histórico, e a quantidade não desce abaixo do que já foi comprado para ele nem do que já foi entregue. Cancelar só vale sem nada entregue; o que já tinha sido comprado vira sobra.',
      ],
      [
        'Mandar para o cliente',
        '"Enviar proposta" abre o WhatsApp com os itens, o total, o que foi pago e o saldo. Na ficha do cliente, "Enviar saldo" faz o mesmo com tudo o que ele deve. A saudação e o rodapé (a chave Pix, por exemplo) ficam nas configurações.',
      ],
    ],
  },
  {
    id: 'compras',
    title: 'Lista de compras',
    items: [
      [
        'Montar a lista',
        'Em Compras, "Nova lista" junta tudo o que os pedidos confirmados esperam e não está em outra lista aberta. Dê o nome da viagem ou do fornecedor e tire o que não vai comprar agora.',
      ],
      [
        'Registrar o que comprou',
        'Cada compra leva quantidade, custo e moeda, com a cotação do dia sugerida. "Registrar várias compras" preenche todos os produtos que faltam para você só digitar as quantidades. As unidades vão sozinhas para os pedidos, do mais antigo ao mais novo.',
      ],
      [
        'Sobras',
        'O que foi comprado além dos pedidos, ou sobrou de um cancelamento, fica em Compras, Sobras, e pode ser usado no próximo pedido.',
      ],
      [
        'Fechar a lista',
        '"Fechar lista" devolve o que não foi comprado para a próxima. A lista fechada fica só para consulta.',
      ],
    ],
  },
  {
    id: 'entrega-e-pagamento',
    title: 'Entrega e pagamento',
    items: [
      [
        'Entregar',
        '"Confirmar entrega", no pedido, entrega tudo o que já foi comprado para ele; diminua as quantidades para entregar em partes. Uma entrega errada pode ser desfeita.',
      ],
      [
        'Receber',
        'Registre cada pagamento no pedido, com a forma e a data. Um pagamento não se edita: para corrigir, registre um estorno. Nos primeiros 10 minutos, um pagamento digitado errado ainda pode ser excluído.',
      ],
      [
        'Cliente que paga vários pedidos de uma vez',
        'Na ficha do cliente, "Receber" reparte o valor entre os pedidos com saldo, do mais antigo ao mais novo, e você ajusta antes de confirmar.',
      ],
      [
        'Link de pagamento',
        'O Proprietário conecta o Mercado Pago, a InfinitePay ou o Ton em Configurações, e o dinheiro cai direto na conta da loja. No pedido confirmado, "Link de pagamento" gera o endereço para enviar pelo WhatsApp, com o saldo ou um sinal. O cliente paga com Pix ou cartão e o pagamento entra no pedido sozinho. No Ton, você cria o link no app dele, cola no pedido e registra o pagamento quando o dinheiro cair.',
      ],
    ],
  },
  {
    id: 'equipe',
    title: 'Equipe',
    items: [
      [
        'Perfis',
        'Proprietário e Gerente veem e fazem tudo; só o Proprietário cuida da assinatura e da exclusão da loja. O Vendedor registra pedidos, entregas e pagamentos, sem ver custo nem lucro. O Comprador cuida das compras e vê os pedidos sem mudá-los.',
      ],
      [
        'Convidar e tirar acesso',
        'Em Configurações, Equipe, o convite vai por e-mail ou pelo WhatsApp. Desativar uma pessoa tira o acesso na hora e mantém o nome dela no histórico.',
      ],
    ],
  },
  {
    id: 'dados',
    title: 'Seus dados',
    items: [
      [
        'Exportar',
        'Em Configurações, Plano, o Proprietário baixa em "Exportar meus dados" um arquivo com tudo o que a loja registrou, sem as fotos, mesmo com a assinatura vencida. A lista de compras, os movimentos do mês e o que há a receber também saem em planilha do Excel nas próprias telas.',
      ],
      [
        'Excluir',
        <>
          Para excluir a conta ou a loja, escreva para <ContactEmail />. Os detalhes estão na
          política de privacidade.
        </>,
      ],
    ],
  },
];

export default function HelpPage() {
  return (
    <PublicShell>
      <h1 className="text-[26px] font-semibold leading-tight tracking-tight">Ajuda</h1>
      <p className="mt-1 max-w-[560px] text-text-muted">
        O caminho de um pedido, do registro ao dinheiro recebido. Não achou o que procura? Escreva
        para <ContactEmail />.
      </p>
      <nav aria-label="Assuntos" className="mt-6 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
        {topics.map((topic) => (
          <a key={topic.id} href={`#${topic.id}`} className="py-1 font-medium text-accent-text">
            {topic.title}
          </a>
        ))}
      </nav>
      <div className="mt-10 flex flex-col gap-10">
        {topics.map((topic) => (
          <section key={topic.id} id={topic.id} aria-labelledby={`${topic.id}-titulo`}>
            <h2
              id={`${topic.id}-titulo`}
              className="border-b border-border pb-2 text-[17px] font-semibold"
            >
              {topic.title}
            </h2>
            <dl className="mt-4 flex flex-col gap-5">
              {topic.items.map(([question, answer]) => (
                <div key={question}>
                  <dt className="font-medium">{question}</dt>
                  <dd className="mt-1 text-[15px] leading-relaxed text-text-muted">{answer}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </PublicShell>
  );
}
