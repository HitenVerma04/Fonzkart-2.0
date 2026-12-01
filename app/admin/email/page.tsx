export const dynamic = 'force-dynamic';
export const revalidate = 0;

import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import EmailClient from "./EmailClient";

export default async function EmailPage() {
    const session = await getSession();
    if (!session || !session.user) {
        redirect("/login");
    }

    return <EmailClient role={session.user.role} userEmail={session.user.email} />;
}
