"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { waLink } from "../format";
import type { Customer } from "../types";
import { displayPhone, filterCustomers } from "./directory";

export function CustomerDirectory({ clients }: { clients: Customer[] }) {
  const [query, setQuery] = useState("");
  const results = filterCustomers(clients, query);
  return <section className="admin-panel">
    <h2>Directorio</h2>
    <label className="admin-client-search">
      <Search size={20} aria-hidden="true" />
      <input type="search" aria-label="Buscar clientes por nombre, correo o número"
        placeholder="Nombre, correo o número" autoComplete="off"
        value={query} onChange={event => setQuery(event.target.value)} />
    </label>
    <p className="muted" role="status">
      {!clients.length ? "Aún no hay clientes registrados." : !results.length ? "No encontramos clientes con esos datos."
        : results.length === 1 ? "1 cliente" : `${results.length} clientes`}
    </p>
    <ul className="admin-list">{results.map(client => {
      const href = waLink(client.telefono, "Hola, te escribimos del Taller de Doña Ana.");
      return <li key={client.id}>
        <Link className="admin-client-contact" href={`/admin/clientes/${client.id}`} prefetch={false}>
          <strong>{client.nombre}</strong>
          {client.correo && <small>{client.correo}</small>}
          <small>{displayPhone(client.telefono)}</small>
          {client.direccion && <small>{client.direccion}</small>}
          <span>Ver historial <ChevronRight size={16} aria-hidden="true" /></span>
        </Link>
        {href && <a className="button secondary" href={href} target="_blank" rel="noreferrer">WhatsApp</a>}
      </li>;
    })}</ul>
  </section>;
}
