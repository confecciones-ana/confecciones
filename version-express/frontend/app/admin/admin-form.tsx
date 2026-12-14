"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { preparePhoto } from "@/lib/prepare-photo";

type Props = {
  endpoint: string;
  method?: "POST" | "PUT" | "PATCH" | "DELETE";
  label: string;
  message?: string;
  children?: ReactNode;
  booleans?: string[];
  numbers?: string[];
  multipart?: boolean;
  confirm?: string;
  redirectTo?: string;
  redirectPrefix?: string;
  className?: string;
};

export function AdminForm({ endpoint, method = "POST", label, message = "Cambios guardados.", children,
  booleans = [], numbers = [], multipart, confirm, redirectTo, redirectPrefix, className }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || (confirm && !window.confirm(confirm))) return;
    const form = event.currentTarget;
    setPending(true);
    setFeedback(undefined);
    try {
      const values = new FormData(form);
      if (multipart) {
        const photos = new FormData();
        for (const [field, value] of values) {
          if (typeof value === "string") photos.append(field, value);
          else if (value.size) photos.append(field, await preparePhoto(value));
        }
        const response = await fetch(endpoint, { method, body: photos });
        const result = await response.json().catch(() => null);
        if (!response.ok) throw new Error(result?.error || "No se pudieron guardar las imágenes.");
        setFeedback({ text: message, error: false });
        if (method === "POST") form.reset();
        router.refresh();
        return;
      }
      const data: Record<string, unknown> = Object.fromEntries(values);
      for (const field of booleans) data[field] = values.get(field) === "on";
      for (const field of numbers) if (values.get(field) !== null && values.get(field) !== "") data[field] = Number(values.get(field));
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "DELETE" ? undefined : JSON.stringify(data),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || "No se pudo guardar. Intenta de nuevo.");
      setFeedback({ text: message, error: false });
      if (method === "POST") form.reset();
      const destination = redirectTo || (redirectPrefix && result?.id ? redirectPrefix + encodeURIComponent(result.id) : null);
      if (destination) router.push(destination);
      router.refresh();
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : "No se pudo guardar.", error: true });
    } finally {
      setPending(false);
    }
  }

  return <form className={className || "admin-form"} onSubmit={submit}>
    {children}
    <button className={`button${method === "DELETE" ? " danger" : ""}`} type="submit" disabled={pending}>{pending ? "Guardando…" : label}</button>
    {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "admin-error" : "admin-success"}>{feedback.text}</p>}
  </form>;
}
