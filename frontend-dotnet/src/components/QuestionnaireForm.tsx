import React from 'react';
import { Check, ClipboardList } from 'lucide-react';
import type { Questionnaire } from '../services/questionnaire';

interface QuestionnaireFormProps {
  questionnaire: Questionnaire;
  selectedIds: string[];
  themeColorHex: string;
  themeBgHex: string;
  loading?: boolean;
  error?: string;
  onToggle: (questionId: string) => void;
  onBack: () => void;
  onSubmit: () => void;
}

export const QuestionnaireForm: React.FC<QuestionnaireFormProps> = ({
  questionnaire,
  selectedIds,
  themeColorHex,
  themeBgHex,
  loading = false,
  error = '',
  onToggle,
  onBack,
  onSubmit,
}) => {
  return (
    <div className="mobile-step flex-1 flex flex-col justify-between gap-4 py-2">
      <div className="space-y-4">
        <div className="text-center space-y-1.5">
          <div
            className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
            style={{ backgroundColor: themeBgHex, color: themeColorHex }}
          >
            <ClipboardList className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900">사전문진</h2>
          <p className="text-sm text-gray-500">
            해당되는 항목이 있으면 체크해 주세요. (선택사항 · 복수 선택 가능)
          </p>
        </div>

        <div className="space-y-3">
          {questionnaire.questions.map((question) => {
            const isSelected = selectedIds.includes(question.id);
            return (
              <button
                key={question.id}
                type="button"
                role="checkbox"
                aria-checked={isSelected}
                disabled={loading}
                onClick={() => onToggle(question.id)}
                className="w-full rounded-2xl border-2 p-4 flex items-center gap-3.5 text-left transition cursor-pointer disabled:opacity-60 shadow-sm active:scale-[0.99]"
                style={{
                  backgroundColor: isSelected ? themeBgHex : '#ffffff',
                  borderColor: isSelected ? themeColorHex : '#e5e7eb',
                }}
              >
                <span
                  className="w-7 h-7 rounded-xl border-2 flex items-center justify-center shrink-0 transition"
                  style={{
                    backgroundColor: isSelected ? themeColorHex : '#ffffff',
                    borderColor: isSelected ? themeColorHex : '#cbd5e1',
                  }}
                >
                  {isSelected && <Check className="w-4 h-4 text-white stroke-[3]" />}
                </span>
                <span
                  className={`text-base leading-snug ${
                    isSelected ? 'font-bold text-gray-900' : 'font-medium text-gray-800'
                  }`}
                >
                  {question.title}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-3 pt-2">
        {error && (
          <div
            role="alert"
            className="w-full rounded-2xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-800"
          >
            {error}
          </div>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={onBack}
            className="py-3 px-5 bg-white border border-gray-300 text-gray-700 font-bold text-sm rounded-2xl hover:bg-gray-100 transition shadow-sm cursor-pointer disabled:opacity-50"
          >
            ← 이전
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onSubmit}
            className="flex-1 py-3 text-white font-bold text-base rounded-2xl shadow-lg transition cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: themeColorHex }}
          >
            {loading ? '접수 처리 중...' : '접수하기'}
          </button>
        </div>
      </div>
    </div>
  );
};
