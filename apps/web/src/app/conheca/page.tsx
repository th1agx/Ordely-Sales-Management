import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonClass } from '@/components/ui/button';
import { PublicShell } from '@/features/public/public-shell';

export const metadata: Metadata = {
  title: 'Conheça a Ordely',
  description:
    'Para quem vende sob encomenda: o pedido vira lista de compras, a compra volta ao pedido certo e o saldo de cada cliente fica à vista.',
};

// O fluxo do PRODUCT §1, na ordem em que acontece.
const flow: [string, string][] = [
  [
    'Pedido',
    'Registrado no meio da conversa, em menos de um minuto. O cliente e o produto são criados ali mesmo, só com o nome, e o adiantamento entra junto.',
  ],
  [
    'Lista de compras',
    'Junta os pedidos de uma viagem ou de um fornecedor e diz quanto comprar de cada produto, para quem e quanto deve custar.',
  ],
  [
    'Compra',
    'Em qualquer moeda, com a cotação do dia já sugerida. Cada unidade comprada vai sozinha para o pedido mais antigo que espera por ela.',
  ],
  [
    'Entrega',
    'Dentro do pedido, inteira ou em partes. O que sobrou fica separado, pronto para o próximo pedido.',
  ],
  [
    'Recebimento',
    'Pix, dinheiro ou cartão, em quantas vezes for. O saldo de cada pedido e de cada cliente está sempre certo, e o lembrete sai pelo WhatsApp.',
  ],
];

export default function AboutPage() {
  return (
    <PublicShell>
      <h1 className="text-[32px] font-semibold leading-[1.15] tracking-[-0.025em] [text-wrap:balance]">
        Da demanda à compra, em um só lugar.
      </h1>
      <p className="mt-4 max-w-[560px] text-[16px] leading-relaxed text-text-muted">
        Para quem vende sob encomenda: traz do Paraguai, dos Estados Unidos ou de outra cidade,
        vende primeiro e compra depois. A Ordely troca o caderno, a planilha e as conversas perdidas
        por um caminho só, do pedido ao dinheiro recebido.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/criar-conta" className={buttonClass('primary', 'md')}>
          Criar conta
        </Link>
        <Link href="/entrar" className={buttonClass('secondary', 'md')}>
          Entrar
        </Link>
      </div>

      <section aria-labelledby="como-funciona" className="mt-14">
        <h2 id="como-funciona" className="text-[17px] font-semibold">
          Como funciona
        </h2>
        <ol className="mt-4 divide-y divide-border border-y border-border">
          {flow.map(([title, text], index) => (
            <li key={title} className="flex gap-4 py-4">
              <span
                aria-hidden
                className="w-5 shrink-0 pt-px text-right font-mono text-[13px] text-text-muted"
              >
                {index + 1}
              </span>
              <div className="min-w-0">
                <h3 className="font-medium">{title}</h3>
                <p className="mt-0.5 text-[14px] leading-relaxed text-text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="para-quem" className="mt-12 grid gap-8 sm:grid-cols-2">
        <div>
          <h2 id="para-quem" className="text-[17px] font-semibold">
            Para quem é
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed text-text-muted">
            Revendedores de eletrônicos, roupas, cosméticos e acessórios, sozinhos ou com uma
            pequena equipe, com dezenas a poucas centenas de pedidos por viagem. Funciona no celular
            e no computador, e cada pessoa da equipe vê só o que o perfil dela permite.
          </p>
        </div>
        <div>
          <h2 className="text-[17px] font-semibold">O que não é</h2>
          <p className="mt-2 text-[14px] leading-relaxed text-text-muted">
            Não é ERP, não emite nota fiscal e não é loja virtual. Não recebe dinheiro em nome de
            ninguém: o pagamento continua sendo entre você e o seu cliente.
          </p>
        </div>
      </section>

      <section aria-labelledby="preco" className="mt-12 border-t border-border pt-8">
        <h2 id="preco" className="text-[17px] font-semibold">
          Preço
        </h2>
        <p className="mt-2 max-w-[560px] text-[14px] leading-relaxed text-text-muted">
          Gratuito, com tudo liberado, enquanto a cobrança não começar. Qualquer cobrança será
          avisada com pelo menos 30 dias de antecedência, e os seus dados nunca são apagados por
          falta de pagamento.
        </p>
        <Link
          href="/criar-conta"
          className="mt-3 inline-block py-1 text-[14px] font-medium text-accent-text"
        >
          Criar conta gratuita
        </Link>
      </section>
    </PublicShell>
  );
}
