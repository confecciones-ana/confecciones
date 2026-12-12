import Link from "next/link";
import type { Brand } from "@confecciones/backend/catalog";
import { WorkshopMark } from "./workshop-mark";
import { StoreCartLink } from "./store-cart-link";
import styles from "./storefront.module.css";

export function StoreHeader({ brand }: { brand: Brand }) {
  return (
    <header className={`site-header ${styles.header}`}>
      <div className={`shell header-inner ${styles.headerInner}`}>
        <WorkshopMark brand={brand} />
        <nav className={styles.headerNav} aria-label="Tienda">
          <Link href="/#catalogo">Catálogo</Link>
          <Link href="/cuenta">Mi cuenta</Link>
          <StoreCartLink />
        </nav>
      </div>
    </header>
  );
}
