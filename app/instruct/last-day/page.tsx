import Dashboard from "./Dashboard";
export const metadata = { title: "Ignite Her · Wrap-up outcomes" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ classId?: string }>;
}) {
  const { classId } = await searchParams;
  return <Dashboard classId={classId ?? ""} />;
}
