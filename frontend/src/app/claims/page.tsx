import { redirect } from "next/navigation";

export default function ClaimsRedirectPage() {
  redirect("/research/new?cmd=claims");
}
