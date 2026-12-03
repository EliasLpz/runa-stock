import type { Metadata } from "next";
import { MessagesScreen } from "./messages-screen";

export const metadata: Metadata = { title: "Mensajes" };

export default function MensajesPage() {
  return <MessagesScreen />;
}
