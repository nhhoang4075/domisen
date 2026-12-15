// Popup hỏi lại trước việc khó rút lại. Dùng thẻ <dialog> của trình duyệt: có sẵn khóa tiêu điểm và phím Esc.

import { useEffect, useRef, useState } from "react";
import { onQuestion, type Question } from "../confirm.ts";

export function ConfirmDialog() {
  const [question, setQuestion] = useState<Question | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => onQuestion(setQuestion), []);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (question && !dialog.open) dialog.showModal();
    if (!question && dialog.open) dialog.close();
  }, [question]);

  return (
    <dialog
      ref={ref}
      className="confirm"
      aria-labelledby="confirm-message"
      onCancel={(e) => (e.preventDefault(), question?.answer(false))}
      // Bấm ra nền mờ (đúng vào thẻ dialog, không phải nội dung bên trong) là Hủy.
      onClick={(e) => e.target === e.currentTarget && question?.answer(false)}
    >
      {question && (
        <div className="confirm-body">
          <p id="confirm-message">{question.message}</p>
          <div className="confirm-actions">
            {/* Hủy đứng trước để được chọn sẵn: lỡ bấm Enter thì không mở cửa. */}
            <button autoFocus onClick={() => question.answer(false)}>
              Hủy
            </button>
            <button className="confirm-ok" onClick={() => question.answer(true)}>
              {question.confirmLabel}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
