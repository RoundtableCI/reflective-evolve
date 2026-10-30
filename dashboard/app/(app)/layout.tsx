import { Dock } from "@/components/Dock";
import { RunsProvider } from "@/lib/store";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <RunsProvider>
      <div className="app field">
        <Dock />
        <main className="page">{children}</main>
      </div>
    </RunsProvider>
  );
}
