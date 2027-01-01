import {LoaderCircle} from 'lucide-react'

type LoaderProps = {
    label?: string
    size?: number
    className?: string
}

export function Loader({label = 'Chargement en cours…', size = 32, className = ''}: LoaderProps) {
    return (
        <div role="status" aria-live="polite" className={`flex flex-col items-center justify-center gap-3 text-[#0e8b8c] ${className}`}>
            <LoaderCircle aria-hidden="true" size={size} className="animate-spin"/>
            <span className="text-sm font-medium text-[#78909c]">{label}</span>
        </div>
    )
}
