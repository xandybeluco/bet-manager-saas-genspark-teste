import type { CSSProperties, ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useLocation } from 'wouter';
import {
  BarChart3,
  Building2,
  Calculator,
  CirclePlus,
  Coins,
  Crown,
  LogOut,
  PanelLeft,
  Settings as SettingsIcon,
  Users,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { useAuth } from '@/contexts/AuthContext';
import { useIsMobile } from '@/hooks/useMobile';
import { cn } from '@/lib/utils';

type DashboardLayoutProps = {
  children: ReactNode;
};

type MenuItem = {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  path: string;
  badge?: string;
};

const menuItems: MenuItem[] = [
  { icon: BarChart3, label: 'Dashboard', path: '/' },
  { icon: CirclePlus, label: 'Nova aposta', path: '/operations/new' },
  { icon: Calculator, label: 'Apostas', path: '/operations' },
  { icon: Building2, label: 'Casas', path: '/bookmakers' },
  { icon: Users, label: 'Contas das casas', path: '/bookmaker-accounts' },
  { icon: Coins, label: 'Movimentações', path: '/movements' },
  { icon: BarChart3, label: 'Relatórios', path: '/reports' },
  { icon: Crown, label: 'Planos', path: '/plans', badge: 'Pro' },
  { icon: SettingsIcon, label: 'Configurações', path: '/settings' },
];

const SIDEBAR_WIDTH_KEY = 'sidebar-width';
const DEFAULT_WIDTH = 280;
const MIN_WIDTH = 220;
const MAX_WIDTH = 420;

function getInitialSidebarWidth() {
  if (typeof window === 'undefined') return DEFAULT_WIDTH;

  const saved = window.localStorage.getItem(SIDEBAR_WIDTH_KEY);
  const parsed = Number(saved);

  if (!Number.isFinite(parsed)) return DEFAULT_WIDTH;
  if (parsed < MIN_WIDTH || parsed > MAX_WIDTH) return DEFAULT_WIDTH;

  return parsed;
}

function isMenuItemActive(currentPath: string, itemPath: string) {
  if (itemPath === '/') {
    return currentPath === '/';
  }

  return currentPath === itemPath || currentPath.startsWith(`${itemPath}/`);
}

export default function DashboardLayout({ children }: DashboardLayoutProps) {
  const [sidebarWidth, setSidebarWidth] = useState(getInitialSidebarWidth);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(sidebarWidth));
  }, [sidebarWidth]);

  return (
    <SidebarProvider
      style={
        {
          '--sidebar-width': `${sidebarWidth}px`,
        } as CSSProperties
      }
    >
      <DashboardLayoutContent setSidebarWidth={setSidebarWidth}>
        {children}
      </DashboardLayoutContent>
    </SidebarProvider>
  );
}

function DashboardLayoutContent({
  children,
  setSidebarWidth,
}: {
  children: ReactNode;
  setSidebarWidth: (width: number) => void;
}) {
  const [location, setLocation] = useLocation();
  const { user, signOut } = useAuth();
  const { state, toggleSidebar } = useSidebar();
  const isCollapsed = state === 'collapsed';
  const isMobile = useIsMobile();

  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);

  const activeItem = useMemo(
    () => menuItems.find((item) => isMenuItemActive(location, item.path)),
    [location],
  );

  useEffect(() => {
    const handleMouseMove = (event: MouseEvent) => {
      if (!isResizing) return;

      const sidebarLeft = sidebarRef.current?.getBoundingClientRect().left ?? 0;
      const newWidth = event.clientX - sidebarLeft;

      if (newWidth >= MIN_WIDTH && newWidth <= MAX_WIDTH) {
        setSidebarWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    if (isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isResizing, setSidebarWidth]);

  const handleSignOut = async () => {
    try {
      await signOut();
      toast.success('Sessão encerrada.');
    } catch (error: any) {
      toast.error(error?.message || 'Não foi possível sair.');
    }
  };

  const handleNavigate = (path: string) => {
    setLocation(path);
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="flex min-h-screen w-full">
        <div className="relative" ref={sidebarRef}>
          <Sidebar
            collapsible="icon"
            className="border-r border-border/60 bg-background/95 backdrop-blur"
          >
            <SidebarHeader className="h-16 justify-center border-b border-border/60 bg-background/90">
              <div className="flex w-full items-center gap-3 px-3">
                <button
                  type="button"
                  onClick={toggleSidebar}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-transparent transition-colors hover:bg-accent"
                  aria-label="Alternar navegação"
                >
                  <PanelLeft className="h-4 w-4 text-muted-foreground" />
                </button>

                {!isCollapsed && (
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold tracking-tight text-foreground">
                      Bet Manager
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      Controle profissional de apostas
                    </div>
                  </div>
                )}
              </div>
            </SidebarHeader>

            <SidebarContent className="gap-0 bg-background/70">
              <SidebarMenu className="px-2 py-3">
                {menuItems.map((item) => {
                  const isActive = isMenuItemActive(location, item.path);

                  return (
                    <SidebarMenuItem key={item.path}>
                      <SidebarMenuButton
                        isActive={isActive}
                        onClick={() => handleNavigate(item.path)}
                        tooltip={item.label}
                        className={cn(
                          'h-11 rounded-xl font-normal transition-all',
                          isActive && 'bg-primary/10 text-primary hover:bg-primary/10',
                        )}
                      >
                        <item.icon
                          className={cn(
                            'h-4 w-4',
                            isActive ? 'text-primary' : 'text-muted-foreground',
                          )}
                        />

                        <span>{item.label}</span>

                        {!isCollapsed && item.badge ? (
                          <span className="ml-auto rounded-full border border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                            {item.badge}
                          </span>
                        ) : null}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarContent>

            <SidebarFooter className="space-y-3 border-t border-border/60 bg-background/90 p-3">
              {!isCollapsed && (
                <div className="rounded-xl border border-border/60 bg-muted/50 p-3">
                  <div className="truncate text-sm font-medium text-foreground">
                    {user?.email || 'Usuário conectado'}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    Seus dados ficam vinculados à sua conta
                  </div>
                </div>
              )}

              <Button
                type="button"
                variant="outline"
                className="w-full justify-start gap-2 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-2"
                onClick={handleSignOut}
              >
                <LogOut className="h-4 w-4" />
                <span className="group-data-[collapsible=icon]:hidden">Sair</span>
              </Button>
            </SidebarFooter>
          </Sidebar>

          {!isCollapsed && !isMobile && (
            <div
              className={cn(
                'absolute right-0 top-0 z-50 h-full w-1 cursor-col-resize transition-colors',
                isResizing ? 'bg-primary/30' : 'hover:bg-primary/20',
              )}
              onMouseDown={() => setIsResizing(true)}
            />
          )}
        </div>

        <SidebarInset className="min-h-screen bg-transparent">
          {isMobile && (
            <div className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border/60 bg-background/95 px-3 backdrop-blur">
              <div className="flex items-center gap-2">
                <SidebarTrigger className="h-9 w-9 rounded-xl border border-border/60 bg-background" />
                <span className="text-sm font-medium tracking-tight text-foreground">
                  {activeItem?.label ?? 'Menu'}
                </span>
              </div>

              <Button type="button" variant="ghost" size="icon" onClick={handleSignOut}>
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          )}

          <main className="min-h-screen flex-1 p-4 md:p-6">{children}</main>
        </SidebarInset>
      </div>
    </div>
  );
}