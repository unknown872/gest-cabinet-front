'use client'

import Link from 'next/link'
import {usePathname, useRouter} from 'next/navigation'
import {
    Activity,
    Bell,
    CalendarDays,
    ClipboardList,
    FileText,
    LayoutDashboard,
    LogOut,
    Menu,
    PanelLeftClose,
    PanelLeftOpen,
    Search,
    Settings,
    Stethoscope,
    Users,
    UserRound,
    WalletCards,
    X,
    type LucideIcon,
} from 'lucide-react'
import {useState, type ButtonHTMLAttributes, type ReactNode} from 'react'
import type {AuthenticatedUser, UserRole} from '@/lib/auth'
import {MedicabBrand} from '@/components/medicab-brand'
import {useSidebarPreference} from '@/components/use-sidebar-preference'
import {
    DASHBOARD_NAVIGATION,
    hasPermission,
    roleData,
    type DashboardIcon,
    type DashboardPermission,
} from '@/lib/permissions'

const icons: Record<DashboardIcon, LucideIcon> = {
    activity: Activity,
    calendar: CalendarDays,
    clipboard: ClipboardList,
    file: FileText,
    layout: LayoutDashboard,
    stethoscope: Stethoscope,
    users: Users,
    wallet: WalletCards,
}

export function PermissionAction({
    role,
    permission,
    children,
    ...buttonProps
}: ButtonHTMLAttributes<HTMLButtonElement> & {
    role: UserRole
    permission: DashboardPermission
}) {
    if (!hasPermission(role, permission)) return null
    return <button {...buttonProps}>{children}</button>
}

function Brand({collapsed = false}: {collapsed?: boolean}) {
    return <Link href="/" aria-label="MédiCab - accueil" className="block"><MedicabBrand className={collapsed ? "h-24 w-auto lg:h-7" : "h-24 w-auto"}/></Link>
}

function Sidebar({
    role,
    open,
    onClose,
    onLogout,
    isLoggingOut,
    collapsed,
}: {
    role: UserRole
    open: boolean
    onClose: () => void
    onLogout: () => void
    isLoggingOut: boolean
    collapsed: boolean
}) {
    const pathname = usePathname()
    const navigation = DASHBOARD_NAVIGATION[role].filter((item) => hasPermission(role, item.permission))

    return <>
        {open && <button aria-label="Fermer le menu" onClick={onClose} className="fixed inset-0 z-30 bg-[#123a53]/20 lg:hidden" />}
        <aside className={`fixed inset-y-0 left-0 z-40 flex h-screen min-h-0 w-64 shrink-0 flex-col overflow-hidden border-r border-[#e6eef0] bg-white px-5 py-6 transition-[width,transform] duration-300 ease-in-out lg:sticky lg:top-0 lg:translate-x-0 ${collapsed ? 'lg:w-20 lg:px-3' : 'lg:w-64'} ${open ? 'translate-x-0' : '-translate-x-full'}`}>
            <div className="relative mb-10 flex items-center justify-center"><Brand collapsed={collapsed}/><button aria-label="Fermer le menu" onClick={onClose} className="absolute right-0 lg:hidden"><X size={20}/></button></div>
            <div className="min-h-0 flex-1 overflow-y-auto">
                <nav className="space-y-1" aria-label="Navigation principale">
                    {navigation.map(({href, label, icon}) => {
                        const Icon = icons[icon]
                        const active = pathname === href || (href !== `/${role}` && pathname.startsWith(`${href}/`))
                        return <Link key={href} href={href} onClick={onClose} aria-label={label} title={collapsed ? label : undefined} aria-current={active ? 'page' : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${collapsed ? 'lg:justify-center lg:px-0' : ''} ${active ? 'bg-[#e4f6f4] text-[#087e80]' : 'text-[#6c858f] hover:bg-[#f4f8f8] hover:text-[#123a53]'}`}><Icon size={18} className="shrink-0"/><span className={collapsed ? 'lg:hidden' : ''}>{label}</span></Link>
                    })}
                </nav>
            </div>
            <div className="mt-auto space-y-1">
                <Link href={`/${role}/parametres`} onClick={onClose} aria-label="Paramètres" title={collapsed ? 'Paramètres' : undefined} aria-current={pathname.startsWith(`/${role}/parametres`) ? 'page' : undefined} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${collapsed ? 'lg:justify-center lg:px-0' : ''} ${pathname.startsWith(`/${role}/parametres`) ? 'bg-[#e4f6f4] text-[#087e80]' : 'text-[#6c858f] hover:bg-[#f4f8f8] hover:text-[#123a53]'}`}><Settings size={18} className="shrink-0"/><span className={collapsed ? 'lg:hidden' : ''}>Paramètres</span></Link>
                <button type="button" onClick={onLogout} disabled={isLoggingOut} aria-label="Se déconnecter" title={collapsed ? 'Se déconnecter' : undefined} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-[#6c858f] hover:bg-[#f4f8f8] disabled:opacity-60 ${collapsed ? 'lg:justify-center lg:px-0' : ''}`}><LogOut size={18} className="shrink-0"/><span className={collapsed ? 'lg:hidden' : ''}>{isLoggingOut ? 'Déconnexion…' : 'Se déconnecter'}</span></button>
            </div>
        </aside>
    </>
}

function Header({role, user, title, onMenu, sidebarCollapsed, onToggleSidebar}: {
    role: UserRole
    user: AuthenticatedUser | null
    title: string
    onMenu: () => void
    sidebarCollapsed: boolean
    onToggleSidebar: () => void
}) {
    return (
        <header className="sticky top-0 z-20 flex min-h-16 items-center gap-3 border-b border-[#e6eef0] bg-white px-4 py-3 md:gap-5 md:px-8">
            <button
                type="button"
                aria-label="Ouvrir le menu"
                onClick={onMenu}
                className="shrink-0 rounded-lg p-2 text-[#55717e] hover:bg-[#f4f8f8] lg:hidden"
            >
                <Menu size={21}/>
            </button>
            <button type="button" aria-label={sidebarCollapsed ? 'Déplier le menu latéral' : 'Replier le menu latéral'} title={sidebarCollapsed ? 'Déplier le menu latéral' : 'Replier le menu latéral'} onClick={onToggleSidebar} className="hidden shrink-0 rounded-lg p-2 text-[#55717e] hover:bg-[#f4f8f8] lg:inline-flex">
                {sidebarCollapsed ? <PanelLeftOpen size={21}/> : <PanelLeftClose size={21}/>}
            </button>
            <div className="min-w-0 flex-1 truncate text-sm text-[#78909c]">
                <span className="hidden md:inline">MédiCab <span className="mx-2 text-[#c4d4d8]">/</span> </span>
                <span className="font-semibold text-[#23465b]">{title}</span>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4">
                <button
                    type="button"
                    aria-label="Rechercher"
                    className="hidden rounded-lg p-2 text-[#718994] hover:bg-[#f4f8f8] sm:block"
                >
                    <Search size={19}/>
                </button>
                <button
                    type="button"
                    aria-label="Notifications"
                    className="relative rounded-lg p-2 text-[#718994] hover:bg-[#f4f8f8]"
                >
                    <Bell size={19}/>
                    <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[#ef6e5b]"/>
                </button>
                <div className="hidden h-8 w-px bg-[#e6eef0] sm:block"/>
                <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e4f6f4] text-[#087e80]">
                    <UserRound size={18} strokeWidth={1.8}/>
                </span>
                <div className="max-w-[34vw] min-w-0 text-left sm:max-w-56">
                    <p className="truncate text-sm font-semibold text-[#23465b]">
                        {user?.nom || user?.email || roleData[role].name}
                    </p>
                    <p className="truncate text-xs text-[#8aa0a8]">{roleData[role].subtitle}</p>
                </div>
            </div>
        </header>
    )
}

export function DashboardLayout({role, user, children}: {
    role: UserRole
    user: AuthenticatedUser | null
    children: ReactNode
}) {
    const [open, setOpen] = useState(false)
    const [sidebarCollapsed, setSidebarCollapsed] = useSidebarPreference(role)
    const [isLoggingOut, setIsLoggingOut] = useState(false)
    const [logoutError, setLogoutError] = useState('')
    const pathname = usePathname()
    const router = useRouter()
    const activeItem = DASHBOARD_NAVIGATION[role]
        .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
        .sort((left, right) => right.href.length - left.href.length)[0]
    const settingsHref = `/${role}/parametres`
    const title = activeItem?.label ?? (
        pathname === `${settingsHref}/mot-de-passe`
            ? 'Sécurité du compte'
            : pathname.startsWith(settingsHref)
                ? 'Paramètres'
                : roleData[role].title
    )

    const handleLogout = async () => {
        if (isLoggingOut) return
        setIsLoggingOut(true)
        setLogoutError('')
        try {
            const response = await fetch('/api/auth/logout', {method: 'POST'})
            if (!response.ok) {
                setLogoutError('La déconnexion a échoué. Veuillez réessayer.')
                setIsLoggingOut(false)
                return
            }
            router.replace('/connexion')
            router.refresh()
        } catch {
            setLogoutError('La déconnexion a échoué. Veuillez réessayer.')
            setIsLoggingOut(false)
        }
    }

    return <div className="min-h-screen bg-[#f7fafb] text-[#183b50]"><div className="flex min-h-screen"><Sidebar role={role} open={open} onClose={() => setOpen(false)} onLogout={handleLogout} isLoggingOut={isLoggingOut} collapsed={sidebarCollapsed}/><div className="flex min-w-0 flex-1 flex-col"><Header role={role} user={user} title={title} onMenu={() => setOpen(true)} sidebarCollapsed={sidebarCollapsed} onToggleSidebar={() => setSidebarCollapsed((current) => !current)}/><main className="mx-auto w-full max-w-[1440px] flex-1 px-5 py-7 md:px-8 md:py-9">{logoutError && <p role="alert" className="mb-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{logoutError}</p>}{children}</main></div></div></div>
}
