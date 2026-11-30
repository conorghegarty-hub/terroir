import type { Metadata } from "next";
import { AtlasView } from "./AtlasView";

export const metadata: Metadata = { title: "Wine Atlas" };

export default function AtlasPage() {
  return <AtlasView />;
}
