import type { Metadata } from 'next';
import { LegalPageShell } from '@/components/LegalPageShell';

export const metadata: Metadata = {
  title: 'Termos de Uso — Sorlivia',
  description: 'Termos de Uso da plataforma Sorlivia para clínicas odontológicas.'
};

export default function TermosPage() {
  return (
    <LegalPageShell
      title="Termos de Uso"
      subtitle="Condições gerais de utilização da plataforma Sorlivia de recepção automatizada, agenda clínica e integrações."
      updatedAt="26 de dezembro de 2026"
      activePath="/termos"
    >
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">1. Escopo da Plataforma</h2>
        <p>
          A Sorlivia oferece software como serviço (SaaS) voltado à recepção automatizada de
          pacientes, gestão de catálogo de serviços, agendamentos internos e integrações opcionais
          com a WhatsApp Cloud API (Meta) e Google Agenda (Google Calendar API).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          2. Conformidade Ética (CFO) e Responsabilidade da Clínica
        </h2>
        <p>
          A clínica odontológica contratante e seu Responsável Técnico regularmente inscrito no
          Conselho Regional de Odontologia (CRO) são integralmente responsáveis pelas informações
          cadastradas na plataforma (dados cadastrais, especialidades, valores mínimos de serviços e
          políticas comerciais), devendo observar o Código de Ética Odontológica e a Resolução CFO
          196/2019.
        </p>
        <p>
          A Sorlivia aplica travas técnicas auxiliares para evitar ofertas vedadas (como divulgação
          de avaliação gratuita ou diagnósticos remotos), mas essas travas não substituem a
          supervisão clínica e ética do Responsável Técnico.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          3. Limitação Clínica da Assistente Virtual
        </h2>
        <p>
          <strong>
            A assistente virtual da Sorlivia não realiza diagnóstico clínico, não interpreta
            sintomas ou exames e não prescreve medicamentos ou tratamentos.
          </strong>{' '}
          Situações de urgência clínica relatadas pelo paciente ou envio de fotos/exames acionam
          transbordo prioritário para a equipe humana da clínica.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">4. Uso Aceitável e Segurança</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            As credenciais de acesso são individuais e intransferíveis; gestores de clínica só podem
            operar dados da própria unidade vinculada.
          </li>
          <li>
            É vedado utilizar a plataforma para envio de spam, mensagens não solicitadas em desacordo
            com as políticas da Meta/WhatsApp ou tentativas de acesso a dados de terceiros.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          5. Disponibilidade, Alterações e Cancelamento
        </h2>
        <p>
          A Sorlivia envida esforços contínuos para manter alta disponibilidade da plataforma,
          sujeita a janelas de manutenção programada e à disponibilidade de APIs externas (Meta,
          Google e provedores de nuvem). A clínica pode solicitar o cancelamento da conta ou a
          desconexão de integrações a qualquer momento, respeitando obrigações legais de guarda de
          registros.
        </p>
      </section>
    </LegalPageShell>
  );
}
