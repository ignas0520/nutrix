import { OfflineView } from "@/components/pwa/offline-view";

export const metadata = { title: "Neprisijungta" };
// Static so the service worker can precache it and show it for any page
// that cannot load without a connection.
export const dynamic = "force-static";

export default function OfflinePage() {
  return <OfflineView />;
}
