export type QuestionType = 'single' | 'multiple' | 'text';

export interface QuestionnaireOption {
  id: string;
  label: string;
}

export interface QuestionnaireQuestion {
  id: string;
  title: string;
  type: QuestionType;
  required: boolean;
  options: QuestionnaireOption[];
}

export interface Questionnaire {
  enabled: boolean;
  version: 1;
  questions: QuestionnaireQuestion[];
}

export function isQuestionnaire(value: unknown): value is Questionnaire {
  if (!value || typeof value !== 'object') return false;
  const questionnaire = value as Record<string, unknown>;
  if (typeof questionnaire.enabled !== 'boolean' || questionnaire.version !== 1 || !Array.isArray(questionnaire.questions)) return false;
  return questionnaire.questions.every((item: unknown) => {
    if (!item || typeof item !== 'object') return false;
    const question = item as Record<string, unknown>;
    return typeof question.id === 'string' && typeof question.title === 'string'
      && (question.type === 'single' || question.type === 'multiple' || question.type === 'text')
      && typeof question.required === 'boolean' && Array.isArray(question.options)
      && question.options.every((item: unknown) => {
        if (!item || typeof item !== 'object') return false;
        const option = item as Record<string, unknown>;
        return typeof option.id === 'string' && typeof option.label === 'string';
      });
  });
}

export function normalizeQuestionnaire(questionnaire: Questionnaire): Questionnaire {
  return {
    enabled: questionnaire.enabled,
    version: 1,
    questions: questionnaire.questions.map((question) => ({
      id: question.id,
      title: question.title.trim(),
      type: 'text',
      required: false,
      options: [],
    })),
  };
}

export function validateQuestionnaire(questionnaire: Questionnaire): string | null {
  if (questionnaire.enabled && questionnaire.questions.length === 0) {
    return '사전문진을 사용하려면 문항을 하나 이상 등록해 주세요.';
  }
  const questionIds = new Set<string>();
  for (const [index, question] of questionnaire.questions.entries()) {
    if (!question.id || questionIds.has(question.id)) return '문항 식별자가 중복되었거나 비어 있습니다.';
    questionIds.add(question.id);
    if (!question.title.trim()) return `${index + 1}번 문항의 내용을 입력해 주세요.`;
  }
  return null;
}

export function newQuestionnaireId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return `${prefix}${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

export function sameQuestionnaire(left: Questionnaire, right: Questionnaire): boolean {
  return left.enabled === right.enabled && left.version === right.version
    && left.questions.length === right.questions.length
    && left.questions.every((question, index) => {
      const other = right.questions[index];
      return question.id === other.id && question.title === other.title
        && question.type === other.type && question.required === other.required
        && question.options.length === other.options.length
        && question.options.every((option, optionIndex) =>
          option.id === other.options[optionIndex].id && option.label === other.options[optionIndex].label
        );
    });
}
