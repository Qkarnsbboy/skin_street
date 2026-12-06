import { redirect } from "next/navigation";

// Old /how-it-works links go to the About page.
export default function HowItWorksPage() {
  redirect("/about");
}
