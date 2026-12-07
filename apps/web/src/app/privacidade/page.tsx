import type { Metadata } from 'next';
import { ContactEmail, LegalPage, LegalSection, responsible } from '@/features/legal/legal-page';

export const metadata: Metadata = { title: 'Política de privacidade' };

// Mesmo texto de docs/legal/PRIVACIDADE.md: mudar os dois juntos.
export default function Page() {
  return (
    <LegalPage title="Política de privacidade">
      <p>
        <strong>Responsável:</strong> {responsible.name}. <strong>Contato para privacidade:</strong>{' '}
        <ContactEmail />.
      </p>

      <LegalSection title="Dois papéis">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Para os <strong>dados da sua conta</strong> (nome, e-mail, senha, acessos), a Ordely é a
            controladora.
          </li>
          <li>
            Para os <strong>dados dos seus clientes</strong> que você cadastra (nome, telefone,
            WhatsApp, e-mail, endereço, observações, pedidos e pagamentos),{' '}
            <strong>você é o controlador</strong>, e a Ordely trata esses dados em seu nome, para
            prestar o serviço.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="O que coletamos e por quê">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>Nome, e-mail e senha (guardada apenas como hash): criar e proteger a conta.</li>
          <li>
            Ao entrar com o Google: nome, e-mail e foto do perfil, apenas para criar e identificar a
            conta.
          </li>
          <li>Sessões, com endereço IP e navegador: manter o acesso e coibir abuso.</li>
          <li>
            Dados da organização, clientes, produtos, pedidos, compras, pagamentos e despesas:
            prestar o serviço.
          </li>
          <li>Registro de operações (quem fez o quê e quando): histórico e segurança.</li>
          <li>Registros técnicos de requisições: diagnosticar falhas.</li>
          <li>
            Último acesso e dias em que a conta foi usada: acompanhar o uso do serviço e oferecer
            ajuda.
          </li>
          <li>
            E-mail da conta e telefone da loja: falar com você sobre a assinatura e o uso (suporte;
            nunca publicidade de terceiros).
          </li>
        </ul>
        <p>Não vendemos dados nem usamos os dados dos seus clientes para publicidade.</p>
      </LegalSection>

      <LegalSection title="Com quem compartilhamos">
        <p>
          Só com os fornecedores que operam o serviço: Vercel (hospedagem), Neon (banco de dados, na
          região de São Paulo), Google (envio de e-mails pelo Gmail e, para quem escolher, entrada
          com o Google) e Sentry (registro de erros técnicos, sem nome, e-mail nem dados dos
          pedidos). A Vercel, o Google e o Sentry podem tratar dados fora do Brasil, com as
          garantias das cláusulas contratuais padrão que oferecem aos clientes.
        </p>
        <p>
          Quando a loja usa o link de pagamento, a Ordely envia ao Mercado Pago ou à InfinitePay,
          conforme a conta que a loja conectou, só o número do pedido, o nome da loja e o valor. O
          cliente informa os dados de pagamento direto na página do provedor, que os trata pela
          própria política; a Ordely não recebe dados de cartão. No Ton, a Ordely não envia nada:
          guarda o endereço que a loja colou e leva o cliente a ele.
        </p>
      </LegalSection>

      <LegalSection title="Por quanto tempo">
        <p>
          Enquanto a conta existir; o registro de dias de uso é apagado depois de 13 meses. Depois
          de um pedido de exclusão, os dados são apagados em até 30 dias, e as cópias de segurança
          expiram em até mais 30 dias.
        </p>
      </LegalSection>

      <LegalSection title="Seus direitos (LGPD)">
        <p>
          Acesso, correção, exportação, exclusão e informação sobre o tratamento, pelo contato{' '}
          <ContactEmail />. Clientes cadastrados por um vendedor devem procurar o vendedor; nós
          ajudamos o vendedor a atender.
        </p>
      </LegalSection>

      <LegalSection title="Cookies">
        <p>
          Apenas o necessário para manter o acesso e, se você trocar o tema, guardar essa escolha.
          Sem rastreadores de publicidade.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
