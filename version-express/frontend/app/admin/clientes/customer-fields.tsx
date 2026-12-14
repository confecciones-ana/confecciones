export function CustomerFields() {
  return <>
    <label>Nombre<input name="nombre" maxLength={120} autoComplete="off" required /></label>
    <label>WhatsApp<input name="telefono" type="tel" maxLength={24} required /></label>
    <label>Dirección<input name="direccion" maxLength={200} /></label>
    <label>Notas<textarea name="notas" maxLength={1000} /></label>
  </>;
}
