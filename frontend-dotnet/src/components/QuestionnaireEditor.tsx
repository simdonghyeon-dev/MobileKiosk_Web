import React from 'react';
import {
  newQuestionnaireId,
  type Questionnaire,
  type QuestionnaireQuestion,
} from '../services/questionnaire';

interface QuestionnaireEditorProps {
  questionnaire: Questionnaire;
  supported: boolean;
  color: string;
  onChange: (value: Questionnaire) => void;
  onDiscard: () => void;
}

export const QuestionnaireEditor: React.FC<QuestionnaireEditorProps> = ({
  questionnaire, supported, color, onChange, onDiscard,
}) => {
  const updateQuestion = (index: number, question: QuestionnaireQuestion) => {
    onChange({
      ...questionnaire,
      questions: questionnaire.questions.map((item, i) => (i === index ? question : item)),
    });
  };

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= questionnaire.questions.length) return;
    const questions = [...questionnaire.questions];
    [questions[index], questions[target]] = [questions[target], questions[index]];
    onChange({ ...questionnaire, questions });
  };

  const addQuestion = () => {
    onChange({
      ...questionnaire,
      questions: [
        ...questionnaire.questions,
        {
          id: newQuestionnaireId('q'),
          title: '',
          type: 'text',
          required: false,
          options: [],
        },
      ],
    });
  };

  return (
    <section className="bg-white p-3.5 rounded-3xl border border-gray-200 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-gray-900">사전문진 사용</h3>
          <p className="text-xs text-gray-500 mt-0.5">현재 요양기관에만 적용됩니다.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-label="사전문진 사용"
          aria-checked={questionnaire.enabled}
          onClick={() => onChange({ ...questionnaire, enabled: !questionnaire.enabled })}
          className="shrink-0 rounded-full px-4 py-2 text-sm font-bold text-white cursor-pointer"
          style={{ backgroundColor: questionnaire.enabled ? color : '#64748b' }}
        >
          {questionnaire.enabled ? 'ON' : 'OFF'}
        </button>
      </div>

      {!supported && (
        <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900" role="status">
          서버의 사전문진 저장 연동이 아직 준비되지 않았습니다. 문항을 작성할 수 있지만 저장할 수 없습니다.
          <button type="button" onClick={onDiscard} className="block mt-2 underline font-bold cursor-pointer">
            작성 내용 취소
          </button>
        </div>
      )}

      <h4 className="text-sm font-bold text-gray-800">사전문진 문항 ({questionnaire.questions.length})</h4>

      {questionnaire.questions.length === 0 && (
        <p className="text-xs text-gray-500">등록된 문항이 없습니다.</p>
      )}

      <div className="space-y-2.5">
        {questionnaire.questions.map((question, index) => (
          <div key={question.id} className="rounded-2xl border border-gray-200 p-3 space-y-2">
            <div className="flex items-center gap-2">
              <span className="flex-1 text-xs font-bold text-gray-700">{index + 1}번 문항</span>
              <button
                type="button"
                disabled={index === 0}
                onClick={() => moveQuestion(index, -1)}
                className="text-xs underline disabled:opacity-40 cursor-pointer"
              >
                위로
              </button>
              <button
                type="button"
                disabled={index === questionnaire.questions.length - 1}
                onClick={() => moveQuestion(index, 1)}
                className="text-xs underline disabled:opacity-40 cursor-pointer"
              >
                아래로
              </button>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...questionnaire,
                    questions: questionnaire.questions.filter((_, i) => i !== index),
                  })
                }
                className="text-xs text-red-600 underline cursor-pointer"
              >
                삭제
              </button>
            </div>
            <input
              type="text"
              aria-label={`${index + 1}번 문항 내용`}
              value={question.title}
              maxLength={100}
              onChange={(e) =>
                updateQuestion(index, {
                  ...question,
                  title: e.target.value,
                  type: 'text',
                  required: false,
                  options: [],
                })
              }
              className="w-full p-2.5 rounded-xl border border-gray-300 text-sm text-gray-900 bg-slate-50"
              placeholder="예: 발열, 기침, 인후통 등 호흡기 증상이 있습니다"
            />
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={addQuestion}
        className="w-full p-2.5 rounded-xl border text-sm font-bold cursor-pointer"
        style={{ color, borderColor: color }}
      >
        + 문항 추가
      </button>
    </section>
  );
};
