import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { useNavigation, useRevalidator } from "react-router";
import { useTranslations } from "use-intl";
import { ConnectionBanner } from "@/components/ui/ConnectionBanner";
import { LoadingDrawer } from "@/components/ui/Drawer";
import { ToastProvider } from "@/components/ui/Toast";
import { useOpeningDrawer } from "@/i18n/navigation";
import type { Access } from "@/lib/access";
import { isConnectionLost, subscribeToConnection } from "@/lib/api/connection";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

function useRevalidateOnReconnect() {
  const lost = useSyncExternalStore(subscribeToConnection, isConnectionLost);
  const wasLost = useRef(lost);
  const { revalidate } = useRevalidator();

  useEffect(() => {
    if (wasLost.current && !lost) {
      void revalidate();
    }

    wasLost.current = lost;
  }, [lost, revalidate]);
}

type AppShellProps = {
  access: Access;
  hasParks?: boolean;
  userName: string;
  roleName: string;
  children: ReactNode;
};

export function AppShell({
  access,
  hasParks = false,
  userName,
  roleName,
  children,
}: AppShellProps) {
  const common = useTranslations("common");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  useRevalidateOnReconnect();
  const loading = navigation.state !== "idle" || revalidator.state !== "idle";
  const openingDrawer = useOpeningDrawer();

  return (
    <ToastProvider anchor={mainRef} busy={loading}>
      <div className="bg-surface-page flex h-dvh flex-col overflow-hidden">
        <ConnectionBanner />
        <TopBar
          roleName={roleName}
          userName={userName}
          sidebarCollapsed={collapsed}
          mobileMenuOpen={mobileOpen}
          onToggleSidebar={() => setCollapsed((previous) => !previous)}
          onToggleMobileMenu={() => setMobileOpen((previous) => !previous)}
        />

        <div className="flex min-h-0 flex-1">
          {mobileOpen ? (
            <button
              type="button"
              aria-label={common("close")}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-x-0 top-16 bottom-0 z-30 bg-neutral-900/40 md:hidden"
            />
          ) : null}
          <Sidebar
            access={access}
            hasParks={hasParks}
            collapsed={collapsed}
            mobileOpen={mobileOpen}
            onNavigate={() => setMobileOpen(false)}
          />
          <main ref={mainRef} className="relative min-w-0 flex-1 overflow-y-auto p-4 md:p-6">
            {children}
            <LoadingDrawer open={openingDrawer} />
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
