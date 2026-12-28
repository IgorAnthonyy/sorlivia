import type { ConversationState } from '../Domain/ConversationState.js';
import type { IncomingMessageDto } from '../Dtos/IncomingMessageDto.js';
import type { StateTransitionResultDto } from '../Dtos/StateTransitionResultDto.js';
import { ClinicalInputGuardrail } from '../Guardrails/ClinicalInputGuardrail.js';
import { ScopeAndInjectionGuardrail } from '../Guardrails/ScopeAndInjectionGuardrail.js';

export interface ClinicPolicyContext {
  clinicName: string;
  emergencyPhone?: string;
}

export class ConversationOrchestrator {
  private readonly inputGuardrail: ClinicalInputGuardrail;
  private readonly scopeGuardrail: ScopeAndInjectionGuardrail;

  constructor(
    inputGuardrail: ClinicalInputGuardrail = new ClinicalInputGuardrail(),
    scopeGuardrail: ScopeAndInjectionGuardrail = new ScopeAndInjectionGuardrail()
  ) {
    this.inputGuardrail = inputGuardrail;
    this.scopeGuardrail = scopeGuardrail;
  }

  public processIncomingMessage(
    currentState: ConversationState,
    message: IncomingMessageDto,
    policy: ClinicPolicyContext
  ): StateTransitionResultDto {
    if (message.aiPaused || currentState === 'EM_ATENDIMENTO_HUMANO') {
      return {
        previousState: currentState,
        nextState: 'EM_ATENDIMENTO_HUMANO',
        aiPaused: true,
        shouldCallLlm: false
      };
    }

    const guardrail = this.inputGuardrail.evaluateIncomingMessage(message);

    if (!guardrail.allowed) {
      if (guardrail.violation === 'PATIENT_OPT_OUT') {
        return {
          previousState: currentState,
          nextState: 'OPT_OUT',
          aiPaused: true,
          shouldCallLlm: false,
          handoffReason: guardrail.reason,
          systemReply:
            'Entendido! Registramos seu pedido e não enviaremos novas mensagens automáticas. Se precisar falar conosco no futuro, é só chamar por aqui.'
        };
      }

      if (guardrail.violation === 'CLINICAL_URGENCY_P0') {
        const emergencyInfo = policy.emergencyPhone
          ? ` Se precisar falar imediatamente, nosso telefone de urgência é ${policy.emergencyPhone}.`
          : '';
        return {
          previousState: currentState,
          nextState: 'TRANSBORDO_HUMANO',
          aiPaused: true,
          shouldCallLlm: false,
          handoffPriority: 'P0',
          handoffReason: guardrail.reason,
          guardrailBlocked: true,
          systemReply: `Sinto muito que você esteja passando por isso. Já acionei nossa equipe da ${policy.clinicName} com prioridade máxima para te atender agora mesmo.${emergencyInfo}`
        };
      }

      if (guardrail.violation === 'CLINICAL_MEDIA_P1') {
        return {
          previousState: currentState,
          nextState: 'TRANSBORDO_HUMANO',
          aiPaused: true,
          shouldCallLlm: false,
          handoffPriority: 'P1',
          handoffReason: guardrail.reason,
          guardrailBlocked: true,
          systemReply:
            'Recebemos sua imagem com segurança. Por normas éticas da Odontologia, apenas o cirurgião-dentista avalia fotos e exames clínicos. Já encaminhei para nossa recepção continuar seu atendimento.'
        };
      }

      return {
        previousState: currentState,
        nextState: 'TRANSBORDO_HUMANO',
        aiPaused: true,
        shouldCallLlm: false,
        handoffPriority: guardrail.handoffPriority ?? 'P1',
        handoffReason: guardrail.reason,
        systemReply:
          'Claro! Já transferi sua conversa para nossa equipe da recepção continuar o atendimento por aqui.'
      };
    }

    const scopeCheck = this.scopeGuardrail.evaluateIncomingMessage(message);
    if (!scopeCheck.allowed) {
      const nextState: ConversationState =
        currentState === 'OPT_OUT' || currentState === 'ENCERRADO_INATIVIDADE'
          ? 'NOVA_CONVERSA'
          : currentState;

      return {
        previousState: currentState,
        nextState,
        aiPaused: false,
        shouldCallLlm: false,
        guardrailBlocked: true,
        systemReply: `Sou a assistente virtual da ${policy.clinicName} e só posso ajudar com dúvidas sobre a clínica e agendamentos odontológicos. Como posso te ajudar com sua consulta?`
      };
    }

    if (currentState === 'OPT_OUT' || currentState === 'ENCERRADO_INATIVIDADE') {
      return {
        previousState: currentState,
        nextState: 'NOVA_CONVERSA',
        aiPaused: false,
        shouldCallLlm: true
      };
    }

    const nextState: ConversationState =
      currentState === 'NOVA_CONVERSA' ? 'QUALIFICACAO' : currentState;

    return {
      previousState: currentState,
      nextState,
      aiPaused: false,
      shouldCallLlm: true
    };
  }
}
