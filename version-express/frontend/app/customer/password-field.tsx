"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState } from "react";

export function PasswordField({ label, name, fresh = false }: { label: string; name: string; fresh?: boolean }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return <div className="customer-password">
    <label htmlFor={id}>{label}</label>
    <div className="customer-password-field">
      <input id={id} name={name} type={visible ? "text" : "password"} autoComplete={fresh ? "new-password" : "current-password"}
        required minLength={fresh ? 10 : undefined} maxLength={72} />
      <button type="button" aria-label={`${visible ? "Ocultar" : "Mostrar"} ${label.toLowerCase()}`} aria-controls={id}
        onClick={() => setVisible(value => !value)}>
        {visible ? <EyeOff size={21} aria-hidden="true" /> : <Eye size={21} aria-hidden="true" />}
      </button>
    </div>
  </div>;
}
