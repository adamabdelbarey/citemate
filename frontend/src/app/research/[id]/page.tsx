import { redirect } from "next/navigation";

export default function LegacyResearchRedirect() {
  redirect("/research/new");
}
