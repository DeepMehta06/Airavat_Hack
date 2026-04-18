import React, { useState } from 'react';
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/services/auth.context';
import {
  BookOpenText,
  BriefcaseMedical,
  LayoutDashboard,
  LifeBuoy,
  MapPinned,
  LogOut,
  Menu,
  Mic,
  Settings,
  UserPlus,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { AppBrand } from '@/components/AppBrand';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

function getInitials(name?: string): string {
  const safeName = (name || 'ASHA Worker').trim();
  const parts = safeName.split(/\s+/).filter(Boolean);
  const first = parts[0]?.charAt(0) || 'A';
  const second = parts[1]?.charAt(0) || 'S';
  return `${first}${second}`.toUpperCase();
}

export default function Layout() {
  const { profile: user, logout } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const displayName = user?.name?.trim() || t('ASHA Worker');
  const initials = getInitials(displayName);

  const desktopNavItems = [
    { name: t('Dashboard'), icon: LayoutDashboard, path: '/dashboard' },
    { name: t('Patients'), icon: Users, path: '/patients' },
    { name: t('Programs'), icon: BriefcaseMedical, path: '/analysis' },
    { name: t('Resources'), icon: BookOpenText, path: '/chat' },
    { name: t('Voice'), icon: Mic, path: '/voice-conversation' },
    { name: t('Map'), icon: MapPinned, path: '/map' },
  ];

  const mobileNavItems = [
    { name: t('Dashboard'), icon: LayoutDashboard, path: '/dashboard' },
    { name: t('Patients'), icon: Users, path: '/patients' },
    { name: t('Voice'), icon: Mic, path: '/voice-conversation' },
    { name: t('Map'), icon: MapPinned, path: '/map' },
    { name: t('Settings'), icon: Settings, path: '/settings' },
  ];

  const currentSection =
    [...desktopNavItems, ...mobileNavItems].find((item) => location.pathname.startsWith(item.path))?.name ||
    t('Workspace');

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="flex h-[100dvh] w-full bg-[#FAFAF7] text-zinc-900 font-sans">
      <aside
        className={cn(
          'hidden md:flex border-r border-[#E5E7EB] bg-[#F9F8F4] flex-col shrink-0 transition-[width] duration-300 ease-out',
          isSidebarCollapsed ? 'md:w-[88px]' : 'md:w-[248px]'
        )}
      >
        <div className={cn('pt-6 pb-5 transition-all duration-300', isSidebarCollapsed ? 'px-3' : 'px-4')}>
          <AppBrand
            className={cn(isSidebarCollapsed && 'justify-center')}
            iconClassName="h-10 w-10 rounded-lg"
            textClassName="text-[1.42rem] font-extrabold text-[#052014]"
            showText={!isSidebarCollapsed}
          />
          {!isSidebarCollapsed && (
            <p className="pl-[52px] mt-1 text-[11px] font-medium tracking-wide text-[#6A7B73]">{t('Rural Health Initiative')}</p>
          )}
        </div>

        <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
          {desktopNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname.startsWith(item.path);

            return (
              <NavLink
                key={item.name}
                to={item.path}
                className={cn(
                  'flex items-center rounded-xl transition-all duration-200 text-sm font-semibold',
                  isSidebarCollapsed ? 'justify-center py-3 px-2' : 'gap-3 px-4 py-3',
                  isActive
                    ? 'bg-[#EDF4EF] text-[#1F6B4A] shadow-[inset_0_0_0_1px_#D7E7DE]'
                    : 'text-[#465B50] hover:bg-[#F1F4EF] hover:text-[#1F6B4A]'
                )}
              >
                <Icon className={cn('w-[18px] h-[18px]', isActive ? 'text-[#0F6A46]' : 'opacity-70')} />
                {!isSidebarCollapsed && <span>{item.name}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div
          className={cn(
            'p-4 mt-auto border-t border-[#E5E7EB] bg-[#F8F7F3] transition-all duration-300',
            isSidebarCollapsed && 'flex flex-col items-center'
          )}
        >
          <Button
            onClick={() => navigate('/patient/new')}
            className={cn(
              'mb-3 h-11 rounded-full bg-[#E7F3EC] hover:bg-[#DBEDE2] text-[#1F6B4A] font-semibold border border-[#D2E4D8]',
              isSidebarCollapsed ? 'w-11 px-0' : 'w-full'
            )}
          >
            <UserPlus className={cn('h-4 w-4', !isSidebarCollapsed && 'mr-2')} />
            {!isSidebarCollapsed && t('Add New Patient')}
          </Button>
          <button
            onClick={() => navigate('/settings')}
            className={cn(
              'w-full flex items-center rounded-xl text-sm font-medium text-[#40574B] hover:bg-[#EDF2EE] transition-colors',
              isSidebarCollapsed ? 'justify-center py-2.5 px-2' : 'gap-3 px-4 py-2.5'
            )}
          >
            <LifeBuoy className="w-[18px] h-[18px] opacity-75" />
            {!isSidebarCollapsed && t('Support')}
          </button>
          <button
            onClick={handleLogout}
            className={cn(
              'w-full flex items-center rounded-xl text-sm font-medium text-[#40574B] hover:bg-[#EDF2EE] transition-colors',
              isSidebarCollapsed ? 'justify-center py-2.5 px-2' : 'gap-3 px-4 py-2.5'
            )}
          >
            <LogOut className="w-[18px] h-[18px] opacity-75" />
            {!isSidebarCollapsed && t('Logout')}
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col bg-[#FAFAF7]">
        <header className="sticky top-0 z-20 h-16 border-b border-[#E5E7EB] bg-[#FAFAF7]/95 backdrop-blur supports-[backdrop-filter]:bg-[#FAFAF7]/85">
          <div className="h-full px-4 md:px-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setIsSidebarCollapsed((prev) => !prev)}
                className="hidden md:inline-flex h-9 w-9 rounded-lg text-[#40574B] hover:bg-[#EFF3EE]"
                aria-label={isSidebarCollapsed ? t('Expand sidebar') : t('Collapse sidebar')}
              >
                <Menu className="h-5 w-5" />
              </Button>
              <p className="text-sm font-semibold text-[#244236] tracking-wide">{currentSection}</p>
            </div>

            <div className="flex items-center gap-3">
              <LanguageSwitcher />
              <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="h-10 w-10 rounded-full border border-[#D5E1DA] bg-[#EDF4EF] p-0.5 shadow-sm transition-all hover:shadow-md"
                  aria-label={t('Open user menu')}
                >
                  <Avatar className="h-full w-full">
                    <AvatarImage
                      src={`https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(displayName)}&backgroundColor=1F6B4A&textColor=ffffff`}
                      alt={displayName}
                    />
                    <AvatarFallback className="bg-[#1F6B4A] text-white text-sm font-bold">{initials}</AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 border-[#E5E7EB] bg-white">
                <DropdownMenuLabel className="text-[11px] uppercase tracking-[0.12em] text-[#6B7280]">
                  {t('Signed in as')}
                </DropdownMenuLabel>
                <div className="px-2 pb-2 text-sm font-semibold text-[#1F2937] truncate">{displayName}</div>
                <DropdownMenuSeparator className="bg-[#E5E7EB]" />
                <DropdownMenuItem onClick={() => navigate('/settings')} className="text-[#374151] focus:bg-[#F3F4F6]">
                  {t('Settings')}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="text-[#B42318] focus:text-[#B42318] focus:bg-[#FEF2F2]"
                >
                  {t('Logout')}
                </DropdownMenuItem>
              </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-auto p-4 md:p-6 pb-24 md:pb-6 relative custom-scrollbar">
          <Outlet />
        </main>
      </div>

      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E5E7EB]">
        <div className="grid grid-cols-5 px-2 py-2">
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname.startsWith(item.path);

            return (
              <NavLink
                key={item.name}
                to={item.path}
                className={cn(
                  'flex flex-col items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold transition-colors',
                  isActive ? 'text-[#1F6B4A] bg-[#ECF4EF]' : 'text-[#52665C]'
                )}
              >
                <Icon className="w-4 h-4" />
                <span>{item.name}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}