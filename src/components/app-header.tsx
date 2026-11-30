import { LogOutIcon } from "lucide-react";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Button } from "@/components/ui/button";

/**
 * Page header: title, theme switcher, and the sign out form when connected.
 * @param connected Whether a Jira session exists.
 */
export function AppHeader({ connected }: { connected: boolean }) {
  return (
    <header className="flex items-center justify-between gap-4">
      <h1 className="font-heading text-lg font-semibold">Jira worklog writer</h1>
      <div className="flex items-center gap-2">
        <ThemeSwitcher />
        {connected ? (
          <form action="/api/auth/logout" method="post">
            <Button type="submit" variant="ghost" size="sm">
              <LogOutIcon />
              Sign out
            </Button>
          </form>
        ) : null}
      </div>
    </header>
  );
}
