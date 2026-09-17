import React from 'react';
import { Delete } from 'lucide-react';

interface VirtualKeypadProps {
  value: string;
  onChange: (val: string) => void;
  maxLength?: number;
}

export const VirtualKeypad: React.FC<VirtualKeypadProps> = ({ value, onChange, maxLength = 13 }) => {
  const handleNumClick = (num: string) => {
    if (value.length < maxLength) {
      onChange(value + num);
    }
  };

  const handleDelete = () => {
    onChange(value.slice(0, -1));
  };

  const handleClear = () => {
    onChange('');
  };

  return (
    <div className="w-full max-w-sm grid grid-cols-3 gap-2 bg-gray-100 p-3 rounded-2xl shadow-md border border-gray-200">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
        <button
          key={num}
          type="button"
          onClick={() => handleNumClick(num)}
          className="h-14 bg-white hover:bg-blue-50 active:bg-blue-100 text-2xl font-bold text-gray-800 rounded-xl shadow border border-gray-200 flex items-center justify-center transition"
        >
          {num}
        </button>
      ))}
      <button
        type="button"
        onClick={handleClear}
        className="h-14 bg-gray-200 hover:bg-gray-300 text-sm font-bold text-gray-700 rounded-xl flex items-center justify-center transition"
      >
        전체지움
      </button>
      <button
        type="button"
        onClick={() => handleNumClick('0')}
        className="h-14 bg-white hover:bg-blue-50 active:bg-blue-100 text-2xl font-bold text-gray-800 rounded-xl shadow border border-gray-200 flex items-center justify-center transition"
      >
        0
      </button>
      <button
        type="button"
        onClick={handleDelete}
        className="h-14 bg-red-100 hover:bg-red-200 active:bg-red-300 text-red-600 rounded-xl flex items-center justify-center transition"
      >
        <Delete className="w-6 h-6" />
      </button>
    </div>
  );
};
