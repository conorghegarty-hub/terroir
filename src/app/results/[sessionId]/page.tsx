import { Suspense } from "react";
import type { Metadata } from "next";
import { ResultsView } from "./ResultsView";

export const metadata: Metadata = { title: "Results" };

async function Results({ params }: Pick<PageProps<"/results/[sessionId]">, "params">) {
  const { sessionId } = await params;
  return <ResultsView sessionId={sessionId} />;
}

export default function ResultsPage(props: PageProps<"/results/[sessionId]">) {
  return (
    <Suspense fallback={<div className="mx-auto mt-24 h-40 max-w-md animate-pulse rounded-sm bg-parchment/60" />}>
      <Results params={props.params} />
    </Suspense>
  );
}
