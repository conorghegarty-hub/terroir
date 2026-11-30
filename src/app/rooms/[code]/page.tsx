import { Suspense } from "react";
import type { Metadata } from "next";
import { RoomView } from "./RoomView";

export const metadata: Metadata = { title: "Private room" };

async function Room({ params }: Pick<PageProps<"/rooms/[code]">, "params">) {
  const { code } = await params;
  return <RoomView code={code.toUpperCase()} />;
}

export default function RoomPage(props: PageProps<"/rooms/[code]">) {
  return (
    <Suspense fallback={<div className="mx-auto mt-24 h-40 max-w-md animate-pulse rounded-sm bg-parchment/60" />}>
      <Room params={props.params} />
    </Suspense>
  );
}
