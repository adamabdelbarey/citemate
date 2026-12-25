import { redirect } from "next/navigation";

export default function LegacyPaperRedirect() {
  redirect("/projects");
}
