import type { Metadata } from 'next';
import { LegalPageShell } from '@/components/LegalPageShell';

export const metadata: Metadata = {
  title: 'Política de Privacidade — Sorlivia',
  description:
    'Política de Privacidade e Proteção de Dados (LGPD — Lei nº 13.709/2018) da plataforma Sorlivia.'
};

export default function PrivacidadePage() {
  return (
    <LegalPageShell
      title="Política de Privacidade"
      subtitle="Transparência sobre o tratamento de dados pessoais na plataforma Sorlivia em conformidade com a Lei Geral de Proteção de Dados (LGPD — Lei nº 13.709/2018)."
      updatedAt="26 de dezembro de 2026"
      activePath="/privacidade"
    >
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">1. Papéis na LGPD</h2>
        <p>
          A Sorlivia fornece tecnologia de recepção automatizada, agendamento e gestão de agenda
          para clínicas odontológicas. No tratamento dos dados dos pacientes:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <strong>Clínica odontológica contratante (Controladora):</strong> define as finalidades
            do atendimento, os serviços oferecidos, a agenda e o relacionamento direto com seus
            pacientes.
          </li>
          <li>
            <strong>Sorlivia (Operadora de tecnologia):</strong> realiza o tratamento técnico dos
            dados exclusivamente segundo as instruções operacionais da clínica e esta Política.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">2. Dados tratados</h2>
        <p>
          Aplicamos o princípio da minimização (Art. 6º, III, LGPD), coletando apenas o estritamente
          necessário para recepção e agendamento:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Nome completo informado pelo paciente para confirmação de consulta.</li>
          <li>Número de telefone (armazenado de forma criptografada) e identificador de conversa.</li>
          <li>Histórico de mensagens de texto, transcrições de áudios e registros de agendamento.</li>
          <li>
            Dados cadastrais de gestores e profissionais da clínica (nome, e-mail, CRO, horários e
            integração opcional com Google Agenda).
          </li>
        </ul>
        <p>
          A plataforma não solicita CPF nem ficha clínica completa pelo WhatsApp.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          3. Medidas técnicas e organizacionais de segurança
        </h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <strong>Criptografia AES-256-GCM:</strong> telefones de pacientes e credenciais OAuth
            (como tokens de integração com Google Agenda) são armazenados criptografados em repouso.
          </li>
          <li>
            <strong>Isolamento multi-clínica (RLS e RBAC):</strong> cada clínica acessa apenas seus
            próprios pacientes, conversas, serviços, profissionais e agendas, com isolamento lógico
            em banco de dados e validação de autorização em todas as rotas da API.
          </li>
          <li>
            <strong>Cofre privado S3 para mídia clínica:</strong> imagens ou exames enviados pelo
            paciente são armazenados em cofre privado restrito à clínica e direcionados à recepção
            humana; <strong>fotos e exames clínicos nunca são enviados para modelos de IA</strong>.
          </li>
          <li>
            <strong>Retenção zero de áudio na transcrição:</strong> quando o paciente envia áudio,
            o provedor de transcrição converte a fala em texto sem retenção para treinamento de
            modelos externos.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          4. Integrações de terceiros (Google Agenda e WhatsApp)
        </h2>
        <p>
          Quando a clínica opta por conectar sua Google Agenda, a Sorlivia utiliza os escopos
          estritamente necessários para consultar horários ocupados e criar ou remover eventos de
          agendamentos confirmados, contendo apenas dados mínimos (especialidade e primeiro nome do
          paciente). A clínica pode desconectar a integração a qualquer momento no painel.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          5. Direitos dos titulares (Art. 18 da LGPD)
        </h2>
        <p>
          O titular de dados pode exercer, a qualquer momento, os direitos de confirmação da
          existência de tratamento, acesso, correção de dados incompletos ou desatualizados,
          anonimização, bloqueio ou eliminação de dados desnecessários, portabilidade e revogação de
          consentimento (incluindo solicitação imediata de <strong>OPT-OUT</strong> enviando
          &ldquo;PARAR&rdquo; ou &ldquo;SAIR&rdquo; no canal de atendimento).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          6. Canal de Privacidade e Encarregado (DPO)
        </h2>
        <p>
          Para dúvidas sobre esta Política, solicitações de titulares ou reportes de segurança,
          entre em contato com nosso Encarregado pelo Tratamento de Dados Pessoais (DPO) pelo
          e-mail{' '}
          <a
            href="mailto:privacidade@sorlivia.com"
            className="font-semibold text-teal-700 hover:underline"
          >
            privacidade@sorlivia.com
          </a>
          .
        </p>
      </section>
    </LegalPageShell>
  );
}
