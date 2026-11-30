import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PlayScreen } from "./PlayScreen";

const MODES = { daily: "Daily Challenge", practice: "Unlimited Practice", regional: "Regional Challenge", expert: "Expert Mode" } as const;

export async function generateMetadata(props: PageProps<"/play/[mode]">): Promise<Metadata> {
  const { mode } = await props.params;
  return { title: MODES[mode as keyof typeof MODES] ?? "Play" };
}

async function Play({ params, searchParams }: Pick<PageProps<"/play/[mode]">, "params" | "searchParams">) {
  const { mode } = await params;
  if (!(mode in MODES)) notFound();
  const sp = await searchParams;
  const region = typeof sp.region === "string" ? sp.region : undefined;
  return <PlayScreen mode={mode as keyof typeof MODES} region={region} />;
}

export default function PlayPage(props: PageProps<"/play/[mode]">) {
  return (
    <Suspense fallback={<div className="mx-auto mt-24 h-40 max-w-md animate-pulse rounded-sm bg-parchment/60" />}>
      <Play params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
