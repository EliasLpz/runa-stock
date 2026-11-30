import type { Metadata } from "next";
import { DirectoryScreen } from "./directory-screen";

export const metadata: Metadata = { title: "Directorio" };

export default function DirectorioPage() {
  return <DirectoryScreen />;
}
