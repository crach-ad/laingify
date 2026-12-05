import { notFound } from "next/navigation";
import WrapUp from "@/app/last-day/WrapUp";
export const dynamic = "force-dynamic";
export default function Page() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.VERCEL_ENV !== "preview"
  )
    notFound();
  return <WrapUp demo />;
}
