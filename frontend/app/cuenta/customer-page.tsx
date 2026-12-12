import type { ReactNode } from "react";
import { getBrand } from "@confecciones/backend/catalog";
import { StoreHeader } from "@/app/components/store-header";
import styles from "./customer.module.css";

export async function CustomerPage({ title, children }: { title: string; children: ReactNode }) {
  const brand = await getBrand();
  return (
    <>
      <StoreHeader brand={brand} />
      <main className={`shell ${styles.main}`}>
        <h1>{title}</h1>
        {children}
      </main>
    </>
  );
}
