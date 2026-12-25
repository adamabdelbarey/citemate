import { redirect } from "next/navigation";

export default function ReaderPaperRedirectPage() {
  redirect("/research/new?cmd=reader");
}
