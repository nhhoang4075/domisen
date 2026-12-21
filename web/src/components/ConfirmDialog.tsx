// Hộp thoại hỏi lại trước việc khó rút lại. Dùng thẻ <dialog> của trình duyệt: có sẵn khóa tiêu điểm và phím Esc.

import { useEffect, useRef, useState } from "react";
import { onQuestion, splitQuestion, type Question } from "../confirm.ts";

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
  const [title, body] = question ? splitQuestion(question.message) : ["", ""];

  return (
    <dialog
      ref={ref}
      className="dialog sm"
      aria-labelledby="confirm-title"
      onCancel={(e) => (e.preventDefault(), question?.answer(false))}
      // Bấm ra nền mờ (đúng vào thẻ dialog, không phải nội dung bên trong) là Huỷ.
      onClick={(e) => e.target === e.currentTarget && question?.answer(false)}
    >
      {question && (
        <div className="dialog-body">
          <h2 id="confirm-title">{title}</h2>
          {body && <p className="sub">{body}</p>}
          <div className="foot">
            {/* Huỷ đứng trước để được chọn sẵn: lỡ bấm Enter thì không mở cửa. */}
            <button className="btn ghost" autoFocus onClick={() => question.answer(false)}>
              Huỷ
            </button>
            <button className="btn ink" onClick={() => question.answer(true)}>
              Đồng ý
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
