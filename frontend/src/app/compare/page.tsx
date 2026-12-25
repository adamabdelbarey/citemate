import { redirect } from "next/navigation";

export default function CompareRedirectPage() {
  redirect("/research/new?cmd=compare");
}
