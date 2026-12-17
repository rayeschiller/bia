import { connection } from "next/server";
import { HomeView } from "@/components/home/HomeView";
import { courseAccess, hasFullAccess, stripeMode } from "@/lib/server/access";
import { path, reviewVocabulary } from "@/lib/server/course";

export default async function HomePage() {
  await connection();
  const paid = hasFullAccess(await courseAccess());
  return <HomeView units={path} paid={paid} testMode={stripeMode() === "test"} reviewIds={reviewVocabulary(paid).map((item) => item.id)} />;
}
