import type { Metadata } from 'next';
import { LegalPageShell } from '@/components/LegalPageShell';

export const metadata: Metadata = {
  title: 'Política de Cookies — Sorlivia',
  description:
    'Política de Cookies e Armazenamento Local da plataforma Sorlivia.'
};

export default function CookiesPage() {
  return (
    <LegalPageShell
      title="Política de Cookies e Armazenamento Local"
      subtitle="Explicação direta sobre o que a Sorlivia armazena no seu navegador para funcionamento seguro da plataforma."
      updatedAt="26 de dezembro de 2026"
      activePath="/cookies"
    >
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          1. O que utilizamos de fato
        </h2>
        <p>
          A Sorlivia utiliza apenas armazenamento local (<code>localStorage</code>) estritamente
          necessário para operação e segurança do painel:
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-semibold">Chave</th>
                <th className="py-2 pr-4 font-semibold">Tipo</th>
                <th className="py-2 font-semibold">Finalidade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-2.5 pr-4 font-mono text-slate-800">sorlivia_auth_token</td>
                <td className="py-2.5 pr-4">Estritamente necessário</td>
                <td className="py-2.5">
                  Mantém a sessão autenticada do usuário no painel (token assinado com expiração de
                  24 horas), removido automaticamente ao clicar em Sair.
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono text-slate-800">
                  sorlivia_cookie_notice_ack
                </td>
                <td className="py-2.5 pr-4">Preferência funcional</td>
                <td className="py-2.5">
                  Registra que você já visualizou e fechou o aviso discreto de cookies no rodapé.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          2. Zero cookies de publicidade ou rastreamento
        </h2>
        <p>
          A Sorlivia <strong>não utiliza</strong> cookies de publicidade, pixels de remarketing,
          anúncios direcionados nem rastreadores comportamentais de terceiros.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          3. Como gerenciar ou limpar
        </h2>
        <p>
          Você pode limpar os dados armazenados a qualquer momento clicando em <strong>Sair</strong>{' '}
          no painel ou apagando os dados de site nas configurações do seu navegador.
        </p>
      </section>
    </LegalPageShell>
  );
}
