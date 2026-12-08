import { redirect } from "next/navigation";
import { PhotoboothStudio } from "@/components/PhotoboothStudio";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ b?: string }>;
}) {
  const params = await searchParams;
  if (params?.b && /^[a-z0-9_-]{4,32}$/i.test(params.b)) {
    redirect(`/s/${params.b}`);
  }

  return <PhotoboothStudio mode="creator" />;
}
