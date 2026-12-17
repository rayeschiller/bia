import { notFound, redirect } from "next/navigation";
import { LessonRoute } from "@/components/lesson/LessonRoute";
import { VocabularyProvider } from "@/components/lesson/Vocabulary";
import { lessonNotes } from "@/content/conversation-course";
import { getLesson } from "@/lib/content";
import { isFreeLesson, path, vocabularyFor } from "@/lib/server/course";
import { courseAccess, hasFullAccess } from "@/lib/server/access";

export default async function LessonPage({ params }: PageProps<"/lesson/[lessonId]">) {
  const { lessonId } = await params;
  const lesson = getLesson(lessonId);
  if (!lesson) notFound();
  if (!isFreeLesson(lessonId) && !hasFullAccess(await courseAccess())) redirect("/unlock");
  return (
    <VocabularyProvider items={vocabularyFor([lesson])}>
      <LessonRoute units={path} lesson={lesson} tip={lessonNotes[lessonId]?.tip} />
    </VocabularyProvider>
  );
}
