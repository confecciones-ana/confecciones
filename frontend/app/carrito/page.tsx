import { CartContents } from "./cart-contents";
import { CustomerPage } from "../cuenta/customer-page";

export const metadata = { title: "Carrito" };

export default function CartPage() {
  return <CustomerPage title="Mi carrito"><CartContents /></CustomerPage>;
}
