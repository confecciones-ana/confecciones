import { redirect } from "next/navigation";
import { requireCustomer } from "@/lib/customer";
import { SiteHeader } from "../customer/site-header";
import { ProfileSettings } from "./profile-settings";

export const metadata = { title: "Mi perfil", robots: { index: false, follow: false } };

export default async function ProfilePage() {
  const user = await requireCustomer();
  if (user.rol !== "cliente") redirect("/admin");
  return <><SiteHeader active="perfil" authenticated />
    <main className="shell customer-detail profile">
      <h1>Mi perfil</h1>
      <ProfileSettings user={user} />
    </main>
  </>;
}
