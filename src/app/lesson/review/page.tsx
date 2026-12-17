import type { Metadata } from "next";
import { connection } from "next/server";
import { ReviewSession } from "@/components/lesson/ReviewSession";
import { courseAccess, hasFullAccess } from "@/lib/server/access";
import { reviewVocabulary } from "@/lib/server/course";

export const metadata: Metadata = { title: "Review · Bia" };

export default async function ReviewPage() {
  await connection();
  return <ReviewSession items={reviewVocabulary(hasFullAccess(await courseAccess()))} />;
}
