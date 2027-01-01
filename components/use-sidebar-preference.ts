'use client'

import {useCallback, useSyncExternalStore} from 'react'
import type {UserRole} from '@/lib/auth'

const CHANGE_EVENT = 'medicab-sidebar-preference-change'

function readCollapsed(key: string) {
    try {
        return window.localStorage.getItem(key) === 'collapsed'
    } catch {
        return false
    }
}

export function useSidebarPreference(role: UserRole) {
    const key = `medicab.sidebar.${role}.collapsed`
    const subscribe = useCallback((onChange: () => void) => {
        window.addEventListener('storage', onChange)
        window.addEventListener(CHANGE_EVENT, onChange)
        return () => {
            window.removeEventListener('storage', onChange)
            window.removeEventListener(CHANGE_EVENT, onChange)
        }
    }, [])
    const getSnapshot = useCallback(() => readCollapsed(key), [key])
    const collapsed = useSyncExternalStore(subscribe, getSnapshot, () => false)

    const setCollapsed = useCallback((next: boolean | ((current: boolean) => boolean)) => {
        const value = typeof next === 'function' ? next(readCollapsed(key)) : next
        try {
            window.localStorage.setItem(key, value ? 'collapsed' : 'expanded')
        } catch {
            // The sidebar still works for the current mount when storage is unavailable.
        }
        window.dispatchEvent(new Event(CHANGE_EVENT))
    }, [key])

    return [collapsed, setCollapsed] as const
}
