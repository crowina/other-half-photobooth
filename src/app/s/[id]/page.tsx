import type { Metadata } from "next";
import Link from "next/link";
import { getSessionById } from "@/lib/storage";
import { PhotoboothStudio } from "@/components/PhotoboothStudio";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const session = await getSessionById(id);

  if (!session) {
    return {
      title: "Session Not Found — other half",
    };
  }

  const count = session.maxParticipants || 2;
  const joined = session.participants?.length || 1;
  const creatorLabel = session.creatorName || "Your friend";

  if (session.status === "completed") {
    return {
      title: "Our Photobooth Strip — other half",
      description: `Completed ${count}-person photobooth strip from ${creatorLabel} and friends.`,
      openGraph: {
        title: "Our Photobooth Strip — other half",
        description: `4 poses, 1 song, ${count} cities. View and download our strip!`,
      },
    };
  }

  return {
    title:
      count > 2
        ? `Spot ${joined + 1} of ${count} is waiting — other half`
        : `${creatorLabel}'s half is waiting — other half`,
    description: `Open to see ${creatorLabel}'s poses and join the ${count}-person photobooth strip!`,
    openGraph: {
      title:
        count > 2
          ? `Spot ${joined + 1} of ${count} is waiting — other half`
          : `${creatorLabel}'s half is waiting — other half`,
      description:
        "Join our 4-pose photobooth strip from your room.",
    },
  };
}

export default async function SessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getSessionById(id);

  if (!session) {
    return (
      <div className="mx-auto flex min-h-[calc(100dvh-3.5rem)] max-w-md flex-col items-center justify-center px-6 text-center">
        <span className="mb-3 text-3xl">★</span>
        <h1 className="text-3xl font-black tracking-tight uppercase">
          Strip Not Found
        </h1>
        <p className="mt-3 text-sm text-neutral-600">
          This photobooth link may have expired or been removed by its creator.
        </p>
        <Link
          href="/"
          className="mt-6 bg-neutral-950 px-6 py-3 text-xs font-bold tracking-[0.16em] text-white uppercase transition hover:bg-neutral-800"
        >
          Start A New Strip
        </Link>
      </div>
    );
  }

  return <PhotoboothStudio mode="partner" existingSession={session} />;
}
